// Tarefa 5: a regra de acesso numa função só, linha a linha da tabela de papéis do desenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACOES, pode } from '../ilha/js/nucleo/acesso.js';
import { perfilPadrao } from '../ilha/js/nucleo/esquema.js';

const base = () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume', partida: 'tudo' });
  p.cfg.rotina = { quemMarca: ['adulto'] };
  p.cfg.tempo = { criancaControla: false };
  p.cfg.tesouro = { permitirRetirar: false };
  return p;
};
const comRetirar = () => { const p = base(); p.cfg.tesouro.permitirRetirar = true; return p; };

test('a lista de ações', () => {
  assert.deepEqual(ACOES, ['usar', 'verAdulto', 'darFicha', 'retirarFicha', 'confirmarTroca', 'organizarRotina',
    'marcarFeito', 'timer', 'pausarPararTimer', 'pedirMaisTempo', 'editarOpcoes', 'gravarVoz', 'ajustarVoz',
    'editarPerfil', 'trocarPerfil', 'exportar', 'apagar', 'atualizarPorArquivo']);
});

// [ação, criança, responsável (padrões da família), profissional] sobre o perfil de fábrica
const TABELA = [
  ['usar', true, true, true],                       // 1 usar as ferramentas ligadas
  ['verAdulto', false, false, true],                // 2 ver alvo, critério, orientação
  ['darFicha', false, true, true],                  // 3 dar e desfazer ficha (família: padrão sim)
  ['retirarFicha', false, false, false],            // 4 retirar ficha: desligado no perfil de fábrica
  ['confirmarTroca', false, true, true],            // 5 confirmar troca (família: padrão sim)
  ['organizarRotina', false, true, true],           // 6 organizar a rotina do dia (família: padrão sim)
  ['marcarFeito', false, true, true],               // 6 marcar feito: a criança só se o perfil deixar
  ['timer', false, true, true],                     // 7 começar e estender o timer (família: padrão sim)
  ['pausarPararTimer', false, true, true],          // 7 pausar e parar: a criança só se o perfil deixar
  ['pedirMaisTempo', true, true, true],             // 7 a criança pede mais tempo
  ['editarOpcoes', false, false, true],             // 8 ligar e desligar opções (família: padrão não)
  ['gravarVoz', false, false, true],                // 9 gravar a voz de um cartão (família: padrão não)
  ['ajustarVoz', false, true, true],                // 10 volume e velocidade (família: padrão sim)
  ['editarPerfil', false, false, true],             // 11 mudar conteúdo, ferramentas, aparência, permissões
  ['trocarPerfil', false, false, true],             // 12 trocar de perfil
  ['exportar', false, false, true],                 // 12 exportar
  ['apagar', false, false, true],                   // 12 apagar
  ['atualizarPorArquivo', false, true, true],       // 12 a família só atualiza com arquivo novo
];

for (const [acao, c, r, p] of TABELA) {
  test(`tabela: ${acao}`, () => {
    const perfil = base();
    assert.equal(pode('crianca', acao, perfil), c, 'criança');
    assert.equal(pode('responsavel', acao, perfil), r, 'responsável');
    assert.equal(pode('profissional', acao, perfil), p, 'profissional');
  });
}

test('permissões da família desligadas valem para o responsável e não para a profissional', () => {
  const chaves = { darFicha: 'darFicha', confirmarTroca: 'confirmarTroca', organizarRotina: 'organizarRotina',
    timer: 'timer', ajustarVoz: 'ajustarVoz' };
  for (const [perm, acao] of Object.entries(chaves)) {
    const p = base();
    p.familia[perm] = false;
    assert.equal(pode('responsavel', acao, p), false, perm);
    assert.equal(pode('profissional', acao, p), true, perm);
  }
  const t = base(); t.familia.timer = false;
  assert.equal(pode('responsavel', 'pausarPararTimer', t), false);
  const o = base(); o.familia.organizarRotina = false;
  assert.equal(pode('responsavel', 'marcarFeito', o), false);
  const e = base(); e.familia.editarOpcoes = true; e.familia.gravarVoz = true;
  assert.equal(pode('responsavel', 'editarOpcoes', e), true);
  assert.equal(pode('responsavel', 'gravarVoz', e), true);
  // E1: o botão de confirmar a escolha usa 'editarOpcoes'; sem a liberação a família não o vê
  const sem = base(); sem.familia.editarOpcoes = false;
  assert.equal(pode('responsavel', 'editarOpcoes', sem), false);
  assert.equal(pode('profissional', 'editarOpcoes', sem), true);
});

test('a criança: nunca vê o adulto; marca feito e pausa o timer só se o perfil deixar', () => {
  for (const p of [base(), comRetirar()]) assert.equal(pode('crianca', 'verAdulto', p), false);
  const r = base(); r.cfg.rotina.quemMarca = ['crianca', 'adulto'];
  assert.equal(pode('crianca', 'marcarFeito', r), true);
  const so = base(); so.cfg.rotina.quemMarca = ['crianca'];
  assert.equal(pode('crianca', 'marcarFeito', so), true);
  assert.equal(pode('responsavel', 'marcarFeito', so), false, 'só a criança marca');
  assert.equal(pode('profissional', 'marcarFeito', so), false, 'só a criança marca');
  const t = base(); t.cfg.tempo.criancaControla = true;
  assert.equal(pode('crianca', 'pausarPararTimer', t), true);
  assert.equal(pode('crianca', 'timer', t), false);
});

test('retirar ficha: falso para todos sem permitirRetirar; com ele, a profissional sim e a família só se liberado (trava 2)', () => {
  assert.equal(pode('profissional', 'retirarFicha', base()), false);
  assert.equal(pode('profissional', 'retirarFicha', comRetirar()), true);
  assert.equal(pode('responsavel', 'retirarFicha', comRetirar()), false);
  const f = comRetirar(); f.familia.retirarFicha = true;
  assert.equal(pode('responsavel', 'retirarFicha', f), true);
  const g = base(); g.familia.retirarFicha = true;
  assert.equal(pode('responsavel', 'retirarFicha', g), false, 'sem permitirRetirar ninguém retira');
  assert.equal(pode('crianca', 'retirarFicha', f), false);
});

test('ação ou papel fora da lista: falso', () => {
  assert.equal(pode('profissional', 'formatarTudo', base()), false);
  assert.equal(pode('visitante', 'usar', base()), false);
  assert.equal(pode('profissional', 'usar', null), true);
  assert.equal(pode('crianca', 'marcarFeito', null), false);
});
