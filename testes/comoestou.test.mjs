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
