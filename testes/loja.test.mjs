// Tarefa 2: loja (adaptador de memória, gravação adiada, lote, sobreposição) e formato.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { COLECOES, adaptadorMemoria, adaptadorIndexedDB, criarLoja, sobrepor, espiar } from '../ilha/js/nucleo/loja.js';
import { FORMATO, abrirEMigrar } from '../ilha/js/nucleo/formato.js';

test('as cinco coleções', () => {
  assert.deepEqual(COLECOES, ['aparelho', 'perfis', 'versoes', 'estado', 'midia']);
});

test('gravar e ler devolvem o mesmo objeto; listar filtra pelo prefixo', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const p = { apelido: 'Teste A', cfg: { lista: [1, 2] } };
  await loja.gravar('perfis', 'p1', p);
  assert.deepEqual(await loja.ler('perfis', 'p1'), p);
  await loja.gravar('versoes', 'p1:0001', { n: 1 });
  await loja.gravar('versoes', 'p1:0002', { n: 2 });
  await loja.gravar('versoes', 'p10:0001', { n: 9 });
  await loja.gravar('versoes', 'p2:0001', { n: 3 });
  const lista = await loja.listar('versoes', 'p1:');
  assert.deepEqual(lista.map(([k]) => k), ['p1:0001', 'p1:0002']);
  assert.equal(await loja.ler('perfis', 'nada'), undefined);
});

test('o que se lê é cópia: mexer no objeto lido não muda o gravado', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await loja.gravar('perfis', 'p1', { a: { b: 1 } });
  const lido = await loja.ler('perfis', 'p1');
  lido.a.b = 99;
  assert.equal((await loja.ler('perfis', 'p1')).a.b, 1);
});

test('coleção desconhecida é recusada', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await assert.rejects(loja.gravar('outra', 'x', 1), /colecao-desconhecida/);
});

test('gravarDepois três vezes em 100 ms faz um put só; ler antes dos 300 ms devolve o último valor', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const ad = espiar(adaptadorMemoria());
    const loja = criarLoja(ad);
    loja.gravarDepois('perfis', 'p1', { v: 1 });
    mock.timers.tick(50);
    loja.gravarDepois('perfis', 'p1', { v: 2 });
    mock.timers.tick(50);
    loja.gravarDepois('perfis', 'p1', { v: 3 });
    assert.deepEqual(await loja.ler('perfis', 'p1'), { v: 3 });
    assert.equal(ad.chamadas.filter(c => c.op === 'put').length, 0);
    mock.timers.tick(200);
    await loja.esperarGravacoes();
    const puts = ad.chamadas.filter(c => c.op === 'put');
    assert.equal(puts.length, 1);
    assert.deepEqual(puts[0].valor, { v: 3 });
  } finally { mock.timers.reset(); }
});

test('descarregar faz o put pendente na hora', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const ad = espiar(adaptadorMemoria());
    const loja = criarLoja(ad);
    loja.gravarDepois('perfis', 'p1', { v: 7 });
    await loja.descarregar();
    assert.equal(ad.chamadas.filter(c => c.op === 'put').length, 1);
    assert.deepEqual(await ad.get('perfis', 'p1'), { v: 7 });
    mock.timers.tick(400);
    await loja.esperarGravacoes();
    assert.equal(ad.chamadas.filter(c => c.op === 'put').length, 1, 'o pendente não grava de novo');
  } finally { mock.timers.reset(); }
});

test('gravação imediata da mesma chave cancela a adiada (o valor velho nunca volta)', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const ad = adaptadorMemoria();
    const loja = criarLoja(ad);
    loja.gravarDepois('perfis', 'p1', { v: 'rascunho' });
    await loja.lote([{ tipo: 'put', colecao: 'perfis', chave: 'p1', valor: { v: 'publicado' } }]);
    mock.timers.tick(400);
    await loja.esperarGravacoes();
    assert.deepEqual(await loja.ler('perfis', 'p1'), { v: 'publicado' });
  } finally { mock.timers.reset(); }
});

test('listar enxerga o valor pendente', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const loja = criarLoja(adaptadorMemoria());
    await loja.gravar('perfis', 'p1', { v: 1 });
    loja.gravarDepois('perfis', 'p1', { v: 2 });
    loja.gravarDepois('perfis', 'p2', { v: 5 });
    const lista = await loja.listar('perfis');
    assert.deepEqual(lista, [['p1', { v: 2 }], ['p2', { v: 5 }]]);
    await loja.descarregar();
  } finally { mock.timers.reset(); }
});

test('erro numa gravação adiada vai para aoErro', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const ad = adaptadorMemoria({ falha: op => op.tipo === 'put' ? new Error('disco') : null });
    const loja = criarLoja(ad);
    const erros = [];
    loja.aoErro(e => erros.push(e.message));
    loja.gravarDepois('perfis', 'p1', { v: 1 });
    mock.timers.tick(300);
    await loja.esperarGravacoes();
    assert.deepEqual(erros, ['disco']);
  } finally { mock.timers.reset(); }
});

test('lote com um put que falha não aplica nenhum dos outros', async () => {
  const ad = adaptadorMemoria({ falha: op => op.chave === 'ruim' ? new Error('falhou') : null });
  const loja = criarLoja(ad);
  await loja.gravar('perfis', 'p1', { v: 1 });
  await assert.rejects(loja.lote([
    { tipo: 'put', colecao: 'perfis', chave: 'p1', valor: { v: 2 } },
    { tipo: 'put', colecao: 'versoes', chave: 'p1:0001', valor: { n: 1 } },
    { tipo: 'put', colecao: 'versoes', chave: 'ruim', valor: {} },
    { tipo: 'del', colecao: 'perfis', chave: 'p1' },
  ]), /falhou/);
  assert.deepEqual(await loja.ler('perfis', 'p1'), { v: 1 });
  assert.deepEqual(await loja.listar('versoes'), []);
});

test('lote aplica put e del juntos', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await loja.gravar('estado', 'p1:tesouro', { saldo: 3 });
  await loja.lote([
    { tipo: 'put', colecao: 'perfis', chave: 'p2', valor: { v: 1 } },
    { tipo: 'del', colecao: 'estado', chave: 'p1:tesouro' },
  ]);
  assert.deepEqual(await loja.ler('perfis', 'p2'), { v: 1 });
  assert.equal(await loja.ler('estado', 'p1:tesouro'), undefined);
});

test('sobrepor: gravar na sobreposta não muda a original; ler na sobreposta enxerga o que ela gravou', async () => {
  const original = criarLoja(adaptadorMemoria());
  await original.gravar('estado', 'p1:teste-contador', { n: 3 });
  await original.gravar('estado', 'p1:outra', { n: 1 });
  const s = sobrepor(original);
  assert.deepEqual(await s.ler('estado', 'p1:teste-contador'), { n: 3 });
  await s.gravar('estado', 'p1:teste-contador', { n: 4 });
  await s.apagar('estado', 'p1:outra');
  s.gravarDepois('perfis', 'p9', { v: 1 });
  await s.lote([{ tipo: 'put', colecao: 'midia', chave: 'm1', valor: { dono: 'p1' } }]);
  assert.deepEqual(await s.ler('estado', 'p1:teste-contador'), { n: 4 });
  assert.equal(await s.ler('estado', 'p1:outra'), undefined);
  assert.deepEqual((await s.listar('estado', 'p1:')).map(([k]) => k), ['p1:teste-contador']);
  assert.deepEqual(await original.ler('estado', 'p1:teste-contador'), { n: 3 });
  assert.deepEqual(await original.ler('estado', 'p1:outra'), { n: 1 });
  assert.equal(await original.ler('perfis', 'p9'), undefined);
  assert.equal(await original.ler('midia', 'm1'), undefined);
});

test('formato: primeira vez grava 1; formato 2 gravado lança formato-novo e não grava nada', async () => {
  assert.equal(FORMATO, 1);
  const ad1 = adaptadorMemoria();
  const loja1 = criarLoja(ad1);
  assert.equal(await abrirEMigrar(loja1), 1);
  assert.equal(await loja1.ler('aparelho', 'formato'), 1);

  const ad2 = espiar(adaptadorMemoria());
  await ad2.put('aparelho', 'formato', 2);
  ad2.chamadas.length = 0;
  const loja2 = criarLoja(ad2);
  await assert.rejects(abrirEMigrar(loja2), /formato-novo/);
  assert.equal(ad2.chamadas.filter(c => c.op !== 'get').length, 0);
  assert.equal(await loja2.ler('aparelho', 'formato'), 2);
});

// IndexedDB de mentira só com o que o adaptador usa: conexões que o sistema pode fechar (o WebKit faz isso com o
// app em segundo plano), e uma transação numa conexão fechada lança InvalidStateError, como no navegador.
function idbDeMentira() {
  const dados = new Map();
  const conexoes = [];
  const pedidoQueResolve = valor => { const r = {}; setTimeout(() => { r.result = valor; r.onsuccess && r.onsuccess(); }, 0); return r; };
  const conexao = () => {
    const db = {
      fechada: false,
      objectStoreNames: { contains: () => true }, createObjectStore() {}, close() { db.fechada = true; },
      transaction(cols, modo) {
        if (db.fechada) { const e = new Error('conexão fechada'); e.name = 'InvalidStateError'; throw e; }
        const t = { objectStore: c => ({ get: k => pedidoQueResolve(dados.get(c + '/' + k)), put: (v, k) => { dados.set(c + '/' + k, v); }, delete: k => { dados.delete(c + '/' + k); } }) };
        if (modo === 'readwrite') setTimeout(() => t.oncomplete && t.oncomplete(), 0);
        return t;
      },
    };
    conexoes.push(db);
    return db;
  };
  return { conexoes, open() { const p = {}; setTimeout(() => { p.result = conexao(); p.onsuccess(); }, 0); return p; } };
}

test('conexão fechada pelo sistema (com aviso onclose): a próxima gravação abre outra e grava', async () => {
  const idb = idbDeMentira();
  const ad = adaptadorIndexedDB('teste', { idb });
  await ad.put('perfis', 'a', { n: 1 });
  idb.conexoes[0].fechada = true;
  idb.conexoes[0].onclose && idb.conexoes[0].onclose();
  await ad.put('perfis', 'a', { n: 2 });
  assert.equal(idb.conexoes.length, 2, 'abriu uma conexão nova');
  assert.deepEqual(await ad.get('perfis', 'a'), { n: 2 });
});

test('conexão fechada sem aviso: a transação que falha com InvalidStateError tenta uma vez numa conexão nova', async () => {
  const idb = idbDeMentira();
  const ad = adaptadorIndexedDB('teste', { idb });
  await ad.put('perfis', 'a', { n: 1 });
  idb.conexoes[0].fechada = true; // sem onclose
  assert.deepEqual(await ad.get('perfis', 'a'), { n: 1 });
  await ad.put('perfis', 'b', { n: 3 });
  assert.equal(idb.conexoes.length, 2);
  assert.deepEqual(await ad.get('perfis', 'b'), { n: 3 });
});
