// Os amigos do Lume: Fifi (foca), Gigi (gaivota), Caco (caranguejo de fone), Tuca (tartaruga) e Bolota (baiacu), com as 12 caras do jogo.
// Todas as medidas são os pixels das figuras de docs/jogo/img: x para a direita, y para baixo e z para quem olha.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, pintar, juntar, mover, tubo, fazerSombra } from './pintura.js';
import { arco, risco, mancha, olho, palpebra, fazerPiscador, RISCO } from './rosto.js';
import { bola, cheia, rolo, emenda, casca, fundura, normalEm } from './massa.js';
import { RESPIRA } from './lume.js';

const ALTURA = 2;
const LUZ = { x: 0.338, y: 0.359, r: 0.297 }, LUZINHA = { x: -0.372, y: -0.455, r: 0.11 }; // brilhos, em relação ao raio da íris

/** Mesa de trabalho de um bicho. `meio`: o x do meio da figura; `topo` e `pe`: as linhas do alto e do chão. */
export function mesa({ meio, topo, pe }) {
  const K = ALTURA / (pe - topo), P = (x, y, z = 0) => [x - meio, pe - y, z], V3 = (x, y, z) => new T.Vector3(...P(x, y, z));
  const partes = [], olhos = [], fechados = [], rosto = { boca: [], olhos: [] };
  let pele = null;
  const sobre = (x, y, folga = 0, f = pele) => { const [X, Y] = P(x, y), Z = fundura(f, X, Y), q = new T.Vector3(X, Y, Z); return folga ? q.addScaledVector(normalEm(f, X, Y, Z), folga) : q; };
  const m = {
    partes, rosto, P, V3, sobre,
    bola: (x, y, z, a, b, c, gira) => bola(P(x, y, z), a, b, c, gira),
    rolo: (A, B, r1, r2) => rolo(P(...A), P(...B), r1, r2),
    /** A partir daqui, os riscos, manchas e olhos caem nesta pele. */
    vestir(f) { pele = f; return m; },
    casca(f, [x, y, z], c, op) { partes.push(casca(f, P(x, y, z), c, op)); return m; },
    /** Folha ou nadadeira: um ovo com os bicos no sentido do comprimento, redondo com poucos pontos. */
    ovo(x, y, z, a, b, c, gira, cor3, U = 10, V = 8) { const g = new T.SphereGeometry(1, U, V); g.scale(b, a, c); g.rotateZ((gira - 90) * Math.PI / 180); partes.push(pintar(mover(g, ...P(x, y, z)), cor3, false)); return m; },
    por(...g) { partes.push(...g); return m; },
    /** Tinta que escurece de `funda` para `clara` conforme sobe, e na beirada da forma, como a borda da aquarela. */
    tinta(clara, funda, y0, y1, beira = 0.35) { const A = cor(clara), B = cor(funda); return (x, y, z, nx, ny, nz) => B.clone().lerp(A, suave(pe - y0, pe - y1, y) * (1 - beira * (1 - suave(0, 0.5, nz)))); },
    mancha(x, y, a, b, c, gira = 0, folga = 2.5) { partes.push(mancha((dx, dy) => sobre(x + dx, y - dy, folga), a, b, gira * Math.PI / 180, cor(c))); return m; },
    /** Risco pela pele. `fino`: menos pontos, para linha comprida e reta. */
    traco(pts, grosso, c = RISCO, { folga = 0, pontas = true, N = 8, M = 5 } = {}) {
      const q = pts.map(([x, y]) => sobre(x, y, folga));
      if (pontas) partes.push(...risco(q, grosso, c, N, M)); else partes.push(pintar(new T.TubeGeometry(new T.CatmullRomCurve3(q), N, grosso, M), cor(c), false));
      return m;
    },
    boca(pts, grosso, c) { rosto.boca = pts.map(([x, y]) => sobre(x, y).multiplyScalar(K)); return m.traco(pts, grosso, c, { N: 14, M: 6 }); },
    /** Área pintada (ou placa com espessura) de contorno livre, seguindo a pele. */
    placa(contorno, c, { folga = 2, grossa = 0, f = pele, N = 40, aneis = 4 } = {}) {
      const curva = new T.CatmullRomCurve3(contorno.map(([x, y]) => new T.Vector3(x, y, 0)), true).getSpacedPoints(N), ps = [], ix = [];
      const mx = contorno.reduce((s, q) => s + q[0], 0) / contorno.length, my = contorno.reduce((s, q) => s + q[1], 0) / contorno.length, L = N;
      const por = (x, y, sobe) => { const q = sobre(x, y, folga + sobe, f); ps.push(q.x, q.y, q.z); };
      por(mx, my, grossa);
      for (let a = 1; a <= aneis; a++) for (let v = 0; v < N; v++) { const t = a / aneis; por(mistura(mx, curva[v].x, t), mistura(my, curva[v].y, t), grossa * Math.sqrt(1 - t ** 5)); }
      if (grossa) for (let v = 0; v < N; v++) por(curva[v].x, curva[v].y, -folga - grossa);
      const voltas = aneis + (grossa ? 1 : 0);
      for (let v = 0; v < N; v++) { const n = (v + 1) % N; ix.push(0, 1 + n, 1 + v); for (let a = 0; a < voltas - 1; a++) { const i = 1 + a * L; ix.push(i + v, i + n, i + L + v, i + n, i + L + n, i + L + v); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
      let frente = 0; const n = g.attributes.normal; for (let i = 0; i < n.count; i++) frente += n.getZ(i);
      if (frente < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); }
      partes.push(pintar(g, typeof c === 'function' ? c : cor(c), false)); return m;
    },
    /**
     * Olho em botão pousado na pele. A borda sai inteira para fora. `vira`: quanto ele segue a pele (1) ou quem olha (0).
     * `tampa`: { cobre, cai, pele, beira } põe a pálpebra; `cai` > 0 desce para fora (triste), < 0 desce para o meio (bravo).
     */
    olho(x, y, branco, { iris = branco * 0.74, nariz = branco * 0.056, aro = true, vira = 0.6, salta = 0.2, cores, tampa, f = pele, voltas = 24, aneis = 6 } = {}) {
      const lado = x < meio && !(rosto.olhos.length) ? -1 : 1, a = aro ? branco : iris, onde = sobre(x, y, 0, f), olha = normalEm(f, onde.x, onde.y, onde.z).multiplyScalar(vira);
      olha.y *= 0.6; olha.z += 1 - vira; olha.normalize();
      const u = new T.Vector3(0, 1, 0).cross(olha).normalize(), w = olha.clone().cross(u), q = new T.Vector3(), livre = () => { for (let k = 0; k < 20; k++) { const t = k / 20 * Math.PI * 2; q.copy(onde).addScaledVector(u, Math.cos(t) * a).addScaledVector(w, Math.sin(t) * a); if (f(q.x, q.y, q.z) < a * 0.05) return false; } return true; };
      for (let n = 0; n < 160 && !livre(); n++) onde.addScaledVector(olha, 1);
      const na = b => ({ x: b.x * iris, y: b.y * iris, r: b.r * iris }), op = { onde, olha, lado, branco, iris, nariz, luz: na(LUZ), luzinha: na(LUZINHA), salta: a * salta, atras: a * 0.75, aro, voltas, voltasDaLuz: 12, aneis, camada: a * 0.022, cores };
      olhos.push(...olho(op)); fechados.push(...risco(arco(8, t => sobre(x + t * a * 0.77, y - a * 0.05 + a * 0.43 * (1 - t * t), a * 0.06, f)), a * 0.1, RISCO, 8, 5));
      const info = { branco: a * K, iris: iris * K };
      if (tampa) {
        const inclina = tampa.cai * -lado; // a linha, vista de frente, sobe para o lado do nariz quando `cai` é positivo
        partes.push(...palpebra({ ...op, cobre: tampa.cobre, inclina, pele: tampa.pele, beira: tampa.beira, grosso: tampa.grosso || a * 0.08 }));
        const linha = s => (a * (1 - 2 * tampa.cobre) + inclina * s * a * 0.6) * K; info.palpebra = { dentro: linha(-lado), fora: linha(lado) };
      }
      rosto.olhos.push(info); return m;
    },
    /** Junta tudo em tamanho de cena: um desenho para o corpo, um para os olhos e um para os olhos fechados. */
    pronto: () => { const [corpo, abertos, fechado] = [partes, olhos, fechados].map(l => (l.length ? juntar(l).scale(K, K, K) : null)); return { corpo, abertos, fechado, rosto }; },
  };
  return m;
}

/* ============================================================
   Fifi, a foca
   ============================================================ */
function fifi(m) {
  const PELE = '#C5C8D4', FUNDA = '#AEB2C1', CLARA = '#EBEEF4', DEDO = '#989CAC';
  const corpo = emenda(70, m.bola(316, 226, 30, 230, 203, 195), m.bola(172, 302, 95, 100, 94, 95), m.bola(298, 540, 40, 186, 200, 165), m.rolo([400, 566, 0], [578, 560, -70], 160, 172), m.rolo([440, 300, 0], [590, 520, -60], 110, 150), m.rolo([640, 612, -80], [725, 636, -95], 80, 34));
  m.casca(corpo, [340, 470, 10], m.tinta(PELE, FUNDA, 760, 620), { U: 42, V: 28 });
  m.casca(m.bola(140, 640, 20, 78, 50, 46, 38), [140, 640, 20], cor(FUNDA), { U: 18, V: 12 });
  m.casca(m.bola(803, 580, -100, 58, 28, 30, 5), [803, 580, -100], cor(FUNDA), { U: 16, V: 10 });
  const cauda = m.bola(795, 648, -85, 84, 39, 40, -5); m.casca(cauda, [795, 648, -85], m.tinta(PELE, FUNDA, 690, 640), { U: 18, V: 12 });
  m.vestir(cauda).traco([[828, 625], [850, 625], [868, 632]], 4, DEDO).traco([[820, 648], [846, 650], [866, 660]], 4, DEDO);
  const nadadeira = emenda(30, m.rolo([438, 615, 120], [484, 690, 190], 62, 62), m.rolo([484, 690, 190], [512, 708, 205], 58, 46));
  m.casca(nadadeira, [470, 668, 170], m.tinta(PELE, FUNDA, 750, 640, 0.7), { U: 22, V: 14, chao: 0 });
  m.vestir(nadadeira).traco([[482, 708], [495, 724], [502, 742]], 4.5, DEDO).traco([[516, 696], [533, 712], [541, 732]], 4.5, DEDO);
  m.vestir(corpo).placa([[128, 590], [135, 520], [170, 475], [225, 460], [285, 478], [325, 530], [352, 600], [366, 650], [350, 682], [310, 687], [240, 678], [175, 645]], CLARA, { folga: 5, aneis: 7 });
  m.mancha(245, 285, 62, 47, CLARA, 0, 3.5).mancha(117, 288, 24, 15, '#F0A08C', 0, 3).mancha(397, 297, 25, 16, '#F0A08C', 0, 3);
  m.placa([[219, 257], [226, 251], [240, 250], [254, 251], [261, 257], [255, 268], [240, 276], [225, 268]], '#8E5637', { grossa: 9, N: 20, aneis: 3 });
  m.traco([[239, 274], [239, 281], [239, 288]], 4).traco([[198, 285], [205, 297], [219, 301], [232, 298], [239, 288]], 4.4).boca([[239, 288], [247, 299], [262, 303], [278, 299], [285, 288]], 4.4);
  const fio = (pts, z) => { const z0 = m.sobre(...pts[0]).z; m.por(...risco(pts.map(([x, y], i) => m.V3(x, y, z0 + z * i)), 2.8, '#8F7F80', 4, 4)); };
  fio([[86, 263], [58, 253], [30, 249]], 9); fio([[82, 280], [54, 280], [25, 284]], 9); fio([[84, 297], [60, 304], [39, 317]], 9);
  fio([[433, 275], [460, 267], [487, 266]], 6); fio([[437, 293], [464, 295], [490, 300]], 6); fio([[432, 311], [455, 320], [474, 334]], 6);
  m.mancha(206, 87, 40, 13, '#DCDEE6', 32).mancha(267, 58, 13, 9, '#DCDEE6', 10).mancha(608, 420, 60, 13, '#E4E7EE', -44, 4).mancha(668, 490, 13, 10, '#E4E7EE', -55, 4);
  m.olho(153, 224, 44).olho(362, 232, 46);
}

/* ============================================================
   Gigi, a gaivota: de sempre, falando alto, feliz e triste
   ============================================================ */
function gigi(m, cara) {
  const PENA = '#F8F9FE', SOMBRA = '#D9DEEA', ASA = '#C2C7D3', ASA_FUNDA = '#9BA2B4', PATA = '#F89864', COXA = '#E87B50', BICO = '#F5C060', BICO_FUNDO = '#E9A64C', LINHA = '#B9713A';
  const corpo = emenda(50, m.rolo([257, 203, 20], [258, 425, 35], 179, 196), m.bola(335, 500, 0, 270, 217, 205), m.bola(460, 545, -30, 190, 145, 150));
  m.casca(corpo, [300, 420, 20], m.tinta(PENA, SOMBRA, 740, 600, 0.25), { U: 38, V: 28, estica: [1, 1.15, 1] });
  m.casca(m.bola(90, 470, -35, 66, 122, 80), [90, 470, -35], cor('#B1B8C8'), { U: 18, V: 14 });
  m.casca(m.bola(664, 574, -70, 90, 28, 30, -12), [664, 574, -70], cor('#B7BECE'), { U: 18, V: 10 }).casca(m.bola(638, 612, -80, 68, 25, 26, -4), [638, 612, -80], cor(ASA_FUNDA), { U: 16, V: 10 });
  // a asa segue o corpo e passa um pouco dele: duas camadas de penas
  const costas = emenda(40, corpo, m.bola(520, 478, -40, 178, 152, 150));
  m.vestir(costas).placa([[307, 420], [318, 470], [345, 530], [390, 575], [440, 602], [500, 612], [534, 592], [600, 584], [640, 552], [680, 542], [688, 512], [660, 478], [612, 440], [560, 385], [490, 335], [430, 322], [360, 340]], ASA_FUNDA, { folga: 4, grossa: 9, N: 56 });
  m.placa([[307, 420], [328, 360], [380, 325], [430, 318], [500, 335], [570, 388], [620, 450], [629, 485], [600, 507], [560, 501], [577, 525], [568, 548], [528, 553], [482, 534], [480, 556], [458, 575], [418, 569], [362, 530], [322, 476]], ASA, { folga: 11, grossa: 12, N: 60 });
  m.mancha(470, 368, 57, 14, '#E2E5EE', -22, 24).mancha(546, 413, 15, 12, '#E2E5EE', -30, 24);
  [[275, -25], [385, 70]].forEach(([x, z]) => {
    m.por(tubo([m.V3(x, 690, z), m.V3(x, 780, z), m.V3(x, 862, z)], () => 21, (alto, t) => cor(COXA).lerp(cor(PATA), suave(0.28, 0.36, t)), { N: 8, M: 12 }));
    m.casca(emenda(14, m.rolo([x + 2, 858, z], [x - 82, 865, z + 32], 17, 12), m.rolo([x + 2, 858, z], [x - 62, 866, z + 76], 17, 12), m.rolo([x + 2, 858, z], [x - 12, 866, z + 90], 17, 12)), [x - 28, 862, z + 34], cor(PATA), { U: 18, V: 8, chao: 0 });
  });
  m.vestir(corpo);
  const z = m.sobre(193, 233).z, triste = cara === 'triste', alto = cara === 'alto';
  const bico = triste ? emenda(20, m.rolo([190, 224, z + 6], [190, 238, z + 30], 26, 22), m.rolo([186, 246, z + 4], [140, 276, z + 2], 26, 12), m.rolo([196, 246, z + 4], [241, 276, z - 6], 26, 12), m.bola(190, 262, z - 4, 34, 28, 30)) : emenda(16, m.bola(193, alto ? 222 : 233, z, 52, alto ? 29 : 40, 48), m.rolo([180, 232, z + 20], [141, 252, z + 60], 26, 10), m.rolo([215, 238, z + 4], cara === 'feliz' ? [252, 223, z - 4] : [243, 232, z - 4], 22, 9));
  m.casca(bico, [188, alto ? 224 : 236, z + 12], (x, y) => cor(BICO_FUNDO).lerp(cor(BICO), alto ? 1 : (triste ? 1 : suave(877 - 262, 877 - 246, y))), { U: 26, V: 18 });
  if (alto) { // bico aberto: a goela escura, a língua e a parte de baixo caída
    m.casca(m.bola(205, 266, z + 6, 34, 40, 34), [205, 266, z + 6], cor('#9E3B40'), { U: 14, V: 10 }).casca(m.bola(207, 290, z + 24, 20, 15, 22, 20), [207, 290, z + 24], cor('#F0868A'), { U: 12, V: 8 });
    m.por(tubo([[168, 262, 34], [170, 292, 40], [186, 314, 44], [214, 306, 36], [234, 280, 22], [246, 248, 4]].map(([x, y, k]) => m.V3(x, y, z + k)), () => 9.5, () => cor(BICO), { N: 16, M: 7 }));
    [[[-39, 129], [-101, 258], [-39, 388]], [[2, 170], [-43, 258], [2, 347]], [[40, 208], [12, 258], [40, 309]]].forEach(a => { // som saindo, como na figura
      const [[x0, y0], [x1, y1], [x2, y2]] = a, h = (y2 - y0) / 2, b = x0 - x1, R = (h * h + b * b) / (2 * b), g = Math.asin(h / R); m.por(...risco(arco(8, t => m.V3(x1 + R - R * Math.cos(t * g), (y0 + y2) / 2 + R * Math.sin(t * g), z)), 10, '#36777A', 8, 6)); });
  }
  m.vestir(emenda(6, corpo, bico));
  if (triste) m.boca([[143, 281], [160, 268], [190, 261], [221, 268], [239, 281]], 5, LINHA);
  else if (alto) m.traco([[136, 256], [150, 250], [172, 246]], 4, LINHA);
  else m.boca(cara === 'feliz' ? [[146, 262], [160, 265], [180, 261], [206, 257], [234, 243], [254, 220]] : [[146, 262], [158, 260], [172, 252], [205, 249], [229, 242], [245, 231]], cara === 'feliz' ? 5 : 4.6, LINHA);
  m.mancha(189, alto ? 207 : 216, 7, 5, LINHA, 15).vestir(corpo);
  m.mancha(96, 233, 22, 15, '#FBB4B8', 0, 3).mancha(330, 240, 30, 17, '#FBB4B8', 0, 3).mancha(197, 69, 50, 16, '#FFFFFF', 26).mancha(129, 115, 11, 15, '#FFFFFF', -15);
  const cores = ['#8F5637', '#6A3B26'], tampa = triste ? { cobre: 0.33, cai: 0.6, pele: PENA } : null;
  m.olho(123, 187, 26, { iris: 26, aro: false, cores, tampa, vira: 0.5 }).olho(297, 191, 28, { iris: 28, aro: false, cores, tampa, vira: 0.5 });
}

/* ============================================================
   Caco, o caranguejo de fone: de sempre, bravo e com medo
   ============================================================ */
function caco(m, cara) {
  const PELE = '#F98763', FUNDA = '#E56D4B', CLARA = '#FFAE92', FONE = '#36777A', FONE_CLARO = '#5F9F9B', lados = f => [1, -1].forEach(s => f(x => (s > 0 ? x : 900 - x), s));
  const corpo = m.bola(450, 467, 0, 231, 178, 172);
  m.casca(corpo, [450, 467, 0], m.tinta(PELE, FUNDA, 670, 540), { U: 34, V: 22 }).vestir(corpo);
  m.placa([[300, 600], [312, 550], [348, 502], [400, 474], [450, 467], [500, 474], [552, 502], [588, 550], [600, 600], [560, 626], [505, 640], [450, 643], [395, 640], [340, 626]], CLARA, { folga: 5, aneis: 6, N: 30 });
  if (cara === 'medo') { m.mancha(450, 382, 33, 31, '#7D4029', 0, 3).mancha(450, 400, 21, 10, '#F0828A', 0, 5); m.rosto.boca = [[417, 382], [450, 382], [483, 382]].map(([x, y]) => m.sobre(x, y)); }
  else m.boca(cara === 'bravo' ? [[416, 396], [430, 379], [450, 372], [470, 379], [484, 396]] : [[417, 370], [430, 384], [450, 390], [470, 384], [483, 370]], 7);
  // o fone: arco por cima, almofada e concha de cada lado
  m.por(pintar(new T.TubeGeometry(new T.CatmullRomCurve3(arco(12, t => { const a = t * Math.PI / 2; return m.V3(450 + 214 * Math.sin(a), 235 - 198 * Math.cos(a), -5); })), 24, 17, 8), cor(FONE), false));
  lados((X, s) => {
    m.casca(m.bola(X(269), 302, 5, 25, 95, 85), [X(269), 302, 5], cor(FONE), { U: 16, V: 12 }).casca(m.bola(X(240), 302, 0, 65, 85, 74), [X(240), 302, 0], m.tinta(FONE_CLARO, '#4C8A88', 390, 260), { U: 16, V: 12 });
    m.vestir(m.bola(X(240), 302, 0, 65, 85, 74)).mancha(X(212), 258, 11, 22, '#9CD0C9', s * -38, 2);
    // olho no alto de uma haste
    m.por(tubo([m.V3(X(382), 322, 45), m.V3(X(377), 285, 40), m.V3(X(370), 235, 35)], () => 21, () => cor(FUNDA), { N: 4, M: 12 }));
    const globo = m.bola(X(360), 188, 35, 71, 71, 71), g = new T.SphereGeometry(71, 18, 10); m.por(pintar(mover(g, ...m.P(X(360), 188, 35)), m.tinta(PELE, FUNDA, 260, 170, 0.6), false));
    const medo = cara === 'medo'; m.olho(X(360), 188, medo ? 57 : 54, { iris: medo ? 15 : 39, nariz: medo ? 0 : 6, vira: 0.2, salta: 0.42, f: globo, tampa: cara === 'bravo' ? { cobre: 0.4, cai: -0.5, pele: PELE, beira: '#C9512F', grosso: 6 } : null });
    // braço e pinça de dois dedos
    m.por(tubo([[245, 492, 0], [190, 488, 12], [150, 448, 26]].map(q => m.V3(X(q[0]), q[1], q[2])), () => 26, alto => cor(FUNDA).lerp(cor(PELE), 0.35 * suave(-0.2, 0.9, alto)), { N: 8, M: 10 }));
    // cada dedo é um gomo curvo que engrossa e afina na ponta; entre os dois, a abertura da pinça
    const gomo = (pts, raios) => m.por(tubo(pts.map(q => m.V3(X(q[0]), q[1], q[2])), t => { const v = t * (raios.length - 1), k = Math.min(raios.length - 2, Math.floor(v)); return mistura(raios[k], raios[k + 1], suave(0, 1, v - k)); }, alto => cor(FUNDA).lerp(cor(PELE), suave(-1.1, 0.1, alto)), { N: 14, M: 10, achata: 0.8 }));
    gomo([[118, 442, 30], [70, 426, 32], [53, 362, 36], [73, 283, 40]], [30, 44, 35, 13]); gomo([[104, 446, 30], [142, 418, 32], [153, 362, 36], [131, 309, 40]], [30, 42, 31, 11]);
    m.vestir(m.rolo([X(66), 418, 32], [X(55), 345, 36], 35, 27)).mancha(X(44), 345, 8, 30, '#FDB39B', s * 4, 3);
    [[[262, 545, 40], [200, 580, 52], [178, 660, 56], [179, 664, 56]], [[312, 598, 62], [258, 640, 78], [244, 712, 80], [245, 715, 80]]].forEach(p => m.por(tubo(p.map(q => m.V3(X(q[0]), q[1], q[2])), t => mistura(36, 13, suave(0.1, 1, t)), alto => cor(FUNDA).lerp(cor(PELE), 0.4 * suave(-0.2, 0.9, alto)), { N: 9, M: 8 })));
    m.vestir(corpo);
  });
}

/* ============================================================
   Tuca, a tartaruga: de sempre e triste
   ============================================================ */
function tuca(m, cara) {
  const PELE = '#C0D899', FUNDA = '#A3C07F', CASCO = '#A2B89F', CASCO_FUNDO = '#8AA38C', LINHA = '#CBD8BC', BARRIGA = '#DCE4B8', CLARA = '#DDEBC4', UNHA = '#E9EFCF';
  const dentro = cheia(m.P(552, 400, 0), 276, 380, 235, 2.5), casco = (x, y, z) => (y > 595 - 400 ? dentro(x, y, z) : m.bola(552, 400, 0, 276, 70, 235)(x, y, z));
  m.casca(casco, [552, 330, 0], m.tinta(CASCO, CASCO_FUNDO, 460, 280), { U: 32, V: 20 });
  const linha = pts => m.traco(pts, 10, LINHA, { pontas: false, N: 7, M: 6 });
  m.vestir(dentro); linha([[492, 150], [572, 146], [652, 147]]); linha([[652, 147], [684, 212], [712, 283]]); linha([[712, 283], [684, 345], [652, 402]]); linha([[652, 402], [576, 405], [502, 402]]); linha([[502, 402], [466, 346], [435, 290]]); linha([[435, 290], [462, 220], [492, 150]]);
  linha([[492, 150], [450, 100], [410, 60]]); linha([[652, 147], [682, 108], [710, 76]]); linha([[712, 283], [770, 296], [818, 306]]); linha([[435, 290], [392, 297], [348, 304]]);
  m.mancha(395, 128, 70, 17, '#BDD0BA', 45, 3).mancha(487, 57, 22, 13, '#BDD0BA', 12, 3);
  // aba do casco: baixa na frente, sobe para os lados e mais ainda sobre o pescoço
  const aba = Array.from({ length: 15 }, (_, i) => { const a = (-24 + i / 14 * 226) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return m.V3(563 + 283 * c, 355 + 82 * s - 92 * Math.max(0, -c) ** 3, 10 + 232 * s); });
  m.por(tubo(aba, t => 32 * suave(-0.04, 0.05, t) * suave(-0.04, 0.05, 1 - t), alto => cor('#7F9983').lerp(cor('#93AC94'), suave(-0.6, 0.8, alto)), { N: 28, M: 8 }));
  m.casca(m.bola(560, 430, 0, 266, 80, 196), [560, 430, 0], m.tinta(BARRIGA, '#C3CE9C', 512, 480), { U: 20, V: 8 });
  [[290, -70, 0], [622, -70, 0], [427, 145, 1], [738, 145, 1]].forEach(([x, z, perto]) => {
    const perna = m.rolo([x, 440, z], [x, 536, z + 8], 60, perto ? 65 : 60); m.casca(perna, [x, 490, z], perto ? m.tinta(PELE, FUNDA, 600, 470, 0.5) : m.tinta('#AAC588', '#93B173', 600, 470), { U: 14, V: 10, estica: [1, 1.4, 1], chao: 0 }).vestir(perna);
    if (perto) [-52, -23, 10].forEach((d, i) => m.mancha(x + d, [574, 580, 582][i], 11, 13, UNHA, 0, 2)); if (perto) m.mancha(x - 46, 508, 9, 26, CLARA, 0, 2);
  });
  m.casca(m.rolo([795, 424, -60], [864, 402, -70], 32, 13), [820, 415, -64], cor('#AECB86'), { U: 14, V: 8 });
  const cabeca = emenda(40, m.bola(150, 188, 60, 126, 115, 118), m.bola(98, 232, 72, 76, 72, 84), m.rolo([208, 262, 40], [300, 368, 20], 66, 72));
  m.casca(cabeca, [165, 220, 50], m.tinta(PELE, FUNDA, 430, 270), { U: 32, V: 24 }).vestir(cabeca);
  const triste = cara === 'triste', tampa = triste ? { cobre: 0.2, cai: 0.55, pele: PELE } : null;
  m.boca(triste ? [[86, 245], [95, 233], [108, 228], [121, 233], [130, 245]] : [[84, 217], [94, 228], [107, 232], [120, 228], [130, 217]], 5);
  if (triste) m.traco([[46, 150], [58, 145], [70, 135]], 5.5).traco([[168, 135], [180, 145], [193, 150]], 5.5);
  m.mancha(104, 105, 30, 13, CLARA, 24).mancha(152, 91, 10, 8, CLARA);
  m.olho(60, 186, 33, { tampa }).olho(178, 190, 36, { tampa });
}

/* ============================================================
   Bolota, o baiacu: de sempre e inchado
   ============================================================ */
const AMARELO = '#F8D984', AMARELO_FUNDO = '#EFC566', BARRIGA_CLARA = '#FFF7D2', BARBATANA = '#EDC069';
function bolota(m) {
  const corpo = emenda(60, m.bola(262, 265, 0, 260, 247, 215), m.bola(330, 265, -5, 268, 206, 165));
  m.casca(m.bola(640, 266, -10, 68, 106, 24), [640, 266, -10], m.tinta(BARBATANA, '#E0AF55', 371, 200), { U: 18, V: 14 }).casca(m.bola(512, 112, -20, 63, 58, 24), [512, 112, -20], cor(BARBATANA), { U: 16, V: 12 }).casca(m.bola(514, 420, -20, 62, 58, 24), [514, 420, -20], cor(BARBATANA), { U: 16, V: 12 });
  m.casca(corpo, [290, 265, 0], m.tinta(AMARELO, AMARELO_FUNDO, 560, 400), { U: 44, V: 30 }).vestir(corpo);
  m.placa([[36, 400], [90, 370], [150, 363], [230, 380], [310, 410], [380, 420], [460, 408], [535, 376], [500, 422], [440, 462], [360, 495], [262, 508], [170, 492], [95, 452]], BARRIGA_CLARA, { N: 56, folga: 5, aneis: 9 });
  m.placa([[392, 266], [430, 244], [470, 240], [497, 265], [503, 300], [495, 345], [470, 372], [440, 373], [410, 355], [387, 337], [396, 300]], BARBATANA, { folga: 2, grossa: 14 });
  m.mancha(363, 87, 34, 22, BARBATANA, -15).mancha(443, 126, 19, 16, BARBATANA, -15).mancha(400, 142, 13, 10, BARBATANA, -15);
  m.boca([[116, 275], [130, 291], [150, 296], [172, 291], [186, 275]], 6.5).mancha(150, 70, 46, 15, '#FCE9AE', 32).mancha(222, 40, 16, 9, '#FCE9AE', 12);
  m.olho(66, 230, 49).olho(268, 236, 54);
}
function bolotaInchado(m) {
  const corpo = emenda(18, m.bola(380, 367, 0, 325, 330, 300), m.bola(96, 375, 120, 95, 98, 110), m.bola(385, 385, 215, 92, 95, 122)), RUGA = '#E2B055';
  m.casca(corpo, [360, 370, 20], m.tinta(AMARELO, AMARELO_FUNDO, 780, 580), { U: 44, V: 30 }).vestir(corpo);
  m.placa([[90, 532], [110, 482], [150, 455], [210, 445], [270, 460], [330, 490], [390, 530], [450, 555], [510, 562], [590, 550], [650, 520], [684, 490], [650, 560], [590, 618], [510, 666], [380, 690], [260, 668], [170, 612]], BARRIGA_CLARA, { N: 56, folga: 6, aneis: 10 });
  // espinhos: em volta, na beirada, e alguns de frente, longe do rosto
  const espinho = (o, d) => { const g = new T.CylinderGeometry(12, 29, 38, 8, 1, true), p = new T.SphereGeometry(12.4, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2); mover(p, 0, 18, 0); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
    [g, p].forEach(k => { pintar(k, (x, y) => cor(AMARELO).lerp(cor(BARBATANA), suave(-22, 0, y)), false); k.applyQuaternion(q); const a = o.clone().addScaledVector(d, 13); m.por(mover(k, a.x, a.y, a.z)); }); };
  [[370, 0], [240, 28], [125, 95], [48, 200], [57, 545], [140, 648], [258, 708], [385, 733], [518, 702], [628, 634], [703, 528], [695, 188], [615, 88], [508, 32]].forEach(([x, y]) => { const d = new T.Vector3(x - 380, 367 - y, 0).normalize(), k = 1 / Math.hypot(d.x / 325, d.y / 330); espinho(new T.Vector3(...m.P(380, 367)).addScaledVector(d, k), d); });
  [[200, 140], [315, 92], [450, 92], [470, 195], [568, 165], [610, 265], [648, 373], [606, 484], [500, 500], [518, 602], [405, 632], [285, 618], [176, 552]].forEach(([x, y]) => { const o = m.sobre(x, y); espinho(o, normalEm(corpo, o.x, o.y, o.z)); });
  m.casca(m.bola(735, 358, -10, 64, 91, 26), [735, 358, -10], m.tinta(BARBATANA, '#E0AF55', 450, 300), { U: 18, V: 12 });
  m.placa([[474, 312], [500, 297], [540, 293], [562, 320], [573, 360], [565, 400], [545, 425], [516, 424], [484, 405], [490, 360]], BARBATANA, { folga: 2, grossa: 16 });
  m.traco([[445, 305], [470, 350], [471, 400], [443, 450], [390, 475]], 6, RUGA).traco([[88, 289], [125, 299], [153, 325]], 6, RUGA).traco([[297, 328], [335, 303], [384, 298]], 6, RUGA);
  m.mancha(94, 324, 28, 18, '#FDB89D', 0, 3).mancha(362, 331, 30, 18, '#FDB89D', 0, 4);
  m.boca([[189, 340], [200, 332], [212, 330], [224, 333], [234, 344]], 6).traco([[252, 314], [237, 328], [234, 346], [243, 364]], 6);
  const tampa = { cobre: 0.2, cai: -0.4, pele: AMARELO, beira: '#D9A34A' };
  m.olho(140, 270, 45, { tampa }).olho(324, 278, 47, { tampa });
}

/** Medidas de cada figura: meio, alto e chão, em pixels; `recorte` é o vazio em cima e embaixo dela, em fração da altura. */
export const AMIGOS = {
  fifi: { folha: { meio: 450, topo: 23, pe: 758 }, recorte: [0.029, 0.029], fazer: m => fifi(m), sombra: [1.1, 0.75] },
  gigi: { folha: { meio: 388, topo: 24, pe: 877 }, recorte: [0.027, 0.026], fazer: m => gigi(m, ''), sombra: [0.72, 0.62] },
  'gigi-alto': { folha: { meio: 325, topo: 24, pe: 877 }, recorte: [0.026, 0.026], fazer: m => gigi(m, 'alto'), sombra: [0.72, 0.62], pisa: 0.147 },
  'gigi-feliz': { folha: { meio: 388, topo: 24, pe: 877 }, recorte: [0.001, 0.003], fazer: m => gigi(m, 'feliz'), sombra: [0.72, 0.62] },
  'gigi-triste': { folha: { meio: 388, topo: 24, pe: 877 }, recorte: [0.001, 0.003], fazer: m => gigi(m, 'triste'), sombra: [0.72, 0.62] },
  caco: { folha: { meio: 450, topo: 20, pe: 719 }, recorte: [0.027, 0.027], fazer: m => caco(m, ''), sombra: [0.86, 0.55] },
  'caco-bravo': { folha: { meio: 450, topo: 20, pe: 719 }, recorte: [0.019, 0.025], fazer: m => caco(m, 'bravo'), sombra: [0.86, 0.55] },
  'caco-medo': { folha: { meio: 450, topo: 20, pe: 719 }, recorte: [0.019, 0.023], fazer: m => caco(m, 'medo'), sombra: [0.86, 0.55] },
  tuca: { folha: { meio: 450, topo: 20, pe: 595 }, recorte: [0.032, 0.032], fazer: m => tuca(m, ''), sombra: [1.4, 1.05], pisa: 0.2 },
  'tuca-triste': { folha: { meio: 450, topo: 20, pe: 595 }, recorte: [0.032, 0.032], fazer: m => tuca(m, 'triste'), sombra: [1.4, 1.05], pisa: 0.2 },
  bolota: { folha: { meio: 354, topo: 18, pe: 514 }, recorte: [0.034, 0.034], fazer: bolota, sombra: [0.95, 0.7], pisa: -0.3 },
  'bolota-inchado': { folha: { meio: 400, topo: 0, pe: 734 }, recorte: [0, 0.002], fazer: bolotaInchado, sombra: [0.9, 0.75] },
};
const moldes = new Map();
/** A escultura é feita uma vez por cara; quem aparece de novo usa a mesma. */
const molde = peca => { if (!moldes.has(peca)) { const m = mesa(AMIGOS[peca].folha); AMIGOS[peca].fazer(m); moldes.set(peca, m.pronto()); } return moldes.get(peca); };

/** @param {keyof AMIGOS} peca nome da figura, sem `.webp` */
export function fazerAmigo(peca) {
  return bicho(molde(peca), AMIGOS[peca]);
}
/** Um bicho em cena, a partir da escultura pronta: sombra no chão, respiração e piscada. */
export function bicho({ corpo: g, abertos, fechado, rosto }, { sombra: [rx, rz], pisa = 0 }) {
  const corpo = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), tinta = new T.MeshBasicMaterial({ vertexColors: true });
  const olhos = new T.Mesh(abertos, tinta), palpebras = new T.Mesh(fechado, tinta), meio = new T.Group(), avesso = new T.Group();
  // os olhos se fecham em volta da linha do meio deles
  abertos.computeBoundingBox(); const yo = (abertos.boundingBox.min.y + abertos.boundingBox.max.y) / 2; meio.position.y = yo; avesso.position.y = -yo; avesso.add(olhos); meio.add(avesso);
  palpebras.visible = false; corpo.add(meio, palpebras);
  const chao = fazerSombra(1, 0.4); chao.scale.set(rx, 1, rz); chao.position.set(pisa, 0.015, 0);
  const objeto = new T.Group(); objeto.add(corpo, chao);
  const p = g.attributes.position; let frente = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.08) frente = Math.max(frente, p.getZ(i));
  const pisca = fazerPiscador(4.2), abrir = a => { meio.visible = a > 0.3; palpebras.visible = !meio.visible; meio.scale.y = a; };
  let tempo = 1.3;
  return { objeto, altura: ALTURA, frente, rosto,
    /** Respira e pisca, nada mais. Devolve true enquanto pisca. */
    posar(dt, { parado } = {}) {
      if (parado) { corpo.scale.set(1, 1, 1); pisca.parar(); abrir(1); return false; }
      tempo += dt; const f = Math.sin(tempo * Math.PI * 2 / RESPIRA); corpo.scale.set(1 - 0.004 * f, 1 + 0.012 * f, 1 - 0.004 * f);
      abrir(pisca.passo(dt)); return pisca.piscando();
    },
    zerar() { pisca.zerar(); abrir(1); },
  };
}
