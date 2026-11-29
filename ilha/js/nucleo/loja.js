// Loja: o único caminho para ler e gravar. Dois adaptadores com o mesmo contrato (IndexedDB no aparelho,
// memória nos testes e na falta do banco). Estado de uso grava na hora; rascunho grava até 300 ms depois.
export const COLECOES = ['aparelho', 'perfis', 'versoes', 'estado', 'midia'];

const conferir = c => { if (!COLECOES.includes(c)) throw new Error('colecao-desconhecida'); };
const copiar = v => (v === undefined ? undefined : structuredClone(v));
const porChave = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const nunca = () => new Promise(() => {});
const esperar = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Adaptador de memória ----------
   falha(op) devolve um erro para simular defeito numa operação; atrasoMs simula disco lento;
   parado = true simula banco que não responde. */
export function adaptadorMemoria({ falha = null, atrasoMs = 0, parado = false } = {}) {
  const dados = new Map(COLECOES.map(c => [c, new Map()]));
  const pausa = async () => { if (parado) await nunca(); if (atrasoMs) await esperar(atrasoMs); };
  const testar = op => { const e = falha && falha(op); if (e) throw e; };
  const col = c => { conferir(c); return dados.get(c); };
  return {
    tipo: 'memoria',
    async abrir() { await pausa(); return true; },
    async get(c, k) { await pausa(); return copiar(col(c).get(k)); },
    async put(c, k, v) {
      await pausa(); testar({ tipo: 'put', colecao: c, chave: k, valor: v });
      col(c).set(k, copiar(v));
    },
    async del(c, k) { await pausa(); testar({ tipo: 'del', colecao: c, chave: k }); col(c).delete(k); },
    async todos(c) { await pausa(); return [...col(c).entries()].map(([k, v]) => [k, copiar(v)]).sort(porChave); },
    async lote(ops) {
      await pausa();
      // confere tudo antes de aplicar: um erro não deixa nada pela metade
      const prontas = ops.map(op => { col(op.colecao); testar(op); return op.tipo === 'put' ? { ...op, valor: copiar(op.valor) } : op; });
      for (const op of prontas) {
        if (op.tipo === 'put') dados.get(op.colecao).set(op.chave, op.valor);
        else if (op.tipo === 'del') dados.get(op.colecao).delete(op.chave);
        else throw new Error('operacao-desconhecida');
      }
    },
    fechar() {},
  };
}

/* ---------- Espião: registra cada chamada (testes e modo de teste) ---------- */
export function espiar(adaptador) {
  const chamadas = [];
  const reg = (op, colecao, chave, valor) => chamadas.push({ op, colecao, chave, valor: copiar(valor) });
  return {
    tipo: adaptador.tipo,
    chamadas,
    abrir: () => adaptador.abrir(),
    get: (c, k) => { reg('get', c, k); return adaptador.get(c, k); },
    put: (c, k, v) => { reg('put', c, k, v); return adaptador.put(c, k, v); },
    del: (c, k) => { reg('del', c, k); return adaptador.del(c, k); },
    todos: c => { reg('todos', c); return adaptador.todos(c); },
    lote: ops => { for (const o of ops) reg('lote:' + o.tipo, o.colecao, o.chave, o.valor); return adaptador.lote(ops); },
    fechar: () => adaptador.fechar(),
  };
}

/* ---------- Adaptador IndexedDB ----------
   Toda transação de escrita é 'strict' e só resolve no oncomplete. Banco que não abre no prazo lança
   'banco-indisponivel'. */
export function adaptadorIndexedDB(nome = 'ilhaFarolV2', { prazoMs = 3000, idb = globalThis.indexedDB } = {}) {
  let dbP = null;
  function abrir() {
    if (dbP) return dbP;
    dbP = new Promise((resolver, recusar) => {
      let feito = false;
      const acabar = (fn, v) => { if (!feito) { feito = true; clearTimeout(relogio); fn(v); } };
      const relogio = setTimeout(() => acabar(recusar, new Error('banco-indisponivel')), prazoMs);
      let pedido;
      try { pedido = idb.open(nome, 1); } catch (e) { acabar(recusar, new Error('banco-indisponivel')); return; }
      pedido.onupgradeneeded = () => {
        const db = pedido.result;
        for (const c of COLECOES) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c);
      };
      pedido.onsuccess = () => {
        const db = pedido.result;
        if (feito) { db.close(); return; }
        // conexão fechada (outra versão ou o sistema, com o app em segundo plano): a próxima operação abre outra
        const esquecerEsta = () => { if (dbP === estaP) dbP = null; };
        db.onversionchange = () => { db.close(); esquecerEsta(); };
        db.onclose = esquecerEsta;
        acabar(resolver, db);
      };
      pedido.onerror = () => acabar(recusar, new Error('banco-indisponivel'));
    });
    const estaP = dbP;
    dbP.catch(() => { if (dbP === estaP) dbP = null; });
    return dbP;
  }
  // conexão fechada sem aviso: a transação lança InvalidStateError; tenta uma vez numa conexão nova
  async function transacao(cols, modo, opcoes) {
    const db = await abrir();
    try { return db.transaction(cols, modo, opcoes); } catch (e) {
      if (!e || e.name !== 'InvalidStateError') throw e;
      if (dbP) dbP = null;
      return (await abrir()).transaction(cols, modo, opcoes);
    }
  }
  const fimDa = t => new Promise((resolver, recusar) => {
    t.oncomplete = () => resolver();
    t.onerror = () => recusar(t.error || new Error('transacao'));
    t.onabort = () => recusar(t.error || new Error('transacao-abortada'));
  });
  const pedido = r => new Promise((resolver, recusar) => { r.onsuccess = () => resolver(r.result); r.onerror = () => recusar(r.error); });
  async function escrever(cols, fn) {
    const t = await transacao(cols, 'readwrite', { durability: 'strict' });
    const fim = fimDa(t);
    try { fn(t); } catch (e) { try { t.abort(); } catch (x) { /* já abortada */ } await fim.catch(() => {}); throw e; }
    await fim;
  }
  return {
    tipo: 'indexeddb',
    abrir: () => abrir().then(() => true),
    async get(c, k) { conferir(c); return pedido((await transacao([c], 'readonly')).objectStore(c).get(k)); },
    async put(c, k, v) { conferir(c); await escrever([c], t => { t.objectStore(c).put(v, k); }); },
    async del(c, k) { conferir(c); await escrever([c], t => { t.objectStore(c).delete(k); }); },
    async todos(c) {
      conferir(c);
      const s = (await transacao([c], 'readonly')).objectStore(c);
      const [chaves, valores] = await Promise.all([pedido(s.getAllKeys()), pedido(s.getAll())]);
      return chaves.map((k, i) => [k, valores[i]]).sort(porChave);
    },
    async lote(ops) {
      const cols = [...new Set(ops.map(o => o.colecao))];
      cols.forEach(conferir);
      if (!cols.length) return;
      await escrever(cols, t => {
        for (const op of ops) {
          const s = t.objectStore(op.colecao);
          if (op.tipo === 'put') s.put(op.valor, op.chave);
          else if (op.tipo === 'del') s.delete(op.chave);
          else throw new Error('operacao-desconhecida');
        }
      });
    },
    fechar() { if (dbP) dbP.then(db => db.close(), () => {}); dbP = null; },
  };
}

/* ---------- Loja ---------- */
export function criarLoja(adaptador) {
  const pendentes = new Map();   // gravarDepois ainda não enviadas
  const emVoo = new Map();       // enviadas e ainda não confirmadas (a leitura enxerga)
  const ouvintes = [];
  let relogio = null;
  let voando = Promise.resolve();
  const id = (c, k) => c + '\u0000' + k;
  const esquecer = (c, k) => { pendentes.delete(id(c, k)); emVoo.delete(id(c, k)); };

  function descarregar() {
    if (relogio) { clearTimeout(relogio); relogio = null; }
    const itens = [...pendentes.entries()];
    pendentes.clear();
    const envios = itens.map(([chaveId, item]) => {
      emVoo.set(chaveId, item);
      return adaptador.put(item.colecao, item.chave, item.valor)
        .catch(e => { for (const f of ouvintes) { try { f(e); } catch (x) { /* ouvinte com defeito */ } } })
        .finally(() => { if (emVoo.get(chaveId) === item) emVoo.delete(chaveId); });
    });
    voando = Promise.all([voando, ...envios]).then(() => {});
    return voando;
  }

  return {
    adaptador,
    async ler(c, k) {
      conferir(c);
      const i = id(c, k);
      if (pendentes.has(i)) return copiar(pendentes.get(i).valor);
      if (emVoo.has(i)) return copiar(emVoo.get(i).valor);
      return adaptador.get(c, k);
    },
    async gravar(c, k, v) { conferir(c); esquecer(c, k); await adaptador.put(c, k, v); },
    async apagar(c, k) { conferir(c); esquecer(c, k); await adaptador.del(c, k); },
    async listar(c, prefixo = '') {
      conferir(c);
      const mapa = new Map(await adaptador.todos(c));
      for (const fonte of [emVoo, pendentes]) {
        for (const item of fonte.values()) if (item.colecao === c) mapa.set(item.chave, copiar(item.valor));
      }
      return [...mapa.entries()].filter(([k]) => String(k).startsWith(prefixo)).sort(porChave);
    },
    async lote(ops) {
      for (const op of ops) { conferir(op.colecao); esquecer(op.colecao, op.chave); }
      await adaptador.lote(ops);
    },
    gravarDepois(c, k, v) {
      conferir(c);
      pendentes.set(id(c, k), { colecao: c, chave: k, valor: copiar(v) });
      if (!relogio) relogio = setTimeout(() => { relogio = null; descarregar(); }, 300);
    },
    descarregar,
    esperarGravacoes: () => voando,
    temPendente: () => pendentes.size > 0,
    aoErro(fn) { ouvintes.push(fn); },
  };
}

/* ---------- Sobreposição: lê da loja original e grava só na memória ----------
   Usada na pré-visualização e na segunda janela: nada do que se toca chega ao banco. */
export function sobrepor(loja) {
  const camada = new Map();
  const id = (c, k) => c + '\u0000' + k;
  const porNa = (c, k, v) => { conferir(c); camada.set(id(c, k), { colecao: c, chave: k, valor: copiar(v), apagado: false }); };
  const tirar = (c, k) => { conferir(c); camada.set(id(c, k), { colecao: c, chave: k, apagado: true }); };
  return {
    sobreposta: true,
    original: loja,
    async ler(c, k) {
      conferir(c);
      const i = id(c, k);
      if (camada.has(i)) { const item = camada.get(i); return item.apagado ? undefined : copiar(item.valor); }
      return loja.ler(c, k);
    },
    async gravar(c, k, v) { porNa(c, k, v); },
    async apagar(c, k) { tirar(c, k); },
    async listar(c, prefixo = '') {
      conferir(c);
      const mapa = new Map(await loja.listar(c, prefixo));
      for (const item of camada.values()) {
        if (item.colecao !== c || !String(item.chave).startsWith(prefixo)) continue;
        if (item.apagado) mapa.delete(item.chave); else mapa.set(item.chave, copiar(item.valor));
      }
      return [...mapa.entries()].sort(porChave);
    },
    async lote(ops) { for (const op of ops) { if (op.tipo === 'put') porNa(op.colecao, op.chave, op.valor); else tirar(op.colecao, op.chave); } },
    gravarDepois(c, k, v) { porNa(c, k, v); },
    descarregar: () => Promise.resolve(),
    esperarGravacoes: () => Promise.resolve(),
    temPendente: () => false,
    aoErro() {},
  };
}
