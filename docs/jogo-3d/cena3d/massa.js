// Massa de modelar: bolas e rolos que se emendam lisos, e a casca que vira malha. Cada forma é uma conta que diz a que distância um ponto
// está da superfície (negativa por dentro).
import * as T from './lib/three-0.186.1.min.js';
import { pintar } from './pintura.js';

/** Bola de raios a, b, c, girada `gira` graus no plano da figura (anti-horário). */
export function bola([x, y, z], a, b = a, c = a, gira = 0) {
  const s = Math.sin(gira * Math.PI / 180), k = Math.cos(gira * Math.PI / 180);
  return (px, py, pz) => {
    const dx = px - x, dy = py - y, X = dx * k + dy * s, Y = dy * k - dx * s, Z = pz - z;
    const k0 = Math.hypot(X / a, Y / b, Z / c), k1 = Math.hypot(X / (a * a), Y / (b * b), Z / (c * c));
    return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  };
}
/** Bola mais cheia nos cantos, como um casco: `p` = 2 é a bola; maior, mais quadrada. */
export const cheia = ([x, y, z], a, b, c, p) => (px, py, pz) => (Math.pow(Math.abs((px - x) / a) ** p + Math.abs((py - y) / b) ** p + Math.abs((pz - z) / c) ** p, 1 / p) - 1) * Math.min(a, b, c);
/** Rolo de A a B, com um raio em cada ponta. */
export function rolo([ax, ay, az], [bx, by, bz], r1, r2 = r1) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, uu = ux * ux + uy * uy + uz * uz;
  return (px, py, pz) => {
    const X = px - ax, Y = py - ay, Z = pz - az, t = Math.min(1, Math.max(0, (X * ux + Y * uy + Z * uz) / uu));
    return Math.hypot(X - ux * t, Y - uy * t, Z - uz * t) - r1 - (r2 - r1) * t;
  };
}
/** Junta formas amaciando a emenda: `k` é a largura da curva entre uma e outra. */
export const emenda = (k, ...formas) => (x, y, z) => {
  let d = Infinity;
  for (const f of formas) { const e = f(x, y, z), h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - (h > 0 ? h * h * k / 4 : 0); }
  return d;
};
/** Para onde a pele aponta. */
export function normalEm(f, x, y, z, e = 1) {
  return new T.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
}
/** Malha da forma: raios de fora para dentro, até o meio. `estica` espalha os pontos em forma comprida; `chao`: nada desce dele. */
export function casca(f, [cx, cy, cz], corDe, { U = 40, V = 26, longe = 700, estica = [1, 1, 1], chao = -Infinity } = {}) {
  const pos = [], nor = [], idx = [], L = U + 1, d = new T.Vector3();
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const lat = (j / V - 0.5) * Math.PI, lon = i / U * Math.PI * 2;
    d.set(Math.cos(lat) * Math.sin(lon) * estica[0], Math.sin(lat) * estica[1], Math.cos(lat) * Math.cos(lon) * estica[2]).normalize();
    let t = longe; for (let n = 0; n < 70 && t > 0; n++) { const e = f(cx + d.x * t, cy + d.y * t, cz + d.z * t); if (e < 0.3) break; t -= Math.max(0.3, e * 0.85); }
    t = Math.max(0, t); const x = cx + d.x * t, y = cy + d.y * t, z = cz + d.z * t, n = normalEm(f, x, y, z);
    if (y < chao) n.set(0, -1, 0);
    pos.push(x, Math.max(chao, y), z); nor.push(n.x, n.y, n.z);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * L + i; if (j) idx.push(a, a + 1, a + L); if (j < V - 1 || !j) idx.push(a + 1, a + L + 1, a + L); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx);
  return pintar(g, corDe, false);
}
/** A pele vista de frente: em (x, y), quanto ela avança para quem olha. Fora do contorno, fica na beirada mais próxima. */
export function fundura(f, x, y, de = 420) {
  let z = de, melhor = Infinity, onde = 0;
  for (let n = 0; n < 90 && z > -300; n++) { const e = f(x, y, z); if (e < 0.3) return z; if (e < melhor) { melhor = e; onde = z; } z -= Math.max(0.6, e * 0.85); }
  return onde;
}
