// Tarefa 29: Minhas Escolhas (frase, opções visíveis, faixa só na memória, quadro sem opção, modelo, ligação única).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FERRAMENTA as escolhas, fraseDaEscolha, FRASE_NAO_QUERO, FRASE_OUTRO, opcoesVisiveis, alternarOpcao, esquecerDesligadas, ESQ_MODELO_QUADRO,
  registrarEscolha, escolhaAtual, confirmarEscolha, esquecerEscolha, rotuloDeConfirmacao, darFichaDaConfirmacao } from '../ilha/js/ferramentas/escolhas.js';
import { FERRAMENTA as tesouro } from '../ilha/js/ferramentas/tesouro.js';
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
  // as duas chamadas (o Escolhi e a ficha da confirmação do adulto) vão só para o Meu Tesouro
  assert.deepEqual([...new Set([...fonte.matchAll(/mudarEm\('([a-z]+)'/g)].map(m => m[1]))], ['tesouro']);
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

/* ---------- Etapa 6, E1: o adulto confirma a escolha (acolhe e dá uma ficha) ---------- */
const quadroK1 = () => escolhas.sanear({ quadros: [quadro('k1', [['o-bola', 'Bola'], ['o-blocos', 'Blocos']])] }).quadros[0];
const BOLA = { quadroId: 'k1', id: 'o-bola', texto: 'Bola', tipo: 'opcao' };
const rotulos = (perfilId, quadros = [quadroK1()]) => escolhas.controlesAdulto({ perfilId, cfgAdulto: { quadros } }).map(c => c.rotulo);

test('E1: com escolha registrada, a faixa tem "Confirmar: Bola" primeiro, com o acesso de editar opções', () => {
  registrarEscolha('pA', BOLA);
  assert.deepEqual(rotulos('pA'), ['Confirmar: Bola', 'Desligar: Bola', 'Desligar: Blocos']);
  const c = escolhas.controlesAdulto({ perfilId: 'pA', cfgAdulto: { quadros: [quadroK1()] } })[0];
  assert.deepEqual([c.id, c.acesso], ['confirmar-escolha', 'editarOpcoes']);
  esquecerEscolha('pA');
});

test('E1: recusa e "Outro" dizem "Entendi"; sem escolha não há botão; opção desligada não tem botão', () => {
  assert.equal(rotuloDeConfirmacao({ tipo: 'naoQuero', texto: 'Não quero' }), 'Entendi: Não quero');
  assert.equal(rotuloDeConfirmacao({ tipo: 'outro', texto: 'Outra coisa' }), 'Entendi: Outro');
  assert.equal(rotuloDeConfirmacao({ tipo: 'opcao', texto: 'Bola' }), 'Confirmar: Bola');
  registrarEscolha('pA', { quadroId: 'k1', id: 'naoQuero', texto: 'Não quero', tipo: 'naoQuero' });
  assert.deepEqual(rotulos('pA'), ['Entendi: Não quero', 'Desligar: Bola', 'Desligar: Blocos']);
  registrarEscolha('pA', { quadroId: 'k1', id: 'outro', texto: 'Outra coisa', tipo: 'outro' });
  assert.deepEqual(rotulos('pA'), ['Entendi: Outro', 'Desligar: Bola', 'Desligar: Blocos']);
  esquecerEscolha('pA');
  assert.equal(escolhas.controlesAdulto({ perfilId: 'pA', cfgAdulto: { quadros: [quadroK1()] } }).length, 0, 'sem escolha e sem tela: nada');
  registrarEscolha('pA', BOLA);
  alternarOpcao('pA', 'o-bola');
  assert.deepEqual(rotulos('pA'), ['Ligar: Bola', 'Desligar: Blocos'], 'a opção que saiu da tela não tem confirmar');
  esquecerDesligadas('pA'); esquecerEscolha('pA');
});

test('E1: confirmar marca só aquele perfil; escolher de novo limpa a marca; esquecer zera', () => {
  registrarEscolha('pA', BOLA);
  assert.deepEqual(escolhaAtual('pA'), { ...BOLA, confirmada: false, fichaDada: false });
  const c = confirmarEscolha('pA');
  assert.equal(c.confirmada, true);
  assert.equal(escolhaAtual('pA').confirmada, true);
  assert.equal(escolhaAtual('pB'), null, 'outro perfil não muda');
  assert.equal(confirmarEscolha('pB'), null);
  registrarEscolha('pA', { quadroId: 'k1', id: 'o-blocos', texto: 'Blocos', tipo: 'opcao' });
  assert.equal(escolhaAtual('pA').confirmada, false, 'escolha nova libera nova confirmação');
  assert.equal(escolhaAtual('pA').fichaDada, false);
  esquecerEscolha('pA');
  assert.equal(escolhaAtual('pA'), null);
});

// Meu Tesouro de mentira, com as regras de verdade (as ações do próprio Tesouro)
function ctxComTesouro({ ligado = true, saldo = 0, pode = true } = {}) {
  const cfgT = tesouro.sanear({ fichasPorResposta: 1, meta: 5 });
  const f = { estado: { ...tesouro.estadoInicial(cfgT), saldo }, chamadas: [] };
  return {
    f, perfilId: 'pA', faixaId: 'faixa-1', cfgAdulto: { quadros: [quadroK1()] },
    pode: acao => (acao === 'darFicha' ? pode : true),
    consultarEm: (outra, nome) => (ligado ? tesouro.consultas[nome](f.estado, cfgT, {}) : null),
    mudarEm: async (para, acao, args) => { f.chamadas.push([para, acao, args]); f.estado = tesouro.acoes[acao](structuredClone(f.estado), cfgT, args); },
    atualizarFaixa() {},
  };
}
const confirmarPelaFaixa = async ctx => { await escolhas.controlesAdulto(ctx).find(c => c.id === 'confirmar-escolha').fazer(); };

test('E1: confirmar uma opção soma UMA ficha (0 para 1) e confirmar de novo a mesma escolha continua 1', async () => {
  const ctx = ctxComTesouro();
  registrarEscolha('pA', BOLA);
  assert.equal(ctx.f.estado.saldo, 0);
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 1);
  assert.deepEqual(ctx.f.chamadas, [['tesouro', 'darFicha', { faixaId: 'faixa-1' }]], 'pelo mesmo caminho do + Ficha, com a faixa de quem deu');
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 1, 'a mesma escolha não soma outra');
  registrarEscolha('pA', { quadroId: 'k1', id: 'o-blocos', texto: 'Blocos', tipo: 'opcao' });
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 2, 'escolha nova da criança libera nova ficha');
  esquecerEscolha('pA');
});

test('E1: o botão "Confirmar: Bola" não confirma outra escolha que a criança fez depois de ele aparecer', async () => {
  const ctx = ctxComTesouro();
  registrarEscolha('pA', BOLA);
  const confirmarBola = escolhas.controlesAdulto(ctx).find(c => c.id === 'confirmar-escolha');
  assert.equal(confirmarBola.rotulo, 'Confirmar: Bola');
  registrarEscolha('pA', { quadroId: 'k1', id: 'o-blocos', texto: 'Blocos', tipo: 'opcao' });
  await confirmarBola.fazer(); // o adulto segurava o botão velho quando a criança trocou
  assert.equal(ctx.f.estado.saldo, 0, 'sem ficha por uma escolha que o adulto não leu');
  assert.equal(escolhaAtual('pA').confirmada, false, 'Blocos segue esperando a confirmação');
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 1, 'o botão novo, "Confirmar: Blocos", vale');
  esquecerEscolha('pA');
});

test('E1: tocar de novo na mesma opção, com o quadro aberto, é a mesma escolha: não libera outra ficha', async () => {
  const ctx = ctxComTesouro();
  registrarEscolha('pA', BOLA);
  await confirmarPelaFaixa(ctx);
  registrarEscolha('pA', BOLA);
  assert.equal(escolhaAtual('pA').confirmada, true, 'continua confirmada');
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 1);
  esquecerEscolha('pA');
  registrarEscolha('pA', BOLA); // saiu do quadro e voltou: escolha nova
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 2);
  esquecerEscolha('pA');
});

test('E1: se guardar a ficha falhar, a criança é acolhida e a ficha fica para a próxima confirmação', async () => {
  const ctx = ctxComTesouro();
  const mudarEm = ctx.mudarEm;
  let falhas = 1;
  ctx.mudarEm = async (...a) => { if (falhas-- > 0) throw new Error('loja-ocupada'); return mudarEm(...a); };
  let faixaRefeita = 0;
  ctx.atualizarFaixa = () => { faixaRefeita++; };
  registrarEscolha('pA', BOLA);
  await assert.rejects(confirmarPelaFaixa(ctx), /loja-ocupada/);
  assert.equal(escolhaAtual('pA').confirmada, true, 'a escolha fica confirmada');
  assert.equal(faixaRefeita, 1, 'o acolhimento roda antes de o erro subir (a faixa é refeita, como no caminho sem erro)');
  assert.equal(escolhaAtual('pA').fichaDada, false, 'a ficha não conta como dada');
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 1);
  esquecerEscolha('pA');
});

test('E1: "Não quero" e "Outro" confirmados também somam; a recusa não vale menos', async () => {
  for (const [id, texto, tipo] of [['naoQuero', 'Não quero', 'naoQuero'], ['outro', 'Outra coisa', 'outro']]) {
    const ctx = ctxComTesouro({ saldo: 2 });
    registrarEscolha('pA', { quadroId: 'k1', id, texto, tipo });
    await confirmarPelaFaixa(ctx);
    assert.equal(ctx.f.estado.saldo, 3, tipo);
    esquecerEscolha('pA');
  }
});

test('E1: Meu Tesouro desligado no perfil não soma nada, mas o acolhimento (marca) acontece', async () => {
  const ctx = ctxComTesouro({ ligado: false });
  registrarEscolha('pA', BOLA);
  await confirmarPelaFaixa(ctx);
  assert.equal(ctx.f.estado.saldo, 0);
  assert.deepEqual(ctx.f.chamadas, []);
  assert.equal(escolhaAtual('pA').confirmada, true);
  esquecerEscolha('pA');
});

test('E1: o teto de fichas do Tesouro (99) é respeitado; sem permissão de dar ficha, não soma', async () => {
  const cheio = ctxComTesouro({ saldo: 99 });
  registrarEscolha('pA', BOLA);
  await confirmarPelaFaixa(cheio);
  assert.equal(cheio.f.estado.saldo, 99);
  assert.equal(escolhaAtual('pA').confirmada, true);
  esquecerEscolha('pA');
  const sem = ctxComTesouro({ pode: false });
  registrarEscolha('pA', BOLA);
  await confirmarPelaFaixa(sem);
  assert.equal(sem.f.estado.saldo, 0);
  esquecerEscolha('pA');
});

test('E1: nada da escolha vai para a loja (só em memória) e a fala é a que a criança já ouviu', () => {
  assert.equal(escolhas.guardaEstado, false);
  assert.equal(fraseDaEscolha('Bola'), 'Eu escolho bola.');
  assert.equal(FRASE_OUTRO, 'Eu quero outra coisa.');
  assert.equal(typeof darFichaDaConfirmacao, 'function');
});
