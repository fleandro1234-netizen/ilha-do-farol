// Tarefa 23: regra da prancha da Minha Voz (casas fixas, tamanho da casa, opções motoras, mensagem na memória).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  acrescentar, mover, redimensionar, cabe, minimoPara, toqueVale, criarToque, juntar, apagarUltima, limpar, LIMITE_MENSAGEM,
} from '../ilha/js/nucleo/prancha.js';
import { FERRAMENTA as voz, falarMensagem, casaAlterada, ESSENCIAIS } from '../ilha/js/ferramentas/voz.js';
import { adaptadorMemoria, criarLoja, espiar } from '../ilha/js/nucleo/loja.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { criarPerfil, editarRascunho, validarParaPublicar } from '../ilha/js/nucleo/perfis.js';
import { guardarModelo, listarModelos, copiaDoModelo } from '../ilha/js/nucleo/modelos.js';

const escritas = esp => esp.chamadas.filter(x => /put|del/.test(x.op)).length;
const c = (id, texto = id) => ({ id, texto, figura: null, tipo: 'outro', voz: 'padrao' });

test('acrescentar: a palavra nova entra na primeira casa vazia e nenhuma outra muda de lugar; cheia devolve null', () => {
  const casas = [c('a'), null, c('b'), null];
  const novas = acrescentar(casas, c('x'));
  assert.deepEqual(novas.map(x => x && x.id), ['a', 'x', 'b', null]);
  assert.deepEqual(casas.map(x => x && x.id), ['a', null, 'b', null], 'a lista original não muda');
  assert.deepEqual(acrescentar(novas, c('y')).map(x => x && x.id), ['a', 'x', 'b', 'y']);
  assert.equal(acrescentar([c('a'), c('b')], c('z')), null);
});

test('mover troca duas casas e só elas; posição fora da prancha não muda nada', () => {
  const casas = [c('a'), c('b'), null, c('d')];
  assert.deepEqual(mover(casas, 0, 2).map(x => x && x.id), [null, 'b', 'a', 'd']);
  assert.deepEqual(mover(casas, 0, 9).map(x => x && x.id), ['a', 'b', null, 'd']);
  assert.deepEqual(mover(casas, -1, 1).map(x => x && x.id), ['a', 'b', null, 'd']);
});

test('redimensionar guarda linha e coluna de cada palavra; o que sobra fica fora e é devolvido', () => {
  // 2 x 3 -> 3 x 2: (0,0) a, (0,2) b, (1,1) d
  const casas = [c('a'), null, c('b'), null, c('d'), null];
  const r = redimensionar(casas, { linhas: 2, colunas: 3 }, { linhas: 3, colunas: 2 });
  assert.deepEqual(r.casas.map(x => x && x.id), ['a', null, null, 'd', null, null]);
  assert.deepEqual(r.fora.map(x => x.id), ['b']);
  const maior = redimensionar(casas, { linhas: 2, colunas: 3 }, { linhas: 3, colunas: 4 });
  assert.equal(maior.casas.length, 12);
  assert.deepEqual(maior.casas.map(x => x && x.id), ['a', null, 'b', null, null, 'd', null, null, null, null, null, null]);
  assert.deepEqual(maior.fora, []);
});

test('cabe: 6 x 8 num quadro de 375 x 667 não cabe (casa abaixo de 48 px); 4 x 6 cabe; tablet pede 56 px', () => {
  assert.equal(minimoPara({ largura: 375, altura: 667 }), 48);
  assert.equal(minimoPara({ largura: 1024, altura: 768 }), 56);
  assert.equal(cabe({ linhas: 6, colunas: 8 }, { largura: 375, altura: 667 }, 48), false);
  assert.equal(cabe({ linhas: 4, colunas: 6 }, { largura: 375, altura: 667 }, 48), true);
  assert.equal(cabe({ linhas: 6, colunas: 8 }, { largura: 1024, altura: 600 }, 56), true);
  assert.equal(cabe({ linhas: 6, colunas: 8 }, { largura: 470, altura: 600 }, 56), false);
});

test('toqueVale: segurar 800 ms com segurarMs 1.000 não vale; 1.050 ms vale', () => {
  const motor = { segurarMs: 1000, ignorarRepetidoMs: 0, valerAoSoltar: false };
  assert.deepEqual(toqueVale([{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 800 }], motor), []);
  assert.deepEqual(toqueVale([{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 1050 }], motor), [1000]);
});

test('toqueVale: dois toques em 300 ms com ignorarRepetidoMs 500 valem um; o terceiro, depois de 500 ms, vale', () => {
  const motor = { segurarMs: 0, ignorarRepetidoMs: 500, valerAoSoltar: false };
  const ev = [{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 60 }, { tipo: 'baixar', t: 300 }, { tipo: 'soltar', t: 350 },
    { tipo: 'baixar', t: 700 }, { tipo: 'soltar', t: 760 }];
  assert.deepEqual(toqueVale(ev, motor), [0, 700]);
});

test('toqueVale: com valerAoSoltar, vale no soltar e não no baixar; soltar sem baixar não vale', () => {
  const motor = { segurarMs: 0, ignorarRepetidoMs: 0, valerAoSoltar: true };
  assert.deepEqual(toqueVale([{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 120 }], motor), [120]);
  assert.deepEqual(toqueVale([{ tipo: 'soltar', t: 120 }], motor), []);
  const t = criarToque(motor);
  assert.equal(t.baixar(0), false);
  assert.equal(t.soltar(90), true);
  // segurar com valerAoSoltar: só vale se ficou o tempo todo
  const s = { segurarMs: 500, ignorarRepetidoMs: 0, valerAoSoltar: true };
  assert.deepEqual(toqueVale([{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 400 }], s), []);
  assert.deepEqual(toqueVale([{ tipo: 'baixar', t: 0 }, { tipo: 'soltar', t: 600 }], s), [600]);
});

test('toque cancelado (o dedo saiu da casa) não vale', () => {
  const t = criarToque({ segurarMs: 300, ignorarRepetidoMs: 0, valerAoSoltar: true });
  t.baixar(0);
  t.cancelar();
  assert.equal(t.soltar(500), false);
});

test('mensagem: juntar, apagar a última e limpar, sem mudar a lista recebida; até LIMITE_MENSAGEM palavras', () => {
  let m = limpar();
  assert.deepEqual(m, []);
  m = juntar(m, c('eu', 'Eu'));
  const antes = m;
  m = juntar(m, c('quero', 'Quero'));
  assert.equal(antes.length, 1);
  assert.deepEqual(m.map(p => p.texto), ['Eu', 'Quero']);
  assert.deepEqual(apagarUltima(m).map(p => p.texto), ['Eu']);
  assert.deepEqual(apagarUltima([]), []);
  let cheia = [];
  for (let i = 0; i < LIMITE_MENSAGEM + 3; i++) cheia = juntar(cheia, c('p' + i));
  assert.equal(cheia.length, LIMITE_MENSAGEM);
});

test('montar EU + QUERO + BRINCAR faz 0 escrita na loja (a mensagem fica só na memória)', async () => {
  const espiao = espiar(adaptadorMemoria());
  const loja = criarLoja(espiao);
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'comunicacao' });
  await loja.descarregar();
  const antes = escritas(espiao);
  const cfg = voz.padrao();
  let m = limpar();
  const brincar = cfg.pastas.find(p => p.nome === 'Brincar').casas.find(x => x && x.id === 'v-brincar');
  for (const p of [cfg.principal.find(x => x && x.id === 'v-eu'), cfg.principal.find(x => x && x.id === 'v-quero'), brincar]) m = juntar(m, p);
  assert.deepEqual(m.map(p => p.texto), ['Eu', 'Quero', 'Brincar']);
  assert.equal(escritas(espiao), antes);
  assert.ok(antes > 0, "o espião conta as escritas (a criação do perfil gravou)");
  assert.ok(id);
});

test('"Falar": voz gravada chama a sequência com as 3 palavras na ordem; voz do aparelho fala a frase inteira', async () => {
  const chamadas = [];
  const ctx = { falarSequencia: async f => chamadas.push(['seq', f.map(x => x.texto)]), falar: async f => chamadas.push(['frase', f.texto]) };
  const m = [c('eu', 'Eu'), c('quero', 'Quero'), c('brincar', 'Brincar')];
  await falarMensagem(ctx, m, 'gravada');
  await falarMensagem(ctx, m, 'aparelho');
  await falarMensagem(ctx, [], 'gravada');
  assert.deepEqual(chamadas, [['seq', ['Eu', 'Quero', 'Brincar']], ['frase', 'Eu quero brincar']]);
});

// Etapa 6, G2: a palavra gravada pelo adulto vai junto na mensagem e o Falar usa a gravação.
const cv = (id, texto, voz) => ({ ...c(id, texto), voz });
const seqDe = chamadas => chamadas.map(([tipo, f]) => (tipo === 'seq' ? ['seq', f.map(x => [x.texto, x.gravacao || null])] : [tipo, f.texto]));
const ctxEspiao = () => {
  const chamadas = [];
  return { chamadas, ctx: { falarSequencia: async f => chamadas.push(['seq', f]), falar: async f => chamadas.push(['frase', f]) } };
};

test('G2: juntar leva a voz da palavra', () => {
  assert.deepEqual(juntar([], { id: 'v-eu', texto: 'Eu', figura: null, tipo: 'outro', voz: 'midia:m1' }),
    [{ id: 'v-eu', texto: 'Eu', figura: null, voz: 'midia:m1' }]);
});

test('G2: com uma palavra gravada, o Falar vai palavra por palavra mesmo com a voz do aparelho', async () => {
  const { chamadas, ctx } = ctxEspiao();
  let m = [];
  for (const p of [cv('eu', 'Eu', 'midia:m1'), c('quero', 'Quero'), c('brincar', 'Brincar')]) m = juntar(m, p);
  await falarMensagem(ctx, m, 'aparelho');
  assert.deepEqual(seqDe(chamadas), [['seq', [['Eu', 'midia:m1'], ['Quero', null], ['Brincar', null]]]]);
});

test('G2: palavra "Sem voz" fica na barra mas fora da fala', async () => {
  const { chamadas, ctx } = ctxEspiao();
  let m = [];
  for (const p of [c('eu', 'Eu'), cv('quero', 'Quero', 'calado'), c('brincar', 'Brincar')]) m = juntar(m, p);
  assert.equal(m.length, 3, 'continua na barra');
  await falarMensagem(ctx, m, 'gravada');
  await falarMensagem(ctx, m, 'aparelho');
  await falarMensagem(ctx, [cv('quero', 'Quero', 'calado')], 'gravada');
  assert.deepEqual(seqDe(chamadas), [['seq', [['Eu', null], ['Brincar', null]]], ['frase', 'Eu brincar']]);
});

test('G2: trocar o texto da casa gravada tira a gravação; trocar a figura não', () => {
  const casa = cv('eu', 'Eu', 'midia:m1');
  assert.equal(casaAlterada(casa, 'texto', 'Eu mesmo').voz, 'padrao');
  assert.equal(casaAlterada(casa, 'texto', 'Eu mesmo').texto, 'Eu mesmo');
  assert.equal(casaAlterada(casa, 'figura', 'simbolo:quero').voz, 'midia:m1');
  assert.equal(casaAlterada(cv('eu', 'Eu', 'calado'), 'texto', 'Eu mesmo').voz, 'calado', '"Sem voz" continua');
});

test('padrão de fábrica: grade 4 x 6, as 19 palavras essenciais nas primeiras casas e 7 pastas; tudo com pictograma que existe', () => {
  const cfg = voz.padrao();
  assert.deepEqual(cfg.grade, { linhas: 4, colunas: 6 });
  assert.equal(cfg.principal.length, 24);
  assert.deepEqual(cfg.principal.slice(0, 19).map(x => x.id.slice(2)), ESSENCIAIS);
  assert.ok(cfg.principal.slice(19).every(x => x === null));
  assert.deepEqual(cfg.pastas.map(p => p.nome), ['Pessoas', 'Comer', 'Beber', 'Brincar', 'Lugares', 'Sentimentos', 'Corpo e dor']);
  const indice = new Set(JSON.parse(readFileSync(new URL('../ilha/simbolos/indice.json', import.meta.url), 'utf8')).map(s => s.id));
  const figuras = [...cfg.principal.filter(Boolean), ...cfg.pastas.flatMap(p => [p, ...p.casas.filter(Boolean)])].map(x => x.figura);
  for (const f of figuras) {
    assert.match(f, /^simbolo:/);
    assert.ok(indice.has(f.slice(8)), f);
  }
  for (const p of cfg.pastas) assert.equal(p.casas.length, 24, p.nome);
  assert.equal('motor' in cfg, false, 'as opções motoras são do perfil (Aparência), não da Minha Voz (Etapa 6, E4)');
  assert.equal(cfg.falarAoTocar, true);
  assert.equal(cfg.voltarAPrincipal, true);
});

test('sanear: casas acertadas ao tamanho da grade, pasta além de 8 cortada, casa estranha vira vazia', () => {
  const cfg = voz.padrao();
  cfg.grade = { linhas: 2, colunas: 2 };
  cfg.principal = [c('a'), 'lixo', null, c('b'), c('c')];
  cfg.pastas = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, nome: 'P' + i, figura: null, casas: [c('x' + i)] }));
  cfg.extra = 'x';
  const s = voz.sanear(cfg);
  assert.deepEqual(s.principal.map(x => x && x.id), ['a', null, null, 'b']);
  assert.equal(s.pastas.length, 8);
  assert.deepEqual(s.pastas[0].casas.map(x => x && x.id), ['x0', null, null, null]);
  assert.equal('extra' in s, false);
  const grande = voz.sanear({ grade: { linhas: 9, colunas: 1 } });
  assert.deepEqual(grande.grade, { linhas: 6, colunas: 2 });
});

test('Comunicar que abre a Minha Voz: a trava conta só a prancha principal (recusa só na pasta não vale)', () => {
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['voz'] }, comunicar: { abre: 'voz' } });
  // padrão: Não (recusa), Pare (pausa), Ajuda (ajuda); falta necessidade na principal
  assert.deepEqual(validarParaPublicar(p), ['comunicar-sem-necessidade']);
  const cfg = p.cfg.voz;
  cfg.principal[19] = { id: 'v-agua', texto: 'Água', figura: 'simbolo:agua', tipo: 'necessidade', voz: 'padrao' };
  assert.deepEqual(validarParaPublicar(p), []);
  // recusa só dentro de pasta
  cfg.principal = cfg.principal.map(x => (x && x.tipo === 'recusa' ? null : x));
  cfg.pastas[0].casas[23] = { id: 'v-naoquero', texto: 'Não quero', figura: null, tipo: 'recusa', voz: 'padrao' };
  assert.deepEqual(validarParaPublicar(p), ['comunicar-sem-recusa']);
});

test('perfil gravado na Etapa 2 (cfg.voz vazio) abre com a Minha Voz no padrão', () => {
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['voz'] }, cfg: { voz: {} } });
  assert.deepEqual(p.cfg.voz, voz.padrao());
});

test('modelo do tipo prancha: guarda a prancha sem foto; quem usa recebe ids novos', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const cfg = voz.padrao();
  cfg.principal[19] = { id: 'v-foto', texto: 'Vovó', figura: 'midia:m123', tipo: 'outro', voz: 'padrao' };
  await guardarModelo(loja, 'prancha', { grade: cfg.grade, principal: cfg.principal, pastas: cfg.pastas }, { nome: 'Prancha da Teste A' });
  const [m] = await listarModelos(loja, 'prancha');
  assert.equal(m.nome, 'Prancha da Teste A');
  assert.equal(m.valor.principal[19].figura, null, 'a foto não vai para o modelo');
  const copia = copiaDoModelo('prancha', m);
  assert.equal(copia.principal.length, 24);
  assert.notEqual(copia.principal[0].id, m.valor.principal[0].id);
  assert.equal(copia.principal[0].texto, 'Eu');
});

test('"PECS" não aparece em nenhum arquivo de ilha/', () => {
  const pasta = new URL('../ilha/', import.meta.url);
  const andar = d => readdirSync(d).flatMap(n => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? andar(p) : [p];
  });
  for (const arq of andar(pasta.pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
    if (!/\.(js|json|html|css|md|txt|webmanifest)$/.test(arq)) continue;
    assert.ok(!/PECS/.test(readFileSync(arq, 'utf8')), arq);
  }
});
