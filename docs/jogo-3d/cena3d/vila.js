// A Vila Conversa e a Oficina: a barraca, a bancada, o caixote onde as coisas ficam e as coisas que se pedem ou se recusam.
// Peixe, bola, estrela, alga e baú seguem os pixels das figuras de docs/jogo/img, como os amigos.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, pintar, juntar, mover, caixa, tubo, fazerSombra } from './pintura.js';
import { mancha } from './rosto.js';
import { bola, rolo, emenda } from './massa.js';
import { mesa, bicho } from './amigos.js';
import { fazerConcha } from './coisas.js';
import { toldo, oficina, redondo, peca, daFrente } from './lugares3d.js';

/** Quanto a barraca e a bancada ficam atrás do amigo, na mesma medida delas (altura 2): a tartaruga cabe na frente. */
const UM_PASSO = 1.15;
const quieta = (objeto, altura, frente, mais = {}) => ({ objeto, altura, frente, posar: () => false, ...mais });
const macia = g => new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
/** Junta a malha com a sombra dela no chão. */
const comSombra = (m, rx, rz, x = 0, z = 0) => { const o = new T.Group(), s = fazerSombra(1, 0.34); s.scale.set(rx, 1, rz); s.position.set(x, 0.015, z); o.add(m, s); return o; };

/* ---------- peixe ---------- */
let peixePronto = null;
function peixe() {
  if (!peixePronto) {
    const m = mesa({ meio: 210, topo: 10, pe: 326 }), PELE = '#ABD6EA', FUNDA = '#8AC1DC', NADADEIRA = '#7DB6D1';
    const corpo = emenda(24, m.bola(163, 173, 0, 163, 127, 84), m.rolo([225, 173, 0], [318, 173, 0], 92, 36));
    [[206, 58, 76, 46, 22], [226, 293, 50, 34, -14]].forEach(([x, y, a, b, g]) => m.ovo(x, y, -8, a, b, 17, g, cor(NADADEIRA)));
    [[367, 131, 46], [367, 222, -46]].forEach(([x, y, g]) => m.ovo(x, y, 0, 69, 41, 22, g, g > 0 ? cor(PELE) : cor(FUNDA), 12, 10));
    m.casca(corpo, [170, 173, 0], (x, y, z, nx, ny, nz) => cor(FUNDA).lerp(cor(PELE), suave(326 - 268, 326 - 225, y)), { U: 30, V: 20 }).vestir(corpo);
    m.placa([[185, 165], [215, 152], [240, 150], [254, 165], [258, 190], [250, 215], [235, 227], [210, 217], [185, 200]], NADADEIRA, { N: 18, aneis: 2, folga: 2, grossa: 9 });
    m.traco([[160, 110], [177, 140], [182, 178], [176, 214], [160, 243]], 6, '#74AFCC', { M: 4, pontas: false }).traco([[6, 208], [24, 212], [44, 203]], 5, '#5E97B6', { N: 5, M: 4 });
    m.mancha(127, 208, 21, 12, '#FBB4B0', 0, 3).mancha(222, 82, 44, 8, '#E9F7FD', -28, 3).mancha(290, 126, 11, 8, '#E9F7FD', -40, 3);
    m.olho(90, 162, 36, { voltas: 20, aneis: 5 });
    peixePronto = m.pronto();
  }
  return { ...bicho(peixePronto, { sombra: [0.72, 0.42], pisa: -0.25 }), porCima: true };
}

/* ---------- bola de praia ---------- */
function bolaDePraia() {
  const gomos = [], CORAL = cor('#FB9A9C'), CREME = cor('#FFF1EF');
  for (let i = 0; i < 6; i++) gomos.push(pintar(new T.SphereGeometry(1, 5, 12, i * Math.PI / 3 + 0.35, Math.PI / 3), i % 2 ? CREME : CORAL, false));
  gomos.push(pintar(new T.SphereGeometry(1.012, 16, 2, 0, Math.PI * 2, 0, 0.3), cor('#FCC7CA'), false));
  const g = juntar(gomos), polo = new T.Vector3(0.27, 0.61, 0.745).normalize(); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), polo));
  const brilho = (x, y, a, b, gira) => mancha((dx, dy) => { const p = new T.Vector3(x + dx, y + dy, 0); p.z = Math.sqrt(Math.max(0, 1 - p.x ** 2 - p.y ** 2)); return p.multiplyScalar(1.014); }, a, b, gira, cor('#FFFFFF'));
  const tudo = juntar([g, brilho(-0.36, 0.62, 0.3, 0.13, 0.45), brilho(-0.72, 0.33, 0.07, 0.08, 0)]); tudo.translate(0, 1, 0);
  return quieta(comSombra(macia(tudo), 0.85, 0.7), 2, 0.25, { porCima: true });
}

/* ---------- estrela ---------- */
const ESTRELA = [[205, 10], [237, 28], [262, 80], [283, 124], [340, 133], [390, 140], [411, 172], [398, 200], [350, 242], [328, 274], [338, 330], [347, 375], [325, 407], [290, 400], [245, 372], [205, 357], [165, 374], [118, 405], [82, 400], [66, 370], [77, 310], [86, 272], [60, 243], [15, 202], [0, 172], [20, 143], [70, 135], [127, 126], [148, 105], [165, 50], [178, 22]];
function estrela() {
  const K = 2 / 400, CX = 206, CY = 232, N = 60, ANEIS = 5, ps = [], ix = [], volta = new T.CatmullRomCurve3(ESTRELA.map(([x, y]) => new T.Vector3((x - CX) * K, (CY - y) * K, 0)), true).getSpacedPoints(N);
  const alto = t => 0.34 * Math.sqrt(1 - t ** 3.2), base = (410 - CY) * K;
  [1, -1].forEach((lado, q) => {
    const i0 = q * (1 + ANEIS * N); ps.push(0, base, lado * alto(0));
    for (let a = 1; a <= ANEIS; a++) for (let v = 0; v < N; v++) { const t = a / ANEIS; ps.push(volta[v].x * t, volta[v].y * t + base, lado * alto(t)); }
    for (let v = 0; v < N; v++) { const n = (v + 1) % N, f = (a, b, c) => ix.push(...(lado > 0 ? [a, c, b] : [a, b, c])); f(i0, i0 + 1 + v, i0 + 1 + n); for (let a = 0; a < ANEIS - 1; a++) { const i = i0 + 1 + a * N; f(i + v, i + N + v, i + n); f(i + n, i + N + v, i + N + n); } }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
  pintar(g, (x, y, z, nx, ny, nz) => cor('#FBA04E').lerp(cor('#FFC86E'), suave(0.05, 0.6, nz + 0.4 * ny)), false);
  const brilho = (x, y, a, b, gira) => mancha((dx, dy) => { const X = (x - CX) * K + dx, Y = (CY - y) * K + dy; return new T.Vector3(X, Y + base, alto(Math.min(0.9, Math.hypot(X, Y) / 0.8)) + 0.02); }, a, b, gira, cor('#FFE9BF'));
  return quieta(comSombra(macia(juntar([g, brilho(100, 157, 0.24, 0.035, 0.1), brilho(168, 108, 0.17, 0.035, 1.15), brilho(189, 60, 0.05, 0.035, 1)])), 0.85, 0.4), 2, 0.3, { porCima: true });
}

/* ---------- alga: a única que não ganha caixote, fica na areia ---------- */
function alga() {
  const m = mesa({ meio: 159, topo: 0, pe: 419 }), CAULE = '#83B269';
  m.por(tubo([[7, 411, 0], [60, 392, 6], [115, 358, 8], [160, 316, 4], [192, 280, 0], [213, 235, -4], [222, 180, -6], [222, 100, -4]].map(q => m.V3(...q)), () => 8, () => cor(CAULE), { N: 12, M: 6 }));
  [[204, 60, -6, 60, 34, 98], [170, 150, 8, 62, 32, 133], [274, 154, 8, 62, 31, 44], [149, 237, 12, 62, 32, 118], [243, 274, 14, 58, 29, 18], [87, 303, 14, 62, 30, 112], [172, 370, 18, 59, 27, -4]].forEach(([x, y, z, a, b, gira]) => {
    m.ovo(x, y, z, a, b, 15, gira, (px, py, pz, nx, ny, nz) => cor('#8AB770').lerp(cor('#A8CF8B'), suave(0.2, 1, nz + 0.3 * ny))).vestir(m.bola(x, y, z, a, b, 15, gira));
    if (y !== 150 && y !== 237 && y !== 303) m.mancha(x + (gira > 90 ? -10 : 18), y - 14, 15, 6, '#D9F3BE', gira, 2);
  });
  return quieta(comSombra(macia(m.pronto().corpo), 0.5, 0.3, -0.35), 2, 0.12, { porCima: true });
}

/* ---------- baú ---------- */
const TABUA = '#D3936D', TABUA_FUNDA = '#B77A57', FERRO = '#FDE6C6', DENTRO = '#8F5239';
/** Tampa abaulada, com a dobradiça atrás: `abre` em radianos. */
function tampa(abre, topo, L, P) {
  const partes = [], arco = (raio, larg, c, x = 0, alto = 0.98) => { const g = new T.CylinderGeometry(raio, raio, larg, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.computeBoundingBox(); if (g.boundingBox.min.y < -0.01) g.rotateX(Math.PI / 2); if (g.boundingBox.min.y < -0.01) g.rotateX(Math.PI); g.scale(1, alto, 1); return pintar(mover(g, x, 0.03, 0), cor(c)); };
  partes.push(arco(P / 2, L, TABUA), arco(P / 2 + 0.03, 0.2, FERRO, -L / 2 + 0.09, 1), arco(P / 2 + 0.03, 0.2, FERRO, L / 2 - 0.09, 1));
  partes.push(peca(caixa(L + 0.05, 0.16, 0.05), FERRO, 0, -0.01, P / 2), peca(caixa(L + 0.05, 0.03, P + 0.04), abre ? FERRO : TABUA_FUNDA, 0, 0, 0));
  if (abre) partes.push(peca(caixa(L - 0.2, 0.02, P - 0.2), '#A9684B', 0, -0.012, 0));
  partes.forEach(g => { mover(g, 0, 0, P / 2); g.rotateX(-abre); mover(g, 0, topo, -P / 2); });
  return partes;
}
/** A câmera olha um pouco de cima: o baú, que é fundo, mostra o tampo e parece mais alto. */
const DE_CIMA = 0.21;
function bau(aberto) {
  const L = aberto ? 1.36 : 1.5, P = 1.0, H = 0.76, partes = [peca(caixa(L, H, P), TABUA), ...tampa(aberto ? 0.9 : 0, H, L, P)];
  [-1, 1].forEach(x => { [-1, 1].forEach(z => partes.push(peca(caixa(0.2, H + 0.01, 0.2), FERRO, x * (L / 2 - 0.08), 0, z * (P / 2 - 0.08)))); });
  partes.push(peca(caixa(L + 0.05, 0.14, P + 0.05), FERRO, 0, H - 0.14, 0));
  [0.17, 0.35, 0.52].forEach(y => partes.push(peca(caixa(L - 0.3, 0.022, 0.02), TABUA_FUNDA, 0, y, P / 2), peca(caixa(0.02, 0.022, P - 0.3), '#9E6546', L / 2, y, 0)));
  if (aberto) partes.push(peca(caixa(L - 0.2, 0.02, P - 0.2), DENTRO, 0, H + 0.005, 0));
  else { // cadeado, na frente
    const alca = new T.TorusGeometry(0.13, 0.036, 6, 12, Math.PI); partes.push(peca(alca, '#EFA047', -0.02, H + 0.04, P / 2 + 0.1));
    const corpo = new T.SphereGeometry(0.2, 14, 8); corpo.scale(1, 0.95, 0.42); partes.push(peca(corpo, '#FFB455', -0.02, H - 0.14, P / 2 + 0.09));
    partes.push(peca(redondo(0.045, 0.045, 0.02, 10).rotateX(Math.PI / 2), '#8E4F2E', -0.02, H - 0.1, P / 2 + 0.178), peca(caixa(0.035, 0.1, 0.02), '#8E4F2E', -0.02, H - 0.21, P / 2 + 0.17));
  }
  const m = daFrente(partes), objeto = new T.Group();
  if (aberto) { const c = fazerConcha('azul', true); c.objeto.children.slice(1).forEach(s => s.removeFromParent()); c.objeto.scale.setScalar(0.5); c.objeto.position.set(-0.02, H - 0.02, 0.05); c.objeto.rotation.y = 0.4; m.add(c.objeto); }
  // virado para a esquerda, como na figura, com o meio no lugar e a quina da frente em cima do caixote
  const GIRO = -0.62, RECUO = -0.55; let x0 = 0, x1 = 0, y0 = 0, y1 = 0; const p = m.children[0].geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * Math.cos(GIRO) + p.getZ(i) * Math.sin(GIRO), z = p.getZ(i) * Math.cos(GIRO) - p.getX(i) * Math.sin(GIRO) + RECUO, y = p.getY(i) * Math.cos(DE_CIMA) - z * Math.sin(DE_CIMA);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  m.rotation.y = GIRO; m.position.set(-(x0 + x1) / 2, 0, RECUO); objeto.add(m);
  return quieta(comSombra(objeto, 1.05, 0.75, 0, RECUO), y1 - y0, 0.3, { porCima: true }); // a altura é a que se vê, com o tampo aparecendo
}

export const COISAS = ['peixe', 'bola', 'estrela', 'alga', 'bau', 'bau-aberto'];
/** @param {'peixe'|'bola'|'estrela'|'alga'|'bau'|'bau-aberto'} nome */
export const fazerCoisa = nome => ({ peixe, bola: bolaDePraia, estrela, alga, bau: () => bau(false), 'bau-aberto': () => bau(true) })[nome]();

/* ---------- barraca, bancada e caixote ---------- */
export function fazerBarraca() {
  const MADEIRA = '#D9955F', FUNDA = '#B97648', CLARA = '#F0B27C', partes = [];
  [-1, 1].forEach(l => partes.push(peca(redondo(0.082, 0.088, 1.5, 14), MADEIRA, l * 0.94, 0.75, 0.3), peca(redondo(0.062, 0.066, 1.7, 10), FUNDA, l * 0.72, 0.85, -0.34)));
  partes.push(peca(caixa(1.74, 0.5, 0.42), '#DE9E68', 0, 0.02, 0.0), peca(caixa(1.8, 0.07, 0.1), FUNDA, 0, 0.48, 0.2), peca(caixa(1.84, 0.1, 0.7), CLARA, 0, 0.55, 0.02));
  [-1, 1].forEach(l => partes.push(peca(caixa(0.08, 0.5, 0.05), FUNDA, l * 0.8, 0.02, 0.21)));
  partes.push(...toldo(2.2, 1.93, -0.36, 0.46, 0.4, ['#4B8F8D', '#FDF0D6'], 7, 0.76, 0.24));
  const viga = redondo(0.055, 0.055, 1.7, 12); viga.rotateZ(Math.PI / 2); partes.push(peca(viga, MADEIRA, 0, 1.945, -0.34)); [-1, 1].forEach(l => partes.push(peca(new T.SphereGeometry(0.055, 10, 6), MADEIRA, l * 0.85, 1.945, -0.34)));
  return quieta(comSombra(daFrente(partes), 1.25, 0.6), 2, 0.4 + UM_PASSO);
}
export function fazerBancada() { const m = oficina(0.26); return quieta(comSombra(m, 1.2, 0.62, 0, 0.05), 1.86, 0.45 + UM_PASSO); }
/** Caixote de tamanho 1: o encaixe estica na largura das coisas e na altura em que elas ficam. Quase todo atrás delas, para o pé não passar da areia. */
export function fazerCaixote() {
  const partes = [peca(caixa(0.96, 0.9, 0.62), '#C98F5B'), peca(caixa(1, 0.12, 0.68), '#E9B67F', 0, 0.88, 0)];
  [0.03, 0.31, 0.59].forEach(y => partes.push(peca(caixa(0.98, 0.23, 0.02), '#DBA36C', 0, y, 0.315)));
  [-1, 1].forEach(l => partes.push(peca(caixa(0.12, 0.88, 0.03), '#E3AE78', l * 0.42, 0, 0.33)));
  partes.forEach(g => mover(g, 0, 0, -0.16));
  return quieta(comSombra(daFrente(partes), 0.66, 0.46, 0, -0.12), 1, 0.19, { folga: 1.14 });
}
