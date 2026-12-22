// Exemplo em 3D da Ilha do Farol: uma cena só. O Lume anda devagar pela praia; tocar numa concha leva o Lume até ela.
// Regras de calma: a câmera só se mexe quando alguém pede, nunca treme nem corta; nada pisca; há botão para parar tudo.
import * as T from './lib/three-0.186.1.min.js';
import { suave, alturaEm, deitarNoChao, fazerIlha, fazerMar, fazerEspuma, fazerCeu, fazerSombra, fazerDestino, fazerFarol, fazerEnfeites, fazerConcha, fazerLume, FAROL } from './pecas.js';

const el = id => document.getElementById(id);
const tela = el('cena'), MEDIR = new URLSearchParams(location.search).has('medir'); // ?medir=1 mostra os quadros por segundo

const VELOCIDADE = 0.95;          // passo do Lume, em unidades por segundo (a ilha tem cerca de 14 de largura)
const GIRO_MAX = 0.85;            // até onde dá para olhar para os lados, em radianos (uns 49 graus)
const GIRO_POR_SEGUNDO = 0.55;    // teto da velocidade da câmera, mesmo com arrasto rápido
const FOLGA_DO_TOQUE = 74;        // distância, em pixels, que ainda conta como toque na concha
const ARRASTO = 18;               // menos que isto é toque, não arrasto (o dedo da criança escorrega)
const NOMES = ['azul', 'rosa', 'amarela'];

/* ---------- desenho ---------- */
let pintor;
try {
  pintor = new T.WebGLRenderer({ canvas: tela, antialias: true, alpha: false, powerPreference: 'low-power', stencil: false });
} catch (e) { window.ilha3d.falhou(); throw e; }
const QUALIDADES = [1.5, 1.25, 1, 0.75].filter((q, i) => i > 1 || q <= (window.devicePixelRatio || 1));
let qualidade = 0;
const cena = new T.Scene();
cena.background = new T.Color('#EAF3F2');
const camera = new T.PerspectiveCamera(36, 1, 0.5, 130);
cena.add(new T.HemisphereLight('#FFFFFF', '#F7EAD6', 2.55));
const sol = new T.DirectionalLight('#FFFFFF', 0.7); sol.position.set(-4.5, 7.5, 5.5); cena.add(sol);

const mar = fazerMar(), espuma1 = fazerEspuma(1.035, 0.03, 0.85), espuma2 = fazerEspuma(1.17, 0.022, 0.5);
const farol = fazerFarol(), destino = fazerDestino(), lume = fazerLume();
farol.grupo.position.set(FAROL.x, alturaEm(FAROL.x, FAROL.z) - 0.06, FAROL.z);
const sombraFarol = fazerSombra(1.9, 0.3); sombraFarol.position.set(FAROL.x + 0.2, alturaEm(FAROL.x, FAROL.z + 0.4) + 0.05, FAROL.z + 0.1);
cena.add(fazerCeu(), mar, espuma1, espuma2, fazerIlha(), fazerEnfeites(), sombraFarol, farol.grupo, destino, lume.grupo);
const conchas = NOMES.map(nome => { const c = fazerConcha(nome); cena.add(c.grupo); return { nome, ...c, achada: false, some: 0 }; });
farol.luz(0);

/* ---------- arranjo da praia: deitado (largo) ou em pé (fundo) ---------- */
const ARRANJOS = {
  deitado: { chao: [0.1, 2.1, 4.6, 1.75], conchas: [[-3.5, 2.9], [0.5, 3.75], [3.9, 2.0]], passeio: [[-1.7, 1.5], [1.6, 1.3], [2.0, 2.4], [-1.2, 2.5]], sobe: 0.27, abre: 34 },
  em_pe: { chao: [-0.1, 1.9, 2.3, 2.3], conchas: [[-2.0, 2.3], [-0.5, 4.2], [1.9, 2.8]], passeio: [[0.4, 0.8], [1.2, 1.3], [0.3, 2.5], [-0.6, 1.4]], sobe: 0.46, abre: 44 },
};
let arranjo = null;
function arrumar(nome) {
  if (arranjo === ARRANJOS[nome]) return;
  arranjo = ARRANJOS[nome];
  conchas.forEach((c, i) => {
    const [x, z] = arranjo.conchas[i];
    c.grupo.position.set(x, alturaEm(x, z) + 0.02, z);
    c.corpo.rotation.y = [0.22, -0.08, -0.26][i]; deitarNoChao(c.sombra, x, z);
  });
  const [x, z] = arranjo.passeio[0]; porLume(x, z); parar();
}
const dentroDaPraia = (x, z) => {
  const [cx, cz, a, b] = arranjo.chao, dx = (x - cx) / a, dz = (z - cz) / b, d = Math.hypot(dx, dz);
  return d <= 1 ? [x, z] : [cx + dx / d * a, cz + dz / d * b];
};

/* ---------- câmera ---------- */
let giro = 0, giroPedido = 0, distancia = 14;
const alvo = new T.Vector3(0, 1.1, 0.4);
function porCamera(g = giro, d = distancia) {
  const s = arranjo.sobe;
  camera.position.set(alvo.x + Math.sin(g) * Math.cos(s) * d, alvo.y + Math.sin(s) * d, alvo.z + Math.cos(g) * Math.cos(s) * d);
  camera.lookAt(alvo); camera.updateMatrixWorld();
}
/** Afasta a câmera até tudo o que importa caber no quadro, longe dos botões, de frente e nos dois lados. */
function enquadrar(largura, altura) {
  const p = new T.Vector3(), cantos = [];
  conchas.forEach((c, i) => { const [x, z] = arranjo.conchas[i]; cantos.push([x - 0.6, 0.2, z], [x + 0.6, 0.2, z], [x, 0.1, z + 0.45]); });
  const [cx, cz, a, b] = arranjo.chao; cantos.push([cx - a, 1.9, cz], [cx + a, 1.9, cz], [cx, 0.1, cz + b]);
  const topo = [FAROL.x, farol.grupo.position.y + farol.alto, FAROL.z];
  const margemX = 1 - 16 / largura, cima = 1 - 2 * (arranjo === ARRANJOS.em_pe ? 96 : 12) / altura, baixo = -1 + 2 * (arranjo === ARRANJOS.em_pe ? 190 : altura < 480 ? 80 : 104) / altura;
  const cabe = d => [0, -GIRO_MAX * 0.6, GIRO_MAX * 0.6].every(g => {
    porCamera(g, d);
    return cantos.every(q => { p.set(...q).project(camera); return Math.abs(p.x) <= margemX && p.y >= baixo; }) && (p.set(...topo).project(camera), p.y <= cima);
  });
  for (distancia = 8; distancia < 32 && !cabe(distancia); distancia += 0.25);
  porCamera();
}
let ultimoTamanho = '';
function ajustar() {
  const w = tela.clientWidth, h = tela.clientHeight;
  if (!w || !h) return;
  const chave = w + 'x' + h + 'x' + qualidade;
  if (chave === ultimoTamanho) return;
  ultimoTamanho = chave;
  pintor.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALIDADES[qualidade]));
  pintor.setSize(w, h, false);
  camera.aspect = w / h;
  arrumar(w / h < 0.95 ? 'em_pe' : 'deitado');
  camera.fov = arranjo.abre; camera.updateProjectionMatrix();
  enquadrar(w, h); pedir();
}

/* ---------- fala ---------- */
const falar = texto => { if (el('fala').textContent !== texto) el('fala').textContent = texto; };

/* ---------- Lume ---------- */
let anda = null, passo = 0, forca = 0, guina = 0, parado = 0, proximo = 1;
function porLume(x, z) { lume.grupo.position.set(x, alturaEm(x, z), z); deitarNoChao(lume.sombra, x, z); }
function parar() { anda = null; destino.material.opacity = 0; parado = 0; }
/** Leva o Lume a um ponto. `pedido` = alguém tocou (mostra a roda no chão); `aoChegar` roda no fim. */
function levar(x, z, pedido, aoChegar) {
  const [X, Z] = dentroDaPraia(x, z), de = lume.grupo.position, total = Math.hypot(X - de.x, Z - de.z);
  if (pedido) { destino.position.set(X, alturaEm(X, Z) + 0.03, Z); deitarNoChao(destino, X, Z); }
  destino.visible = !!pedido;
  if (!movimento) return trocarDeLugar(X, Z, aoChegar);
  if (total < 0.05) { parar(); if (aoChegar) aoChegar(); return pedir(); }
  anda = { dx: de.x, dz: de.z, x: X, z: Z, total, feito: 0, tempo: 0, pedido, aoChegar };
  pedir();
}
/** Sem movimento: o Lume some devagar aqui e aparece devagar lá. */
let troca = null;
function trocarDeLugar(x, z, aoChegar) { troca = { x, z, aoChegar, tempo: 0, foi: false }; anda = null; pedir(); }

function irAteConcha(c) {
  if (c.achada) { falar('A concha ' + c.nome + ' já está guardada.'); return; }
  falar('Eu vou até a concha ' + c.nome + '.');
  const i = conchas.indexOf(c), [x, z] = arranjo.conchas[i];
  levar(x + (x < 0 ? 0.55 : -0.55), z - 1.25, true, () => guardar(c));
}
function guardar(c) {
  if (c.achada) return;
  c.achada = true;
  document.querySelector('[data-concha="' + c.nome + '"]').classList.add('achada');
  document.querySelector('[data-concha="' + c.nome + '"]').setAttribute('aria-label', 'Concha ' + c.nome + ' guardada');
  const n = conchas.filter(k => k.achada).length;
  if (n === conchas.length) {
    acender = 1; el('denovo').hidden = false;
    falar('Achei as três conchas. O farol acendeu.');
  } else falar('Achei a concha ' + c.nome + '.');
  pedir();
}
function denovo() {
  conchas.forEach(c => { c.achada = false; const b = document.querySelector('[data-concha="' + c.nome + '"]'); b.classList.remove('achada'); b.setAttribute('aria-label', 'Ir até a concha ' + c.nome); });
  acender = 0; el('denovo').hidden = true; falar('As conchas voltaram para a praia. Toque em uma concha.');
  tela.focus({ preventScroll: true }); pedir();
}

/* piscada lenta e rara, sempre no mesmo ritmo; não pisca com o movimento parado */
const INTERVALOS = [5.5, 7.5, 6.5], PISCADA = 0.5; // segundos
let piscando = -1, faltaPiscar = 3, qualPiscada = 0;
function piscar(dt) {
  if (!movimento) { if (piscando >= 0) { piscando = -1; lume.abrirOlhos(1); } return; }
  if (piscando < 0) { faltaPiscar -= dt; if (faltaPiscar > 0) return; piscando = 0; }
  piscando += dt;
  const f = piscando / PISCADA;
  if (f >= 1) { piscando = -1; faltaPiscar = INTERVALOS[qualPiscada = (qualPiscada + 1) % INTERVALOS.length]; lume.abrirOlhos(1); return; }
  lume.abrirOlhos(f < 0.42 ? 1 - suave(0, 0.42, f) : suave(0.52, 1, f));
}

/* ---------- movimento ligado ou parado ---------- */
const menos = window.matchMedia('(prefers-reduced-motion: reduce)');
let movimento = !menos.matches, acender = 0, aceso = 0, mare = 0;
function mudarMovimento(liga) {
  movimento = liga;
  el('movimento').setAttribute('aria-pressed', String(!liga));
  el('movimento').textContent = liga ? 'Parar o movimento' : 'Ligar o movimento';
  if (!liga && anda) { const a = anda; anda = null; forca = 0; lume.posar(0, 0); if (a.pedido) trocarDeLugar(a.x, a.z, a.aoChegar); }
  parado = 0; pedir();
}
el('movimento').addEventListener('click', () => mudarMovimento(!movimento));
menos.addEventListener('change', e => mudarMovimento(!e.matches));

/* ---------- toque, arrasto, teclado e botões ---------- */
const raio = new T.Raycaster(), plano = new T.Plane(new T.Vector3(0, 1, 0), -0.25), v2 = new T.Vector2(), v3 = new T.Vector3();
let dedo = null;
tela.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button > 0) return;
  dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, giro: giroPedido, longe: false };
  try { tela.setPointerCapture(e.pointerId); } catch { /* sem captura, o arrasto vale só dentro da tela */ }
});
tela.addEventListener('pointermove', e => {
  if (!dedo || e.pointerId !== dedo.id) return;
  const dx = e.clientX - dedo.x;
  if (!dedo.longe && Math.hypot(dx, e.clientY - dedo.y) > ARRASTO) { dedo.longe = true; dedo.x = e.clientX; return; }
  if (dedo.longe) olhar(dedo.giro - dx * 0.0042);
});
const soltar = e => {
  if (!dedo || e.pointerId !== dedo.id) return;
  const foiToque = !dedo.longe && e.type === 'pointerup'; dedo = null;
  if (foiToque) tocar(e.clientX, e.clientY);
};
tela.addEventListener('pointerup', soltar); tela.addEventListener('pointercancel', soltar);

function tocar(cx, cy) {
  const r = tela.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  let perto = null, menor = FOLGA_DO_TOQUE;
  conchas.forEach(c => {
    if (c.achada) return;
    v3.copy(c.grupo.position).setY(c.grupo.position.y + 0.3).project(camera);
    const d = Math.hypot((v3.x + 1) / 2 * r.width - x, (1 - v3.y) / 2 * r.height - y);
    if (d < menor) { menor = d; perto = c; }
  });
  if (perto) return irAteConcha(perto);
  v2.set(x / r.width * 2 - 1, 1 - y / r.height * 2); raio.setFromCamera(v2, camera);
  const p = raio.ray.intersectPlane(plano, v3);
  if (p && Math.hypot(p.x / 7.6, p.z / 5.6) < 1.05 && p.z > -1.2) { falar('Eu vou até ali.'); levar(p.x, p.z, true, null); }
}
function olhar(g) {
  giroPedido = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, g));
  el('esquerda').disabled = giroPedido <= -GIRO_MAX + 0.01; el('direita').disabled = giroPedido >= GIRO_MAX - 0.01;
  pedir();
}
/** Botões e setas: um passo de câmera. Sem movimento, a cena esmaece, muda e volta. */
function passoDaCamera(lado) {
  const g = giroPedido + lado * GIRO_MAX / 2;
  if (movimento) return olhar(g);
  tela.classList.add('troca');
  setTimeout(() => { olhar(g); giro = giroPedido; porCamera(); pedir(); setTimeout(() => tela.classList.remove('troca'), 60); }, 460);
}
el('esquerda').addEventListener('click', () => passoDaCamera(-1));
el('direita').addEventListener('click', () => passoDaCamera(1));
tela.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') passoDaCamera(-1); else if (e.key === 'ArrowRight') passoDaCamera(1); else return;
  e.preventDefault();
});
document.querySelectorAll('[data-concha]').forEach(b => b.addEventListener('click', () => irAteConcha(conchas.find(c => c.nome === b.dataset.concha))));
el('denovo').addEventListener('click', denovo);

/* ---------- laço: desenha só quando algo muda; parado de verdade, não gasta bateria ---------- */
let pedido = 0, antes = 0, desenhado = 0, quadros = 0;
function pedir() { if (!pedido && !document.hidden) pedido = requestAnimationFrame(quadro); }
const aproxima = (de, para, taxa, dt) => { const n = de + (para - de) * (1 - Math.exp(-taxa * dt)); return Math.abs(para - n) < 0.0015 ? para : n; };

function quadro(agora) {
  pedido = 0;
  const dt = Math.min(0.05, Math.max(0.001, (agora - antes) / 1000 || 0.016));
  const rapido = !!anda || !!troca || piscando >= 0 || giro !== giroPedido || forca > 0 || aceso !== acender || conchas.some(c => c.some !== (c.achada ? 1 : 0));
  // só o mar mexendo: 20 desenhos por segundo bastam
  if (!rapido && movimento && agora - desenhado < 48) return pedir();
  antes = agora;
  const passouReal = Math.min(0.1, (agora - desenhado) / 1000 || 0.016); // tempo desde o último desenho

  if (giro !== giroPedido) {
    const n = aproxima(giro, giroPedido, 3.2, dt), teto = GIRO_POR_SEGUNDO * dt;
    giro += Math.max(-teto, Math.min(teto, n - giro)); if (Math.abs(giro - giroPedido) < 0.0015) giro = giroPedido;
    porCamera();
  }
  andar(dt); piscar(rapido ? dt : passouReal);
  if (movimento) {
    mare += passouReal;
    const m = 0.5 - 0.5 * Math.cos(mare * Math.PI * 2 / 11); // uma onda a cada 11 segundos
    espuma1.scale.set(1 + 0.022 * m, 1, 1 + 0.022 * m); espuma2.scale.set(1 - 0.02 * m, 1, 1 - 0.02 * m);
    espuma1.material.opacity = 1 - 0.35 * m; espuma2.material.opacity = 0.55 + 0.45 * m;
  }
  conchas.forEach(c => {
    const vai = c.achada ? 1 : 0; if (c.some === vai) return;
    c.some = vai > c.some ? Math.min(1, c.some + dt / 1.1) : Math.max(0, c.some - dt / 1.1);
    const s = suave(0, 1, c.some);
    c.corpo.material.opacity = 1 - s; c.sombra.material.opacity = 1 - s; c.corpo.position.y = movimento ? s * 0.7 : 0; c.grupo.visible = c.some < 1;
  });
  if (aceso !== acender) { aceso = acender > aceso ? Math.min(1, aceso + dt / 3.5) : Math.max(0, aceso - dt / 1.5); farol.luz(suave(0, 1, aceso)); }
  if (farol.clarao.visible) farol.clarao.quaternion.copy(camera.quaternion);

  pintor.render(cena, camera);
  if (rapido) medirQuadro(agora - desenhado); desenhado = agora; quadros++;
  if (movimento || rapido) pedir();
}

function andar(dt) {
  if (troca) {
    troca.tempo += dt;
    if (!troca.foi) { const o = 1 - suave(0, 0.45, troca.tempo); lume.opacidade(o); if (troca.tempo >= 0.5) { troca.foi = true; troca.tempo = 0; porLume(troca.x, troca.z); } }
    else { lume.opacidade(suave(0, 0.45, troca.tempo)); if (troca.tempo >= 0.5) { const f = troca.aoChegar; lume.opacidade(1); troca = null; destino.material.opacity = 0; if (f) f(); } }
    if (troca) destino.material.opacity = destino.visible ? 0.7 : 0;
    return;
  }
  if (anda) {
    anda.tempo += dt; parado = 0;
    // sai e chega devagar, sem tranco
    const resta = anda.total - anda.feito, v = VELOCIDADE * Math.min(1, 0.15 + anda.tempo / 0.8, 0.12 + resta / 0.7);
    anda.feito = Math.min(anda.total, anda.feito + v * dt);
    const f = anda.feito / anda.total; porLume(anda.dx + (anda.x - anda.dx) * f, anda.dz + (anda.z - anda.dz) * f);
    forca = aproxima(forca, 1, 4, dt);
    if (anda.pedido) destino.material.opacity = 0.75 * Math.min(1, anda.tempo / 0.4) * suave(0, 0.5, resta);
    if (anda.feito >= anda.total - 0.004) { const c = anda.aoChegar; parar(); if (c) c(); }
  } else {
    forca = aproxima(forca, 0, 4, dt);
    parado += dt;
    // sem ninguém pedir nada, o Lume passeia sempre pelo mesmo caminho, com paradas longas
    if (movimento && parado > (acender ? 14 : 5) && !dedo) { const [x, z] = arranjo.passeio[proximo]; proximo = (proximo + 1) % arranjo.passeio.length; levar(x, z, false, null); }
  }
  passo += dt * 4.4 * forca; lume.posar(passo, forca);
  // vira para onde anda, mas o rosto continua à vista de quem olha
  let quer = giro;
  if (anda) { let d = Math.atan2(anda.x - anda.dx, anda.z - anda.dz) - giro; d = Math.atan2(Math.sin(d), Math.cos(d)); quer = giro + Math.max(-0.75, Math.min(0.75, d)); }
  guina = aproxima(guina, quer, 2.6, dt); lume.vira.rotation.y = guina;
}

/* ---------- qualidade: se o aparelho não acompanha, desenha com menos pontos ---------- */
let amostra = [], ultimos = [];
function medirQuadro(ms) {
  if (ms > 250) return;
  amostra.push(ms); ultimos.push(ms); if (ultimos.length > 90) ultimos.shift();
  if (amostra.length < 45) return;
  const meio = [...amostra].sort((a, b) => a - b)[22]; amostra = [];
  if (meio > 34 && qualidade < QUALIDADES.length - 1) { qualidade++; ajustar(); }
}
const estado = () => {
  const o = [...ultimos].sort((a, b) => a - b), meio = o[o.length >> 1] || 0, i = pintor.info.render;
  return { quadrosPorSegundo: meio ? Math.round(1000 / meio) : 0, quadroLento: Math.round(o[Math.floor(o.length * 0.95)] || 0), triangulos: i.triangles, desenhos: i.calls, nitidez: pintor.getPixelRatio(), tela: tela.width + 'x' + tela.height, abriuEm: abriu, quadros, movimento, giro: +giro.toFixed(3), distancia, piscando: piscando >= 0, lume: lume.grupo.position.toArray().map(n => +n.toFixed(2)), aceso };
};
const naTela = () => { const r = tela.getBoundingClientRect(); return Object.fromEntries([...conchas.map(c => [c.nome, c.grupo.position.clone().setY(c.grupo.position.y + 0.3)]), ['lume', lume.grupo.position.clone().setY(1)], ['topoDoFarol', new T.Vector3(FAROL.x, farol.grupo.position.y + farol.alto, FAROL.z)]].map(([n, p]) => { p.project(camera); return [n, [Math.round((p.x + 1) / 2 * r.width), Math.round((1 - p.y) / 2 * r.height)]]; })); };
if (MEDIR) {
  el('medida').hidden = false;
  setInterval(() => { const s = estado(); el('medida').textContent = s.quadrosPorSegundo + ' quadros por segundo (andando)\nquadro lento: ' + s.quadroLento + ' ms\n' + s.triangulos + ' triângulos, ' + s.desenhos + ' desenhos\ntela ' + s.tela + ', nitidez ' + s.nitidez + '\nabriu em ' + s.abriuEm + ' ms'; }, 1000);
}

/* ---------- abrir ---------- */
document.addEventListener('visibilitychange', () => { if (!document.hidden) { antes = desenhado = performance.now(); pedir(); } });
tela.addEventListener('webglcontextlost', e => { e.preventDefault(); if (pedido) cancelAnimationFrame(pedido); pedido = 0; window.ilha3d.falhou(); });
tela.addEventListener('webglcontextrestored', () => location.reload()); // o Android pode tirar a placa de vídeo do app em segundo plano
new ResizeObserver(ajustar).observe(tela);
ajustar(); if (!arranjo) arrumar('deitado');
porCamera(); pintor.render(cena, camera);
const abriu = Math.round(performance.now());
mudarMovimento(movimento);
tela.classList.add('visivel');
window.ilha3d.pronta(); window.ilha3d.estado = estado; window.ilha3d.naTela = naTela;
falar('Toque em uma concha. Eu vou até lá.');
