// Tocador de voz (portado da 0.4.2, app.js 307 a 446): gravação do catálogo quando existe, voz do aparelho em
// português do Brasil quando não existe, e a legenda sempre. Um elemento de áudio só, liberado no primeiro toque
// (o iPad só toca som depois de um toque); volume por ganho do Web Audio só no iPad (que ignora o volume do
// elemento); no Android e no computador o volume é o do próprio elemento, sem Web Audio no caminho da voz;
// velocidade sem mudar o tom; cada fala buscada inteira e tocada da memória (o Safari pede áudio aos pedaços e
// não aceita o arquivo inteiro vindo do service worker).
import { audioDaFala, ID_GRAVACAO } from './voz-chave.js';
import { montarWav, NOTAS_TOQUE, DURACAO_TOQUE, PICO_TOQUE } from './efeitos.js';

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
let GRAVADAS = {};
let legendar = () => {};
let ctxSom = null;
const voz = { el: null, ganho: null, liberado: false };
let audioAtual = null;
let pendentes = [];
let vozesPt = [];
// Gravação do adulto (Etapa 5): quem abre o perfil diz como ler a mídia dele (o mesmo leitor das fotos: um perfil
// nunca lê a gravação de outro).
let leitorDeGravacao = null;
export function definirLeitorDeGravacao(fn) { leitorDeGravacao = typeof fn === 'function' ? fn : null; }
// Modo de teste: cada fala avisa por onde saiu ('catalogo', 'adulto', 'aparelho' ou 'mudo'); o robô conta as falas
// fixas que caíram na voz do aparelho. Fora do teste ninguém observa.
let observador = null;
export function observarFalas(fn) { observador = typeof fn === 'function' ? fn : null; }
// Modo de teste dos efeitos (Etapa 6, S1): cada som avisa o tipo ('toque' ou 'suave') e por onde saiu ('elemento' ou
// 'ganho'). Fora do teste ninguém observa.
let observadorEfeitos = null;
export function observarEfeitos(fn) { observadorEfeitos = typeof fn === 'function' ? fn : null; }
function notarEfeito(tipo, via) { if (observadorEfeitos) { try { observadorEfeitos({ tipo, via }); } catch (e) { /* do teste */ } } }
function notar(fala, origem) { if (observador) { try { observador({ texto: fala.texto, origem }); } catch (e) { /* do teste */ } } }

export async function carregarFalasGravadas(url = 'audio/falas.json') {
  try { const r = await fetch(url); GRAVADAS = r.ok ? await r.json() : {}; } catch (e) { GRAVADAS = {}; }
  return Object.keys(GRAVADAS).length;
}
export function gravadaDe(fala) { return audioDaFala(GRAVADAS, fala); }
export function aoLegendar(fn) { legendar = typeof fn === 'function' ? fn : () => {}; }

function lerVozes() {
  try { vozesPt = globalThis.speechSynthesis ? speechSynthesis.getVoices().filter(v => /^pt/i.test(v.lang)) : []; } catch (e) { vozesPt = []; }
}
if (globalThis.speechSynthesis) { lerVozes(); try { speechSynthesis.addEventListener('voiceschanged', lerVozes); } catch (e) { /* antigo */ } }
// [] quando o aparelho não tem voz em português: a tela mostra só a legenda e avisa o adulto.
export function vozesDisponiveis() { lerVozes(); return vozesPt.map(v => ({ nome: v.name, lingua: v.lang, local: v.localService })); }
function escolherVoz(nome) {
  return vozesPt.find(v => v.name === nome) || vozesPt.find(v => /pt[-_]BR/i.test(v.lang)) || vozesPt[0] || null;
}

// 0,05 s de silêncio em WAV montado aqui: libera o som sem depender de arquivo nem de rede.
function urlSilencio() {
  const n = 1103, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

// Chamar no primeiro toque da página.
export function prepararVoz() {
  try {
    // Safari 16.4 em diante: toca no silencioso; durante uma gravação a sessão fica em 'play-and-record'
    if (navigator.audioSession && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback';
  } catch (e) { /* sem sessão de áudio */ }
  try {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (C) { ctxSom = ctxSom || new C(); if (ctxSom.state !== 'running') ctxSom.resume().catch(() => {}); }
  } catch (e) { /* sem Web Audio */ }
  if (!voz.el) {
    voz.el = new Audio();
    voz.el.preload = 'auto';
    try { voz.el.preservesPitch = true; voz.el.webkitPreservesPitch = true; } catch (e) { /* ok */ }
  }
  if (!voz.liberado) {
    voz.liberado = true;
    voz.el.muted = true; voz.el.src = urlSilencio();
    voz.el.play().then(() => { voz.el.pause(); voz.el.muted = false; }).catch(() => { voz.el.muted = false; });
  }
  liberarEfeitos();
}

// Onde o volume do elemento funciona (Android, computador), a voz não passa pelo Web Audio: o Chrome do Android
// pode suspender o contexto (ligação, outro app, Bluetooth) e a fala tocaria muda, sem cair na voz do aparelho
// (o mesmo conserto do jogo 0.4.4). O ganho do Web Audio fica só para o iPad, onde o volume do elemento lê sempre 1.
const SO_ELEMENTOS = (() => {
  try { const a = document.createElement('audio'); a.volume = 0.5; return Math.abs(a.volume - 0.5) < 0.01; } catch (e) { return false; }
})();

function ligarGanho() {
  if (SO_ELEMENTOS || voz.ganho || !voz.el || !ctxSom || ctxSom.state !== 'running') return;
  try { voz.ganho = ctxSom.createGain(); ctxSom.createMediaElementSource(voz.el).connect(voz.ganho).connect(ctxSom.destination); } catch (e) { voz.ganho = null; }
}

const naMemoria = new Map();
async function urlDaFala(arquivo) {
  if (naMemoria.has(arquivo)) { const u = naMemoria.get(arquivo); naMemoria.delete(arquivo); naMemoria.set(arquivo, u); return u; }
  const r = await fetch('audio/' + arquivo);
  if (!r.ok) throw new Error('fala ' + r.status);
  const u = URL.createObjectURL(await r.blob());
  naMemoria.set(arquivo, u);
  if (naMemoria.size > 80) { const [k, velha] = naMemoria.entries().next().value; naMemoria.delete(k); URL.revokeObjectURL(velha); }
  return u;
}

let sequencia = 0;
function cortar() {
  try { if (globalThis.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* sem voz */ }
  if (audioAtual) { try { audioAtual.pause(); } catch (e) { /* ok */ } audioAtual = null; }
  const p = pendentes; pendentes = [];
  p.forEach(fim => fim());
}
export function pararFala() { sequencia++; cortar(); }
// Uma fala (gravação do catálogo, do adulto ou voz do aparelho) está tocando ou começou agora.
export function falando() { return pendentes.length > 0; }

function sintetizar(f, ajustes, fim) {
  notar(f, 'aparelho');
  if (!globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) { fim(); return; }
  try {
    const u = new SpeechSynthesisUtterance(f.texto);
    u.lang = 'pt-BR';
    const v = escolherVoz(ajustes.vozAparelho); if (v) u.voice = v;
    u.rate = limitar(ajustes.velocidade || 1, 0.5, 1.5);
    u.volume = limitar(ajustes.volume ?? 0.9, 0, 1);
    u.onend = fim; u.onerror = fim;
    speechSynthesis.speak(u);
  } catch (e) { fim(); }
}

// Toca um endereço no elemento de voz já liberado; falhou() roda se o aparelho recusar o som.
function tocarNoElemento(url, ritmo, vol, fim, falhou) {
  const el = voz.el;
  ligarGanho();
  el.onended = fim;
  el.onerror = () => { if (audioAtual === el) falhou(); };
  el.src = url;
  el.defaultPlaybackRate = ritmo; el.playbackRate = ritmo;
  if (voz.ganho) { voz.ganho.gain.value = vol; el.volume = 1; } else el.volume = vol;
  audioAtual = el;
  el.play().catch(() => { if (audioAtual === el) falhou(); });
}

// A gravação do adulto toca na velocidade em que foi gravada (do perfil, só o volume vale). Um endereço por vez.
let urlGravacao = null;
function tocarBlob(blob, vol, fim, falhou) {
  if (urlGravacao) URL.revokeObjectURL(urlGravacao);
  urlGravacao = URL.createObjectURL(blob);
  tocarNoElemento(urlGravacao, 1, vol, fim, falhou);
}

// "Ouvir" do editor: toca a gravação inteira (o toque no botão já libera o som). Resolve no fim.
export function tocarGravacao(blob, ajustes = {}) {
  if (!blob) return Promise.resolve();
  prepararVoz();
  cortar();
  const vol = limitar(ajustes.volume ?? 0.9, 0, 1) || 0.9;
  return new Promise(resolver => {
    let feito = false;
    const fim = () => { if (!feito) { feito = true; clearTimeout(seguranca); pendentes = pendentes.filter(x => x !== fim); resolver(); } };
    const seguranca = setTimeout(fim, 35000);
    pendentes.push(fim);
    tocarBlob(blob, vol, fim, fim);
  });
}

// ajustes = perfil.voz: { fonte: 'gravada' | 'aparelho', vozAparelho, velocidade, volume }. Resolve no fim da fala.
// fala.gravacao = 'midia:<id>' toca a gravação do adulto; sem ela (apagada, de outro perfil, som recusado), segue a
// voz de sempre.
export function falar(fala, ajustes = {}) {
  if (!fala || !fala.texto) return Promise.resolve();
  if (!fala.semLegenda) legendar(fala);
  cortar();
  const vol = limitar(ajustes.volume ?? 0.9, 0, 1);
  return new Promise(resolver => {
    let feito = false, seguranca = null;
    const fim = () => { if (!feito) { feito = true; clearTimeout(seguranca); pendentes = pendentes.filter(x => x !== fim); resolver(); } };
    pendentes.push(fim);
    // sem volume, a legenda fica o tempo de uma leitura calma
    if (!(vol > 0)) { notar(fala, 'mudo'); seguranca = setTimeout(fim, Math.min(4500, 900 + fala.texto.length * 45)); return; }
    // o aparelho pode avisar a mesma falha duas vezes (onerror e play recusado): cada plano de falha roda uma vez só
    const umaVez = fn => { let foi = false; return () => { if (!foi) { foi = true; fn(); } }; };
    const naVozDoAparelho = umaVez(() => { if (!feito) sintetizar(fala, ajustes, fim); });
    // a gravação do catálogo quando existe; senão a voz do aparelho
    const semGravacaoDoAdulto = () => {
      if (feito) return;
      clearTimeout(seguranca);
      const gravada = ajustes.fonte !== 'aparelho' ? gravadaDe(fala) : null;
      if (gravada && voz.el && voz.liberado) {
        const ritmo = limitar(ajustes.velocidade || 1, 0.7, 1.3);
        notar(fala, 'catalogo');
        seguranca = setTimeout(fim, (gravada.d || 5) * 1000 / ritmo + 3000);
        urlDaFala(gravada.f).then(url => { if (!feito) tocarNoElemento(url, ritmo, vol, fim, naVozDoAparelho); })
          .catch(naVozDoAparelho);
        return;
      }
      seguranca = setTimeout(fim, 2500 + fala.texto.length * 110 / limitar(ajustes.velocidade || 1, 0.5, 1.5));
      sintetizar(fala, ajustes, fim);
    };
    const mid = typeof fala.gravacao === 'string' ? fala.gravacao.match(ID_GRAVACAO) : null;
    if (mid && leitorDeGravacao && voz.el && voz.liberado) {
      seguranca = setTimeout(fim, 35000);
      Promise.resolve().then(() => leitorDeGravacao(mid[1])).then(blob => {
        if (feito) return;
        if (!blob) { semGravacaoDoAdulto(); return; }
        notar(fala, 'adulto');
        // o prazo segue o tamanho do WAV (16 kHz, 16 bits: 32 bytes por ms) mais 3 s
        clearTimeout(seguranca);
        seguranca = setTimeout(fim, Math.min(35000, Math.max(0, (blob.size || 0) - 44) / 32 + 3000));
        // gravação que o aparelho recusa: a do catálogo, se houver; senão a voz do aparelho
        tocarBlob(blob, vol, fim, umaVez(semGravacaoDoAdulto));
      }).catch(semGravacaoDoAdulto);
      return;
    }
    semGravacaoDoAdulto();
  });
}

// "Falar" da prancha: as falas em sequência (voz gravada palavra por palavra).
export async function falarSequencia(falas, ajustes = {}) {
  const minha = ++sequencia;
  legendar({ texto: falas.map(f => f.texto).join(' ') });
  for (const f of falas) {
    if (sequencia !== minha) break;
    await falar({ ...f, semLegenda: true }, ajustes);
  }
}

// Efeitos curtos (Etapa 6, S1). Onde o volume do elemento funciona (Android, computador), o som sai por 2 elementos de
// áudio só deles, com o WAV montado em efeitos.js: nunca pelo elemento da voz (cortaria a fala) e nunca pelo Web Audio,
// que o Chrome do Android pode suspender (o mesmo conserto da voz e do jogo 0.4.4). No iPad, que ignora o volume do
// elemento, o som sai por um oscilador do Web Audio, como sempre saiu.
const efeitos = { els: [], urls: new Map() };
function elementosDeEfeito() {
  while (efeitos.els.length < 2) { const el = new Audio(); el.preload = 'auto'; efeitos.els.push(el); }
  return efeitos.els;
}
// Alguns navegadores do Android liberam cada elemento só dentro de um toque: prepararVoz (primeiro toque) libera os 2.
function liberarEfeitos() {
  if (!SO_ELEMENTOS) return;
  try {
    elementosDeEfeito().forEach(el => {
      if (el.liberado || !el.paused) return;
      el.liberado = true;
      el.muted = true; el.src = urlSilencio();
      el.play().then(() => { el.pause(); el.muted = false; }).catch(e => { el.muted = false; if (e && e.name === 'NotAllowedError') el.liberado = false; });
    });
  } catch (e) { /* sem áudio */ }
}
function urlDoEfeito(notas, passo, dur, pico) {
  const chave = notas.join(',') + '|' + passo + '|' + dur + '|' + pico;
  if (!efeitos.urls.has(chave)) efeitos.urls.set(chave, URL.createObjectURL(new Blob([montarWav(notas, passo, dur, pico)], { type: 'audio/wav' })));
  return efeitos.urls.get(chave);
}
function tocarEfeito(tipo, { freq, dur, pico, subida, volume }) {
  const vol = limitar(Number(volume) || 0, 0, 1);
  if (!(vol > 0)) return false;
  if (SO_ELEMENTOS) {
    try {
      const els = elementosDeEfeito(), resta = x => (x.duration || 0) - x.currentTime;
      const el = els.find(x => x.paused || x.ended) || els.reduce((a, b) => (resta(b) < resta(a) ? b : a));
      el.src = urlDoEfeito([freq], 0, dur, pico); el.muted = false; el.volume = vol;
      el.play().catch(() => {});
      notarEfeito(tipo, 'elemento');
      return true;
    } catch (e) { return false; }
  }
  try {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!C) return false;
    ctxSom = ctxSom || new C();
    // o fim do Meu Tempo chega pelo relógio, sem toque: se o aparelho parou o contexto, tenta religar antes
    if (ctxSom.state !== 'running') ctxSom.resume().catch(() => {});
    const t0 = ctxSom.currentTime + 0.02;
    const o = ctxSom.createOscillator(), g = ctxSom.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico * vol), t0 + subida);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctxSom.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
    notarEfeito(tipo, 'ganho');
    return true;
  } catch (e) { return false; }
}

// Som suave, uma vez só (aviso e fim do Meu Tempo): um tom baixo de 0,6 s, sem repetição.
export function somSuave({ volume = 0.5 } = {}) {
  return tocarEfeito('suave', { freq: 523.25, dur: 0.6, pico: 0.12, subida: 0.08, volume });
}

// Som de toque (chave "Som de toque" da aba Aparência): o toque do jogo, 520 Hz por 0,18 s. Quem decide se soa é
// deveSoarToque (efeitos.js), na moldura.
export function somDeToque({ volume = 0.9 } = {}) {
  return tocarEfeito('toque', { freq: NOTAS_TOQUE[0], dur: DURACAO_TOQUE, pico: PICO_TOQUE, subida: 0.06, volume });
}
