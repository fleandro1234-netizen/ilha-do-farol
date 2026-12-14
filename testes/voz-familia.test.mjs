// Etapa 6, G1: camada da família (gravar a voz de um cartão, ajustar volume e velocidade) guardada fora do perfil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { criarPerfil, editarRascunho, publicar, lerPerfil, apagarPerfil } from '../ilha/js/nucleo/perfis.js';
import { guardarMidia, limparMidiasSemUso, apagarMidiaSeSemUso } from '../ilha/js/nucleo/midia.js';
import { exportarPerfil, importarPacote } from '../ilha/js/nucleo/pacote.js';
import {
  sanearVozDaFamilia, aplicarVozDaFamilia, lerVozDaFamilia, gravarCartaoDaFamilia, gravarAjusteDaFamilia,
  reconciliarVozDaFamilia, referenciasDaFamilia,
} from '../ilha/js/nucleo/voz-familia.js';

const O = { iter: 1000, minimo: 1000 };
const SENHA = 'gato-cachorro-cavalo-ovelha';
const novaLoja = () => criarLoja(adaptadorMemoria());
const wav = () => new Blob([new Uint8Array(44 + 32000)]);
const bytesDe = async f => new Uint8Array(await f.arrayBuffer());
const rapido = (p, id) => p.comunicar.cartoesRapidos.find(c => c.id === id);
const preciso = (p, id) => p.cfg.preciso.cartoes.find(c => c.id === id);

// a profissional liberou gravar (ajustar já vem liberado): a camada vale
async function perfilPublicado() {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'tudo' });
  await editarRascunho(loja, id, r => { r.familia.gravarVoz = true; });
  await loja.descarregar();
  await publicar(loja, id);
  return { loja, id, perfil: (await lerPerfil(loja, id)).publicado };
}

test('aplicar: a gravação da família vale no cartão de mesmo texto e o perfil original não muda', async () => {
  const { perfil } = await perfilPublicado();
  const antes = structuredClone(perfil);
  const texto = rapido(perfil, 'naoQuero').texto;
  const novo = aplicarVozDaFamilia(perfil, { cartoes: { 'rapido:naoQuero': { texto, voz: 'midia:mA' } } });
  assert.equal(rapido(novo, 'naoQuero').voz, 'midia:mA');
  assert.deepEqual(perfil, antes, 'o perfil recebido continua igual');
  const c0 = perfil.cfg.preciso.cartoes[0];
  const comPreciso = aplicarVozDaFamilia(perfil, { cartoes: { ['preciso:' + c0.id]: { texto: c0.texto, voz: 'midia:mB' } } });
  assert.equal(preciso(comPreciso, c0.id).voz, 'midia:mB', 'vale também no Eu Preciso');
  assert.equal(rapido(comPreciso, 'naoQuero').voz, 'padrao', 'a origem separa os cartões');
});

test('aplicar: texto mudado não acha a gravação; a voz da profissional (gravada ou "Sem voz") manda', async () => {
  const { perfil } = await perfilPublicado();
  const camada = { cartoes: { 'rapido:naoQuero': { texto: 'Não', voz: 'midia:mA' } } };
  assert.equal(rapido(aplicarVozDaFamilia(perfil, camada), 'naoQuero').voz, 'padrao', 'texto do cartão mudou');
  const texto = rapido(perfil, 'naoQuero').texto;
  const ok = { cartoes: { 'rapido:naoQuero': { texto, voz: 'midia:mA' } } };
  const calado = structuredClone(perfil); rapido(calado, 'naoQuero').voz = 'calado';
  assert.equal(rapido(aplicarVozDaFamilia(calado, ok), 'naoQuero').voz, 'calado');
  const daProfissional = structuredClone(perfil); rapido(daProfissional, 'naoQuero').voz = 'midia:mP';
  assert.equal(rapido(aplicarVozDaFamilia(daProfissional, ok), 'naoQuero').voz, 'midia:mP');
});

test('a camada só vale com a permissão da profissional: desligar "gravar" ou "ajustar" devolve a voz dela', async () => {
  const { perfil } = await perfilPublicado();
  const texto = rapido(perfil, 'naoQuero').texto;
  const camada = { cartoes: { 'rapido:naoQuero': { texto, voz: 'midia:mA' } }, ajuste: { volume: 0.4 } };
  const com = (gravarVoz, ajustarVoz) => ({ ...structuredClone(perfil), familia: { ...perfil.familia, gravarVoz, ajustarVoz } });
  const semGravar = aplicarVozDaFamilia(com(false, true), camada);
  assert.equal(rapido(semGravar, 'naoQuero').voz, 'padrao', 'gravar desligado: a gravação da família não toca');
  assert.equal(semGravar.voz.volume, 0.4, 'o ajuste, liberado, continua');
  const semAjustar = aplicarVozDaFamilia(com(true, false), camada);
  assert.equal(rapido(semAjustar, 'naoQuero').voz, 'midia:mA');
  assert.equal(semAjustar.voz.volume, perfil.voz.volume, 'ajustar desligado: vale o volume da profissional');
  const religado = aplicarVozDaFamilia(com(true, true), camada);
  assert.deepEqual([rapido(religado, 'naoQuero').voz, religado.voz.volume], ['midia:mA', 0.4], 'religar devolve o que a família tinha');
});

test('ajuste: volume de 0,2 a 1 e velocidade de 0,7 a 1,3; a fonte da voz não muda', async () => {
  const { perfil } = await perfilPublicado();
  const fora = aplicarVozDaFamilia(perfil, { ajuste: { volume: 0.05, velocidade: 2 } });
  assert.deepEqual([fora.voz.volume, fora.voz.velocidade, fora.voz.fonte], [0.2, 1.3, perfil.voz.fonte]);
  const dentro = aplicarVozDaFamilia(perfil, { ajuste: { volume: 0.5, velocidade: 0.8 } });
  assert.deepEqual([dentro.voz.volume, dentro.voz.velocidade], [0.5, 0.8]);
  const sem = aplicarVozDaFamilia(perfil, { ajuste: {} });
  assert.deepEqual(sem.voz, perfil.voz, 'sem ajuste, fica o da profissional');
});

test('sanear: camada forjada vira vazia e não muda o perfil', async () => {
  const { perfil } = await perfilPublicado();
  const forjada = JSON.parse('{"cartoes":{"__proto__":{"texto":"x","voz":"midia:m1"},"rapido:naoQuero":{"texto":"Não quero","voz":"http://x"},"outra:naoQuero":{"texto":"a","voz":"midia:m2"}},"ajuste":{"volume":"alto","velocidade":null}}');
  assert.deepEqual(sanearVozDaFamilia(forjada), { cartoes: {}, ajuste: {} });
  assert.deepEqual(sanearVozDaFamilia(null), { cartoes: {}, ajuste: {} });
  assert.deepEqual(aplicarVozDaFamilia(perfil, forjada), perfil);
  const muitas = { cartoes: Object.fromEntries(Array.from({ length: 80 }, (_, i) => ['rapido:c' + i, { texto: 't', voz: 'midia:m' + i }])) };
  assert.equal(Object.keys(sanearVozDaFamilia(muitas).cartoes).length, 60, 'no máximo 60 cartões');
});

test('gravar e ler a camada: voz "padrao" tira o cartão; ajuste vazio volta ao da profissional', async () => {
  const { loja, id, perfil } = await perfilPublicado();
  const texto = rapido(perfil, 'naoQuero').texto;
  await gravarCartaoDaFamilia(loja, id, { origem: 'rapido', cartaoId: 'naoQuero', texto, voz: 'midia:mA' });
  await gravarAjusteDaFamilia(loja, id, { volume: 0.5 });
  assert.deepEqual(await lerVozDaFamilia(loja, id), { cartoes: { 'rapido:naoQuero': { texto, voz: 'midia:mA' } }, ajuste: { volume: 0.5 } });
  await gravarCartaoDaFamilia(loja, id, { origem: 'rapido', cartaoId: 'naoQuero', texto, voz: 'padrao' });
  await gravarAjusteDaFamilia(loja, id, {});
  assert.deepEqual(await lerVozDaFamilia(loja, id), { cartoes: {}, ajuste: {} });
  await assert.rejects(gravarCartaoDaFamilia(loja, id, { origem: 'outra', cartaoId: 'naoQuero', texto, voz: 'midia:mA' }), /origem-invalida/);
});

test('a gravação da família não sai na limpeza de mídia; apagar o perfil leva a camada junto', async () => {
  const { loja, id, perfil } = await perfilPublicado();
  const m = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: wav() });
  await gravarCartaoDaFamilia(loja, id, { origem: 'rapido', cartaoId: 'naoQuero', texto: rapido(perfil, 'naoQuero').texto, voz: 'midia:' + m });
  assert.deepEqual([...await referenciasDaFamilia(loja)], [m]);
  assert.equal(await limparMidiasSemUso(loja), 0);
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'em-uso');
  assert.ok(await loja.ler('midia', m));
  await apagarPerfil(loja, id);
  assert.equal(await loja.ler('estado', id + ':_voz'), undefined);
});

test('arquivo novo da profissional: a gravação da família fica com o mesmo cartão e sai com o texto mudado', async () => {
  const prof = novaLoja();
  const id = await criarPerfil(prof, { apelido: 'Teste A', personagem: 'lume', partida: 'tudo' });
  await prof.descarregar();
  await publicar(prof, id);
  const familia = novaLoja();
  await importarPacote(familia, await bytesDe(await exportarPerfil(prof, id, SENHA, O)), SENHA, O);
  const texto = rapido((await lerPerfil(familia, id)).publicado, 'naoQuero').texto;
  const m = await guardarMidia(familia, { dono: id, tipo: 'wav', blob: wav() });
  await gravarCartaoDaFamilia(familia, id, { origem: 'rapido', cartaoId: 'naoQuero', texto, voz: 'midia:' + m });
  await gravarAjusteDaFamilia(familia, id, { velocidade: 0.8 });

  // v2: outra coisa mudou; o cartão é o mesmo
  await editarRascunho(prof, id, r => { r.cfg.tesouro.meta = 7; });
  await prof.descarregar();
  await publicar(prof, id);
  await importarPacote(familia, await bytesDe(await exportarPerfil(prof, id, SENHA, O)), SENHA, O);
  assert.ok(await familia.ler('midia', m), 'v2: a gravação da família continua no aparelho');
  assert.equal((await lerVozDaFamilia(familia, id)).cartoes['rapido:naoQuero'].voz, 'midia:' + m, 'v2: e no cartão');

  // v3: a profissional mudou o texto do cartão: a gravação dizia o texto antigo e sai
  await editarRascunho(prof, id, r => { rapido(r, 'naoQuero').texto = 'Não'; });
  await prof.descarregar();
  await publicar(prof, id);
  await importarPacote(familia, await bytesDe(await exportarPerfil(prof, id, SENHA, O)), SENHA, O);
  assert.deepEqual(await lerVozDaFamilia(familia, id), { cartoes: {}, ajuste: { velocidade: 0.8 } }, 'v3: a entrada sai; o ajuste da família fica');
  assert.equal(await familia.ler('midia', m), undefined, 'v3: e a gravação sai do aparelho');
});

test('reconciliar: tira o cartão que sumiu, o de texto mudado e o que a profissional gravou ou calou', async () => {
  const { loja, id, perfil } = await perfilPublicado();
  const t = cid => rapido(perfil, cid).texto;
  for (const [cid, texto] of [['naoQuero', t('naoQuero')], ['pausa', 'Outro texto'], ['ajuda', t('ajuda')], ['agua', t('agua')], ['sumiu', 'x']]) {
    await gravarCartaoDaFamilia(loja, id, { origem: 'rapido', cartaoId: cid, texto, voz: 'midia:m' + cid });
  }
  await editarRascunho(loja, id, r => { rapido(r, 'ajuda').voz = 'calado'; rapido(r, 'agua').voz = 'midia:mP'; });
  await loja.descarregar();
  await publicar(loja, id);
  assert.equal(await reconciliarVozDaFamilia(loja, id), 4);
  assert.deepEqual(Object.keys((await lerVozDaFamilia(loja, id)).cartoes), ['rapido:naoQuero']);
  assert.equal(await reconciliarVozDaFamilia(loja, id), 0);
});
