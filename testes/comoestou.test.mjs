// Tarefa 24: Como Estou (frase de molde único, estratégias, co-regulação só do adulto, marcas só na memória).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FERRAMENTA as comoestou, fraseDoEstado, estrategiasPara, marcar, esquecerMarcas, linhasDasMarcas, ESQ_MODELO_ESTRATEGIA }
  from '../ilha/js/ferramentas/comoestou.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { validarParaPublicar } from '../ilha/js/nucleo/perfis.js';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { guardarModelo, listarModelos, copiaDoModelo, TIPOS_DE_MODELO } from '../ilha/js/nucleo/modelos.js';

test('padrão: os 8 estados do desenho, na ordem, sem cor; 7 estratégias gerais', () => {
  const cfg = comoestou.padrao();
  assert.deepEqual(cfg.estados.map(e => e.palavra), ['Calmo', 'Feliz', 'Cansado', 'Triste', 'Bravo', 'Agitado', 'Assustado', 'Não sei']);
  assert.ok(cfg.estados.every(e => e.cor === 'nenhuma'));
  assert.deepEqual(cfg.estrategias.map(s => s.texto), ['Fazer uma pausa', 'Beber água', 'Caminhar', 'Menos barulho', 'Chamar um adulto', 'Apertar', 'Ir para o cantinho']);
  assert.ok(cfg.estrategias.every(s => s.estados.length === 0));
  assert.equal(cfg.coregulacao, '');
  assert.equal(ferramenta('comoestou'), comoestou, 'registrada no índice');
});

test('a frase de todos os estados segue o mesmo molde ("Eu estou X."), sem elogio nem lamento', () => {
  const cfg = comoestou.padrao();
  const frases = cfg.estados.map(fraseDoEstado);
  assert.deepEqual(frases, ['Eu estou calmo.', 'Eu estou feliz.', 'Eu estou cansado.', 'Eu estou triste.', 'Eu estou bravo.',
    'Eu estou agitado.', 'Eu estou assustado.', 'Eu não sei como estou.']);
  for (const f of frases.slice(0, 7)) assert.match(f, /^Eu estou [a-zà-ú ]+\.$/);
  for (const f of frases) assert.doesNotMatch(f, /!|que bom|parabéns|muito bem|que pena|coitad|não fique|não precisa/i);
});

test('estratégias: as gerais e as do estado escolhido, na ordem do cfg', () => {
  const cfg = comoestou.padrao();
  cfg.estrategias[1].estados = ['triste'];
  assert.ok(estrategiasPara(cfg, 'triste').some(s => s.id === 'agua'));
  assert.ok(!estrategiasPara(cfg, 'feliz').some(s => s.id === 'agua'));
  assert.equal(estrategiasPara(cfg, 'feliz').length, 6);
});

test('co-regulação "TESTE-COREG-123" é só do adulto: sai do cfg da criança', () => {
  const cfg = comoestou.padrao();
  cfg.coregulacao = 'TESTE-COREG-123';
  const crianca = comoestou.cfgParaCrianca(comoestou.sanear(cfg));
  assert.equal('coregulacao' in crianca, false);
  assert.doesNotMatch(JSON.stringify(crianca), /TESTE-COREG-123/);
});

test('o módulo não importa outra ferramenta e não abre outra ferramenta', () => {
  const fonte = readFileSync(new URL('../ilha/js/ferramentas/comoestou.js', import.meta.url), 'utf8');
  const imports = [...fonte.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]);
  assert.ok(imports.length > 0);
  for (const i of imports) assert.ok(i === './base.js' || i.startsWith('../nucleo/'), i);
  assert.doesNotMatch(fonte, /ctx\.abrir\(|mudarEm\(/);
});

test('sanear corta acima de 8 estados; com menos de 2, o perfil não publica e diz por quê', () => {
  const cfg = comoestou.padrao();
  cfg.estados = Array.from({ length: 11 }, (_, i) => ({ id: 'e' + i, palavra: 'E' + i, figura: null, cor: 'azul' }));
  assert.equal(comoestou.sanear(cfg).estados.length, 8);
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['comoestou'] }, comunicar: { ligado: false },
    cfg: { comoestou: { estados: [{ id: 'calmo', palavra: 'Calmo' }] } } });
  assert.deepEqual(validarParaPublicar(p), ['comoestou-poucos-estados']);
  assert.equal(comoestou.mensagens['comoestou-poucos-estados'], 'O Como Estou precisa de pelo menos 2 estados.');
});

test('marcas: o mesmo estado pelos dois caminhos dá as duas linhas; nenhuma chega à frase falada; sair esquece', () => {
  const cfg = comoestou.padrao();
  marcar('pA', 'crianca', 'triste');
  marcar('pA', 'adulto', 'triste');
  assert.deepEqual(linhasDasMarcas(cfg, 'pA'), ['A criança escolheu: Triste', 'Observado pelo adulto: Triste']);
  assert.deepEqual(linhasDasMarcas(cfg, 'pB'), [], 'outro perfil não vê');
  assert.equal(fraseDoEstado(cfg.estados[3]), 'Eu estou triste.');
  esquecerMarcas('pA');
  assert.deepEqual(linhasDasMarcas(cfg, 'pA'), []);
});

test('faixa do adulto: um "Observei" por estado, com acesso de uso', () => {
  const cfg = comoestou.padrao();
  let redesenhou = 0;
  const controles = comoestou.controlesAdulto({ cfgAdulto: cfg, perfilId: 'pC', atualizarFaixa: () => { redesenhou++; } });
  assert.equal(controles.length, 8);
  assert.deepEqual(controles[3], { ...controles[3], id: 'observei-triste', rotulo: 'Observei: Triste', acesso: 'usar' });
  controles[4].fazer();
  assert.equal(redesenhou, 1);
  assert.deepEqual(comoestou.infoAdulto({ cfgAdulto: cfg, perfilId: 'pC' }), ['Observado pelo adulto: Bravo']);
  esquecerMarcas('pC');
});

test('modelo do tipo estrategia: guarda sem foto e volta como estratégia geral, com id novo', async () => {
  assert.ok('estrategia' in TIPOS_DE_MODELO);
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'estrategia', { id: 's1', texto: 'Respirar', figura: 'midia:m1', estados: ['triste'] });
  const [m] = await listarModelos(loja, 'estrategia');
  assert.equal(m.nome, 'Respirar');
  assert.equal(m.valor.figura, null);
  const c = copiaDoModelo('estrategia', m);
  assert.deepEqual(c.estados, []);
  assert.notEqual(c.id, 's1');
  assert.deepEqual(ESQ_MODELO_ESTRATEGIA.sanear({ texto: 'X', estados: ['a'] }).estados, []);
});

// ---------- S5: voz própria por estado e por estratégia (Etapa 6) ----------
import { ESQ_ESTRATEGIA } from '../ilha/js/ferramentas/comoestou.js';
import { sanear as saneador } from '../ilha/js/nucleo/sanear.js';
import { sanearVozDoCartao } from '../ilha/js/nucleo/cartao.js';
import { AVISO_TEXTO_MUDOU } from '../ilha/js/nucleo/voz-chave.js';

const ESQ_ESTADO_DO_COMO = comoestou.esquema.campos.estados.item;

test('S5: sanear mantém voz válida e cai em padrao no resto (estado e estratégia)', () => {
  const e = id => saneador(ESQ_ESTADO_DO_COMO, { id: 'e1', palavra: 'Calmo', voz: id });
  assert.equal(e('midia:abc_12').voz, 'midia:abc_12');
  assert.equal(e('calado').voz, 'calado');
  assert.equal(e('padrao').voz, 'padrao');
  for (const ruim of ['xyz', 'midia:a/b', 'midia:', 7, null, undefined]) assert.equal(e(ruim).voz, 'padrao', String(ruim));
  assert.equal(saneador(ESQ_ESTADO_DO_COMO, { id: 'e1', palavra: 'Calmo' }).voz, 'padrao', 'ausente');
  const s = v => saneador(ESQ_ESTRATEGIA, { id: 's1', texto: 'Beber água', voz: v });
  assert.equal(s('midia:g9').voz, 'midia:g9');
  assert.equal(s('calado').voz, 'calado');
  assert.equal(s('midia:a/b').voz, 'padrao');
  assert.equal(saneador(ESQ_ESTRATEGIA, { id: 's1', texto: 'x' }).voz, 'padrao');
  assert.equal(sanearVozDoCartao('midia:a/b'), 'padrao');
});

test('S5: perfil e pacote antigos (sem voz) continuam válidos e ficam com padrao', () => {
  const antigo = { estados: [{ id: 'e1', palavra: 'Calmo', figura: null, cor: 'nenhuma' }, { id: 'e2', palavra: 'Feliz' }],
    estrategias: [{ id: 's1', texto: 'Beber água', figura: null, estados: [] }], coregulacao: '' };
  const novo = comoestou.sanear(antigo);
  assert.deepEqual(novo.estados.map(e => e.voz), ['padrao', 'padrao']);
  assert.deepEqual(novo.estrategias.map(s => s.voz), ['padrao']);
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['comoestou'] }, comunicar: { ligado: false },
    cfg: { comoestou: antigo } });
  assert.ok(p.cfg.comoestou.estados.every(e => e.voz === 'padrao'));
});

test('S5: o padrão tem 8 estados e 7 estratégias, todos com voz padrao', () => {
  const cfg = comoestou.padrao();
  assert.equal(cfg.estados.length, 8);
  assert.equal(cfg.estrategias.length, 7);
  assert.ok(cfg.estados.every(e => e.voz === 'padrao'));
  assert.ok(cfg.estrategias.every(s => s.voz === 'padrao'));
});

test('S5: modelo de estratégia perde a gravação (volta a padrao) e guarda calado', () => {
  const m = ESQ_MODELO_ESTRATEGIA.sanear({ id: 's1', texto: 'Beber água', voz: 'calado', estados: ['triste'] });
  assert.equal(m.voz, 'calado');
  assert.deepEqual(m.estados, []);
  assert.equal(ESQ_MODELO_ESTRATEGIA.sanear({ id: 's1', texto: 'x', voz: null }).voz, 'padrao');
});

// ---- telas e editor com um DOM de mentira (só nós de objeto) ----
function no(tag, props = {}, ...filhos) {
  const n = { tag, props: props || {}, filhos: filhos.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false) };
  n.replaceChildren = (...novos) => { n.filhos = novos.flat(Infinity); };
  return n;
}
function achar(n, dataTeste) {
  if (!n || typeof n !== 'object') return null;
  if (n.props && n.props['data-teste'] === dataTeste) return n;
  for (const f of n.filhos || []) { const r = achar(f, dataTeste); if (r) return r; }
  return null;
}
const uiFalsa = () => ({ el: no, figura: (ref, t) => no('figura', { ref, t }), botao: (t, fazer, o = {}) => no('button', { 'data-teste': o.dataTeste, onclick: fazer }, t) });

function telaCom(cfg) {
  const falas = [], grandes = [];
  const r = comoestou.tela({ ui: uiFalsa(), cfg: comoestou.sanear(cfg), perfilId: 'pS5', falar: f => falas.push(f),
    cartaoGrande: c => grandes.push(c), atualizarFaixa: () => {} });
  return { r, falas, grandes };
}

test('S5: tocar o estado fala a gravação; "calado" não fala mas marca e mostra as estratégias', () => {
  esquecerMarcas('pS5');
  const cfg = comoestou.padrao();
  cfg.estados[0].voz = 'midia:g1';
  cfg.estados[1].voz = 'calado';
  const { r, falas } = telaCom(cfg);
  achar(r.raiz, 'comoestou-estado-calmo').props.onclick();
  assert.deepEqual(falas, [{ texto: 'Eu estou calmo.', quem: 'lume', gravacao: 'midia:g1' }]);
  achar(r.raiz, 'comoestou-voltar').props.onclick();
  achar(r.raiz, 'comoestou-estado-feliz').props.onclick();
  assert.equal(falas.length, 1, 'calado: nenhuma fala nova');
  assert.ok(achar(r.raiz, 'comoestou-estrategias'), 'as estratégias aparecem');
  assert.deepEqual(linhasDasMarcas(cfg, 'pS5'), ['A criança escolheu: Feliz']);
  r.desmontar();
});

test('S5: estratégia fala a gravação; "calado" não fala mas mostra o cartão grande', () => {
  const cfg = comoestou.padrao();
  cfg.estrategias[0].voz = 'midia:h2';
  cfg.estrategias[1].voz = 'calado';
  const { r, falas, grandes } = telaCom(cfg);
  achar(r.raiz, 'comoestou-estado-calmo').props.onclick();
  falas.length = 0;
  achar(r.raiz, 'comoestou-estrategia-pausa').props.onclick();
  assert.deepEqual(falas, [{ texto: 'Fazer uma pausa', quem: 'lume', gravacao: 'midia:h2' }]);
  assert.equal(grandes.length, 1);
  achar(r.raiz, 'comoestou-estrategia-agua').props.onclick();
  assert.equal(falas.length, 1, 'calado não fala');
  assert.equal(grandes.length, 2, 'mas mostra o cartão grande');
  assert.equal(grandes[1].texto, 'Beber água');
  r.desmontar();
});

function editorCom(cfg) {
  const reg = {}, ctxMudancas = [];
  const base = comoestou.sanear(cfg);
  const atual = structuredClone(base);
  globalThis.document = { activeElement: null };
  const mk = nome => o => { reg[o.dataTeste] = o; return no(nome, { 'data-teste': o.dataTeste }); };
  const ctx = { ui: uiFalsa(), cfg: base, figurasDaIlha: [], escolherFigura: () => {}, modelos: {},
    botaoGuardarModelo: () => null, mudar: f => { f(atual); ctxMudancas.push(structuredClone(atual)); },
    campos: { campo: mk('campo'), campoFigura: mk('figura'), campoVoz: mk('voz') } };
  const raiz = comoestou.editor(ctx);
  return { raiz, reg, atual };
}

test('S5: no editor, mudar a palavra de um estado com gravação volta a padrao e avisa; mudar a cor não mexe', () => {
  const cfg = comoestou.padrao();
  cfg.estados[0].voz = 'midia:g1';
  const { reg, atual } = editorCom(cfg);
  assert.equal(reg['ce-ed-voz-0'].valor, 'midia:g1');
  reg['ce-ed-cor-0'].aoMudar('azul');
  assert.equal(atual.estados[0].voz, 'midia:g1', 'a cor não mexe na voz');
  assert.equal(reg['ce-ed-voz-0'].aviso, '');
  reg['ce-ed-palavra-0'].aoMudar('Tranquilo');
  assert.equal(atual.estados[0].voz, 'padrao');
  assert.equal(reg['ce-ed-voz-0'].aviso, AVISO_TEXTO_MUDOU);
  assert.equal(reg['ce-ed-voz-1'].aviso, '', 'só o estado mudado avisa');
});

test('S5: palavra que não muda a frase mantém a gravação; "calado" fica calado', () => {
  const cfg = comoestou.padrao();
  cfg.estados[0].voz = 'midia:g1';
  cfg.estados[1].voz = 'calado';
  const { reg, atual } = editorCom(cfg);
  reg['ce-ed-palavra-0'].aoMudar('calmo');
  assert.equal(atual.estados[0].voz, 'midia:g1');
  reg['ce-ed-palavra-1'].aoMudar('Contente');
  assert.equal(atual.estados[1].voz, 'calado');
});

test('S5: gravação que termina depois de um Subir cai no mesmo estado, pelo id', () => {
  const { raiz, reg, atual } = editorCom(comoestou.padrao());
  const aoMudarFeliz = reg['ce-ed-voz-1'].aoMudar; // a gravação do Feliz (posição 1) começou aqui
  achar(raiz, 'ce-ed-subir-1').props.onclick(); // o adulto sobe o Feliz antes de a gravação terminar
  assert.deepEqual(atual.estados.slice(0, 2).map(e => e.id), ['feliz', 'calmo']);
  aoMudarFeliz('midia:nova1'); // a gravação termina: o Feliz já está na posição 0
  assert.equal(atual.estados.find(e => e.id === 'feliz').voz, 'midia:nova1');
  assert.equal(atual.estados.find(e => e.id === 'calmo').voz, 'padrao');
});

test('S5: no editor, estratégia: mudar o texto com gravação volta a padrao e avisa; gravação termina pelo id', () => {
  const cfg = comoestou.padrao();
  cfg.estrategias[2].voz = 'midia:h2';
  const { raiz, reg, atual } = editorCom(cfg);
  assert.equal(reg['ce-ed-estr-voz-2'].valor, 'midia:h2');
  const aoMudarPausa = reg['ce-ed-estr-voz-0'].aoMudar;
  achar(raiz, 'ce-ed-estr-tirar-1').props.onclick(); // tira "Beber água": a Pausa continua na 0, Caminhar sobe para 1
  reg['ce-ed-estr-texto-1'].aoMudar('Passear');
  assert.equal(atual.estrategias[1].voz, 'padrao');
  assert.equal(reg['ce-ed-estr-voz-1'].aviso, AVISO_TEXTO_MUDOU);
  const aoMudarCaminhar = reg['ce-ed-estr-voz-1'].aoMudar;
  achar(raiz, 'ce-ed-estr-tirar-0').props.onclick(); // tira a Pausa
  aoMudarPausa('midia:x'); // a gravação da Pausa termina tarde: o item já não existe, nada muda
  aoMudarCaminhar('midia:novo2');
  assert.equal(atual.estrategias.find(s => s.id === 'caminhar').voz, 'midia:novo2');
  assert.ok(atual.estrategias.every(s => s.id === 'caminhar' || s.voz === 'padrao'));
});
