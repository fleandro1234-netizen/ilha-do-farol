// Etapa 6, E4: as opções motoras (segurar, ignorar toque repetido, valer ao soltar) passam a ser do perfil e valem nas
// telas da criança por uma função só, gestoDeToque. Relógio e agenda de mentira: nada depende do tempo de verdade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gestoDeToque, motorDoPerfil, MOTOR_ZERADO } from '../ilha/js/nucleo/toque.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { registrarFerramenta } from '../ilha/js/ferramentas/indice.js';
import { FERRAMENTA as VOZ } from '../ilha/js/ferramentas/voz.js';

registrarFerramenta(VOZ);

function relogio() {
  let t = 0;
  let n = 0;
  const fila = new Map();
  return {
    agora: () => t,
    agendar: (fn, ms) => { fila.set(++n, { fn, em: t + ms }); return n; },
    cancelar: id => { fila.delete(id); },
    // anda o relógio até `ate`, disparando na ordem o que venceu no caminho
    andar(ate) {
      for (;;) {
        const proximo = [...fila.entries()].filter(([, x]) => x.em <= ate).sort((a, b) => a[1].em - b[1].em)[0];
        if (!proximo) break;
        fila.delete(proximo[0]);
        t = proximo[1].em;
        proximo[1].fn();
      }
      t = ate;
    },
  };
}

// um gesto com relógio de mentira; devolve o gesto, o relógio e a lista do que valeu (item, instante)
function montar(motor, opcoes = {}) {
  const r = relogio();
  const valeu = [];
  const g = gestoDeToque(motor, { agora: r.agora, agendar: r.agendar, cancelar: r.cancelar, ...opcoes });
  const props = item => g.props(() => valeu.push([item.id, r.agora()]), item);
  return { g, r, valeu, props };
}
// um toque de dedo: baixa em `t`, solta em `t + dura`; o navegador solta um clique (detail 1) no fim
function tocar({ r, props }, item, t, dura = 50) {
  const p = props(item);
  r.andar(t);
  if (p.onpointerdown) p.onpointerdown({});
  r.andar(t + dura);
  if (p.onpointerup) p.onpointerup({});
  p.onclick({ detail: 1 });
}
const A = { id: 'a', tipo: 'pedido' };
const B = { id: 'b', tipo: 'pedido' };
const AJUDA = { id: 'ajuda', tipo: 'ajuda' };

test('motor zerado: o botão fica só com o clique, como era antes', () => {
  const m = montar(MOTOR_ZERADO);
  assert.deepEqual(Object.keys(m.props(A)), ['onclick']);
  m.props(A).onclick({ detail: 1 });
  assert.equal(m.valeu.length, 1);
  for (const ligado of [{ segurarMs: 300 }, { ignorarRepetidoMs: 300 }, { valerAoSoltar: true }]) {
    const k = Object.keys(montar({ ...MOTOR_ZERADO, ...ligado }).props(A));
    assert.ok(k.includes('onpointerdown') && k.includes('onpointerup') && k.includes('onclick'), JSON.stringify(ligado));
  }
});

test('ignorar toque repetido (800 ms): toques em 0, 500 e 900 valem em 0 e 900; vale entre cartões diferentes', () => {
  const m = montar({ ...MOTOR_ZERADO, ignorarRepetidoMs: 800 });
  tocar(m, A, 0, 10); tocar(m, A, 500, 10); tocar(m, A, 900, 10);
  assert.deepEqual(m.valeu, [['a', 0], ['a', 900]]);
  const n = montar({ ...MOTOR_ZERADO, ignorarRepetidoMs: 800 });
  tocar(n, A, 0, 10); tocar(n, B, 300, 10);
  assert.deepEqual(n.valeu, [['a', 0]], 'o tremor que toca o cartão do lado não conta');
});

test('segurar 500 ms: soltar antes não vale; segurando, vale ao completar o tempo, uma vez só', () => {
  const m = montar({ ...MOTOR_ZERADO, segurarMs: 500 });
  tocar(m, A, 0, 300);
  assert.deepEqual(m.valeu, []);
  tocar(m, A, 1000, 800);
  assert.deepEqual(m.valeu, [['a', 1500]], 'vale em 1000 + 500, com o dedo ainda em cima; soltar depois não vale de novo');
});

test('valer ao soltar: baixar não vale, soltar vale uma vez', () => {
  const m = montar({ ...MOTOR_ZERADO, valerAoSoltar: true });
  const p = m.props(A);
  p.onpointerdown({});
  assert.deepEqual(m.valeu, []);
  m.r.andar(120);
  p.onpointerup({});
  p.onclick({ detail: 1 });
  assert.deepEqual(m.valeu, [['a', 120]]);
});

test('arrastar o dedo para fora cancela; tela que some não deixa o próximo toque preso', () => {
  const m = montar({ ...MOTOR_ZERADO, valerAoSoltar: true });
  const p = m.props(A);
  p.onpointerdown({});
  p.onpointerleave({});
  p.onpointerup({});
  assert.deepEqual(m.valeu, []);
  const s = montar({ ...MOTOR_ZERADO, segurarMs: 500 });
  s.props(A).onpointerdown({});
  s.g.cancelar();
  s.r.andar(2000);
  assert.deepEqual(s.valeu, [], 'cancelar() do gesto desliga o relógio de segurar');
});

test('item imediato (ajuda) não exige segurar, mas o toque repetido continua ignorado', () => {
  const m = montar({ segurarMs: 1500, ignorarRepetidoMs: 800, valerAoSoltar: false }, { imediato: c => c.tipo === 'ajuda' });
  tocar(m, AJUDA, 0, 10);
  assert.deepEqual(m.valeu, [['ajuda', 0]], 'vale ao baixar');
  tocar(m, AJUDA, 100, 10);
  assert.deepEqual(m.valeu, [['ajuda', 0]], 'o segundo toque em 100 ms não vale');
  tocar(m, A, 2000, 1600);
  assert.deepEqual(m.valeu, [['ajuda', 0], ['a', 3500]], 'o cartão comum segue pedindo 1,5 s');
  const n = montar({ segurarMs: 0, ignorarRepetidoMs: 800, valerAoSoltar: true }, { imediato: c => c.tipo === 'ajuda' });
  tocar(n, AJUDA, 0, 10);
  tocar(n, A, 300, 50);
  assert.deepEqual(n.valeu, [['ajuda', 0]], 'o toque repetido vale também entre o cartão imediato e os outros');
});

test('teclado: Enter chega como clique sem ponteiro e vale; o clique que segue um toque não conta de novo', () => {
  const m = montar({ ...MOTOR_ZERADO, ignorarRepetidoMs: 300 });
  m.props(A).onclick({ detail: 0 });
  assert.equal(m.valeu.length, 1);
  tocar(m, A, 5000, 10);
  assert.equal(m.valeu.length, 2, 'o clique do fim do toque não soma outro');
});

test('teclado ou acionador: dois cliques sem ponteiro dentro do "ignorar repetido" valem uma vez', () => {
  const m = montar({ ...MOTOR_ZERADO, ignorarRepetidoMs: 800 });
  for (const t of [0, 300, 900]) { m.r.andar(t); m.props(A).onclick({ detail: 0 }); }
  assert.deepEqual(m.valeu, [['a', 0], ['a', 900]]);
  m.r.andar(1000);
  tocar(m, B, 1000, 10);
  assert.deepEqual(m.valeu, [['a', 0], ['a', 900]], 'o toque de dedo logo depois do clique também é repetido');
});

test('segurar ou valer ao soltar: o cartão não abre o menu do toque longo nem rola a tela; só tocar não muda nada', () => {
  for (const motor of [{ ...MOTOR_ZERADO, segurarMs: 800 }, { ...MOTOR_ZERADO, valerAoSoltar: true }]) {
    const p = montar(motor).props(A);
    assert.equal(p['data-gesto'], 'segurar', JSON.stringify(motor));
    let impedido = false;
    p.oncontextmenu({ preventDefault: () => { impedido = true; } });
    assert.ok(impedido, 'o menu do toque longo (baixar imagem) fica impedido');
  }
  const soRepetido = montar({ ...MOTOR_ZERADO, ignorarRepetidoMs: 800 }).props(A);
  assert.ok(!('data-gesto' in soRepetido) && !('oncontextmenu' in soRepetido), 'só "ignorar repetido": a tela rola como antes');
  const ajuda = montar({ ...MOTOR_ZERADO, segurarMs: 800 }, { imediato: c => c.tipo === 'ajuda' }).props(AJUDA);
  assert.ok(!('data-gesto' in ajuda), 'o cartão imediato não pede segurar');
});

test('a regra de estilo do toque longo existe: sem rolar e sem menu de imagem', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../ilha/estilo.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-gesto=segurar\]\{[^}]*touch-action:none/);
  assert.match(css, /\[data-gesto=segurar\]\{[^}]*-webkit-touch-callout:none/);
});

test('segurar mais de 1,5 s e soltar: o clique sem ponteiro que vem junto não conta de novo', () => {
  const m = montar({ ...MOTOR_ZERADO, segurarMs: 1500, valerAoSoltar: true });
  const p = m.props(A);
  p.onpointerdown({});
  m.r.andar(2500);
  p.onpointerup({});
  p.onclick({ detail: 0 });
  assert.deepEqual(m.valeu, [['a', 2500]]);
});

test('com ponteiro sempre (Minha Voz), o motor zerado vale ao baixar o dedo, como antes', () => {
  const m = montar(MOTOR_ZERADO, { ponteiroSempre: true });
  const p = m.props(A);
  assert.ok('onpointerdown' in p);
  p.onpointerdown({});
  assert.deepEqual(m.valeu, [['a', 0]]);
  p.onpointerup({});
  p.onclick({ detail: 1 });
  assert.equal(m.valeu.length, 1);
});

test('motorDoPerfil: o da Aparência; perfil antigo usa o da Minha Voz; nada é zerado; valores presos à faixa', () => {
  const novo = { aparencia: { motor: { segurarMs: 400, ignorarRepetidoMs: 0, valerAoSoltar: false } }, cfg: { voz: { motor: { segurarMs: 900 } } } };
  assert.equal(motorDoPerfil(novo).segurarMs, 400);
  const antigo = { aparencia: {}, cfg: { voz: { motor: { segurarMs: 500, ignorarRepetidoMs: 300, valerAoSoltar: true } } } };
  assert.deepEqual(motorDoPerfil(antigo), { segurarMs: 500, ignorarRepetidoMs: 300, valerAoSoltar: true });
  assert.deepEqual(motorDoPerfil({}), MOTOR_ZERADO);
  assert.deepEqual(motorDoPerfil(null), MOTOR_ZERADO);
  assert.equal(motorDoPerfil({ aparencia: { motor: { segurarMs: 99999, ignorarRepetidoMs: -5, valerAoSoltar: 'sim' } } }).segurarMs, 2000);
  assert.deepEqual(motorDoPerfil({ aparencia: { motor: { segurarMs: 99999, ignorarRepetidoMs: -5, valerAoSoltar: 'sim' } } }),
    { segurarMs: 2000, ignorarRepetidoMs: 0, valerAoSoltar: false });
});

test('sanearPerfil leva o motor da Minha Voz para a Aparência; a Minha Voz não guarda mais o motor', () => {
  const p = sanearPerfil({ cfg: { voz: { motor: { segurarMs: 500, ignorarRepetidoMs: 300, valerAoSoltar: true } } } });
  assert.deepEqual(p.aparencia.motor, { segurarMs: 500, ignorarRepetidoMs: 300, valerAoSoltar: true });
  assert.equal('motor' in p.cfg.voz, false);
  assert.deepEqual(sanearPerfil({}).aparencia.motor, MOTOR_ZERADO);
  assert.equal(sanearPerfil({ cfg: { voz: { motor: { segurarMs: 9999 } } } }).aparencia.motor.segurarMs, 2000);
  const ja = sanearPerfil({ aparencia: { motor: { segurarMs: 100 } }, cfg: { voz: { motor: { segurarMs: 900 } } } });
  assert.equal(ja.aparencia.motor.segurarMs, 100, 'quem já tem o motor na Aparência não é sobrescrito');
});
