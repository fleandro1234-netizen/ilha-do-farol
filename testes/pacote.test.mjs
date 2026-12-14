// Tarefa 22: pacote do perfil (.ilha), família, cópia de segurança e "Esqueci o PIN". Testes com 1.000 voltas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { adaptadorMemoria, criarLoja, COLECOES } from '../ilha/js/nucleo/loja.js';
import { criarPerfil, editarRascunho, publicar, lerPerfil, listarVersoes } from '../ilha/js/nucleo/perfis.js';
import { guardarMidia } from '../ilha/js/nucleo/midia.js';
import { mudarEstado, lerEstado } from '../ilha/js/nucleo/estado.js';
import { criarPin, conferirPin } from '../ilha/js/nucleo/pin.js';
import { cifrar } from '../ilha/js/nucleo/cifra.js';
import { guardarModelo, listarModelos, MAXIMO_POR_TIPO } from '../ilha/js/nucleo/modelos.js';
import { sanear } from '../ilha/js/nucleo/sanear.js';
import {
  FORMATO_PACOTE, empacotar, exportarPerfil, exportarTudo, importarPacote, restaurarTudo, conferirArquivoParaPin,
} from '../ilha/js/nucleo/pacote.js';

const O = { iter: 1000, minimo: 1000 };
const SENHA = 'gato-cachorro-cavalo-ovelha';
const novaLoja = () => criarLoja(adaptadorMemoria());
// imagem de teste gerada pelo código: assinatura PNG e um "quadrado" de uma cor
const png = cor => new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, cor, cor, cor, cor]);
const bytesDe = async f => new Uint8Array(await f.arrayBuffer());
const blobDe = async b => (b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : new Uint8Array(b));

async function tudo(loja) {
  const saida = {};
  for (const c of COLECOES) saida[c] = await loja.listar(c);
  return saida;
}
const vazia = async loja => Object.values(await tudo(loja)).every(l => l.length === 0);

// Aparelho da profissional: Teste A com 2 imagens nos cartões do Comunicar; Teste B com uma imagem própria.
async function aparelhoDaProfissional() {
  const loja = novaLoja();
  const idA = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const idB = await criarPerfil(loja, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  const m1 = await guardarMidia(loja, { dono: idA, tipo: 'png', blob: new Blob([png(1)], { type: 'image/png' }) });
  const m2 = await guardarMidia(loja, { dono: idA, tipo: 'png', blob: new Blob([png(2)], { type: 'image/png' }) });
  const m3 = await guardarMidia(loja, { dono: idB, tipo: 'png', blob: new Blob([png(3)], { type: 'image/png' }) });
  await editarRascunho(loja, idA, r => { r.comunicar.cartoesRapidos[0].figura = 'midia:' + m1; r.comunicar.cartoesRapidos[1].figura = 'midia:' + m2; r.cfg.tesouro.meta = 4; });
  await editarRascunho(loja, idB, r => { r.comunicar.cartoesRapidos[0].figura = 'midia:' + m3; });
  await loja.descarregar();
  await publicar(loja, idA);
  await publicar(loja, idB);
  return { loja, idA, idB, m1, m2, m3 };
}

test('ida e volta: Teste A com 2 imagens chega igual a um aparelho vazio; Teste B não vai junto', async () => {
  const p = await aparelhoDaProfissional();
  const arquivo = await exportarPerfil(p.loja, p.idA, SENHA, O);
  assert.equal(arquivo.name, 'Teste A.ilha');
  assert.equal(arquivo.type, 'application/octet-stream');
  const familia = novaLoja();
  const r = await importarPacote(familia, await bytesDe(arquivo), SENHA, O);
  assert.deepEqual(r, { perfilId: p.idA, versao: 1, voltou: false, atualizado: false, tipo: 'perfil' });
  const origem = (await lerPerfil(p.loja, p.idA)).publicado;
  const chegou = (await lerPerfil(familia, p.idA)).publicado;
  const fig = c => c.comunicar.cartoesRapidos.map(x => x.figura);
  const [f1, f2] = fig(chegou);
  assert.match(f1, /^midia:/);
  assert.match(f2, /^midia:/);
  // igual ao de origem, tirando os ids novos das imagens
  const semFiguras = c => ({ ...c, comunicar: { ...c.comunicar, cartoesRapidos: c.comunicar.cartoesRapidos.map(x => ({ ...x, figura: null })) } });
  assert.deepEqual(semFiguras(chegou), semFiguras(origem));
  const midias = await familia.listar('midia');
  assert.equal(midias.length, 2, 'só as 2 imagens de Teste A');
  const porId = new Map(midias);
  assert.deepEqual(await blobDe(porId.get(f1.slice(6)).blob), png(1));
  assert.deepEqual(await blobDe(porId.get(f2.slice(6)).blob), png(2));
  for (const [, m] of midias) assert.equal(m.dono, p.idA);
  assert.equal((await familia.listar('perfis')).length, 1, 'Teste B não vai junto');
});

test('mídia com o mesmo id no aparelho: a importada ganha id novo e a do aparelho fica intacta', async () => {
  const p = await aparelhoDaProfissional();
  const arquivo = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  const familia = novaLoja();
  await familia.gravar('midia', p.m1, { id: p.m1, dono: 'pOutro', tipo: 'png', blob: new Blob([png(9)]), origem: 'adulto', licenca: '', identifica: false, criadoEm: 1 });
  await importarPacote(familia, arquivo, SENHA, O);
  const chegou = (await lerPerfil(familia, p.idA)).publicado;
  const ids = chegou.comunicar.cartoesRapidos.slice(0, 2).map(x => x.figura.slice(6));
  assert.ok(!ids.includes(p.m1) && !ids.includes(p.m2), 'ids novos para as importadas');
  const antiga = await familia.ler('midia', p.m1);
  assert.equal(antiga.dono, 'pOutro');
  assert.deepEqual(await blobDe(antiga.blob), png(9));
});

test('61 MB: recusado antes de decifrar; senha errada: a loja de destino continua vazia', async () => {
  const familia = novaLoja();
  const grande = new Uint8Array(61 * 1024 * 1024); grande.set([0x49, 0x4c, 0x48, 0x41, 1]);
  let pbkdf2 = 0;
  const subtle = { ...webcrypto.subtle, importKey: (...a) => { pbkdf2++; return webcrypto.subtle.importKey(...a); } };
  await assert.rejects(importarPacote(familia, grande, SENHA, { ...O, subtle }), /^Error: arquivo-grande$/);
  assert.equal(pbkdf2, 0);
  const p = await aparelhoDaProfissional();
  const arquivo = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  await assert.rejects(importarPacote(familia, arquivo, 'gato-gato-gato-gato', O), /^Error: senha-errada$/);
  assert.ok(await vazia(familia));
});

test('pacote com campo a mais e familia.editarPerfil: importado sem os dois; permitirRetirar viaja', async () => {
  const p = await aparelhoDaProfissional();
  const perfil = structuredClone((await lerPerfil(p.loja, p.idA)).publicado);
  perfil.extra = 'x';
  perfil.familia.editarPerfil = true;
  perfil.cfg.tesouro.permitirRetirar = true;
  perfil.comunicar.cartoesRapidos[0].figura = null;
  perfil.comunicar.cartoesRapidos[1].figura = null;
  const claro = empacotar({ formato: FORMATO_PACOTE, tipo: 'perfil', perfilId: 'pTesteA', versao: 3, perfil }, []);
  const familia = novaLoja();
  const r = await importarPacote(familia, await cifrar(claro, SENHA, O), SENHA, O);
  assert.equal(r.versao, 3);
  const chegou = (await lerPerfil(familia, 'pTesteA')).publicado;
  assert.ok(!('extra' in chegou));
  assert.ok(!('editarPerfil' in chegou.familia));
  assert.equal(chegou.cfg.tesouro.permitirRetirar, true);
});

test('atualizar: saldo 3 no aparelho da família, pacote novo com meta 5: o saldo continua 3', async () => {
  const p = await aparelhoDaProfissional();
  const familia = novaLoja();
  await importarPacote(familia, await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O)), SENHA, O);
  for (let i = 0; i < 3; i++) await mudarEstado(familia, p.idA, 'tesouro', 'darFicha');
  assert.equal((await lerEstado(familia, p.idA, 'tesouro')).saldo, 3);
  await editarRascunho(p.loja, p.idA, r => { r.cfg.tesouro.meta = 5; });
  await p.loja.descarregar();
  await publicar(p.loja, p.idA);
  const r = await importarPacote(familia, await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O)), SENHA, O);
  assert.deepEqual(r, { perfilId: p.idA, versao: 2, voltou: false, atualizado: true, tipo: 'perfil' });
  assert.equal((await lerPerfil(familia, p.idA)).publicado.cfg.tesouro.meta, 5);
  assert.equal((await lerEstado(familia, p.idA, 'tesouro')).saldo, 3);
  assert.equal((await familia.listar('midia')).length, 2, 'as imagens da versão anterior saíram (sem uso)');
});

test('Esqueci o PIN: outro perfil é recusado, senha errada não muda nada, o arquivo certo troca o PIN e o saldo fica', async () => {
  const p = await aparelhoDaProfissional();
  const arquivoA = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  const arquivoB = await bytesDe(await exportarPerfil(p.loja, p.idB, SENHA, O));
  const familia = novaLoja();
  await importarPacote(familia, arquivoA, SENHA, O);
  await criarPin(familia, 'responsavel', '1357', { iter: 1000 });
  for (let i = 0; i < 3; i++) await mudarEstado(familia, p.idA, 'tesouro', 'darFicha');
  await assert.rejects(conferirArquivoParaPin(familia, arquivoB, SENHA, { ...O, papel: 'responsavel' }), /^Error: arquivo-de-outro-perfil$/);
  await assert.rejects(conferirArquivoParaPin(familia, arquivoA, 'gato-gato-gato-gato', { ...O, papel: 'responsavel' }), /^Error: senha-errada$/);
  assert.deepEqual(await conferirPin(familia, '1357'), { papel: 'responsavel' }, 'nada mudou');
  const prova = await conferirArquivoParaPin(familia, arquivoA, SENHA, { ...O, papel: 'responsavel' });
  assert.equal(prova.perfilId, p.idA);
  await prova.trocar('2468', { iter: 1000 });
  assert.deepEqual(await conferirPin(familia, '2468'), { papel: 'responsavel' });
  assert.equal((await conferirPin(familia, '1357')).erro, 'pin-errado');
  assert.equal((await lerEstado(familia, p.idA, 'tesouro')).saldo, 3);
  assert.equal((await familia.listar('perfis')).length, 1, 'conferir o arquivo não importa nada');
});

test('Esqueci o PIN da profissional: o arquivo da família (que a família tem, com a senha) não serve; a cópia de segurança serve', async () => {
  const p = await aparelhoDaProfissional();
  await criarPin(p.loja, 'profissional', '2468', { iter: 1000 });
  const daFamilia = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  await assert.rejects(conferirArquivoParaPin(p.loja, daFamilia, SENHA, { ...O, papel: 'profissional' }), /^Error: arquivo-da-familia$/);
  assert.deepEqual(await conferirPin(p.loja, '2468'), { papel: 'profissional' }, 'nada mudou');
  const [copiaA] = (await exportarTudo(p.loja, SENHA, O)).filter(f => f.name === 'Teste A.ilha');
  const prova = await conferirArquivoParaPin(p.loja, await bytesDe(copiaA), SENHA, { ...O, papel: 'profissional' });
  await prova.trocar('8642', { iter: 1000 });
  assert.deepEqual(await conferirPin(p.loja, '8642'), { papel: 'profissional' });
});

test('cópia de segurança: um arquivo por perfil; restaurar traz rascunho, publicado, versões e imagens', async () => {
  const p = await aparelhoDaProfissional();
  await editarRascunho(p.loja, p.idA, r => { r.cfg.tesouro.meta = 7; });
  await p.loja.descarregar();
  await publicar(p.loja, p.idA);
  await editarRascunho(p.loja, p.idA, r => { r.apelido = 'Teste A2'; });
  await p.loja.descarregar();
  const arquivos = await exportarTudo(p.loja, SENHA, O);
  assert.deepEqual(arquivos.map(a => a.name).sort(), ['Teste A2.ilha', 'Teste B.ilha']);
  const nova = novaLoja();
  const r = await restaurarTudo(nova, await Promise.all(arquivos.map(bytesDe)), SENHA, O);
  assert.equal(r.length, 2);
  const a = await lerPerfil(nova, p.idA);
  assert.equal(a.rascunho.apelido, 'Teste A2');
  assert.equal(a.publicado.cfg.tesouro.meta, 7);
  assert.equal(a.ultimaVersao, 2);
  assert.deepEqual((await listarVersoes(nova, p.idA)).map(v => v.n), [1, 2]);
  assert.equal((await nova.listar('midia')).length, 3);
  // um arquivo com defeito na lista: nada é gravado
  const outra = novaLoja();
  const bytes = await Promise.all(arquivos.map(bytesDe));
  bytes[1] = bytes[1].slice(0, bytes[1].length - 5);
  await assert.rejects(restaurarTudo(outra, bytes, SENHA, O), /^Error: arquivo-invalido$/);
  assert.ok(await vazia(outra));
});

test('perfil nunca publicado não vai à família; nome do arquivo sem barra nem caractere de direção', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste/C‮', personagem: 'lume', partida: 'rotinaFichas' });
  await assert.rejects(exportarPerfil(loja, id, SENHA, O), /^Error: perfil-nao-publicado$/);
  await publicar(loja, id);
  const a = await exportarPerfil(loja, id, SENHA, O);
  assert.match(a.name, /^[^/\\:*?"<>|‪-‮⁦-⁩]+\.ilha$/);
});

test('pacote de formato novo, JSON quebrado, imagem que não bate com o tipo ou id reservado: recusados', async () => {
  const p = await aparelhoDaProfissional();
  const perfil = (await lerPerfil(p.loja, p.idA)).publicado;
  const familia = novaLoja();
  const tentar = async claro => importarPacote(familia, await cifrar(claro, SENHA, O), SENHA, O);
  await assert.rejects(tentar(empacotar({ formato: FORMATO_PACOTE + 1, tipo: 'perfil', perfilId: 'pX', versao: 1, perfil }, [])), /^Error: formato-novo$/);
  const quebrado = new Uint8Array([0, 0, 0, 3, 0x7b, 0x7b, 0x7b]);
  await assert.rejects(tentar(quebrado), /^Error: arquivo-invalido$/);
  const falsa = { id: 'm1', tipo: 'png', tamanho: 4, origem: '', licenca: '', identifica: false, bytes: new Uint8Array([1, 2, 3, 4]) };
  await assert.rejects(tentar(empacotar({ formato: 1, tipo: 'perfil', perfilId: 'pX', versao: 1, perfil }, [falsa])), /^Error: arquivo-invalido$/);
  await assert.rejects(tentar(empacotar({ formato: 1, tipo: 'perfil', perfilId: '__proto__', versao: 1, perfil }, [])), /^Error: arquivo-invalido$/);
  assert.ok(await vazia(familia));
});

// Revisão da Etapa 3: o "Esqueci o PIN" da profissional só aceita cópia feita neste aparelho (ou restaurada nele).
test('Esqueci o PIN da profissional: "cópia" forjada com o perfilId do arquivo da família é recusada; a cópia restaurada noutro aparelho vale lá', async () => {
  const p = await aparelhoDaProfissional();
  await criarPin(p.loja, 'profissional', '2468', { iter: 1000 });
  const SENHA_F = 'pato-pato-pato-pato';
  const forjada = await cifrar(empacotar({ formato: 1, tipo: 'copia', perfilId: p.idA }, []), SENHA_F, O);
  await assert.rejects(conferirArquivoParaPin(p.loja, forjada, SENHA_F, { ...O, papel: 'profissional' }), /^Error: copia-de-outro-aparelho$/);
  const arquivos = await Promise.all((await exportarTudo(p.loja, SENHA, O)).map(bytesDe));
  const comSelo = await cifrar(empacotar({ formato: 1, tipo: 'copia', perfilId: p.idA, selo: 'a'.repeat(32) }, []), SENHA_F, O);
  await assert.rejects(conferirArquivoParaPin(p.loja, comSelo, SENHA_F, { ...O, papel: 'profissional' }), /^Error: copia-de-outro-aparelho$/);
  assert.deepEqual(await conferirPin(p.loja, '2468'), { papel: 'profissional' }, 'nada mudou');
  // aparelho novo da profissional: restaurar a cópia leva junto o selo dela
  const nova = novaLoja();
  await criarPin(nova, 'profissional', '1111', { iter: 1000 });
  await exportarTudo(nova, SENHA, O); // o aparelho novo já tem o selo dele
  await restaurarTudo(nova, arquivos, SENHA, O);
  const prova = await conferirArquivoParaPin(nova, arquivos[0], SENHA, { ...O, papel: 'profissional' });
  await prova.trocar('3333', { iter: 1000 });
  assert.deepEqual(await conferirPin(nova, '3333'), { papel: 'profissional' });
});

test('família: arquivo mais antigo que o perfil do aparelho só entra com confirmação; a cópia de segurança não entra como arquivo de perfil', async () => {
  const p = await aparelhoDaProfissional();
  const v1 = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  await editarRascunho(p.loja, p.idA, r => { r.cfg.tesouro.meta = 6; });
  await p.loja.descarregar();
  await publicar(p.loja, p.idA);
  const v2 = await bytesDe(await exportarPerfil(p.loja, p.idA, SENHA, O));
  const familia = novaLoja();
  await importarPacote(familia, v2, SENHA, O);
  await assert.rejects(importarPacote(familia, v1, SENHA, O), /^Error: arquivo-antigo$/);
  let pergunta = null;
  await assert.rejects(importarPacote(familia, v1, SENHA, { ...O, confirmarAntigo: async q => { pergunta = q; return false; } }), /^Error: arquivo-antigo$/);
  assert.deepEqual(pergunta, { versaoArquivo: 1, versaoAparelho: 2 });
  assert.equal((await lerPerfil(familia, p.idA)).publicado.cfg.tesouro.meta, 6, 'nada mudou');
  assert.equal((await importarPacote(familia, v2, SENHA, O)).versao, 2, 'a mesma versão entra de novo sem pergunta');
  const r = await importarPacote(familia, v1, SENHA, { ...O, confirmarAntigo: async () => true });
  assert.deepEqual([r.versao, r.voltou], [1, true]);
  assert.equal((await lerPerfil(familia, p.idA)).publicado.cfg.tesouro.meta, 4);
  const [copia] = await exportarTudo(p.loja, SENHA, O);
  await assert.rejects(importarPacote(novaLoja(), await bytesDe(copia), SENHA, { ...O, soPerfil: true }), /^Error: arquivo-de-copia$/);
});

test('restaurar: mostra o que vai trocar antes de gravar; "não" não grava nada; dois arquivos do mesmo perfil são recusados; falha no meio diz o que entrou', async () => {
  const p = await aparelhoDaProfissional();
  const arquivos = await Promise.all((await exportarTudo(p.loja, SENHA, O)).map(bytesDe));
  const destino = novaLoja();
  let resumo = null;
  assert.deepEqual(await restaurarTudo(destino, arquivos, SENHA, { ...O, confirmar: async x => { resumo = x; return false; } }), []);
  assert.ok(await vazia(destino), '"não" não grava nada');
  assert.deepEqual(resumo.map(x => [x.apelido, x.versaoCopia, x.versaoAparelho]).sort(), [['Teste A', 1, null], ['Teste B', 1, null]]);
  await restaurarTudo(destino, arquivos, SENHA, { ...O, confirmar: async () => true });
  await editarRascunho(destino, p.idA, r => { r.cfg.tesouro.meta = 9; });
  await destino.descarregar();
  await publicar(destino, p.idA);
  await restaurarTudo(destino, arquivos, SENHA, { ...O, confirmar: async x => { resumo = x; return false; } });
  assert.deepEqual(resumo.find(x => x.perfilId === p.idA).versaoAparelho, 2, 'a pergunta mostra a versão do aparelho, mais nova que a da cópia');
  assert.equal((await lerPerfil(destino, p.idA)).publicado.cfg.tesouro.meta, 9, 'nada mudou');
  await assert.rejects(restaurarTudo(novaLoja(), [arquivos[0], arquivos[0]], SENHA, O), /^Error: copia-repetida$/);
  const quebra = novaLoja();
  const lote = quebra.lote.bind(quebra);
  let perfisGravados = 0;
  quebra.lote = async ops => { if (ops.some(o => o.colecao === 'perfis') && ++perfisGravados === 2) throw new Error('sem-espaco'); return lote(ops); };
  const erro = await restaurarTudo(quebra, arquivos, SENHA, O).then(() => null, e => e);
  assert.equal(erro && erro.message, 'restauracao-pela-metade');
  assert.equal(erro.restaurados.length, 1);
});

test('perfil acima de 60 MB: fica fora da cópia (as outras saem) e não vai à família, com o erro de quem exporta', async () => {
  const p = await aparelhoDaProfissional();
  const grande = await guardarMidia(p.loja, { dono: p.idA, tipo: 'png', blob: new Blob([png(9), new Uint8Array(61 * 1024 * 1024)], { type: 'image/png' }) });
  await editarRascunho(p.loja, p.idA, r => { r.comunicar.cartoesRapidos[2].figura = 'midia:' + grande; });
  await p.loja.descarregar();
  await publicar(p.loja, p.idA);
  const fora = [];
  const arquivos = await exportarTudo(p.loja, SENHA, { ...O, aoFicarFora: apelido => fora.push(apelido) });
  assert.deepEqual(arquivos.map(a => a.name), ['Teste B.ilha']);
  assert.deepEqual(fora, ['Teste A']);
  await assert.rejects(exportarPerfil(p.loja, p.idA, SENHA, O), /^Error: perfil-grande$/);
});

test('restaurar a mesma cópia duas vezes não duplica a mídia do aparelho', async () => {
  const p = await aparelhoDaProfissional();
  const doAparelho = await guardarMidia(p.loja, { dono: 'aparelho', tipo: 'png', blob: new Blob([png(7)], { type: 'image/png' }) });
  await editarRascunho(p.loja, p.idA, r => { r.comunicar.cartoesRapidos[2].figura = 'midia:' + doAparelho; });
  await p.loja.descarregar();
  const arquivos = await Promise.all((await exportarTudo(p.loja, SENHA, O)).map(bytesDe));
  const nova = novaLoja();
  await restaurarTudo(nova, arquivos, SENHA, O);
  const antes = (await nova.listar('midia')).length;
  await restaurarTudo(nova, arquivos, SENHA, O);
  assert.equal(antes, 4);
  assert.equal((await nova.listar('midia')).length, antes, 'a segunda restauração não deixa cópia da mídia do aparelho');
});

test('cópia de segurança leva os modelos do aparelho; restaurar junta pelo id, sem duplicar e sem trocar os de lá', async () => {
  const p = await aparelhoDaProfissional();
  await guardarModelo(p.loja, 'cartao', { texto: 'Teste água', figura: 'simbolo:agua' });
  await guardarModelo(p.loja, 'cartao', { texto: 'Teste foto', figura: 'midia:' + p.m1 });
  await guardarModelo(p.loja, 'historia', { id: 'h-x', titulo: 'Teste história', capa: null, ativa: true,
    paginas: [{ id: 'g-x', figura: null, texto: 'Eu vou ao parque.', voz: 'padrao' }] });
  const arquivos = await Promise.all((await exportarTudo(p.loja, SENHA, O)).map(bytesDe));
  const nomes = async (loja, tipo) => (await listarModelos(loja, tipo)).map(m => m.nome);

  const nova = novaLoja();
  await guardarModelo(nova, 'cartao', { texto: 'Teste do aparelho novo', figura: null });
  await restaurarTudo(nova, arquivos, SENHA, O);
  assert.deepEqual(await nomes(nova, 'cartao'), ['Teste do aparelho novo', 'Teste água', 'Teste foto']);
  assert.deepEqual(await nomes(nova, 'historia'), ['Teste história']);
  assert.equal((await listarModelos(nova, 'cartao'))[2].valor.figura, null, 'foto do perfil não vai para o modelo');
  await restaurarTudo(nova, arquivos, SENHA, O);
  assert.deepEqual(await nomes(nova, 'cartao'), ['Teste do aparelho novo', 'Teste água', 'Teste foto'], 'a segunda restauração não duplica');
  await restaurarTudo(p.loja, arquivos, SENHA, O);
  assert.deepEqual(await nomes(p.loja, 'cartao'), ['Teste água', 'Teste foto'], 'restaurar no mesmo aparelho não duplica');

  // "não" na confirmação: nenhum modelo entra
  const outra = novaLoja();
  assert.deepEqual(await restaurarTudo(outra, arquivos, SENHA, { ...O, confirmar: async () => false }), []);
  assert.deepEqual(await listarModelos(outra, 'cartao'), []);

  // modelos de um arquivo de fora: id estranho e tipo desconhecido ficam fora; nome cortado em 60; foto vira null
  const rascunho = (await lerPerfil(p.loja, p.idA)).rascunho;
  const SENHA_F = 'pato-pato-pato-pato-pato';
  const deFora = await cifrar(empacotar({ formato: 1, tipo: 'copia', perfilId: p.idA, rascunho, versoes: [], ultimaVersao: 0,
    modelos: { cartao: [{ id: 'x"><img', nome: 'Teste mau', valor: { texto: 'Teste mau' } },
      { id: 'mod-teste1', nome: 'n'.repeat(90), valor: { texto: 'Teste bom', figura: 'midia:zzz' } }],
    desconhecido: [{ id: 'mod-teste2', nome: 'Teste C', valor: {} }] } }, []), SENHA_F, O);
  const terceira = novaLoja();
  await restaurarTudo(terceira, [deFora], SENHA_F, O);
  const lista = await listarModelos(terceira, 'cartao');
  assert.deepEqual(lista.map(m => [m.id, m.nome.length, m.valor.texto, m.valor.figura]), [['mod-teste1', 60, 'Teste bom', null]]);
});

test('modelo forjado na cópia (nome que não é texto, lista de 5 mil) e gravação dos modelos que falha: os perfis entram', async () => {
  const p = await aparelhoDaProfissional();
  const rascunho = (await lerPerfil(p.loja, p.idA)).rascunho;
  const SENHA_F = 'pato-pato-pato-pato-pato';
  const muitos = Array.from({ length: 5000 }, (_, i) => ({ id: 'mod-t' + i, nome: 'Teste ' + i, valor: { texto: 'Teste ' + i } }));
  const forjada = await cifrar(empacotar({ formato: 1, tipo: 'copia', perfilId: p.idA, rascunho, versoes: [], ultimaVersao: 0,
    modelos: { cartao: [{ id: 'mod-nome', nome: { toString: 1 }, valor: { texto: 'Teste nome' } }], historia: muitos } }, []), SENHA_F, O);

  const nova = novaLoja();
  const feitos = await restaurarTudo(nova, [forjada], SENHA_F, O);
  assert.deepEqual(feitos.map(f => f.perfilId), [p.idA], 'o perfil entra');
  assert.deepEqual((await listarModelos(nova, 'cartao')).map(m => [m.id, m.nome]), [['mod-nome', 'Teste nome']], 'nome que não é texto vira o nome do conteúdo');
  assert.equal((await listarModelos(nova, 'historia')).length, MAXIMO_POR_TIPO, 'a lista gigante para no máximo');

  // a gravação dos modelos falha (cota cheia): os perfis restaurados valem, a limpeza da mídia roda e nada é lançado
  const cheia = novaLoja();
  const gravar = cheia.gravar.bind(cheia);
  cheia.gravar = async (colecao, chave, valor) => {
    if (colecao === 'aparelho' && chave === 'modelos') throw Object.assign(new Error('cota'), { name: 'QuotaExceededError' });
    return gravar(colecao, chave, valor);
  };
  await guardarMidia(cheia, { dono: 'aparelho', tipo: 'png', blob: new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0]) });
  await guardarModelo(p.loja, 'cartao', { texto: 'Teste água', figura: null });
  const arquivos = await Promise.all((await exportarTudo(p.loja, SENHA, O)).map(bytesDe));
  const r = await restaurarTudo(cheia, arquivos, SENHA, O);
  assert.ok(r.length >= 1, 'restaurou');
  assert.ok((await lerPerfil(cheia, p.idA)).rascunho, 'o perfil está no aparelho');
  assert.equal((await cheia.listar('midia')).filter(([, m]) => m.dono === 'aparelho' && m.blob.length === 9).length, 0, 'a mídia sem uso saiu');
});

test('formato 2 desde a 2.3.0; arquivo de formato 1 abre; lista saneada para no máximo sem sanear o resto', async () => {
  assert.equal(FORMATO_PACOTE, 2);
  const p = await aparelhoDaProfissional();
  const perfil = (await lerPerfil(p.loja, p.idA)).publicado || (await lerPerfil(p.loja, p.idA)).rascunho;
  const SENHA_F = 'pato-pato-pato-pato-pato';
  const velho = await cifrar(empacotar({ formato: 1, tipo: 'perfil', perfilId: 'pTesteV', versao: 1, perfil }, []), SENHA_F, O);
  const r = await importarPacote(novaLoja(), velho, SENHA_F, O);
  assert.equal(r.perfilId, 'pTesteV');
  let vistos = 0;
  const saida = sanear({ t: 'lista', max: 3, item: { t: 'fn', sanear: x => { vistos++; return x; } } }, Array.from({ length: 10000 }, (_, i) => i));
  assert.deepEqual(saida, [0, 1, 2]);
  assert.equal(vistos, 3, 'só os 3 que entram são saneados');
});

test('S5: exportar e importar leva a gravação do estado e da estratégia do Como Estou, com id novo', async () => {
  const loja = novaLoja();
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'comunicacao' });
  const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]);
  const g1 = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: new Blob([wav], { type: 'audio/wav' }) });
  const g2 = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: new Blob([wav], { type: 'audio/wav' }) });
  await editarRascunho(loja, id, r => {
    r.cfg.comoestou.estados[0].voz = 'midia:' + g1;
    r.cfg.comoestou.estados[1].voz = 'calado';
    r.cfg.comoestou.estrategias[0].voz = 'midia:' + g2;
  });
  await loja.descarregar();
  await publicar(loja, id);
  const arquivo = await exportarPerfil(loja, id, SENHA, O);
  const familia = novaLoja();
  await importarPacote(familia, await bytesDe(arquivo), SENHA, O);
  const c = (await lerPerfil(familia, id)).publicado.cfg.comoestou;
  assert.match(c.estados[0].voz, /^midia:/);
  assert.match(c.estrategias[0].voz, /^midia:/);
  assert.equal(c.estados[1].voz, 'calado');
  const midias = new Map(await familia.listar('midia'));
  assert.ok(midias.has(c.estados[0].voz.slice(6)), 'a gravação do estado chegou');
  assert.ok(midias.has(c.estrategias[0].voz.slice(6)), 'a gravação da estratégia chegou');
  assert.deepEqual(await blobDe(midias.get(c.estados[0].voz.slice(6)).blob), wav);
});
