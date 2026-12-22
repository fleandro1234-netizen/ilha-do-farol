// Peças da cena, todas feitas por código a partir da arte do jogo (cores tiradas das figuras de docs/jogo/img).
// Nada de sombra calculada: a luz das peças paradas já vai pintada na cor de cada ponto, o que é barato em tablet antigo.
import * as T from './lib/three-0.186.1.min.js';

const cor = hex => new T.Color(hex);
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mistura = (a, b, t) => a + (b - a) * t;

/* ---------- luz pintada ---------- */
const SOL = new T.Vector3(-0.45, 0.75, 0.55).normalize();
const luz = (nx, ny, nz) => 0.80 + 0.10 * ny + 0.26 * Math.max(0, nx * SOL.x + ny * SOL.y + nz * SOL.z);

/** Pinta a peça ponto a ponto. `corDe(x, y, z, nx, ny, nz)` devolve uma T.Color; com `luzPintada`, já sai com luz e sombra. */
function pintar(geo, corDe, luzPintada = true) {
  const g = geo;
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  const fixa = corDe.isColor ? corDe : null;
  for (let i = 0; i < p.count; i++) {
    const q = fixa || corDe(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    const l = luzPintada ? luz(n.getX(i), n.getY(i), n.getZ(i)) : 1;
    c[i * 3] = q.r * l; c[i * 3 + 1] = q.g * l; c[i * 3 + 2] = q.b * l;
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
const juntar = lista => {
  const g = T.mergeGeometries(lista.map(x => (x.index ? x.toNonIndexed() : x)), false);
  lista.forEach(x => x.dispose());
  return g;
};
const mover = (g, x, y, z) => g.translate(x, y, z);

/* ---------- terreno ---------- */
const LARGO = 1.18, FUNDO = 0.86;
const beira = ang => 6.3 + 0.42 * Math.sin(2 * ang + 0.7) + 0.22 * Math.sin(3 * ang + 1.1) + 0.12 * Math.sin(5 * ang);
export const FAROL = { x: -1.7, z: -2.3 };
/** 0 no meio da ilha, 1 na beira da água. */
function quanto(x, z) { const X = x / LARGO, Z = z / FUNDO; return Math.hypot(X, Z) / beira(Math.atan2(Z, X)); }
function morro(x, z) {
  const a = (x - FAROL.x) / 2.5, b = (z - FAROL.z) / 1.6;
  const c = (x - 2.9) / 2.0, d = (z + 2.7) / 1.1;
  return 0.95 * Math.exp(-(a * a + b * b)) + 0.62 * Math.exp(-(c * c + d * d));
}
export function alturaEm(x, z) {
  const t = quanto(x, z);
  const praia = t <= 1 ? 0.34 * (1 - t) + 0.24 * (1 - suave(0.35, 0.92, t)) : -(t - 1) * 1.7;
  return praia + morro(x, z) * (1 - suave(0.75, 1, t));
}

/** Deita uma peça chata (sombra, roda de destino) na inclinação do chão naquele ponto. */
export function deitarNoChao(m, x, z) {
  const d = 0.35, n = new T.Vector3(alturaEm(x - d, z) - alturaEm(x + d, z), 2 * d, alturaEm(x, z - d) - alturaEm(x, z + d)).normalize();
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), n);
}

/* ruído suave para as manchas de aquarela */
function sorte(ix, iy) { const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453; return s - Math.floor(s); }
function ruido(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = suave(0, 1, x - ix), fy = suave(0, 1, y - iy);
  return mistura(mistura(sorte(ix, iy), sorte(ix + 1, iy), fx), mistura(sorte(ix, iy + 1), sorte(ix + 1, iy + 1), fx), fy);
}
const manchas = (x, y) => 0.55 * ruido(x, y) + 0.3 * ruido(x * 2.3 + 9, y * 2.3) + 0.15 * ruido(x * 5.1, y * 5.1 + 4);

/** Pintura da ilha vista de cima: areia, areia molhada e grama, com a borda mais escura da aquarela. */
function pinturaDaIlha(lado, meia) {
  const tela = document.createElement('canvas'); tela.width = tela.height = lado;
  const c2 = tela.getContext('2d'), img = c2.createImageData(lado, lado), d = img.data;
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const A1 = rgb('#F9EED6'), A2 = rgb('#EEDDB6'), MOLHADA = rgb('#DDCBA0'), AGUA = rgb('#BBDCD8');
  const G1 = rgb('#B9DBAA'), G2 = rgb('#93C28D'), GB = rgb('#7FB07C');
  const v = [0, 0, 0];
  const vai = (alvo, t) => { for (let k = 0; k < 3; k++) v[k] = mistura(v[k], alvo[k], t); };
  for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
    const x = (i / (lado - 1) * 2 - 1) * meia, z = (j / (lado - 1) * 2 - 1) * meia;
    const t = quanto(x, z), m = manchas(x * 0.75 + 20, z * 0.75 + 7), k = (j * lado + i) * 4;
    for (let q = 0; q < 3; q++) v[q] = mistura(A1[q], A2[q], suave(0.25, 0.75, m));
    vai(MOLHADA, 0.85 * suave(0.86, 0.97, t + (m - 0.5) * 0.06));
    vai(AGUA, suave(1.0, 1.12, t));
    const g = morro(x, z) + (m - 0.5) * 0.16, dentro = suave(0.27, 0.31, g);
    if (dentro > 0) {
      const w = manchas(x * 0.9 + 3, z * 0.9 + 40);
      const verde = [0, 1, 2].map(q => mistura(G1[q], G2[q], suave(0.2, 0.8, w)));
      vai(verde, dentro);
      vai(GB, 0.75 * dentro * (1 - suave(0.31, 0.40, g))); // borda onde a tinta junta
    }
    const grao = (sorte(i, j) - 0.5) * 5;
    d[k] = v[0] + grao; d[k + 1] = v[1] + grao; d[k + 2] = v[2] + grao; d[k + 3] = 255;
  }
  c2.putImageData(img, 0, 0);
  const tx = new T.CanvasTexture(tela);
  tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}

export function fazerIlha() {
  const VOLTAS = 84, ANEIS = 30, MAX = 1.3, pos = [], uv = [], idx = [], meia = 10;
  for (let a = 0; a <= ANEIS; a++) for (let v = 0; v <= VOLTAS; v++) {
    const ang = v / VOLTAS * Math.PI * 2, r = a / ANEIS * MAX * beira(ang);
    const x = Math.cos(ang) * r * LARGO, z = Math.sin(ang) * r * FUNDO;
    pos.push(x, alturaEm(x, z), z);
    uv.push((x / meia + 1) / 2, 1 - (z / meia + 1) / 2);
  }
  const L = VOLTAS + 1;
  for (let a = 0; a < ANEIS; a++) for (let v = 0; v < VOLTAS; v++) {
    const i = a * L + v;
    idx.push(i, i + 1, i + L, i + 1, i + L + 1, i + L);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  const uvs = new T.BufferAttribute(new Float32Array(uv), 2);
  const pe = (x, z) => 1 - 0.20 * Math.exp(-((x - FAROL.x) ** 2 + (z - FAROL.z) ** 2) / 2.2); // sombra no pé do farol
  pintar(g, (x, y, z) => { const s = pe(x, z) * 1.02; return new T.Color(s, s, s); });
  g.setAttribute('uv', uvs);
  return new T.Mesh(g, new T.MeshBasicMaterial({ map: pinturaDaIlha(512, meia), vertexColors: true }));
}

/* ---------- mar, espuma e céu ---------- */
const anelDaBeira = (t0, t1, corDe, aneis, y) => {
  const VOLTAS = 84, pos = [], cr = [], idx = [], L = VOLTAS + 1;
  for (let a = 0; a <= aneis; a++) {
    const f = a / aneis, t = t0 * Math.pow(t1 / t0, f);
    for (let v = 0; v <= VOLTAS; v++) {
      const ang = v / VOLTAS * Math.PI * 2, longe = suave(1.5, 5, t), r = t * mistura(beira(ang), 6.3, longe);
      pos.push(Math.cos(ang) * r * mistura(LARGO, 1, longe), y, Math.sin(ang) * r * mistura(FUNDO, 1, longe));
      cr.push(...corDe(t, f));
    }
  }
  for (let a = 0; a < aneis; a++) for (let v = 0; v < VOLTAS; v++) {
    const i = a * L + v; idx.push(i, i + 1, i + L, i + 1, i + L + 1, i + L);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(cr), corDe(1, 0).length));
  g.setIndex(idx);
  return g;
};
export function fazerMar() {
  const passos = [[0.9, '#DDF1EE'], [1.08, '#CBE8E6'], [1.35, '#BAE1E2'], [2.2, '#B0DBDE'], [5, '#BCE1E4'], [11, '#D6ECED']]
    .map(([t, h]) => [t, cor(h)]);
  const corDe = t => {
    let i = 0; while (i < passos.length - 2 && t > passos[i + 1][0]) i++;
    const [a, ca] = passos[i], [b, cb] = passos[i + 1], c = ca.clone().lerp(cb, Math.min(1, Math.max(0, (t - a) / (b - a))));
    return [c.r, c.g, c.b];
  };
  return new T.Mesh(anelDaBeira(0.9, 11, corDe, 14, 0), new T.MeshBasicMaterial({ vertexColors: true }));
}
export function fazerEspuma(t, largura, forca) {
  const branco = cor('#FFFFFF');
  const g = anelDaBeira(t - largura, t + largura, (_, f) => [branco.r, branco.g, branco.b, forca * Math.sin(Math.PI * f)], 4, 0.012);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}
export function fazerCeu() {
  const g = new T.SphereGeometry(72, 24, 14), alto = cor('#C9E5EC'), baixo = cor('#EDF6F4');
  pintar(g, (x, y) => baixo.clone().lerp(alto, suave(0, 40, y)), false);
  const partes = [];
  const nuvem = (x, y, z, s) => [[0, 0, 1], [1.05, -0.12, 0.72], [-1.0, -0.1, 0.66], [0.45, 0.3, 0.7], [1.75, -0.24, 0.42], [-1.65, -0.22, 0.4]]
    .forEach(([a, b, r]) => {
      const n = new T.SphereGeometry(r * s, 10, 6); n.scale(1.25, 0.62, 0.6); mover(n, x + a * s * 1.5, y + b * s, z);
      partes.push(pintar(n, (px, py) => cor('#DDEDEF').lerp(cor('#FFFFFF'), suave(y - 0.5 * s, y + 0.2 * s, py)), false));
    });
  nuvem(9, 4.9, -46, 0.95); nuvem(17, 6.4, -48, 0.7); nuvem(38, 6.2, -34, 0.9); nuvem(-41, 6.4, -30, 0.95); nuvem(-13, 6.2, -47, 0.8);
  const colina = (x, z, a, b) => { const c = new T.SphereGeometry(1, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2); c.scale(a, b, 3); mover(c, x, -0.1, z);
    partes.push(pintar(c, (px, py) => cor('#C3DECF').lerp(cor('#A9D1B4'), suave(0, b, py)), false)); };
  colina(-34, -44, 13, 4.2); colina(-24, -46, 9, 2.6); colina(31, -45, 12, 3.6); colina(43, -42, 11, 4.6); colina(22, -47, 7, 1.9);
  const grupo = new T.Group();
  grupo.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false })),
    new T.Mesh(juntar(partes), new T.MeshBasicMaterial({ vertexColors: true })));
  grupo.children[0].renderOrder = 0.5; // por último: só pinta onde nada tapou
  return grupo;
}

/* ---------- mancha de sombra no chão ---------- */
export function fazerSombra(raio, forca) {
  const VOLTAS = 28, pos = [0, 0, 0], cr = [], idx = [], s = cor('#7A6A48');
  cr.push(s.r, s.g, s.b, forca);
  [[0.55, 0.75], [1, 0]].forEach(([r, f]) => { for (let v = 0; v < VOLTAS; v++) {
    const a = v / VOLTAS * Math.PI * 2; pos.push(Math.cos(a) * r * raio, 0, Math.sin(a) * r * raio); cr.push(s.r, s.g, s.b, forca * f); } });
  for (let v = 0; v < VOLTAS; v++) {
    const n = (v + 1) % VOLTAS;
    idx.push(0, 1 + n, 1 + v, 1 + v, 1 + n, 1 + VOLTAS + v, 1 + n, 1 + VOLTAS + n, 1 + VOLTAS + v);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(cr), 4));
  g.setIndex(idx);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 2;
  return m;
}
/** Roda no chão que mostra para onde o Lume vai. */
export function fazerDestino() {
  const g = new T.TorusGeometry(0.62, 0.05, 6, 40); g.rotateX(Math.PI / 2); g.deleteAttribute('uv');
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#D8952A', transparent: true, opacity: 0, depthWrite: false }));
  m.renderOrder = 3;
  return m;
}

/* ---------- farol ---------- */
export function fazerFarol() {
  const partes = [], BRANCO = cor('#F7F8F7'), TEAL = cor('#4F8D8D'), TETO = cor('#35767B'), PEDRA = cor('#A3A3AB');
  const base = new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); base.scale(1.3, 0.52, 1.15);
  partes.push(pintar(base, (x, y) => cor('#8D8E99').lerp(PEDRA, suave(0.02, 0.3, y))));
  const H = 2.75, BAIXO = 0.78, CIMA = 0.54, raioEm = y => mistura(BAIXO, CIMA, y / H), Y0 = 0.42;
  [[0, 0.30, BRANCO], [0.30, 0.48, TEAL], [0.48, 0.66, BRANCO], [0.66, 0.84, TEAL], [0.84, 1, BRANCO]].forEach(([a, b, c]) => {
    const f = new T.CylinderGeometry(raioEm(b * H), raioEm(a * H), (b - a) * H, 32, 1, true);
    partes.push(pintar(mover(f, 0, Y0 + (a + b) / 2 * H, 0), c));
  });
  // porta: um pedaço da parede, com o alto arredondado
  const porta = new T.CylinderGeometry(raioEm(0.62) + 0.02, raioEm(0) + 0.02, 0.62, 12, 1, true, -0.26, 0.52);
  const pp = porta.attributes.position;
  for (let i = 0; i < pp.count; i++) if (pp.getY(i) > 0) { const u = Math.atan2(pp.getX(i), pp.getZ(i)) / 0.26; pp.setY(i, 0.31 - 0.17 * (1 - Math.sqrt(Math.max(0, 1 - u * u)))); }
  partes.push(pintar(mover(porta, 0, Y0 + 0.40, 0), TEAL));
  const trinco = new T.SphereGeometry(0.035, 8, 6); partes.push(pintar(mover(trinco, 0.12, Y0 + 0.40, 0.775), cor('#2B5F63')));
  // varanda, grades da lanterna e telhado
  const topo = Y0 + H;
  const chao = new T.CylinderGeometry(0.70, 0.70, 0.14, 32), aro = new T.TorusGeometry(0.70, 0.07, 8, 32); aro.rotateX(Math.PI / 2);
  partes.push(pintar(mover(chao, 0, topo + 0.05, 0), TEAL), pintar(mover(aro, 0, topo + 0.05, 0), TEAL));
  const LY = topo + 0.42;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2, pts = [-0.32, -0.16, 0, 0.16, 0.32].map(y => { const r = 0.57 * Math.sqrt(1 - (y / 0.62) ** 2) + 0.01; return new T.Vector3(Math.sin(a) * r, LY + y, Math.cos(a) * r); });
    partes.push(pintar(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 6, 0.028, 5), cor('#C98A2A')));
  }
  const telhado = new T.ConeGeometry(0.76, 0.66, 32, 1, true), beiral = new T.TorusGeometry(0.73, 0.06, 8, 32); beiral.rotateX(Math.PI / 2);
  const tampa = new T.CylinderGeometry(0.72, 0.72, 0.04, 32), ponta = new T.SphereGeometry(0.09, 10, 8);
  partes.push(pintar(mover(telhado, 0, LY + 0.68, 0), TETO), pintar(mover(beiral, 0, LY + 0.36, 0), TETO),
    pintar(mover(tampa, 0, LY + 0.36, 0), cor('#2B5F63')), pintar(mover(ponta, 0, LY + 0.98, 0), TETO));
  const grupo = new T.Group();
  grupo.add(new T.Mesh(juntar(partes), new T.MeshBasicMaterial({ vertexColors: true })));
  // a lanterna é peça à parte: a cor dela acende devagar
  const bola = new T.SphereGeometry(0.56, 24, 14, 0, Math.PI * 2, Math.PI * 0.29, Math.PI * 0.42); bola.scale(1, 1.0, 1);
  pintar(bola, cor('#FFFFFF'));
  const lanterna = new T.Mesh(bola, new T.MeshBasicMaterial({ vertexColors: true }));
  lanterna.position.y = LY;
  // clarão suave em volta, sem facho girando
  const V = 32, pos = [0, 0, 0], cr = [], idx = [], am = cor('#FFD277'); cr.push(am.r, am.g, am.b, 0.95);
  [[0.4, 0.5], [0.7, 0.16], [1, 0]].forEach(([r, f]) => { for (let v = 0; v < V; v++) { const a = v / V * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); cr.push(am.r, am.g, am.b, f); } });
  for (let v = 0; v < V; v++) { const n = (v + 1) % V; idx.push(0, 1 + v, 1 + n);
    for (let a = 0; a < 2; a++) { const i = 1 + a * V; idx.push(i + v, i + V + v, i + n, i + n, i + V + v, i + V + n); } }
  const h = new T.BufferGeometry();
  h.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); h.setAttribute('color', new T.BufferAttribute(new Float32Array(cr), 4)); h.setIndex(idx);
  h.translate(0, 0, -0.72); // fica atrás da torre (o disco olha para a câmera), para não cortar as faixas
  const clarao = new T.Mesh(h, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
  clarao.scale.setScalar(2.5); clarao.position.y = LY; clarao.renderOrder = 4; clarao.visible = false;
  grupo.add(lanterna, clarao);
  const APAGADA = cor('#E3C48F'), ACESA = cor('#FFCB62');
  return { grupo, clarao, alto: LY + 1.05,
    luz(q) { lanterna.material.color.copy(APAGADA).lerp(ACESA, q); clarao.material.opacity = q; clarao.visible = q > 0.001; } };
}

/* ---------- pedras e moitas ---------- */
export function fazerEnfeites() {
  const partes = [];
  const pedra = (x, z, a, b, c) => { const g = new T.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(a, b, c); g.rotateY(x); mover(g, x, alturaEm(x, z) + b * 0.25, z);
    partes.push(pintar(g, (px, py, pz, nx, ny) => cor('#97A4AB').lerp(cor('#C2CBCF'), suave(0.2, 0.95, ny)))); };
  pedra(-5.6, 0.5, 0.72, 0.42, 0.55); pedra(-6.15, 1.25, 0.42, 0.26, 0.36); pedra(5.7, -0.5, 0.8, 0.46, 0.6); pedra(6.3, 0.35, 0.42, 0.25, 0.38);
  const moita = (x, z, r) => { const g = new T.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(1.15, 0.85, 1); mover(g, x, alturaEm(x, z) + r * 0.1, z);
    partes.push(pintar(g, (px, py, pz, nx, ny) => cor('#82B882').lerp(cor('#B4DCA3'), suave(-0.1, 0.9, ny)))); };
  moita(-3.9, -2.5, 0.62); moita(-3.3, -3.0, 0.78); moita(0.4, -3.1, 0.6); moita(1.0, -3.45, 0.72); moita(2.6, -3.0, 0.7); moita(3.3, -2.75, 0.52); moita(3.9, -3.0, 0.62);
  return new T.Mesh(juntar(partes), new T.MeshBasicMaterial({ vertexColors: true }));
}

/* ---------- conchas ---------- */
const CORES_DA_CONCHA = { azul: ['#94BCDC', '#6C9DC1', '#C3DCEE'], rosa: ['#F7BBAF', '#E69185', '#FCDAD2'], amarela: ['#F9DFA9', '#E6BC72', '#FDF0D3'] };
export function fazerConcha(nome) {
  const [CLARA, FUNDA, BRILHO] = CORES_DA_CONCHA[nome].map(cor), GOMOS = 5, U = 50, V = 12, ABRE = 1.12;
  const pos = [], cr = [], idx = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = i / U, v = j / V, gomo = Math.abs(Math.sin(u * GOMOS * Math.PI)), ang = mistura(-ABRE, ABRE, u);
    const meio = 1 - 0.16 * (ang / ABRE) ** 2, R = meio * (0.86 + 0.14 * Math.pow(gomo, 0.6));
    const r = v * R, corpo = 0.34 * Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.06)) * Math.cos(ang * 0.8), nervura = 0.07 * gomo * v;
    pos.push(Math.sin(ang) * r, Math.cos(ang) * r, corpo + nervura);
    const sulco = 1 - suave(0.1, 0.42, gomo), borda = suave(0.9, 0.98, v), f = Math.max(sulco * suave(0.12, 0.3, v), borda);
    const c = CLARA.clone().lerp(FUNDA, 0.85 * f).lerp(BRILHO, 0.8 * suave(0.55, 0.9, gomo) * suave(0.5, 0.66, v) * (1 - suave(0.76, 0.88, v)) * (u < 0.62 ? 1 : 0));
    cr.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, L = U + 1; idx.push(a, a + 1, a + L, a + 1, a + L + 1, a + L); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(cr), 3));
  g.setIndex(idx); g.computeVertexNormals();
  const pe = new T.SphereGeometry(0.2, 12, 8); pe.scale(1.7, 0.62, 0.55); mover(pe, 0, 0.03, 0.05); pintar(pe, FUNDA.clone().lerp(CLARA, 0.55), false);
  const m = new T.Mesh(juntar([g, pe]), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true }));
  m.scale.setScalar(0.78);
  m.rotation.order = 'YXZ'; m.rotation.x = -0.62; // deitada na areia, virada para quem olha
  const grupo = new T.Group(), sombra = fazerSombra(0.72, 0.34);
  sombra.position.set(0, 0.02, -0.12);
  grupo.add(m, sombra);
  return { grupo, corpo: m, sombra };
}

/* ---------- Lume ---------- */
export function fazerLume() {
  const R = 0.86, CY = R * 1.27, PELE = cor('#FBB371'), FUNDA = cor('#F49A5B'), partes = [];
  const naCabeca = (guina, sobe, raio) => new T.Vector3(Math.sin(guina) * Math.cos(sobe), Math.sin(sobe), Math.cos(guina) * Math.cos(sobe)).multiplyScalar(raio).setY(CY + Math.sin(sobe) * raio);
  const cabeca = new T.SphereGeometry(R, 36, 26), p = cabeca.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / R, a = 1 - 0.2 * suave(0.25, 1, -y); p.setXYZ(i, p.getX(i) * a, p.getY(i) * (y < 0 ? 0.96 : 1.02), p.getZ(i) * a); }
  cabeca.computeVertexNormals(); mover(cabeca, 0, CY, 0);
  partes.push(pintar(cabeca, (x, y) => FUNDA.clone().lerp(PELE, suave(CY - R, CY - R * 0.35, y)), false));

  /** Mancha colada na cabeça (brilho e bochecha), como na figura. */
  const mancha = (guina, sobe, a, b, gira, c, folga) => {
    const V = 22, ps = [], ix = [], centro = new T.Vector3(guina, sobe, 0);
    const ponto = (du, dv) => { const q = naCabeca(centro.x + du / Math.cos(sobe), centro.y + dv, R * folga); const k = (q.y - CY); q.y = CY + k * (k < 0 ? 0.96 : 1.02); ps.push(q.x, q.y, q.z); };
    ponto(0, 0);
    [0.5, 1].forEach(f => { for (let v = 0; v < V; v++) { const t = v / V * Math.PI * 2, x = Math.cos(t) * a * f, y = Math.sin(t) * b * f; ponto(x * Math.cos(gira) - y * Math.sin(gira), x * Math.sin(gira) + y * Math.cos(gira)); } });
    for (let v = 0; v < V; v++) { const n = (v + 1) % V; ix.push(0, 1 + v, 1 + n, 1 + v, 1 + V + v, 1 + n, 1 + n, 1 + V + v, 1 + V + n); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
    partes.push(pintar(g, c, false));
  };
  mancha(-0.42, 0.62, 0.36, 0.20, 0.55, cor('#FDC68F'), 1.006);
  mancha(-0.86, 0.22, 0.075, 0.085, 0, cor('#FDC68F'), 1.006);
  mancha(-0.74, -0.33, 0.125, 0.072, 0, cor('#FBABA0'), 1.008);
  mancha(0.74, -0.33, 0.125, 0.072, 0, cor('#FBABA0'), 1.008);

  // olhos: branco saltado, íris castanha mais clara embaixo, pupila funda e dois pontos de luz. Peça à parte, para piscar.
  const YO = CY - 0.02, partesDoOlho = [];
  const bolinha = (guina, sobe, raio, larg, grosso, c) => {
    const g = new T.SphereGeometry(larg, 16, 10), q = naCabeca(guina, sobe, raio);
    g.scale(1, 1, grosso); g.lookAt(naCabeca(guina, sobe, 1).setY(Math.sin(sobe)));
    partesDoOlho.push(pintar(mover(g, q.x, q.y - YO, q.z), c, false));
  };
  const IRIS_BAIXO = cor('#C27C45'), IRIS_ALTO = cor('#6A3A20');
  [-1, 1].forEach(l => {
    bolinha(l * 0.47, -0.02, R * 0.97, 0.198, 0.42, cor('#FFFFFF'));
    bolinha(l * 0.455, -0.02, R * 1.028, 0.152, 0.36, (x, y) => IRIS_BAIXO.clone().lerp(IRIS_ALTO, suave(-0.12, 0.09, y)));
    bolinha(l * 0.452, -0.012, R * 1.068, 0.098, 0.30, cor('#2B150C'));
    bolinha(l * 0.452 + 0.062, 0.062, R * 1.092, 0.052, 0.4, cor('#FFFFFF'));
    bolinha(l * 0.452 - 0.066, -0.088, R * 1.086, 0.025, 0.4, cor('#FFF3E2'));
  });
  // olho fechado: um arquinho calmo, como no Lume dormindo do jogo (risco reto pareceria bravo)
  const fechados = [-1, 1].map(l => {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1; pts.push(naCabeca(l * 0.465 + t * 0.15, 0.01 - 0.085 * (1 - t * t), R * 1.012)); }
    const pontas = [pts[0], pts[8]].map(q => mover(new T.SphereGeometry(0.02, 6, 5), q.x, q.y, q.z));
    return juntar([new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, 0.02, 6), ...pontas].map(g => pintar(g, cor('#7A4A2D'), false)));
  });
  const boca = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1; boca.push(naCabeca(t * 0.115, -0.125 - 0.062 * (1 - t * t), R * 1.008)); }
  partes.push(pintar(new T.TubeGeometry(new T.CatmullRomCurve3(boca), 12, 0.017, 6), cor('#7A4A2D'), false));
  [boca[0], boca[8]].forEach(q => { const b = new T.SphereGeometry(0.017, 6, 5); partes.push(pintar(mover(b, q.x, q.y, q.z), cor('#7A4A2D'), false)); });
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  const corpo = new T.Mesh(juntar(partes), material);
  const matOlhos = new T.MeshBasicMaterial({ vertexColors: true }), olhos = new T.Mesh(juntar(partesDoOlho), matOlhos);
  olhos.position.y = YO;
  const palpebras = new T.Mesh(juntar(fechados), matOlhos); palpebras.visible = false; corpo.add(olhos, palpebras);

  // oito braços iguais, uma peça repetida: desce, encosta na areia e enrola a ponta
  const pts = [[0.10, 0.62], [0.42, 0.40], [0.72, 0.19], [1.02, 0.155], [1.27, 0.27], [1.31, 0.47], [1.17, 0.54]].map(([x, y]) => new T.Vector3(x * R, y * R, 0));
  const curva = new T.CatmullRomCurve3(pts), N = 18, M = 9, ps = [], cs = [], ix = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curva.getPoint(t), d = curva.getTangent(t), nx = -d.y, ny = d.x;
    const g = mistura(0.30, 0.115, suave(0, 0.95, t)) * R * (i === N ? 0.02 : Math.min(1, Math.sqrt(1 - Math.max(0, (t - 0.93) / 0.07) ** 2) + 0.05));
    for (let j = 0; j <= M; j++) {
      const a = j / M * Math.PI * 2, alto = Math.cos(a);
      const y = Math.max(0.012, c.y + ny * alto * g);
      ps.push(c.x + nx * alto * g, y, Math.sin(a) * g * 1.12);
      const q = FUNDA.clone().lerp(PELE, suave(-0.35, 0.35, alto)); cs.push(q.r, q.g, q.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, L = M + 1; ix.push(a, a + L, a + 1, a + 1, a + L, a + L + 1); }
  const gb = new T.BufferGeometry(); gb.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); gb.setAttribute('color', new T.BufferAttribute(new Float32Array(cs), 3)); gb.setIndex(ix); gb.computeVertexNormals();
  const matBraco = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const bracos = new T.InstancedMesh(gb, matBraco, 8); bracos.frustumCulled = false;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), zero = new T.Vector3(), esc = new T.Vector3(1, 1, 1);
  const posar = (passo, forca) => {
    for (let i = 0; i < 8; i++) {
      const s = Math.sin(passo + (i % 2) * Math.PI) * forca;
      e.set(0, Math.PI / 8 + i * Math.PI / 4 + s * 0.10, Math.max(0, s) * 0.13);
      m4.compose(zero, q4.setFromEuler(e), esc); bracos.setMatrixAt(i, m4);
    }
    bracos.instanceMatrix.needsUpdate = true;
    corpo.position.y = Math.abs(Math.sin(passo)) * 0.045 * forca;
  };
  posar(0, 0);
  const grupo = new T.Group(), sombra = fazerSombra(1.42, 0.4); sombra.position.y = 0.015;
  const vira = new T.Group(); vira.add(corpo, bracos); grupo.add(vira, sombra);
  return { grupo, vira, posar, sombra,
    /** 1 = olho aberto, 0 = fechado (o arquinho). */
    abrirOlhos(a) { olhos.visible = a > 0.3; palpebras.visible = !olhos.visible; olhos.scale.y = a; },
    opacidade(o) { [material, matBraco, matOlhos].forEach(m => { m.transparent = o < 1; m.opacity = o; }); sombra.material.opacity = o; grupo.visible = o > 0.01; } };
}
