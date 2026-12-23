// O rosto que serve a todos os bichos: olho em botão, pálpebra, risco (boca e sobrancelha), mancha (brilho e bochecha) e o piscar.
// Cada bicho diz onde na pele dele fica cada coisa; aqui só se desenha.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, pintar, mover } from './pintura.js';

export const RISCO = '#7A4A2D';
const IRIS = ['#A5683F', '#7F492A'];
/** `n` passos de -1 a 1. */
export const arco = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * 2 - 1));

/** Risco redondo que passa pelos pontos dados. `N` e `M`: pedaços no comprimento e na volta. */
export function risco(pts, grosso, c = RISCO, N = 14, M = 7) {
  const tinta = cor(c);
  return [new T.TubeGeometry(new T.CatmullRomCurve3(pts), N, grosso, M), ...[pts[0], pts[pts.length - 1]].map(q => mover(new T.SphereGeometry(grosso, M + 1, M - 1), q.x, q.y, q.z))]
    .map(g => pintar(g, tinta, false));
}
/** Mancha oval colada na pele: `ponto(dx, dy)` diz onde cai cada passo a partir do meio. */
export function mancha(ponto, a, b, gira, c) {
  const V = 22, ps = [], ix = [], por = (dx, dy) => { const q = ponto(dx, dy); ps.push(q.x, q.y, q.z); };
  por(0, 0);
  [0.5, 1].forEach(f => { for (let v = 0; v < V; v++) { const t = v / V * Math.PI * 2, x = Math.cos(t) * a * f, y = Math.sin(t) * b * f; por(x * Math.cos(gira) - y * Math.sin(gira), x * Math.sin(gira) + y * Math.cos(gira)); } });
  for (let v = 0; v < V; v++) { const n = (v + 1) % V; ix.push(0, 1 + v, 1 + n, 1 + v, 1 + V + v, 1 + n, 1 + n, 1 + V + v, 1 + V + n); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
  return pintar(g, c, false);
}

/** Altura da curva do olho em botão, a `r` do meio. */
const curva = (a, salta) => (x, y) => salta * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (a * a)));
/** Põe a peça feita de frente no lugar, virada para onde o olho aponta. */
const pousar = (g, op) => { g.lookAt(op.olha); return mover(g, op.onde.x, op.onde.y, op.onde.z); };
/**
 * Olho em botão: a borda fica inteira para fora da pele, e íris e brilhos são pintados sobre a mesma curva. Em bolinhas enfiadas na cabeça, o
 * aro ficava torto e o brilho escapava da íris.
 * @param op onde e olha (Vector3); lado (-1 esquerdo, 1 direito de quem olha); branco, iris e nariz (raios, e quanto a íris chega para o lado do
 *   nariz); luz e luzinha {x, y, r}; salta (quanto o meio avança), atras (a base, enfiada na pele); aro = false: só a íris, sem branco em volta
 */
export function olho(op) {
  const { lado = 1, branco, iris, nariz = 0, luz, luzinha, salta, atras = 0.11, aro = true, voltas = 32, voltasDaLuz = voltas, aneis = 14, camada = 0.004, cores = IRIS, degrade = [-0.83 * iris, 0.41 * iris] } = op;
  const [BAIXO, ALTO] = cores.map(cor), a = aro ? branco : iris, n = aro ? -lado * nariz : 0, alto = curva(a, salta), tinta = (x, y) => BAIXO.clone().lerp(ALTO, suave(...degrade, y));
  const disco = (x0, y0, r, folga, V = voltas) => {
    const ps = [], ix = [], ponto = (x, y) => ps.push(x, y, alto(x, y) + folga);
    ponto(x0, y0);
    [0.34, 0.67, 1].forEach(f => { for (let v = 0; v < V; v++) ponto(x0 + Math.cos(v / V * Math.PI * 2) * r * f, y0 + Math.sin(v / V * Math.PI * 2) * r * f); });
    for (let v = 0; v < V; v++) { const q = (v + 1) % V; ix.push(0, 1 + v, 1 + q); for (let k = 0; k < 2; k++) { const de = 1 + k * V, ate = de + V; ix.push(de + v, ate + v, de + q, de + q, ate + v, ate + q); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const base = new T.SphereGeometry(a, voltas, aneis).rotateX(Math.PI / 2), p = base.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) / a * (p.getZ(i) > 0 ? salta : atras));
  return [pintar(base, aro ? cor('#FFFFFF') : tinta, false),
    ...(aro ? [pintar(disco(n, 0, iris, camada), tinta, false)] : []),
    pintar(disco(n + luz.x, luz.y, luz.r, camada * 2, voltasDaLuz), cor('#FFFFFF'), false),
    pintar(disco(n + luzinha.x, luzinha.y, luzinha.r, camada * 2, voltasDaLuz), cor('#E9C3A0'), false),
  ].map(g => pousar(g, op));
}
/**
 * Pálpebra caída sobre o olho em botão, na cor da pele: tampa tudo acima de uma linha. Devolve a tampa e o risco da beirada.
 * @param op as medidas do olho, mais cobre (0 a 1, quanto do olho no meio), inclina (a linha sobe para a direita quando positivo), pele e beira (sem beira, só a tampa)
 */
export function palpebra(op) {
  const { branco, iris, aro = true, salta, camada = 0.004, cobre, inclina = 0, pele, beira = null, grosso } = op, a = aro ? branco : iris, R = a * 1.05, U = 18, F = 5, alto = curva(a, salta), folga = camada * 4;
  const y0 = R * (1 - 2 * cobre), linha = x => y0 + inclina * x, k = 1 + inclina * inclina, raiz = Math.sqrt(Math.max(1e-9, k * R * R - y0 * y0)), xs = [-1, 1].map(s => (-inclina * y0 + s * raiz) / k);
  // de ponta a ponta da linha, seguindo o aro por cima
  const ang = xs.map(x => Math.atan2(linha(x), x)), de = ang[1], ate = ang[0] < de ? ang[0] + Math.PI * 2 : ang[0], ps = [], ix = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= F; j++) {
    const t = i / U, x0 = xs[1] + (xs[0] - xs[1]) * t, w = de + (ate - de) * t, q = j / F, x = x0 + (Math.cos(w) * R - x0) * q, y = linha(x0) + (Math.sin(w) * R - linha(x0)) * q;
    ps.push(x, y, alto(x, y) + folga);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < F; j++) { const v = i * (F + 1) + j, L = F + 1; ix.push(v, v + 1, v + L, v + 1, v + L + 1, v + L); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
  if (!beira) return [pousar(pintar(g, cor(pele), false), op)];
  const borda = arco(8, t => { const x = xs[0] + (xs[1] - xs[0]) * (t + 1) / 2, y = linha(x); return new T.Vector3(x, y, alto(x, y) + folga); });
  return [pintar(g, cor(pele), false), ...risco(borda, grosso || a * 0.07, beira, 8, 5)].map(q => pousar(q, op));
}

const PISCADA = 0.5, INTERVALOS = [5.5, 7.5, 6.5];
/** Piscar calmo. `passo(dt)` devolve quanto o olho está aberto, de 0 a 1; `primeira`: segundos até a primeira piscada. */
export function fazerPiscador(primeira = 3) {
  let piscando = -1, falta = primeira, qual = 0;
  return {
    passo(dt) {
      if (piscando < 0) { falta -= dt; if (falta <= 0) piscando = 0; return 1; }
      piscando += dt; const k = piscando / PISCADA;
      if (k >= 1) { piscando = -1; falta = INTERVALOS[qual = (qual + 1) % INTERVALOS.length]; return 1; }
      return k < 0.42 ? 1 - suave(0, 0.42, k) : suave(0.52, 1, k);
    },
    piscando: () => piscando >= 0,
    /** Para de piscar, de olho aberto, sem mexer no relógio. */
    parar() { piscando = -1; },
    zerar() { piscando = -1; falta = primeira; },
  };
}
