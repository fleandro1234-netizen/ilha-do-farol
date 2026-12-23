// Os cantos do mundo: a ilha inteira (abertura e mapa) e a praia (as demais telas da criança). Cada canto é uma cena com a sua câmera.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, manchas, sorte, pintar, juntar, mover, malha, grade, tubo, parada, fazerSombra } from './pintura.js';
import { porLente, naTela } from './contas.js';
import { fazerFarol, fazerConcha } from './coisas.js';

function comLuz(cena) {
  cena.add(new T.HemisphereLight('#FFFFFF', '#F7EAD6', 2.55));
  const sol = new T.DirectionalLight('#FFFFFF', 0.7); sol.position.set(-4.5, 7.5, 5.5); cena.add(sol);
  cena.background = cor('#EAF3F2');
  return cena;
}
const corEntre = passos => { const p = passos.map(([t, h]) => [t, cor(h)]); return t => {
  let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++;
  return p[i][1].clone().lerp(p[i + 1][1], Math.min(1, Math.max(0, (t - p[i][0]) / (p[i + 1][0] - p[i][0]))));
}; };
const nuvem = (partes, x, y, z, s) => [[0, 0, 1], [1.05, -0.12, 0.72], [-1.0, -0.1, 0.66], [0.45, 0.3, 0.7], [1.75, -0.24, 0.42], [-1.65, -0.22, 0.4]].forEach(([a, b, r]) => {
  const n = new T.SphereGeometry(r * s, 12, 7); n.scale(1.25, 0.62, 0.6); mover(n, x + a * s * 1.5, y + b * s, z);
  partes.push(pintar(n, (px, py) => cor('#DDEDEF').lerp(cor('#FFFFFF'), suave(y - 0.5 * s, y + 0.2 * s, py)), false));
});
const pedra = (partes, x, y, z, a, b, c) => { const g = new T.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(a, b, c); g.rotateY(x); mover(g, x, y + b * 0.25, z);
  partes.push(pintar(g, (px, py, pz, nx, ny) => cor('#97A4AB').lerp(cor('#C2CBCF'), suave(0.2, 0.95, ny)))); };
const moita = (partes, x, y, z, r) => { const g = new T.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(1.15, 0.85, 1); mover(g, x, y + r * 0.1, z);
  partes.push(pintar(g, (px, py, pz, nx, ny) => cor('#82B882').lerp(cor('#B4DCA3'), suave(-0.1, 0.9, ny)))); };

/* ============================================================
   A ilha inteira
   ============================================================ */
const LARGO = 1.18, FUNDO = 0.86;
const beira = ang => 6.3 + 0.42 * Math.sin(2 * ang + 0.7) + 0.22 * Math.sin(3 * ang + 1.1) + 0.12 * Math.sin(5 * ang);
const FAROL = { x: -1.7, z: -2.3 };
/** 0 no meio da ilha, 1 na beira da água. */
function quanto(x, z) { const X = x / LARGO, Z = z / FUNDO; return Math.hypot(X, Z) / beira(Math.atan2(Z, X)); }
function morro(x, z) {
  const a = (x - FAROL.x) / 2.5, b = (z - FAROL.z) / 1.6, c = (x - 2.9) / 2.0, d = (z + 2.7) / 1.1;
  return 0.95 * Math.exp(-(a * a + b * b)) + 0.62 * Math.exp(-(c * c + d * d));
}
function alturaEm(x, z) {
  const t = quanto(x, z), praia = t <= 1 ? 0.34 * (1 - t) + 0.24 * (1 - suave(0.35, 0.92, t)) : -(t - 1) * 1.7;
  return praia + morro(x, z) * (1 - suave(0.75, 1, t));
}
/** Deita uma peça chata na inclinação do chão. */
function deitar(m, x, z) {
  const d = 0.35, n = new T.Vector3(alturaEm(x - d, z) - alturaEm(x + d, z), 2 * d, alturaEm(x, z - d) - alturaEm(x, z + d)).normalize();
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), n);
}
/** Pintura vista de cima: areia, areia molhada e grama, com a borda mais escura da aquarela. */
function pinturaDaIlha(lado, meia) {
  const tela = document.createElement('canvas'); tela.width = tela.height = lado;
  const c2 = tela.getContext('2d'), img = c2.createImageData(lado, lado), d = img.data;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A1 = rgb('#F9EED6'), A2 = rgb('#EEDDB6'), MOLHADA = rgb('#DDCBA0'), AGUA = rgb('#BBDCD8'), G1 = rgb('#B9DBAA'), G2 = rgb('#93C28D'), GB = rgb('#7FB07C'), q3 = [0, 0, 0];
  const vai = (alvo, t) => { for (let k = 0; k < 3; k++) q3[k] = mistura(q3[k], alvo[k], t); };
  for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
    const x = (i / (lado - 1) * 2 - 1) * meia, z = (j / (lado - 1) * 2 - 1) * meia, t = quanto(x, z), m = manchas(x * 0.75 + 20, z * 0.75 + 7), k = (j * lado + i) * 4;
    for (let q = 0; q < 3; q++) q3[q] = mistura(A1[q], A2[q], suave(0.25, 0.75, m));
    vai(MOLHADA, 0.85 * suave(0.86, 0.97, t + (m - 0.5) * 0.06)); vai(AGUA, suave(1.0, 1.12, t));
    const g = morro(x, z) + (m - 0.5) * 0.16, dentro = suave(0.27, 0.31, g);
    if (dentro > 0) {
      const w = manchas(x * 0.9 + 3, z * 0.9 + 40);
      vai([0, 1, 2].map(q => mistura(G1[q], G2[q], suave(0.2, 0.8, w))), dentro);
      vai(GB, 0.75 * dentro * (1 - suave(0.31, 0.40, g))); // borda onde a tinta junta
    }
    const grao = (sorte(i, j) - 0.5) * 5;
    d[k] = q3[0] + grao; d[k + 1] = q3[1] + grao; d[k + 2] = q3[2] + grao; d[k + 3] = 255;
  }
  c2.putImageData(img, 0, 0);
  const tx = new T.CanvasTexture(tela); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}
const VOLTAS = 84;
/** Anéis em volta do contorno da ilha, de t0 a t1 (1 = beira da água). */
function anelDaBeira(t0, t1, aneis, y, corDe) {
  const pos = [], cr = [], idx = [], L = VOLTAS + 1;
  for (let a = 0; a <= aneis; a++) {
    const f = a / aneis, t = t0 * Math.pow(t1 / t0, f);
    for (let v = 0; v <= VOLTAS; v++) {
      const ang = v / VOLTAS * Math.PI * 2, longe = suave(1.5, 5, t), r = t * mistura(beira(ang), 6.3, longe);
      pos.push(Math.cos(ang) * r * mistura(LARGO, 1, longe), y, Math.sin(ang) * r * mistura(FUNDO, 1, longe)); cr.push(...corDe(t, f));
    }
  }
  for (let a = 0; a < aneis; a++) for (let v = 0; v < VOLTAS; v++) { const i = a * L + v; idx.push(i, i + 1, i + L, i + 1, i + L + 1, i + L); }
  return malha(pos, idx, cr, corDe(1, 0).length);
}
let chaoPronto = null;
/** Chão, mar, espuma e céu da ilha, feitos uma vez e usados na abertura e no mapa. */
function chaoDaIlha() {
  if (!chaoPronto) {
    const ANEIS = 30, meia = 10, pos = [], uv = [], idx = [], L = VOLTAS + 1;
    for (let a = 0; a <= ANEIS; a++) for (let v = 0; v <= VOLTAS; v++) {
      const ang = v / VOLTAS * Math.PI * 2, r = a / ANEIS * 1.3 * beira(ang), x = Math.cos(ang) * r * LARGO, z = Math.sin(ang) * r * FUNDO;
      pos.push(x, alturaEm(x, z), z); uv.push((x / meia + 1) / 2, 1 - (z / meia + 1) / 2);
    }
    for (let a = 0; a < ANEIS; a++) for (let v = 0; v < VOLTAS; v++) { const i = a * L + v; idx.push(i, i + 1, i + L, i + 1, i + L + 1, i + L); }
    const g = malha(pos, idx); g.computeVertexNormals();
    pintar(g, (x, y, z) => { const s = 1.02 - 0.20 * Math.exp(-((x - FAROL.x) ** 2 + (z - FAROL.z) ** 2) / 2.2); return new T.Color(s, s, s); });
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
    const agua = corEntre([[0.9, '#DDF1EE'], [1.08, '#CBE8E6'], [1.35, '#BAE1E2'], [2.2, '#B0DBDE'], [5, '#BCE1E4'], [11, '#D6ECED']]), branco = cor('#FFFFFF');
    const espuma = (t, larg, forca) => anelDaBeira(t - larg, t + larg, 4, 0.012, (_, f) => [branco.r, branco.g, branco.b, forca * Math.sin(Math.PI * f)]);
    const ceu = new T.SphereGeometry(72, 24, 14); pintar(ceu, (x, y) => cor('#EDF6F4').lerp(cor('#C9E5EC'), suave(0, 40, y)), false);
    const longe = []; nuvem(longe, 9, 4.9, -46, 0.95); nuvem(longe, 17, 6.4, -48, 0.7); nuvem(longe, 38, 6.2, -34, 0.9); nuvem(longe, -41, 6.4, -30, 0.95); nuvem(longe, -13, 6.2, -47, 0.8);
    [[-34, -44, 13, 4.2], [-24, -46, 9, 2.6], [31, -45, 12, 3.6], [43, -42, 11, 4.6], [22, -47, 7, 1.9]].forEach(([x, z, a, b]) => {
      const c = new T.SphereGeometry(1, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2); c.scale(a, b, 3); mover(c, x, -0.1, z); longe.push(pintar(c, (px, py) => cor('#C3DECF').lerp(cor('#A9D1B4'), suave(0, b, py)), false)); });
    const cores = new T.MeshBasicMaterial({ vertexColors: true }), vidro = () => new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    chaoPronto = { ilha: [g, new T.MeshBasicMaterial({ map: pinturaDaIlha(512, meia), vertexColors: true })], mar: [anelDaBeira(0.9, 11, 14, 0, t => { const c = agua(t); return [c.r, c.g, c.b]; }), cores],
      espuma1: [espuma(1.035, 0.03, 0.85), vidro()], espuma2: [espuma(1.17, 0.022, 0.5), vidro()], longe: [juntar(longe), cores], ceu: [ceu, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false })] };
  }
  const grupo = new T.Group(), m = {};
  for (const [nome, [g, mat]] of Object.entries(chaoPronto)) { m[nome] = new T.Mesh(g, mat); grupo.add(m[nome]); }
  m.espuma1.renderOrder = m.espuma2.renderOrder = 1; m.ceu.renderOrder = 0.5;
  let mare = 0;
  return { grupo, ondular(dt) {
    mare += dt; const k = 0.5 - 0.5 * Math.cos(mare * Math.PI * 2 / 11); // uma onda a cada 11 segundos
    m.espuma1.scale.set(1 + 0.022 * k, 1, 1 + 0.022 * k); m.espuma2.scale.set(1 - 0.02 * k, 1, 1 - 0.02 * k);
    m.espuma1.material.opacity = 1 - 0.35 * k; m.espuma2.material.opacity = 0.55 + 0.45 * k;
  } };
}

const P = new T.Vector3();
/** Afasta a câmera e desloca a lente até os pontos caberem em {x0, x1, y0, y1} (pixels). Ponto: [x, y, z, folga dos lados, folga embaixo]. */
function caber(camera, alvo, sobe, tela, pontos, area, { min = 8, max = 40, colaEmbaixo = true } = {}) {
  camera.aspect = tela.l / tela.a;
  let cx = 0, cy = 0;
  for (let d = min; d <= max; d += 0.25) {
    camera.position.set(alvo.x, alvo.y + Math.sin(sobe) * d, alvo.z + Math.cos(sobe) * d); camera.lookAt(alvo); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y, z, lados = 0, embaixo = 0] of pontos) { const q = naTela(camera, P.set(x, y, z), tela); x0 = Math.min(x0, q.x - lados); x1 = Math.max(x1, q.x + lados); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + embaixo); }
    cx = (area.x0 + area.x1) / 2 - (x0 + x1) / 2; cy = colaEmbaixo ? area.y1 - y1 : (area.y0 + area.y1) / 2 - (y0 + y1) / 2;
    if (x1 - x0 <= area.x1 - area.x0 && y1 - y0 <= area.y1 - area.y0) break;
  }
  const e = camera.projectionMatrix.elements; e[8] -= cx * 2 / tela.l; e[9] += cy * 2 / tela.a;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/** Canto da abertura: o farol no morro, o Lume na areia, três conchas. O farol e o Lume têm lugar fixo no mundo. */
export function fazerCantoDaIlha() {
  const cena = comLuz(new T.Scene()), camera = new T.PerspectiveCamera(34, 1, 0.5, 130), chao = chaoDaIlha(), enfeites = [];
  [[-5.6, 0.5, 0.72, 0.42, 0.55], [-6.15, 1.25, 0.42, 0.26, 0.36], [5.7, -0.5, 0.8, 0.46, 0.6], [6.3, 0.35, 0.42, 0.25, 0.38]].forEach(([x, z, a, b, c]) => pedra(enfeites, x, alturaEm(x, z), z, a, b, c));
  [[-3.9, -2.5, 0.62], [-3.3, -3.0, 0.78], [0.4, -3.1, 0.6], [1.0, -3.45, 0.72], [2.6, -3.0, 0.7], [3.3, -2.75, 0.52], [3.9, -3.0, 0.62]].forEach(([x, z, r]) => moita(enfeites, x, alturaEm(x, z), z, r));
  const conchas = [['azul', -3.6, 2.3], ['rosa', 4.35, 1.5], ['amarela', -0.9, 3.4]].map(([nome, x, z], i) => { const c = fazerConcha(nome); c.objeto.position.set(x, alturaEm(x, z) + 0.02, z); c.objeto.scale.setScalar(0.62); c.objeto.rotation.y = [0.25, -0.3, 0.1][i]; return c.objeto; });
  cena.add(chao.grupo, parada(enfeites), ...conchas);
  const LUME = { x: 1.7, z: 1.75, escala: 1.28 };
  return { nome: 'ilha', cena, camera,
    fixo: { lume: { ...LUME, y: alturaEm(LUME.x, LUME.z) }, farol: { ...FAROL, y: alturaEm(FAROL.x, FAROL.z) - 0.06, escala: 1 } },
    enquadrar({ l, a, alto }) {
      const em_pe = l / a < 0.95, topo = FAROL.z, y = alturaEm(FAROL.x, FAROL.z);
      camera.fov = em_pe ? 40 : 30;
      const larg = em_pe ? 4.1 : 5.2;
      caber(camera, new T.Vector3(0, 1.1, 0.4), em_pe ? 0.4 : 0.27, { l, a },
        [[FAROL.x, y + 5.5, topo], [-larg, 0.3, 1.2], [larg, 0.3, 1.2], [0, 0.1, em_pe ? 4.4 : 3.6]], { x0: 12, x1: l - 12, y0: alto, y1: a - 12 });
    },
    animar: chao.ondular };
}

/* ============================================================
   A praia: vista da areia para o mar
   ============================================================ */
const OLHO = 3, PERTO = 12; // altura da câmera e distância dela até a beira de baixo do palco
/** Linha da água: vai e vem de leve de um lado para o outro. */
const linhaDaAgua = x => -29.5 + 1.1 * Math.sin(x * 0.11 + 0.4) + 0.5 * Math.sin(x * 0.27 + 1);

function palmeira() {
  const partes = [], TRONCO = cor('#C39A6B'), CLARO = cor('#DDBB8E');
  const pts = [[0, 0, 0], [0.18, 1.5, 0], [0.62, 3.1, 0], [1.35, 4.6, 0]].map(p => new T.Vector3(...p));
  partes.push(tubo(pts, t => mistura(0.3, 0.17, t), (alto, t) => TRONCO.clone().lerp(CLARO, 0.5 + 0.5 * Math.sin(t * 46) * 0.6 + alto * 0.15), { N: 30, M: 8 }));
  const TOPO = [1.38, 4.62, 0];
  for (let i = 0; i < 8; i++) {
    const ang = i / 8 * Math.PI * 2 + 0.3, comp = 2.15 + 0.25 * (i % 2);
    const f = grade(4, 9, (u, v) => { // folha: uma fita larga no meio, que dobra para baixo
      const larg = 0.42 * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) * (u - 0.5) * 2, r = v * comp;
      return [Math.cos(ang) * r - Math.sin(ang) * larg, 0.55 * Math.sin(v * 2.1) - 1.15 * v * v - Math.abs(u - 0.5) * 0.34, Math.sin(ang) * r + Math.cos(ang) * larg];
    });
    partes.push(pintar(mover(f, ...TOPO), (x, y, z, nx, ny) => cor('#6FAE74').lerp(cor('#A6D596'), suave(-1.4, 0.6, y - TOPO[1]) * 0.7 + 0.3 * Math.abs(ny)), false));
  }
  [[-0.16, 0.14], [0.2, 0.1], [0.02, -0.2]].forEach(([x, z]) => partes.push(pintar(mover(new T.SphereGeometry(0.17, 10, 8), TOPO[0] + x, TOPO[1] - 0.16, z), cor('#A87A4E'))));
  const m = new T.Mesh(juntar(partes), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const g = new T.Group(), s = fazerSombra(1.25, 0.3); s.position.y = 0.03; g.add(m, s);
  return g;
}

export function fazerCantoDaPraia() {
  const cena = comLuz(new T.Scene()), camera = new T.PerspectiveCamera(30, 1, 3, 6500);
  camera.position.set(0, OLHO, PERTO); camera.updateMatrixWorld();
  // areia: lisa onde as figuras pisam, com ondinhas de duna só nos lados e perto da água
  const areia = grade(46, 34, (u, v) => {
    const x = mistura(-46, 46, u), z = mistura(3, -36, Math.pow(v, 0.8)), beirada = linhaDaAgua(x) + 3;
    const duna = 0.5 * suave(9, 20, Math.abs(x)) * suave(-2, -12, z) * suave(-26, -18, z) * (0.7 + 0.6 * manchas(x * 0.2, z * 0.2));
    return [x, z < beirada ? -0.02 * (beirada - z) : duna, z];
  });
  pintar(areia, (x, y, z) => {
    const m = manchas(x * 0.16 + 5, z * 0.22 + 3), c = cor('#F1E3C4').lerp(cor('#FAF0DC'), 0.75 * suave(-6, -24, z) + 0.35 * suave(0.5, 0.75, m) * suave(1, -8, z));
    return c.lerp(cor('#E6D5AE'), 0.8 * suave(linhaDaAgua(x) + 5, linhaDaAgua(x) + 1.2, z)); // areia molhada
  }, false);
  const agua = corEntre([[0, '#D3EDEA'], [8, '#C4E5E4'], [40, '#B7DEDF'], [200, '#AFD9DB'], [5200, '#B4DADC']]);
  const mar = grade(46, 16, (u, v) => { const longe = Math.pow(v, 4.2) * 5200, larg = 60 + longe * 1.4; return [mistura(-larg, larg, u), -0.06, linhaDaAgua(mistura(-60, 60, u)) + 2 - longe]; });
  pintar(mar, (x, y, z) => agua(Math.max(0, -28 - z)), false);
  const fita = (perto, largo, forca) => {
    const g = grade(60, 4, (u, v) => { const x = mistura(-46, 46, u); return [x, -0.03, linhaDaAgua(x) + perto - largo * v]; }), B = cor('#FFFFFF'), n = g.attributes.position.count, cr = [];
    for (let i = 0; i < n; i++) cr.push(B.r, B.g, B.b, forca * Math.sin(Math.PI * Math.floor(i / 61) / 4));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(cr), 4)); g.deleteAttribute('normal');
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); m.renderOrder = 1; return m;
  };
  const espuma1 = fita(1.4, 3.4, 1), espuma2 = fita(-5, 4.5, 0.6);
  const ceu = grade(1, 8, (u, v) => [mistura(-9000, 9000, u), mistura(-20, 5200, v * v), -6000]);
  pintar(ceu, (x, y) => cor('#EFF8F6').lerp(cor('#D3EAEE'), suave(0, 1900, y)), false);
  const basico = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const fundoDoCeu = new T.Mesh(ceu, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, depthWrite: false })); fundoDoCeu.renderOrder = 0.5;
  cena.add(new T.Mesh(areia, basico), new T.Mesh(mar, basico), espuma1, espuma2, fundoDoCeu);

  // longe: duas pontas de terra, com o farol pequenino na da direita, e duas nuvens. A posição acompanha a largura da tela.
  const LONGE = 420, terra = lista => { const partes = lista.map(([x, a, b]) => { const c = new T.SphereGeometry(1, 26, 7, 0, Math.PI * 2, 0, Math.PI / 2); c.scale(a, b, 12); mover(c, x, -0.3, 0);
    return pintar(c, (px, py) => cor('#BFDDC2').lerp(cor('#A4D0AE'), suave(0, b, py)), false); }); return parada(partes); };
  const esquerda = new T.Group(), direita = new T.Group(), farolzinho = fazerFarol(); farolzinho.aneis(null);
  farolzinho.objeto.scale.setScalar(5.4); farolzinho.objeto.position.set(-34, 13.5, 8); // na encosta, inteiro na tela
  esquerda.add(terra([[-18, 58, 25], [30, 44, 14]])); direita.add(terra([[20, 58, 24], [-32, 42, 15]]), farolzinho.objeto);
  const nuvens = [[-0.52, 0.42, 9], [0.45, 0.72, 11]].map(([x, y, s]) => { const p = []; nuvem(p, 0, 0, 0, s); const m = parada(p); m.userData = { x, y }; return m; });
  cena.add(esquerda, direita, ...nuvens);
  // perto: palmeira de um lado, pedras e capim do outro, sempre na beira da tela
  const coqueiro = palmeira(), cantoDireito = [], g = new T.Group();
  pedra(cantoDireito, 0, 0, 0, 1.05, 0.72, 0.8); pedra(cantoDireito, -1.15, 0, 0.55, 0.55, 0.36, 0.48); pedra(cantoDireito, 0.95, 0, 0.7, 0.5, 0.3, 0.42);
  moita(cantoDireito, 1.35, 0, -0.5, 0.62); moita(cantoDireito, 2.1, 0, -0.2, 0.74);
  const sombra = fazerSombra(2.0, 0.26); sombra.scale.z = 0.6; sombra.position.set(0.3, 0.03, 0.15); g.add(parada(cantoDireito), sombra);
  cena.add(coqueiro, g);

  let mare = 0;
  return { nome: 'praia', cena, camera, fixo: null,
    /** @param tela {l, a, horizonte} pixels, com o horizonte já somado ao que há acima do palco */
    enquadrar({ l, a, horizonte }) {
      const foco = (a - horizonte) * PERTO / OLHO, meia = l / 2 / foco; // meia = metade da largura, por unidade de distância
      porLente(camera, { l, a, horizonte, foco });
      const z = PERTO - LONGE, k = Math.min(1.5, Math.max(0.55, meia * LONGE / 240));
      [[esquerda, -1], [direita, 1]].forEach(([o, lado]) => { o.position.set(lado * meia * LONGE, 0, z); o.scale.setScalar(k); });
      nuvens.forEach(n => { n.position.set(n.userData.x * meia * LONGE, OLHO + horizonte * n.userData.y / foco * LONGE, z - 20); n.scale.setScalar(k); });
      const beiraEm = d => meia * d;
      coqueiro.position.set(-beiraEm(27) + Math.min(1.6, meia * 3), 0, PERTO - 27); g.position.set(beiraEm(23) - Math.min(1.5, meia * 3), 0, PERTO - 23);
    },
    farolzinho(v) { farolzinho.objeto.visible = v; },
    animar(dt) {
      mare += dt; const k = 0.5 - 0.5 * Math.cos(mare * Math.PI * 2 / 11);
      espuma1.position.z = 1.5 * k; espuma2.position.z = 2.2 * k; espuma1.material.opacity = 1 - 0.3 * k; espuma2.material.opacity = 0.45 + 0.55 * k;
    } };
}

/* ============================================================
   O mapa: a mesma ilha, vista de mais alto, com os lugares em cima
   ============================================================ */
/** Espaço da placa com o nome, embaixo do lugar, e largura dela, em pixels. */
export const PLACA = 46;
export const larguraDaPlaca = l => Math.round(Math.min(172, Math.max(104, l * 0.165)));
const PE_DO_LUGAR = 0.75;
/** @param lugares {[id]: {x, z, alto, fazer()}} */
export function fazerCantoDoMapa(lugares) {
  const cena = comLuz(new T.Scene()), camera = new T.PerspectiveCamera(28, 1, 0.5, 130), chao = chaoDaIlha(), postos = {};
  for (const [id, L] of Object.entries(lugares)) {
    const o = L.fazer(), y = alturaEm(L.x, L.z), s = fazerSombra(1.25, 0.28); o.position.set(L.x, y, L.z); s.position.set(L.x, y + 0.03, L.z); deitar(s, L.x, L.z);
    postos[id] = { x: L.x, y, z: L.z, alto: L.alto, partes: [o, s] }; cena.add(o, s);
  }
  cena.add(chao.grupo);
  let abertos = [];
  return { nome: 'mapa', cena, camera, fixo: null, animar: chao.ondular,
    /** Só os lugares que a profissional abriu aparecem. */
    abrir(ids) { abertos = ids; for (const [id, p] of Object.entries(postos)) p.partes.forEach(o => { o.visible = ids.includes(id); }); },
    enquadrar({ l, a, alto, beira = 0 }) {
      const em_pe = l / a < 0.95, meia = larguraDaPlaca(l) / 2; camera.fov = 28;
      const pontos = Object.values(postos).flatMap(p => [[p.x, p.y + p.alto, p.z, meia, 0], [p.x, p.y, p.z + PE_DO_LUGAR, meia, PLACA]]);
      caber(camera, new T.Vector3(0, 0.4, 0.2), em_pe ? 1.0 : 0.86, { l, a }, pontos, { x0: 6, x1: l - 6, y0: alto + 6, y1: a - beira - 8 }, { min: 9, max: 60, colaEmbaixo: false });
    },
    /** Onde cada lugar aparece, em pixels: meio, alto e pé. */
    naTela(tela) {
      return Object.fromEntries(abertos.map(id => { const p = postos[id], pe = naTela(camera, P.set(p.x, p.y, p.z + PE_DO_LUGAR), tela), topo = naTela(camera, P.set(p.x, p.y + p.alto, p.z), tela);
        return [id, { x: pe.x, pe: pe.y, alto: topo.y }]; }));
    } };
}
