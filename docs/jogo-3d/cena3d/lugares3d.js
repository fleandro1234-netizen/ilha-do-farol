// Os 8 lugares do mapa, em miniatura, seguindo as figuras do jogo (lugar-*.webp, barraca.webp e farol.webp).
// Cada um cabe em cerca de 2 unidades de largura e sai num desenho só.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, pintar, mover, grade, paraCima, caixa, tubo, parada } from './pintura.js';
import { fazerFarol, fazerConcha } from './coisas.js';

const MADEIRA = '#CF9A62', MADEIRA_FUNDA = '#B27D49', VERDE = '#A3D27C', VERDE_FUNDO = '#7DB568';
const clara = (nu, nv, f) => paraCima(grade(nu, nv, f));
export const redondo = (r, r2, a, n = 28) => new T.CylinderGeometry(r, r2, a, n);
export const peca = (g, c, x = 0, y = 0, z = 0) => pintar(mover(g, x, y, z), typeof c === 'string' ? cor(c) : c);
/** Disco de chão com a borda mais escura embaixo. */
const disco = (r, a, topo, lado) => peca(redondo(r, r * 0.97, a, 36), (x, y, z, nx, ny) => cor(ny > 0.5 ? topo : lado), 0, a / 2);
const bola = (r, achata = 1, n = 16) => { const g = new T.SphereGeometry(r, n, 10); g.scale(1, achata, 1); return g; };

/** Toldo listrado com barra de ondinhas, virado para quem olha. `aperta`: o alto em relação à barra; `aba`: quanto a barra desce. */
export function toldo(larg, y, z0, z1, desce, cores, listras = 7, aperta = 0.86, aba = 0.23) {
  const partes = [];
  for (let i = 0; i < listras; i++) {
    const a = -larg / 2 + larg * i / listras, b = a + larg / listras, c = cor(cores[i % 2]);
    partes.push(pintar(clara(2, 5, (u, v) => { const x = mistura(a, b, u) * mistura(aperta, 1, v); return [x, y - desce * Math.pow(v, 1.4), mistura(z0, z1, v)]; }), c));
    partes.push(pintar(clara(8, 2, (u, v) => { const x = mistura(a, b, u), f = Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)); return [x, y - desce - v * aba * (0.435 + 0.565 * f), z1 + 0.01]; }), c.clone().multiplyScalar(0.94)));
  }
  return partes;
}
export const daFrente = partes => { const m = parada(partes); m.material.side = T.DoubleSide; const g = new T.Group(); g.add(m); return g; };

function enseada() {
  const partes = [disco(1.25, 0.16, '#79CDBF', '#4FA99E')];
  const areia = redondo(0.72, 0.8, 0.12, 24); areia.scale(1, 1, 0.8); partes.push(peca(areia, '#F6DDA4', 0.62, 0.17, 0.02));
  const orla = redondo(0.80, 0.80, 0.03, 24); orla.scale(1, 1, 0.84); partes.push(peca(orla, '#E6F8F3', 0.60, 0.165, 0.03));
  partes.push(peca(bola(0.4, 0.82), '#D9C5A6', 0.68, 0.32, -0.1), peca(bola(0.17, 0.85), '#CFB995', 1.02, 0.25, 0.24));
  // a onda que enrola: tubo que sobe pela esquerda, dobra por cima e afina na ponta
  const pts = [[-0.62, 0.05], [-1.02, 0.5], [-0.92, 1.12], [-0.4, 1.42], [0.08, 1.2], [0.1, 0.92]].map(([x, y]) => new T.Vector3(x, y, -0.15));
  partes.push(tubo(pts, t => mistura(0.5, 0.13, suave(0, 1, t)), (alto, t) => cor('#4FB3A5').lerp(cor('#93E0D2'), suave(-0.6, 0.9, alto) * 0.8 + 0.2 * t), { N: 26, M: 12, achata: 1.35 }));
  partes.push(tubo([[-0.72, 1.47], [-0.36, 1.66], [0.1, 1.45], [0.26, 1.1], [0.16, 0.86]].map(([x, y]) => new T.Vector3(x, y, -0.05)), t => 0.05 + 0.10 * Math.sin(Math.PI * t), () => cor('#F2FDFA'), { N: 16, M: 7, achata: 2.2 }));
  return daFrente(partes);
}
function praia() {
  const partes = [disco(1.2, 0.14, '#F8E3AE', '#E8C98A')];
  const agua = grade(16, 10, (u, v) => { const a = mistura(-0.35, 1.75, u) , r = mistura(0.2, 1.17, v); return [Math.cos(a) * r, 0.155, Math.sin(a) * r]; });
  partes.push(pintar(agua, cor('#A9D4F2'), false));
  partes.push(tubo([[1.1, -0.42], [0.55, -0.16], [0.26, 0.22], [-0.02, 0.7], [-0.24, 1.14]].map(([x, z]) => new T.Vector3(x, 0.15, z)), () => 0.07, () => cor('#EDFBFA'), { N: 18, M: 6 }));
  const m = daFrente(partes), concha = fazerConcha('rosa'); concha.objeto.position.set(-0.42, 0.2, -0.05); concha.objeto.scale.setScalar(0.95); concha.objeto.rotation.y = 0.2; m.add(concha.objeto);
  return m;
}
/** Bancada de madeira com a caixa de ferramentas. `encosto`: quanto a parede de trás sobe a mais. */
export function oficina(encosto = 0) {
  const partes = [];
  partes.push(peca(caixa(2.0, 0.16, 0.86), MADEIRA, 0, 0.62, 0.1), peca(caixa(1.96, 0.78 + encosto, 0.12), MADEIRA, 0, 0.76, -0.36), peca(caixa(1.98, 0.1, 0.16), '#DDAE79', 0, 1.5 + encosto, -0.36));
  [-0.84, 0.84].forEach(x => partes.push(peca(caixa(0.2, 0.64, 0.7), MADEIRA_FUNDA, x, 0, 0.1)));
  partes.push(peca(caixa(1.6, 0.12, 0.12), MADEIRA_FUNDA, 0, 0.22, 0.2));
  [[-0.5, 1.2], [0.2, 1.05], [-0.1, 1.34]].forEach(([x, y]) => partes.push(peca(caixa(0.36, 0.035, 0.02), '#A9733F', x, y, -0.295)));
  const caixaVermelha = [peca(caixa(0.74, 0.34, 0.42), '#DE5B52', 0, 0, 0), peca(caixa(0.62, 0.02, 0.3), '#A5342F', 0, 0.335, 0)];
  [-0.33, 0.33].forEach(x => caixaVermelha.push(peca(caixa(0.08, 0.3, 0.3, 0.55), '#D24F47', x, 0.33, 0)));
  const cabo = redondo(0.045, 0.045, 0.6, 10); cabo.rotateZ(Math.PI / 2); caixaVermelha.push(peca(cabo, '#C4D6E4', 0, 0.58, 0));
  caixaVermelha.forEach(g => { g.rotateY(-0.25); mover(g, 0.42, 0.78, 0.12); });
  return daFrente([...partes, ...caixaVermelha]);
}
function mercado() {
  const partes = [], CAPA = '#B0694A';
  [-1, 1].forEach(l => {
    partes.push(peca(caixa(1.02, 0.09, 1.1), CAPA, l * 0.52, 0, 0.34));
    partes.push(pintar(clara(10, 2, (u, v) => { const x = u * 0.98; return [l * x, 0.1 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12)), mistura(-0.18, 0.86, v)]; }), cor('#FFF3DA')));
    partes.push(pintar(clara(10, 1, (u, v) => { const x = u * 0.98; return [l * x, mistura(0.09, 0.1 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12)), v), 0.86]; }), cor('#E6CFA4')));
    const poste = redondo(0.075, 0.085, 1.2, 10); partes.push(peca(poste, MADEIRA, l * 0.74, 0.72, -0.12));
  });
  partes.push(peca(caixa(1.5, 0.62, 0.06), '#93603D', 0, 0.62, -0.34));
  partes.push(...toldo(2.06, 1.72, -0.42, 0.42, 0.42, ['#54B5A3', '#8EDCCB'], 5));
  return daFrente(partes);
}
function vila() {
  const partes = [];
  [[-0.84, 0.36], [0.84, 0.36], [-0.72, -0.36], [0.72, -0.36]].forEach(([x, z]) => partes.push(peca(redondo(0.07, 0.08, 1.3, 10), z > 0 ? MADEIRA : MADEIRA_FUNDA, x, 0.65, z)));
  partes.push(peca(caixa(1.66, 0.5, 0.5), '#D9A26B', 0, 0, 0.08), peca(caixa(1.84, 0.09, 0.72), '#E8B783', 0, 0.5, 0.1));
  partes.push(...toldo(2.08, 1.74, -0.4, 0.52, 0.42, ['#3F8583', '#FBEED2'], 7));
  const barra = redondo(0.055, 0.055, 1.84, 10); barra.rotateZ(Math.PI / 2); partes.push(peca(barra, MADEIRA, 0, 1.76, -0.4));
  // conchas coloridas no balcão: é onde se pede e se recusa
  [['#94BCDC', -0.4], ['#F7BBAF', 0], ['#F9DFA9', 0.4]].forEach(([c, x]) => partes.push(peca(bola(0.13, 0.75, 12), c, x, 0.66, 0.24)));
  return daFrente(partes);
}
function clareira() {
  const partes = [disco(1.3, 0.16, VERDE, VERDE_FUNDO)];
  const arvore = (x, z, r) => {
    partes.push(peca(redondo(r * 0.24, r * 0.3, r * 0.9, 10), '#A06A45', x, 0.16 + r * 0.4, z));
    [[0, 0, 0, 1], [-0.45, -0.22, 0.1, 0.66], [0.45, -0.2, 0.12, 0.64], [0, 0.42, -0.05, 0.7]].forEach(([a, b, c, k]) => partes.push(pintar(mover(bola(r * k, 0.94), x + a * r, 0.2 + r * 1.55 + b * r, z + c * r),
      (px, py, pz, nx, ny) => cor('#5F9E57').lerp(cor('#97CB6C'), suave(-0.5, 0.8, ny)))));
  };
  arvore(-0.74, -0.38, 0.5); arvore(0.8, -0.3, 0.4);
  const N = 6; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const q = grade(1, 1, (u, v) => [(i + u) / N - 0.5, 0, (j + v) / N - 0.5]); q.rotateY(Math.PI / 4); q.scale(1.05, 1, 0.8);
    partes.push(pintar(mover(q, 0.02, 0.185, 0.42), cor(['#FFFFFF', '#A9CCF6', '#5C9BEF'][(i % 2) + (j % 2)]), false));
  }
  return daFrente(partes);
}
function mirante() {
  const partes = [], morro = new T.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, Math.PI / 2); morro.scale(1.2, 0.72, 1.0);
  partes.push(pintar(morro, (x, y, z, nx, ny) => (y < 0.26 + 0.07 * Math.sin(Math.atan2(z, x) * 6) ? cor('#C58A5B') : cor(VERDE_FUNDO).lerp(cor(VERDE), suave(0.2, 0.9, ny)))));
  const AZUL = '#5F82C9', CLARO = '#9CC0EE';
  [-0.6, 0, 0.6].forEach(a => { const p = redondo(0.045, 0.055, 0.56, 8); p.rotateZ(a * 0.75); p.rotateY(a > 0 ? -0.3 : 0.3); partes.push(peca(p, AZUL, a * 0.3, 0.92, 0.05)); });
  partes.push(peca(bola(0.13), CLARO, 0, 1.2, 0.05));
  const luneta = [[0.2, 0.2, 0.44, -0.42, AZUL], [0.15, 0.17, 0.4, 0, CLARO], [0.1, 0.12, 0.34, 0.36, AZUL], [0.13, 0.13, 0.1, 0.56, '#4A69AB']].map(([r, r2, c, x, k]) => { const g = redondo(r, r2, c, 18); g.rotateZ(-Math.PI / 2); return peca(g, k, x, 0, 0); });
  const lente = redondo(0.16, 0.16, 0.03, 18); lente.rotateZ(-Math.PI / 2); luneta.push(peca(lente, '#BDEFFA', -0.65, 0, 0));
  luneta.forEach(g => { g.rotateZ(-0.24); g.rotateY(-0.5); mover(g, 0, 1.38, 0.05); });
  return daFrente([...partes, ...luneta]);
}
const farol = () => { const f = fazerFarol(); f.aneis(null); f.objeto.scale.setScalar(0.56); return f.objeto; };

/** Posição na ilha e altura de cada lugar. Duas fileiras de quatro, com folga para o dedo e para a placa. */
export const LUGARES_3D = {
  enseada: { x: -5.05, z: -1.5, alto: 1.7, fazer: enseada },
  farol: { x: -1.7, z: -2.3, alto: 2.6, fazer: farol },
  mirante: { x: 1.75, z: -2.45, alto: 1.7, fazer: mirante },
  clareira: { x: 5.05, z: -1.5, alto: 1.4, fazer: clareira },
  praia: { x: -4.75, z: 2.15, alto: 0.9, fazer: praia },
  vila: { x: -1.6, z: 2.55, alto: 1.8, fazer: vila },
  mercado: { x: 1.6, z: 2.55, alto: 1.8, fazer: mercado },
  oficina: { x: 4.75, z: 2.15, alto: 1.6, fazer: oficina },
};
