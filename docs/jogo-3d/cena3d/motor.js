// O motor do 3D: uma camada atrás das telas do jogo. Só observa: não muda tarefa, fala, voz nem registro. O jogo não sabe que ele existe.
// Se o 3D não abre, cai ou está desligado, a classe tem3d sai do <html> e o cenário 2D de sempre reaparece na mesma tela.
import * as T from './lib/three-0.186.1.min.js';
import { horizonteDoFundo, ritmo, fazerJuiz } from './contas.js';
import { suave } from './pintura.js';
import { registrar, preparar, pronta, trocarElenco, posicionar, posar, porPlacas, soltarPlacas, emCena } from './encaixe.js';
import { fazerCantoDaIlha, fazerCantoDaPraia, fazerCantoDoMapa } from './mundo.js';
import { PECAS, EM_2D, aPreparar } from './elenco.js';
import { fazerOnda } from './coisas.js';
import { LUGARES_3D } from './lugares3d.js';
/* global E, falasPendentes */

const MEDIR = new URLSearchParams(location.search).has('medir'); // ?medir=1 mostra os quadros por segundo e desenha sem folga
const app = document.getElementById('app'), html = document.documentElement;
const QUALIDADES = [1.5, 1.25, 1, 0.75].filter((q, i) => i > 1 || q <= (window.devicePixelRatio || 1));

for (const [nome, { criar, ...op }] of Object.entries(PECAS)) if (!EM_2D.includes(nome)) registrar(nome, criar, op);

const camada = document.createElement('canvas');
camada.id = 'cena3d'; camada.setAttribute('aria-hidden', 'true');
let pintor = null, recusou = false;
/** A placa de vídeo só é chamada quando o 3D vai aparecer: com o cenário em 2D, nada é montado. Devolve false se o aparelho não tem 3D. */
function acordar() {
  if (pintor) return true;
  try { pintor = new T.WebGLRenderer({ canvas: camada, antialias: true, alpha: false, powerPreference: 'low-power', stencil: false }); } catch (e) { caiu = true; return false; }
  pintor.debug.onShaderError = () => { recusou = true; }; // a placa recusou o desenho: o three.js não lança erro, só chama aqui
  return true;
}
const fundo2d = new Image(); fundo2d.src = '../jogo/img/fundo.webp'; // já no aparelho, para a volta ao 2D não esperar a rede

const menos = window.matchMedia('(prefers-reduced-motion: reduce)');
const jogo = () => (typeof E !== 'undefined' && E && E.config ? E.config.sensorial : null);
const parado = () => menos.matches || !!(jogo() && jogo().modoCalmo);
const falando = () => typeof falasPendentes !== 'undefined' && falasPendentes.length > 0;

/* ---------- cantos: feitos na primeira vez que aparecem ---------- */
const prontos = {}, FAZER = { ilha: fazerCantoDaIlha, praia: fazerCantoDaPraia, mapa: () => fazerCantoDoMapa(LUGARES_3D) };
const cantoDe = nome => prontos[nome] || (prontos[nome] = FAZER[nome]());
let onda = null;

let ligado = false, caiu = false, palco = null, pulaPalco = null, soNaAbertura = false, canto = null, tela = null, qualidade = 0, tamanho = '', enquadre = '';
let pedido = 0, desenhado = 0, sujo = false, mexeAte = 0, quadros = 0;
let subida = { de: 0, para: 0, t0: 0, dura: 1 };

function desligar() {
  if (!ligado) return;
  ligado = false; html.classList.remove('tem3d', 'onda3d'); trocarElenco(null, null);
  const mapa = palco && palco.querySelector('.mapa-ilha'); if (mapa) soltarPlacas(mapa);
  palco = null; enquadre = '';
  if (pedido) cancelAnimationFrame(pedido); pedido = 0;
}
/** O 3D saiu no meio: volta o 2D já, na mesma tela, e só tenta de novo na tela seguinte, se der. */
function cair(deVez) { const era = palco || app.querySelector('.tela .palco'); desligar(); caiu = !!deVez; pulaPalco = era; }

const altoDaOnda = agora => { const k = Math.min(1, (agora - subida.t0) / subida.dura); return subida.de + (subida.para - subida.de) * suave(0, 1, k); };
function acertarOnda(agora) {
  const cx = palco.querySelector('.onda-caixa'), usa = !!cx && !parado();
  html.classList.toggle('onda3d', usa);
  if (usa && !onda) { onda = fazerOnda(); }
  if (!onda) return;
  if (!usa) { onda.objeto.removeFromParent(); return; }
  if (onda.objeto.parent !== canto.cena) { canto.cena.add(onda.objeto); subida = { de: 0, para: 0, t0: agora, dura: 1 }; }
  const para = cx.classList.contains('sobe') ? 1 : 0;
  if (para !== subida.para) subida = { de: altoDaOnda(agora), para, t0: agora, dura: para ? 4000 : 6000 }; // o mesmo tempo da fala
}

/** Lê a tela do jogo e arruma tudo de novo. Chamada a cada mudança da página, antes de o navegador pintar. */
function acertar() {
  const novo = app.querySelector('.tela .palco'), cfg = jogo();
  if (caiu || !novo || !cfg || cfg.cenario !== '3d' || novo.closest('.silencio') || novo === pulaPalco || (soNaAbertura && !novo.closest('.inicio')) || !acordar()) { desligar(); return; }
  pulaPalco = null; soNaAbertura = false; // lentidão passageira: a sessão seguinte tenta o 3D de novo, uma vez
  const agora = performance.now(), nome = novo.closest('.inicio') ? 'ilha' : novo.querySelector('.mapa-ilha') ? 'mapa' : 'praia', outro = novo !== palco;
  try {
    const antes = canto; canto = cantoDe(nome);
    if (outro && palco) vigia.unobserve(palco);
    palco = novo; if (outro) vigia.observe(palco);
    const mudou = trocarElenco(palco, canto.cena);
    acertarOnda(agora);
    if (canto.farolzinho) canto.farolzinho(!palco.querySelector('.tesouro'));
    for (const { peca, modelo } of emCena()) if (peca === 'farol') { modelo.afinar(nome === 'ilha' ? 1 : 0.74); modelo.aneis(palco.querySelectorAll('.aneis path:not([stroke-dasharray])').length); }
    if (nome === 'mapa') { const abertos = [...palco.querySelectorAll('.lugar-botao')].map(b => b.dataset.l); canto.abrir(abertos); if (outro) prepararAmigos(abertos); }
    const entrou = !ligado;
    ligado = true; html.classList.add('tem3d');
    if (outro || mudou || entrou) { desenhar(agora, 0); if (entrou || antes !== canto) esmaecer(); }
    if (entrou && !adiantando) adiantando = setTimeout(adiantar, 900);
    pedir();
  } catch (e) { console.error(e); cair(true); }
}
/** Troca de canto: a cena nova aparece devagar, sem voo de câmera. Com o movimento parado, na hora. */
function esmaecer() {
  camada.style.transition = 'none'; camada.style.opacity = parado() ? '1' : '0';
  if (parado()) return;
  void camada.offsetWidth; camada.style.transition = 'opacity .3s ease'; camada.style.opacity = '1';
}

function medirTela() {
  const l = window.innerWidth, H = window.innerHeight, r = palco.getBoundingClientRect(), a = Math.min(H, Math.round(r.bottom));
  const chave = l + 'x' + H + 'x' + qualidade;
  if (chave !== tamanho) { tamanho = chave; pintor.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALIDADES[qualidade])); pintor.setSize(l, H, false); pintor.setScissorTest(true); }
  const logo = palco.querySelector('.logo'), beira = Math.max(0, Math.round((parseFloat(getComputedStyle(camada).marginBottom) || 0) - (H - a))), alto = canto.nome === 'ilha' ? Math.round((logo ? logo.getBoundingClientRect().bottom : r.top) + 6) : Math.round(r.top + 88);
  tela = { l, a, horizonte: r.top + horizonteDoFundo(r.width, r.height), alto, beira };
  const novo = [canto.nome, l, H, a, Math.round(tela.horizonte), alto, beira].join();
  if (novo === enquadre || a < 40) return;
  enquadre = novo;
  pintor.setViewport(0, H - a, l, a); pintor.setScissor(0, H - a, l, a);
  canto.enquadrar(tela);
}
function acertarPlacas() {
  const mapa = palco.querySelector('.mapa-ilha'); if (!mapa) return;
  const legenda = palco.querySelector('.legenda'), livre = Math.max(palco.getBoundingClientRect().top, legenda && legenda.textContent ? legenda.getBoundingClientRect().bottom : 0) + 2;
  if (tela.l < 600 || window.innerHeight < 480 || !porPlacas(mapa, canto, tela, palco, livre)) soltarPlacas(mapa);
}

function desenhar(agora, dt) {
  sujo = false;
  medirTela();
  acertarPlacas();
  if (onda && onda.objeto.parent) onda.por(altoDaOnda(agora));
  posicionar(canto, tela);
  const anda = posar(dt, parado());
  if (!parado()) canto.animar(dt);
  pintor.render(canto.cena, canto.camera);
  if (recusou) throw new Error('a placa de vídeo recusou o desenho');
  desenhado = agora; quadros++;
  if (anda) mexeAte = Math.max(mexeAte, agora + 120);
  tirarDaOrdem();
}
const pedir = () => { sujo = true; if (!pedido && ligado && !document.hidden) pedido = requestAnimationFrame(laco); };
let custoDe = 0, ultimos = [], lentidoes = 0;
const julgar = fazerJuiz();
function laco(agora) {
  pedido = 0;
  if (!ligado || document.hidden) return;
  if (custoDe) { medirCusto(agora - custoDe); custoDe = 0; if (!ligado) return; }
  const ondaAnda = onda && onda.objeto.parent && agora - subida.t0 < subida.dura, por = MEDIR && !parado() ? 1000 : ritmo({ andando: agora < mexeAte || ondaAnda, falando: falando(), parado: parado() });
  try {
    if (por ? agora - desenhado >= 1000 / por - 5 : sujo) { desenhar(agora, Math.min(0.12, Math.max(0, (agora - desenhado) / 1000))); custoDe = agora; }
  } catch (e) { console.error(e); cair(true); return; }
  if (por || sujo || custoDe) pedido = requestAnimationFrame(laco); // com o movimento parado, mais um aviso só para medir o custo
}
/** Tempo entre um desenho e o aviso seguinte do navegador: diz se o aparelho acompanha, mesmo desenhando com folga. */
function medirCusto(ms) {
  if (ms <= 0) return;
  ultimos.push(ms); if (ultimos.length > 90) ultimos.shift();
  const v = julgar(ms), pior = QUALIDADES.length - 1;
  if (v === 'segue') return;
  if (qualidade < pior) { qualidade = Math.min(pior, qualidade + (v === 'pesado' ? 2 : 1)); enquadre = ''; return; }
  if (v === 'pesado') { lentidoes++; cair(lentidoes > 1); soNaAbertura = true; } // nem na menor nitidez: 2D nesta sessão
}

/* ---------- o que faz arrumar de novo ---------- */
// o palco mudou de tamanho: desenha já, antes de o navegador pintar, para não aparecer faixa sem cena
const vigia = new ResizeObserver(() => { if (ligado) { try { desenhar(performance.now(), 0); } catch (e) { console.error(e); cair(true); } } });
const olheiro = new MutationObserver(() => acertar());
/** As marcas que o próprio 3D põe na página não contam como mudança. */
const tirarDaOrdem = () => olheiro.takeRecords();
document.body.prepend(camada);
camada.addEventListener('webglcontextlost', e => { e.preventDefault(); cair(true); });
camada.addEventListener('webglcontextrestored', () => { caiu = false; tamanho = enquadre = ''; }); // volta na próxima tela
// se o jogo já está numa tela de sessão, o 3D espera a seguinte: nada muda no meio de uma pergunta
const ja = app.querySelector('.tela .palco'); if (ja && !ja.closest('.inicio')) pulaPalco = ja;
olheiro.observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
app.addEventListener('load', () => { if (ligado) { enquadre = ''; pedir(); } }, true); // figura que acabou de chegar já tem tamanho
app.addEventListener('transitionrun', e => { if (e.target.id === 'objeto') { mexeAte = performance.now() + 1400; pedir(); } });
app.addEventListener('transitionend', () => { if (ligado) pedir(); });
menos.addEventListener('change', () => { if (ligado) acertar(); });
window.addEventListener('resize', () => { if (ligado) pedir(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ligado) { desenhado = performance.now(); custoDe = 0; pedir(); } });
// o que a sessão vai usar logo é preparado durante a abertura, um pedaço por vez, para o primeiro toque não engasgar
const depois = [() => preparar('lume-calmo'), () => { const c = cantoDe('praia'); if (canto === c) return; c.enquadrar({ l: innerWidth, a: innerHeight, horizonte: innerHeight * 0.5 }); pintor.compile(c.cena, c.camera); }, () => preparar('lume-feliz')];
let adiantando = 0;
function adiantar() { adiantando = 0; const fila = depois.length ? depois : canto && canto.nome === 'mapa' ? amigos : []; if (!ligado || !fila.length) return; try { fila.shift()(); } catch (e) { console.error(e); } adiantando = setTimeout(adiantar, 250); }
/** Só com o mapa aberto: os amigos dos lugares, um por vez, para a criança não esperar quando escolher. O que faltar é feito na hora ou no próximo mapa. */
let amigos = [];
function prepararAmigos(abertos) {
  amigos = aPreparar(abertos).filter(p => !EM_2D.includes(p) && !pronta(p)).map(p => () => preparar(p));
  if (!adiantando) adiantando = setTimeout(adiantar, 600);
}
acertar();

/* ---------- medida e conferência ---------- */
const meio = lista => [...lista].sort((a, b) => a - b)[lista.length >> 1] || 0;
window.ilha3d = {
  estado: () => ({ ligado, caiu, canto: canto && canto.nome, parado: parado(), quadros, quadrosPorSegundo: ultimos.length ? Math.round(1000 / meio(ultimos)) : 0, nitidez: pintor ? pintor.getPixelRatio() : 0,
    triangulos: pintor ? pintor.info.render.triangles : 0, desenhos: pintor ? pintor.info.render.calls : 0, geometrias: pintor ? pintor.info.memory.geometries : 0, onda: onda && onda.objeto.parent ? altoDaOnda(performance.now()) : null,
    elenco: emCena().map(({ peca, modelo }) => ({ peca, aneis: modelo.acesos ? modelo.acesos() : undefined })) }),
  /** O canto e a tela de agora, para a conferência medir onde cada personagem ficou. */
  agora: () => ({ canto, tela, elenco: emCena() }),
  derrubar: () => { const x = pintor && pintor.getContext().getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return x; },
};
if (MEDIR) {
  const m = document.createElement('p'); m.id = 'medida3d'; document.body.append(m);
  setInterval(() => { const s = window.ilha3d.estado(); m.textContent = s.ligado ? `${s.quadrosPorSegundo} quadros por segundo\nnitidez ${s.nitidez}` : 'sem 3D nesta tela'; }, 1000);
}
