// Ferramentas de pintura e de forma, usadas por todas as peças do 3D. A luz das peças paradas já vai pintada na cor de cada
// ponto (nada de sombra calculada), o que é barato em tablet antigo.
import * as T from './lib/three-0.186.1.min.js';

export const cor = hex => new T.Color(hex);
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mistura = (a, b, t) => a + (b - a) * t;

const SOL = new T.Vector3(-0.45, 0.75, 0.55).normalize();
const luz = (nx, ny, nz) => 0.80 + 0.10 * ny + 0.26 * Math.max(0, nx * SOL.x + ny * SOL.y + nz * SOL.z);

/** Pinta a peça ponto a ponto. `corDe` é uma T.Color ou (x, y, z, nx, ny, nz) => T.Color; com `luzPintada`, já sai com luz e sombra. */
export function pintar(g, corDe, luzPintada = true) {
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), fixa = corDe.isColor ? corDe : null;
  for (let i = 0; i < p.count; i++) {
    const q = fixa || corDe(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    const l = luzPintada ? luz(n.getX(i), n.getY(i), n.getZ(i)) : 1;
    c[i * 3] = q.r * l; c[i * 3 + 1] = q.g * l; c[i * 3 + 2] = q.b * l;
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
export const juntar = lista => {
  const g = T.mergeGeometries(lista.map(x => (x.index ? x.toNonIndexed() : x)), false);
  lista.forEach(x => x.dispose());
  return g;
};
export const mover = (g, x, y, z) => g.translate(x, y, z);
/** Peça parada: tudo junto num desenho só, com a luz já pintada. */
export const parada = partes => new T.Mesh(juntar(partes), new T.MeshBasicMaterial({ vertexColors: true }));

/** Malha a partir de listas de números; `porCor` = 3 (cor) ou 4 (cor com transparência). */
export function malha(pos, idx, cores, porCor = 3) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  if (cores) g.setAttribute('color', new T.BufferAttribute(new Float32Array(cores), porCor));
  g.setIndex(idx);
  return g;
}
/** Grade de `nu` por `nv` quadrados: `ponto(u, v)` devolve [x, y, z]. */
export function grade(nu, nv, ponto) {
  const pos = [], idx = [], L = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...ponto(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * L + i; idx.push(a, a + 1, a + L, a + 1, a + L + 1, a + L); }
  const g = malha(pos, idx); g.computeVertexNormals();
  return g;
}
/** Vira a luz da peça para cima e para quem olha (peça de um lado só, desenhada nos dois). */
export function paraCima(g) {
  const n = g.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getY(i) + 0.6 * n.getZ(i);
  if (s < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
/** Caixa com o pé em y = 0. `aperta` estreita a face de cima (1 = reta). */
export function caixa(l, a, p, aperta = 1) {
  const g = new T.CylinderGeometry(Math.SQRT1_2 * aperta, Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(l, a, p);
  const s = g.toNonIndexed(); g.dispose(); s.computeVertexNormals();
  return mover(s, 0, a / 2, 0);
}
/** Tubo que engrossa e afina ao longo da curva; a ponta fecha redonda. `raioDe(t)` dá a grossura; `achata` estica de lado. */
export function tubo(pts, raioDe, corDe, { N = 18, M = 9, achata = 1, chao = -Infinity } = {}) {
  const curva = new T.CatmullRomCurve3(pts), ps = [], cs = [], ix = [], lado = new T.Vector3(0, 0, 1), cima = new T.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curva.getPoint(t), d = curva.getTangent(t);
    cima.crossVectors(lado, d).normalize();
    const g = raioDe(t) * (i === N ? 0.02 : Math.min(1, Math.sqrt(1 - Math.max(0, (t - 0.93) / 0.07) ** 2) + 0.05));
    for (let j = 0; j <= M; j++) {
      const a = j / M * Math.PI * 2, alto = Math.cos(a);
      ps.push(c.x + cima.x * alto * g, Math.max(chao, c.y + cima.y * alto * g), c.z + cima.z * alto * g + Math.sin(a) * g * achata);
      const q = corDe(alto, t); cs.push(q.r, q.g, q.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, L = M + 1; ix.push(a, a + L, a + 1, a + 1, a + L, a + L + 1); }
  const g = malha(ps, ix, cs); g.computeVertexNormals();
  return g;
}

/* ruído suave para as manchas de aquarela */
export function sorte(ix, iy) { const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453; return s - Math.floor(s); }
function ruido(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = suave(0, 1, x - ix), fy = suave(0, 1, y - iy);
  return mistura(mistura(sorte(ix, iy), sorte(ix + 1, iy), fx), mistura(sorte(ix, iy + 1), sorte(ix + 1, iy + 1), fx), fy);
}
export const manchas = (x, y) => 0.55 * ruido(x, y) + 0.3 * ruido(x * 2.3 + 9, y * 2.3) + 0.15 * ruido(x * 5.1, y * 5.1 + 4);

/** Mancha de sombra no chão. */
export function fazerSombra(raio, forca) {
  const VOLTAS = 28, pos = [0, 0, 0], cr = [], idx = [], s = cor('#7A6A48');
  cr.push(s.r, s.g, s.b, forca);
  [[0.55, 0.75], [1, 0]].forEach(([r, f]) => { for (let v = 0; v < VOLTAS; v++) {
    const a = v / VOLTAS * Math.PI * 2; pos.push(Math.cos(a) * r * raio, 0, Math.sin(a) * r * raio); cr.push(s.r, s.g, s.b, forca * f); } });
  for (let v = 0; v < VOLTAS; v++) {
    const n = (v + 1) % VOLTAS;
    idx.push(0, 1 + n, 1 + v, 1 + v, 1 + n, 1 + VOLTAS + v, 1 + n, 1 + VOLTAS + n, 1 + VOLTAS + v);
  }
  const m = new T.Mesh(malha(pos, idx, cr, 4), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 2;
  return m;
}
