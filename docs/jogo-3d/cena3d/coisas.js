// Coisas do cenário: o farol com os anéis de luz, a concha e a onda da calma.
import * as T from './lib/three-0.186.1.min.js';
import { cor, suave, mistura, pintar, juntar, mover, malha, grade, parada, fazerSombra } from './pintura.js';

export const ANEIS = 5;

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
  const objeto = new T.Group();
  const torre = parada(partes); objeto.add(torre);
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
  const h = malha(pos, idx, cr, 4);
  h.translate(0, 0, -0.72); // fica atrás da torre (o disco olha para a câmera), para não cortar as faixas
  const clarao = new T.Mesh(h, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
  clarao.scale.setScalar(2.5); clarao.position.y = LY; clarao.renderOrder = 4; clarao.visible = false;
  // os anéis de luz do jogo: um arco por anel, atrás da torre; aceso é grosso e âmbar, apagado é fino e claro
  const raioDoAnel = i => 0.66 + i * 0.3;
  const arcos = Array.from({ length: ANEIS }, (_, i) => [true, false].map(aceso => {
    const g = new T.TorusGeometry(raioDoAnel(i), aceso ? 0.062 : 0.02, 6, 36, Math.PI);
    const m = new T.Mesh(pintar(g, cor(aceso ? '#E5A53B' : '#AFC3C4'), false), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: aceso ? 0.5 + 0.11 * i : 0.7, depthWrite: false }));
    m.position.set(0, LY + 0.02, -0.62); m.renderOrder = 4; m.visible = false; objeto.add(m);
    return m;
  }));
  objeto.add(lanterna, clarao);
  const APAGADA = cor('#E3C48F'), ACESA = cor('#FFCB62');
  let acesos = -1;
  return { objeto, altura: LY + 0.98, frente: 1.15,
    /** Largura da torre: 1 na ilha; menor ao lado do museu, onde ela tem de caber na caixa da figura. Os anéis se aproximam junto. */
    afinar(k) {
      torre.scale.set(k, 1, k); lanterna.scale.set(k, 1, k); this.frente = 1.15 * k;
      arcos.forEach((par, i) => par.forEach(m => m.scale.setScalar(k < 1 ? (0.64 + i * 0.15) / raioDoAnel(i) : 1)));
    },
    /** Acende a lanterna e os anéis. `null` = farol de enfeite, sem anéis. */
    aneis(n) {
      if (n === acesos) return; acesos = n;
      const q = (n || 0) / ANEIS;
      lanterna.material.color.copy(APAGADA).lerp(ACESA, n === null ? 0.6 : Math.min(1, q * 1.4)); clarao.material.opacity = q; clarao.visible = q > 0;
      arcos.forEach(([aceso, apagado], i) => { aceso.visible = n !== null && i < n; apagado.visible = n !== null && i >= n; });
    },
    acesos: () => acesos,
    posar: () => false };
}

/* ---------- concha ---------- */
const CORES_DA_CONCHA = { azul: ['#94BCDC', '#6C9DC1', '#C3DCEE'], rosa: ['#F7BBAF', '#E69185', '#FCDAD2'], amarela: ['#F9DFA9', '#E6BC72', '#FDF0D3'] };
function formaDaConcha(nome) {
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
  const g = malha(pos, idx, cr); g.computeVertexNormals();
  const pe = new T.SphereGeometry(0.2, 12, 8); pe.scale(1.7, 0.62, 0.55); mover(pe, 0, 0.03, 0.05); pintar(pe, FUNDA.clone().lerp(CLARA, 0.55), false);
  return juntar([g, pe]);
}
/** A concha amarela do aquecer e da ilha: deitada na areia, virada para quem olha. `em_pe` = de frente, como na figura. */
export function fazerConcha(nome, em_pe = false) {
  const m = new T.Mesh(formaDaConcha(nome), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  if (em_pe) { m.scale.set(0.76, 1.12, 0.9); m.position.y = 0.1; } // em pé, o pé da concha encosta no chão ou no caixote
  m.rotation.x = em_pe ? -0.2 : -0.62;
  const objeto = new T.Group(), sombra = fazerSombra(em_pe ? 0.6 : 0.92, 0.34); sombra.position.set(0, 0.02, -0.1);
  objeto.add(m, sombra);
  return { objeto, altura: em_pe ? 1.2 : 0.84, frente: 0.2, porCima: true, posar: () => false };
}

/* ---------- onda da calma ---------- */
/** A água sobe e desce no tempo da respiração. `por(q)`: 0 = baixa, 1 = no alto. */
export function fazerOnda() {
  const objeto = new T.Group();
  const camada = (z0, largo, alto, fase, FUNDO, CLARA) => {
    const crista = x => z0 + 0.7 * Math.sin(x * 0.3 + fase), altura = x => 1 + 0.13 * Math.sin(x * 0.42 + fase * 2) + 0.06 * Math.sin(x * 0.9);
    const g = grade(56, 22, (u, v) => {
      const x = mistura(-24, 24, u), z = mistura(z0 - 7, 5.5, v), d = (z - crista(x)) / largo;
      return [x, 0.06 + alto * altura(x) * Math.exp(-d * d * (d > 0 ? 1.5 : 0.8)), z];
    });
    pintar(g, (x, y) => cor(FUNDO).lerp(cor(CLARA), suave(0.1, alto * 1.08, y)), false);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    // espuma: uma fita clara deitada na crista
    const e = grade(56, 3, (u, v) => { const x = mistura(-24, 24, u), z = crista(x) + mistura(-0.5, 0.42, v), d = (z - crista(x)) / largo; return [x, 0.06 + alto * altura(x) * Math.exp(-d * d * (d > 0 ? 1.5 : 0.8)) + 0.02, z]; });
    const fita = new T.Mesh(pintar(e, cor('#EFFAF7'), false), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    m.add(fita); objeto.add(m);
    return m;
  };
  const tras = camada(-11, 3.4, 2.5, 1.4, '#A9D8D1', '#BFE4DD'), frente = camada(-5, 2.9, 1.75, 0, '#7FBFB5', '#A2D5CB');
  return { objeto, por(q) { tras.scale.y = mistura(0.4, 1.12, q); frente.scale.y = mistura(0.3, 1.12, suave(0, 1, q)); tras.position.x = mistura(0.5, -0.5, q); frente.position.x = mistura(-0.5, 0.5, q); } };
}
