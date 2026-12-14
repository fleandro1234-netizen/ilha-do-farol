// Tarefa 3: esquema, perfis, rascunho, publicação, versões, duplicar e apagar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import {
  LIMITES, PERSONAGENS, PONTOS_DE_PARTIDA, TIPOS_DE_CARTAO, cartao, perfilPadrao, sanearPerfil,
} from '../ilha/js/nucleo/esquema.js';
import {
  criarPerfil, lerPerfil, listarPerfis, duplicarPerfil, editarRascunho, validarParaPublicar, publicar,
  listarVersoes, restaurarVersao, partesMudadas, apagarPerfil,
} from '../ilha/js/nucleo/perfis.js';
import { registrarFerramenta, IDS } from '../ilha/js/ferramentas/indice.js';
import { FERRAMENTA as FALSA } from './ajuda/ferramenta-falsa.mjs';

registrarFerramenta(FALSA);
const novaLoja = () => criarLoja(adaptadorMemoria());

test('constantes do esquema', () => {
  assert.deepEqual(LIMITES, { apelido: 24, titulo: 60, cartao: 40, pagina: 200, notaAdulto: 500, versoes: 30 });
  assert.deepEqual(PERSONAGENS, ['lume', 'tuca', 'gigi', 'caco', 'fifi', 'bolota']);
  assert.deepEqual(TIPOS_DE_CARTAO, ['recusa', 'pausa', 'ajuda', 'necessidade', 'outro']);
  assert.deepEqual(IDS, ['tesouro', 'rotina', 'preciso', 'voz', 'comoestou', 'tempo', 'historias', 'passos', 'escolhas']);
  assert.deepEqual(PONTOS_DE_PARTIDA.comunicacao, ['preciso', 'voz', 'comoestou']);
  assert.deepEqual(PONTOS_DE_PARTIDA.rotinaFichas, ['tesouro', 'rotina', 'tempo', 'preciso']);
  assert.deepEqual(PONTOS_DE_PARTIDA.tudo, IDS);
  assert.deepEqual(PONTOS_DE_PARTIDA.vazio, []);
});

test('cartao saneia: texto cortado em 40, tipo desconhecido vira outro, figura sem prefixo sai', () => {
  const c = cartao({ id: 'x1', texto: 'a'.repeat(50), tipo: 'qualquer', figura: 'foto.png', extra: 1 });
  assert.equal(c.texto.length, 40);
  assert.equal(c.tipo, 'outro');
  assert.equal(c.figura, null);
  assert.equal('extra' in c, false);
  assert.equal(cartao({ id: 'x2', texto: 'Água', tipo: 'necessidade', figura: 'simbolo:agua' }).figura, 'simbolo:agua');
});

test('perfilPadrao tem a forma do plano', () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume' });
  assert.equal(p.apelido, 'Teste A');
  assert.deepEqual(p.ferramentas.ligadas, []);
  assert.equal(p.ferramentas.abrirEm, null);
  assert.deepEqual(p.comunicar.cartoesRapidos.map(c => c.id), ['naoQuero', 'pausa', 'ajuda', 'agua', 'banheiro', 'dor']);
  assert.deepEqual({ ...p.comunicar, cartoesRapidos: undefined }, { ligado: true, lado: 'direita', abre: 'rapido', cartoesRapidos: undefined });
  assert.deepEqual(p.aparencia, { texto: 'M', botoes: 'M', espaco: 'M', contraste: 'padrao', fundo: 'liso', menosMovimento: 'aparelho', somToque: false, cartaoGrandeMs: 3000,
    motor: { segurarMs: 0, ignorarRepetidoMs: 0, valerAoSoltar: false } });
  assert.deepEqual(p.voz, { fonte: 'gravada', vozAparelho: '', velocidade: 1, volume: 0.9 });
  assert.deepEqual(p.familia, { darFicha: true, retirarFicha: false, confirmarTroca: true, organizarRotina: true, timer: true, editarOpcoes: false, gravarVoz: false, ajustarVoz: true });
  assert.equal(p.janelaAdultoMin, 10);
  for (const id of IDS) assert.ok(id in p.cfg, 'cfg de ' + id);
  assert.deepEqual(p.cfg['teste-contador'], { passo: 1, figura: null, orientacao: '' });
  // ligadas sai na ordem do painel (ordem); o conjunto é o do ponto de partida
  assert.deepEqual(perfilPadrao({ apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' }).ferramentas.ligadas,
    ['tesouro', 'rotina', 'preciso', 'tempo']);
});

test('sanearPerfil: apelido cortado em 24, campo a mais sai, campo que falta vem do padrão, faixas', () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume' });
  const s = sanearPerfil({ ...p, apelido: 'x'.repeat(30), extra: 1 });
  assert.equal(s.apelido.length, 24);
  assert.equal('extra' in s, false);
  const antigo = structuredClone(p);
  delete antigo.aparencia.cartaoGrandeMs;
  delete antigo.familia;
  assert.equal(sanearPerfil(antigo).aparencia.cartaoGrandeMs, 3000);
  assert.deepEqual(sanearPerfil(antigo).familia, p.familia);
  assert.equal(sanearPerfil({ ...p, janelaAdultoMin: 99 }).janelaAdultoMin, 30);
  assert.equal(sanearPerfil({ ...p, janelaAdultoMin: 1 }).janelaAdultoMin, 5);
  assert.equal(sanearPerfil({ ...p, aparencia: { ...p.aparencia, cartaoGrandeMs: 9000 } }).aparencia.cartaoGrandeMs, 5000);
  assert.equal(sanearPerfil({ ...p, personagem: 'dragao' }).personagem, 'lume');
  const cfgRuim = sanearPerfil({ ...p, cfg: { ...p.cfg, 'teste-contador': { passo: 50, intruso: 'x' }, desconhecida: { a: 1 } } });
  assert.deepEqual(cfgRuim.cfg['teste-contador'], { passo: 5, figura: null, orientacao: '' });
  assert.equal('desconhecida' in cfgRuim.cfg, false);
  // ligadas só com ferramenta conhecida; ordem com todas, sem repetir
  const lig = sanearPerfil({ ...p, ferramentas: { ordem: ['tempo', 'tempo', 'x'], ligadas: ['tempo', 'x'], abrirEm: 'rotina' } });
  assert.deepEqual(lig.ferramentas.ligadas, ['tempo']);
  assert.equal(lig.ferramentas.ordem[0], 'tempo');
  assert.equal(new Set(lig.ferramentas.ordem).size, lig.ferramentas.ordem.length);
  assert.equal(lig.ferramentas.abrirEm, null, 'abrir direto só em ferramenta ligada');
  assert.equal(sanearPerfil({ ...p, comunicar: { ...p.comunicar, cartoesRapidos: Array(12).fill(p.comunicar.cartoesRapidos[0]) } }).comunicar.cartoesRapidos.length, 8);
});

test('publicar 31 vezes: ficam 30 versões, a menor é a 2', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  for (let i = 0; i < 31; i++) await publicar(loja, id, { papel: 'profissional', resumo: 'v' + (i + 1) });
  const vs = await listarVersoes(loja, id);
  assert.equal(vs.length, 30);
  assert.equal(vs[0].n, 2);
  assert.equal(vs[29].n, 31);
  assert.equal((await lerPerfil(loja, id)).ultimaVersao, 31);
});

test('perfil novo publica de primeira (o painel rápido de fábrica cobre as três exigências)', async () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume', partida: 'tudo' });
  assert.deepEqual(validarParaPublicar(p), []);
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  assert.equal(await publicar(loja, id, { papel: 'profissional' }), 1);
});

test('editarRascunho muda o rascunho e não o publicado; restaurar a versão 1 põe a 1 no rascunho', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  await publicar(loja, id, { papel: 'profissional' });
  await editarRascunho(loja, id, r => { r.apelido = 'Teste A2'; });
  let reg = await lerPerfil(loja, id);
  assert.equal(reg.rascunho.apelido, 'Teste A2');
  assert.equal(reg.publicado.apelido, 'Teste A');
  await publicar(loja, id, { papel: 'profissional' });
  await editarRascunho(loja, id, r => { r.apelido = 'Teste A3'; });
  await restaurarVersao(loja, id, 1);
  reg = await lerPerfil(loja, id);
  assert.equal(reg.rascunho.apelido, 'Teste A');
  assert.equal(reg.publicado.apelido, 'Teste A2');
});

test('Comunicar sem as três exigências: três códigos, e publicar lança sem criar versão', async () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  p.comunicar.cartoesRapidos = [cartao({ id: 'c1', texto: 'Oi', tipo: 'outro' }), cartao({ id: 'c2', texto: 'Tchau', tipo: 'outro' })];
  assert.deepEqual(validarParaPublicar(p), ['comunicar-sem-recusa', 'comunicar-sem-pausa-ou-ajuda', 'comunicar-sem-necessidade']);
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  await editarRascunho(loja, id, r => { r.comunicar.cartoesRapidos = p.comunicar.cartoesRapidos; });
  await assert.rejects(publicar(loja, id, { papel: 'profissional' }), e => e.message === 'nao-publica' && e.problemas.length === 3);
  assert.deepEqual(await listarVersoes(loja, id), []);
  assert.equal((await lerPerfil(loja, id)).publicado, null);
});

test('Comunicar apontando para ferramenta desligada não publica; sem ferramenta não publica', () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  p.comunicar.abre = 'voz';
  assert.ok(validarParaPublicar(sanearPerfil(p)).includes('comunicar-ferramenta-desligada'));
  const q = perfilPadrao({ apelido: 'Teste B', personagem: 'lume' });
  assert.deepEqual(validarParaPublicar(q), ['sem-ferramenta']);
});

test('partesMudadas: só o cfg da ferramenta falsa mudou → [teste-contador]', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  await publicar(loja, id, { papel: 'profissional' });
  await editarRascunho(loja, id, r => { r.cfg['teste-contador'].passo = 2; });
  const [v1] = await listarVersoes(loja, id);
  const reg = await lerPerfil(loja, id);
  assert.deepEqual(partesMudadas(v1.perfil, reg.rascunho), ['teste-contador']);
  await editarRascunho(loja, id, r => { r.aparencia.texto = 'G'; r.familia.timer = false; });
  assert.deepEqual(partesMudadas(v1.perfil, (await lerPerfil(loja, id)).rascunho), ['aparencia', 'familia', 'teste-contador']);
  assert.deepEqual(partesMudadas(null, reg.rascunho).includes('ferramentas'), true, 'sem publicado, tudo mudou');
});

test('duplicar leva só a mídia de dono aparelho', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  await loja.gravar('midia', 'mA', { id: 'mA', dono: id, tipo: 'jpeg' });
  await loja.gravar('midia', 'mX', { id: 'mX', dono: 'aparelho', tipo: 'png' });
  await editarRascunho(loja, id, r => {
    r.cfg['teste-contador'].figura = 'midia:mA';
    r.comunicar.cartoesRapidos[0].figura = 'midia:mX';
  });
  const copia = await duplicarPerfil(loja, id, 'Teste B');
  assert.notEqual(copia, id);
  const r = (await lerPerfil(loja, copia)).rascunho;
  assert.equal(r.apelido, 'Teste B');
  assert.equal(r.cfg['teste-contador'].figura, null);
  assert.equal(r.comunicar.cartoesRapidos[0].figura, 'midia:mX');
  assert.equal((await lerPerfil(loja, copia)).publicado, null);
  assert.deepEqual(await listarVersoes(loja, copia), []);
});

test('S5: duplicar leva a voz "calado" do Como Estou e troca a gravação do dono por padrao', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'comunicacao' });
  await loja.gravar('midia', 'm1', { id: 'm1', dono: id, tipo: 'wav' });
  await editarRascunho(loja, id, r => {
    r.cfg.comoestou.estados[0].voz = 'midia:m1';
    r.cfg.comoestou.estados[1].voz = 'calado';
    r.cfg.comoestou.estrategias[0].voz = 'midia:m1';
  });
  const antes = (await lerPerfil(loja, id)).rascunho.cfg.comoestou;
  assert.equal(antes.estados[0].voz, 'midia:m1', 'o original guarda a gravação');
  const copia = await duplicarPerfil(loja, id, 'Teste B');
  const c = (await lerPerfil(loja, copia)).rascunho.cfg.comoestou;
  assert.equal(c.estados[0].voz, 'padrao');
  assert.equal(c.estados[1].voz, 'calado');
  assert.equal(c.estrategias[0].voz, 'padrao');
});

test('apagarPerfil(A) apaga perfil, versões, estado e mídia de A; não toca B nem a mídia do aparelho', async () => {
  const loja = novaLoja();
  const a = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const b = await criarPerfil(loja, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  await publicar(loja, a, { papel: 'profissional' });
  await publicar(loja, b, { papel: 'profissional' });
  await loja.gravar('estado', a + ':teste-contador', { n: 3 });
  await loja.gravar('estado', b + ':teste-contador', { n: 4 });
  await loja.gravar('midia', 'mA', { id: 'mA', dono: a });
  await loja.gravar('midia', 'mB', { id: 'mB', dono: b });
  await loja.gravar('midia', 'mX', { id: 'mX', dono: 'aparelho' });
  await apagarPerfil(loja, a);
  assert.equal(await lerPerfil(loja, a), undefined);
  assert.deepEqual(await listarVersoes(loja, a), []);
  assert.deepEqual(await loja.listar('estado', a + ':'), []);
  assert.equal(await loja.ler('midia', 'mA'), undefined);
  assert.ok(await lerPerfil(loja, b));
  assert.equal((await listarVersoes(loja, b)).length, 1);
  assert.deepEqual(await loja.ler('estado', b + ':teste-contador'), { n: 4 });
  assert.ok(await loja.ler('midia', 'mB'));
  assert.ok(await loja.ler('midia', 'mX'));
  assert.deepEqual((await listarPerfis(loja)).map(p => p.apelido), ['Teste B']);
});

test('auditoria: id que vira chave de objeto é trocado; caracteres de direção saem do texto', () => {
  const c = cartao({ id: '__proto__', texto: 'Oi\u202Eoi', tipo: 'outro' });
  assert.notEqual(c.id, '__proto__');
  assert.equal(c.texto, 'Oioi');
  assert.notEqual(cartao({ id: 'constructor', texto: 'x' }).id, 'constructor');
});

test('duas edições do rascunho ao mesmo tempo: as duas ficam (uma fila por perfil)', async () => {
  const ad = adaptadorMemoria();
  const lerDeVerdade = ad.get;
  ad.get = async (...a) => { await new Promise(r => setTimeout(r, 5)); return lerDeVerdade(...a); }; // loja lenta
  const loja = criarLoja(ad);
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume' });
  await Promise.all([
    editarRascunho(loja, id, r => { r.apelido = 'Teste B'; }),
    editarRascunho(loja, id, r => { r.personagem = 'tuca'; }),
  ]);
  const { rascunho } = await lerPerfil(loja, id);
  assert.deepEqual([rascunho.apelido, rascunho.personagem], ['Teste B', 'tuca']);
});
