// Tarefa 29: Minhas Escolhas (frase, opções visíveis, faixa só na memória, quadro sem opção, modelo, ligação única).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FERRAMENTA as escolhas, fraseDaEscolha, FRASE_NAO_QUERO, opcoesVisiveis, alternarOpcao, esquecerDesligadas, ESQ_MODELO_QUADRO }
  from '../ilha/js/ferramentas/escolhas.js';
import { ferramenta, ligacaoPermitida } from '../ilha/js/ferramentas/indice.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { validarParaPublicar } from '../ilha/js/nucleo/perfis.js';
import { TIPOS_DE_MODELO } from '../ilha/js/nucleo/modelos.js';

const quadro = (id, opcoes, extra = {}) => ({ id, titulo: id, opcoes: opcoes.map(([oid, texto, mais = {}]) => ({ id: oid, texto, figura: null, ...mais })), ...extra });
const perfilCom = (...quadros) => sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['escolhas'] }, comunicar: { ligado: false },
  cfg: { escolhas: { quadros } } });

test('registrada; nada guardado; padrão com um quadro de 4 opções, "Outro" e "Não quero" ligados', () => {
  assert.equal(ferramenta('escolhas'), escolhas);
  assert.equal(escolhas.guardaEstado, false);
  const [q] = escolhas.padrao().quadros;
  assert.deepEqual(q.opcoes.map(o => o.texto), ['Blocos', 'Bola', 'Desenhar', 'Massinha']);
  assert.deepEqual([q.outro, q.naoQuero], [true, true]);
});

test('a frase segue um molde só; "Não quero" é resposta válida', () => {
  assert.equal(fraseDaEscolha('Blocos'), 'Eu escolho blocos.');
  assert.equal(fraseDaEscolha(' Massinha '), 'Eu escolho massinha.');
  assert.equal(FRASE_NAO_QUERO, 'Eu não quero.');
});

test('opção indisponível não aparece; a faixa desliga e liga na hora, só na memória e só daquele perfil', () => {
  const cfg = escolhas.sanear({ quadros: [quadro('teste-a', [['o1', 'Bola'], ['o2', 'Blocos', { disponivel: false }], ['o3', 'Massinha']])] });
  const q = cfg.quadros[0];
  assert.deepEqual(opcoesVisiveis(q, 'pA').map(o => o.id), ['o1', 'o3']);
  alternarOpcao('pA', 'o1');
  assert.deepEqual(opcoesVisiveis(q, 'pA').map(o => o.id), ['o3']);
  assert.deepEqual(opcoesVisiveis(q, 'pB').map(o => o.id), ['o1', 'o3'], 'outro perfil não muda');
  alternarOpcao('pA', 'o1');
  assert.deepEqual(opcoesVisiveis(q, 'pA').map(o => o.id), ['o1', 'o3']);
  esquecerDesligadas('pA');
});

test('quadro sem opção não publica; com 1 opção, só com "Outro"', () => {
  assert.deepEqual(validarParaPublicar(perfilCom(quadro('teste-a', []))), ['quadro-sem-opcao']);
  assert.deepEqual(validarParaPublicar(perfilCom(quadro('teste-a', [['o1', 'Bola']], { outro: false }))), ['quadro-sem-opcao']);
  assert.deepEqual(validarParaPublicar(perfilCom(quadro('teste-a', [['o1', 'Bola']]))), []);
  assert.deepEqual(validarParaPublicar(perfilCom(quadro('teste-a', [['o1', 'Bola'], ['o2', 'Blocos']], { outro: false }))), []);
  assert.match(escolhas.mensagens['quadro-sem-opcao'], /sem opção/);
});

test('até 6 opções e 8 quadros; a ligação com o catálogo aceita só um id', () => {
  const muitas = Array.from({ length: 9 }, (_, i) => ['o' + i, 'Opção ' + i, { itemTesouro: i === 0 ? 'item-bola' : '<x>' }]);
  const cfg = escolhas.sanear({ quadros: Array.from({ length: 10 }, (_, i) => quadro('q' + i, muitas)) });
  assert.equal(cfg.quadros.length, 8);
  assert.equal(cfg.quadros[0].opcoes.length, 6);
  assert.deepEqual(cfg.quadros[0].opcoes.slice(0, 2).map(o => o.itemTesouro), ['item-bola', null]);
});

test('sem tela aberta, a faixa não tem controle', () => {
  assert.deepEqual(escolhas.controlesAdulto({ perfilId: 'pZ', cfgAdulto: escolhas.padrao() }), []);
});

test('modelo do tipo quadro: sem a ligação com o catálogo de outro perfil', () => {
  assert.ok('quadro' in TIPOS_DE_MODELO);
  const m = ESQ_MODELO_QUADRO.sanear(quadro('teste-a', [['o1', 'Bola', { itemTesouro: 'item-bola' }]]));
  assert.equal(m.opcoes[0].itemTesouro, null);
});

test('a única ligação é com o Meu Tesouro; o módulo não importa outra ferramenta', () => {
  assert.equal(ligacaoPermitida('escolhas', 'tesouro'), true);
  assert.equal(ligacaoPermitida('escolhas', 'tempo'), false);
  const fonte = readFileSync(new URL('../ilha/js/ferramentas/escolhas.js', import.meta.url), 'utf8');
  for (const [, i] of fonte.matchAll(/^import .* from '([^']+)';$/gm)) assert.ok(i === './base.js' || i.startsWith('../nucleo/'), i);
  assert.deepEqual([...fonte.matchAll(/mudarEm\('([a-z]+)'/g)].map(m => m[1]), ['tesouro']);
});

test('opção só com figura não diz "Eu escolho ."; a faixa dá um nome a ela; quadro sem opção disponível não publica', () => {
  assert.equal(fraseDaEscolha(''), '');
  assert.equal(fraseDaEscolha('  '), '');
  assert.equal(fraseDaEscolha('Bola'), 'Eu escolho bola.');
  const tudoIndisponivel = quadro('teste-a', [['o1', 'Bola', { disponivel: false }], ['o2', 'Blocos', { disponivel: false }]], { outro: true, naoQuero: true });
  assert.deepEqual(validarParaPublicar(perfilCom(tudoIndisponivel)), ['quadro-sem-opcao']);
  const umaSoSemOutro = quadro('teste-a', [['o1', 'Bola'], ['o2', 'Blocos', { disponivel: false }]], { outro: false });
  assert.deepEqual(validarParaPublicar(perfilCom(umaSoSemOutro)), ['quadro-sem-opcao']);
  const q = quadro('teste-b', [['o1', '', { figura: 'simbolo:bola' }], ['o2', 'Blocos']]);
  const perfil = perfilCom(q);
  esquecerDesligadas('pTesteF');
  alternarOpcao('pTesteF', '__nada__');
  const ctx = { perfilId: 'pTesteF', cfgAdulto: perfil.cfg.escolhas };
  assert.deepEqual(escolhas.controlesAdulto(ctx), [], 'sem tela aberta, nada');
  const fonte = readFileSync(new URL('../ilha/js/ferramentas/escolhas.js', import.meta.url), 'utf8');
  assert.match(fonte, /'opção ' \+ \(q\.opcoes\.indexOf\(o\) \+ 1\) \+ ' \(só figura\)'/);
  assert.match(fonte, /semCancelarTroca: true/, 'a escolha não cancela a troca que espera o adulto');
});
