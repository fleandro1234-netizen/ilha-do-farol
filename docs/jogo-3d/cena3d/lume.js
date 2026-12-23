// O Lume, o polvinho, com as 6 caras do jogo. Cada cara segue a figura img/lume-<cara>.webp: cor, olhos, sobrancelhas, boca e bochechas.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, pintar, juntar, mover, tubo, fazerSombra } from './pintura.js';

const R = 0.86, CY = R * 1.27, RISCO = '#7A4A2D';
export const ALTURA_DO_LUME = CY + R * 1.02;
/** pele, sombra da pele, brilho, bochecha (força), sobrancelha, boca, olhos */
export const CARAS = {
  feliz: { pele: '#FBB371', funda: '#F49A5B', brilho: '#FDC68F', bochecha: 1, boca: 'sorriso' },
  calmo: { pele: '#FCBB80', funda: '#F6A268', brilho: '#FDCB99', bochecha: 0.45, boca: 'sorriso', testa: 'leve' },
  triste: { pele: '#97B6D6', funda: '#7699C2', brilho: '#B5CCE4', bochecha: 1, boca: 'triste', testa: 'triste' },
  bravo: { pele: '#F29070', funda: '#E27050', brilho: '#F8B09A', bochecha: 0.8, boca: 'emburrada', testa: 'brava' },
  medo: { pele: '#C0ADD8', funda: '#A085C4', brilho: '#DCCDEA', bochecha: 0, boca: 'aberta', olhos: 1.07 },
  dormindo: { pele: '#F6BD8B', funda: '#EFA06B', brilho: '#FACBA2', bochecha: 0.35, boca: 'sorrisinho', olhos: 0 },
};

/** Ponto na pele da cabeça: `guina` para os lados, `sobe` para cima, em radianos. */
const naCabeca = (guina, sobe, raio) => {
  const y = Math.sin(sobe) * raio;
  return new T.Vector3(Math.sin(guina) * Math.cos(sobe) * raio, CY + y * (y < 0 ? 0.96 : 1.02), Math.cos(guina) * Math.cos(sobe) * raio);
};
/** Risco redondo seguindo a pele: sobrancelha, boca e olho fechado. */
function risco(pontos, grosso, raio = R * 1.01) {
  const pts = pontos.map(([g, s]) => naCabeca(g, s, raio)), c = cor(RISCO);
  return [new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, grosso, 7), ...[pts[0], pts[pts.length - 1]].map(q => mover(new T.SphereGeometry(grosso, 8, 6), q.x, q.y, q.z))]
    .map(g => pintar(g, c, false));
}
const arco = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * 2 - 1));
/** Mancha colada na cabeça: brilho, bochecha e o escuro da boca aberta. */
function mancha(guina, sobe, a, b, gira, c, folga) {
  const V = 22, ps = [], ix = [];
  const ponto = (du, dv) => { const q = naCabeca(guina + du / Math.cos(sobe), sobe + dv, R * folga); ps.push(q.x, q.y, q.z); };
  ponto(0, 0);
  [0.5, 1].forEach(f => { for (let v = 0; v < V; v++) { const t = v / V * Math.PI * 2, x = Math.cos(t) * a * f, y = Math.sin(t) * b * f; ponto(x * Math.cos(gira) - y * Math.sin(gira), x * Math.sin(gira) + y * Math.cos(gira)); } });
  for (let v = 0; v < V; v++) { const n = (v + 1) % V; ix.push(0, 1 + v, 1 + n, 1 + v, 1 + V + v, 1 + n, 1 + n, 1 + V + v, 1 + V + n); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals();
  return pintar(g, c, false);
}

const BOCAS = {
  sorriso: () => risco(arco(8, t => [t * 0.14, -0.115 - 0.09 * (1 - t * t)]), 0.026),
  sorrisinho: () => risco(arco(8, t => [t * 0.12, -0.125 - 0.066 * (1 - t * t)]), 0.025),
  triste: () => risco(arco(8, t => [t * 0.15, -0.25 + 0.095 * (1 - t * t)]), 0.027),
  emburrada: () => [...risco(arco(8, t => [-0.025 + t * 0.14, -0.22 + 0.04 * (1 - t * t)]), 0.026), ...risco(arco(6, t => [0.135 - 0.034 * (1 - t * t), -0.205 + t * 0.068]), 0.023)],
  aberta: () => [mancha(0, -0.275, 0.185, 0.17, 0, cor('#6B3A24'), 1.012), mancha(0, -0.355, 0.12, 0.075, 0, cor('#F08F8A'), 1.02)],
};
const dosDoisLados = f => [-1, 1].flatMap(f);
const TESTAS = {
  leve: () => dosDoisLados(l => risco(arco(6, t => [l * (0.47 + t * 0.12), 0.32 + 0.035 * (1 - t * t) - 0.025 * t]), 0.026)),
  triste: () => dosDoisLados(l => risco(arco(6, t => [l * (0.45 + t * 0.15), 0.29 - 0.075 * t - 0.026 * (1 - t * t)]), 0.03)),
  brava: () => dosDoisLados(l => risco(arco(6, t => [l * (0.455 + t * 0.19), 0.165 + 0.07 * t]), 0.034, R * 1.08)),
};

function corpoDaCara(c) {
  const PELE = cor(c.pele), FUNDA = cor(c.funda), partes = [];
  const cabeca = new T.SphereGeometry(R, 36, 26), p = cabeca.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / R, a = 1 - 0.2 * suave(0.25, 1, -y); p.setXYZ(i, p.getX(i) * a, p.getY(i) * (y < 0 ? 0.96 : 1.02), p.getZ(i) * a); }
  cabeca.computeVertexNormals(); mover(cabeca, 0, CY, 0);
  partes.push(pintar(cabeca, (x, y) => FUNDA.clone().lerp(PELE, suave(CY - R, CY - R * 0.35, y)), false));
  partes.push(mancha(-0.42, 0.62, 0.36, 0.20, 0.55, cor(c.brilho), 1.006), mancha(-0.86, 0.22, 0.075, 0.085, 0, cor(c.brilho), 1.006));
  if (c.bochecha) [-1, 1].forEach(l => partes.push(mancha(l * 0.74, -0.33, 0.125, 0.072, 0, PELE.clone().lerp(cor('#FBA3A0'), c.bochecha), 1.008)));
  partes.push(...BOCAS[c.boca]());
  if (c.testa) partes.push(...TESTAS[c.testa]());
  return juntar(partes);
}
const YO = CY - 0.02;
/** Medidas do olho, na proporção da figura do jogo: raio do branco, da íris e dos dois brilhos, e quanto a íris chega para o lado do nariz. */
export const OLHO = { branco: 0.196, iris: 0.145, luz: { x: 0.049, y: 0.052, r: 0.043 }, luzinha: { x: -0.054, y: -0.066, r: 0.016 }, nariz: 0.011 };
/** Para onde o olho aponta (guina, sobe), quanto a borda dele sai da cabeça e quanto o meio salta. */
const OLHA = { guina: 0.3, sobe: 0.1, sai: 0.036, salta: 0.04 };
/** Olhos em botão: a borda do branco fica inteira para fora da cabeça, e íris e brilhos são pintados sobre a mesma curva. Em bolinhas
    enfiadas na cabeça, o aro ficava torto e o brilho escapava da íris. */
function olhosAbertos(tamanho) {
  const partes = [], BAIXO = cor('#A5683F'), ALTO = cor('#7F492A'), a = OLHO.branco * tamanho, V = 32;
  const alto = (x, y) => OLHA.salta * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (a * a)));
  const disco = (x0, y0, r, folga) => {
    const ps = [], ix = [], ponto = (x, y) => ps.push(x, y, alto(x, y) + folga);
    ponto(x0, y0);
    [0.34, 0.67, 1].forEach(f => { for (let v = 0; v < V; v++) ponto(x0 + Math.cos(v / V * Math.PI * 2) * r * f, y0 + Math.sin(v / V * Math.PI * 2) * r * f); });
    for (let v = 0; v < V; v++) { const n = (v + 1) % V; ix.push(0, 1 + v, 1 + n); for (let k = 0; k < 2; k++) { const de = 1 + k * V, ate = de + V; ix.push(de + v, ate + v, de + n, de + n, ate + v, ate + n); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(ps), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  [-1, 1].forEach(l => {
    const olha = new T.Vector3(Math.sin(l * OLHA.guina) * Math.cos(OLHA.sobe), Math.sin(OLHA.sobe), Math.cos(l * OLHA.guina) * Math.cos(OLHA.sobe)), q = naCabeca(l * 0.465, -0.02, R).addScaledVector(olha, OLHA.sai);
    const branco = new T.SphereGeometry(a, 32, 14).rotateX(Math.PI / 2), p = branco.attributes.position, n = -l * OLHO.nariz;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) / a * (p.getZ(i) > 0 ? OLHA.salta : 0.11));
    [pintar(branco, cor('#FFFFFF'), false),
      pintar(disco(n, 0, OLHO.iris, 0.004), (x, y) => BAIXO.clone().lerp(ALTO, suave(-0.12, 0.06, y)), false),
      pintar(disco(n + OLHO.luz.x, OLHO.luz.y, OLHO.luz.r, 0.008), cor('#FFFFFF'), false),
      pintar(disco(n + OLHO.luzinha.x, OLHO.luzinha.y, OLHO.luzinha.r, 0.008), cor('#E9C3A0'), false),
    ].forEach(g => { g.lookAt(olha); partes.push(mover(g, q.x, q.y - YO, q.z)); });
  });
  return juntar(partes);
}
/** Olho fechado: um arquinho calmo (risco reto pareceria bravo). */
const olhosFechados = () => juntar([-1, 1].flatMap(l => risco(arco(8, t => [l * 0.465 + t * 0.15, 0.01 - 0.085 * (1 - t * t)]), 0.02, R * 1.012)));

const ponto = ([x, y, z = 0]) => new T.Vector3(x * R, y * R, z * R);
const NO_CHAO = [[0.10, 0.62], [0.42, 0.40], [0.72, 0.19], [1.00, 0.16], [1.23, 0.25], [1.33, 0.43], [1.27, 0.58], [1.14, 0.57]];
const NO_AR = [[0.30, 0.52], [0.62, 0.36], [0.98, 0.36], [1.24, 0.58], [1.32, 0.90], [1.22, 1.14], [1.08, 1.12]];
const braco = (pts, c) => {
  const PELE = cor(c.pele), FUNDA = cor(c.funda);
  return tubo(pts.map(ponto), t => mistura(0.30, 0.115, suave(0, 0.95, t)) * R, alto => FUNDA.clone().lerp(PELE, suave(-0.35, 0.35, alto)), { N: 26, M: 12, achata: 1.12, chao: 0.012 });
};

const RESPIRA = 4.5, PISCADA = 0.5, INTERVALOS = [5.5, 7.5, 6.5], ACENO = 3.2, GRAU = Math.PI / 180;

/** @param {'feliz'|'calmo'|'triste'|'bravo'|'medo'|'dormindo'} cara */
export function fazerLume(cara) {
  const c = CARAS[cara], acordado = c.olhos !== 0;
  const material = new T.MeshLambertMaterial({ vertexColors: true }), matBraco = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const matOlhos = new T.MeshBasicMaterial({ vertexColors: true });
  const corpo = new T.Mesh(corpoDaCara(c), material), palpebras = new T.Mesh(olhosFechados(), matOlhos);
  const olhos = acordado ? new T.Mesh(olhosAbertos(c.olhos || 1), matOlhos) : null;
  if (olhos) { olhos.position.y = YO; corpo.add(olhos); }
  palpebras.visible = !acordado; corpo.add(palpebras);
  // oito braços iguais, uma peça repetida; o que acena é outra peça, que troca de lugar com o braço da frente
  const bracos = new T.InstancedMesh(braco(NO_CHAO, c), matBraco, 8); bracos.frustumCulled = false;
  const aceno = new T.Mesh(braco(NO_AR, c), matBraco), ombro = new T.Group(); ombro.position.set(0.62 * R, 0.36 * R, 0); aceno.position.copy(ombro.position).negate();
  ombro.add(aceno); const lado = new T.Group(); lado.rotation.y = -Math.PI / 9; lado.add(ombro); lado.visible = false;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), zero = new T.Vector3(), esc = new T.Vector3();
  const porBracos = semUm => {
    for (let i = 0; i < 8; i++) { e.set(0, Math.PI / 8 + i * Math.PI / 4, 0); m4.compose(zero, q4.setFromEuler(e), esc.setScalar(semUm && i === 7 ? 0 : 1)); bracos.setMatrixAt(i, m4); }
    bracos.instanceMatrix.needsUpdate = true;
  };
  porBracos(false);
  const objeto = new T.Group(), vira = new T.Group(), sombra = fazerSombra(1.42, 0.4); sombra.position.y = 0.015;
  vira.add(corpo, bracos, lado); objeto.add(vira, sombra);

  let tempo = 0, piscando = -1, falta = 3, qual = 0, danca = 0, dancou = null, acenava = false;
  const abrir = a => { if (!olhos) return; olhos.visible = a > 0.3; palpebras.visible = !olhos.visible; olhos.scale.y = a; };
  return {
    objeto, altura: ALTURA_DO_LUME, frente: 1.18,
    /** Um passo de tempo. Sinais: acena, danca (elemento que pediu a dança), pula, parado. Devolve true se algo anda depressa. */
    posar(dt, sinais = {}) {
      if (!!sinais.acena !== acenava) { acenava = !!sinais.acena; lado.visible = acenava; porBracos(acenava); }
      if (sinais.parado) { corpo.scale.set(1, 1, 1); vira.position.y = 0; vira.rotation.z = 0; ombro.rotation.z = 0; piscando = -1; abrir(1); return false; }
      tempo += dt;
      const f = Math.sin(tempo * Math.PI * 2 / RESPIRA); corpo.scale.set(1 - 0.004 * f, 1 + 0.012 * f, 1 - 0.004 * f);
      if (acenava) ombro.rotation.z = Math.sin(tempo * Math.PI * 2 / ACENO) * 8 * GRAU;
      if (olhos) {
        if (piscando < 0) { falta -= dt; if (falta <= 0) piscando = 0; } else {
          piscando += dt; const k = piscando / PISCADA;
          if (k >= 1) { piscando = -1; falta = INTERVALOS[qual = (qual + 1) % INTERVALOS.length]; abrir(1); } else abrir(k < 0.42 ? 1 - suave(0, 0.42, k) : suave(0.52, 1, k));
        }
      }
      if (sinais.danca && dancou !== sinais.danca) { dancou = sinais.danca; danca = 2; }
      if (danca > 0) { danca = Math.max(0, danca - dt); vira.rotation.z = Math.sin(danca * Math.PI * 2) * 5 * GRAU; }
      vira.position.y = sinais.pula ? 0.24 * Math.abs(Math.sin(tempo * Math.PI)) : 0;
      return piscando >= 0 || danca > 0 || !!sinais.pula;
    },
    /** Volta ao começo quando o personagem é reaproveitado em outra tela. */
    zerar() { danca = 0; dancou = null; vira.rotation.z = 0; vira.position.y = 0; piscando = -1; falta = 3; abrir(1); },
  };
}
