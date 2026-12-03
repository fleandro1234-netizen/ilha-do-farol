// Prepara fotos do aparelho sem preservar metadados da imagem.
import { tipoPelosBytes } from './midia.js';

const LIMITE_CABECALHO = 262144;

function comoBytes(valor) {
  try {
    if (valor instanceof Uint8Array) return valor;
    if (ArrayBuffer.isView(valor)) return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
    if (valor instanceof ArrayBuffer) return new Uint8Array(valor);
  } catch (_) {
    return new Uint8Array(0);
  }
  return new Uint8Array(0);
}

const confere = (bytes, inicio, valores) => valores.every((valor, indice) => bytes[inicio + indice] === valor);
const u16be = (bytes, inicio) => (bytes[inicio] << 8) | bytes[inicio + 1];
const u32be = (bytes, inicio) => (bytes[inicio] * 0x1000000) + (bytes[inicio + 1] << 16) + (bytes[inicio + 2] << 8) + bytes[inicio + 3];
const u24le = (bytes, inicio) => bytes[inicio] | (bytes[inicio + 1] << 8) | (bytes[inicio + 2] << 16);

function dimensoesJpeg(bytes) {
  if (bytes.length < 2 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  let posicao = 2;
  while (posicao < bytes.length) {
    while (posicao < bytes.length && bytes[posicao] !== 0xFF) posicao += 1;
    while (posicao < bytes.length && bytes[posicao] === 0xFF) posicao += 1;
    if (posicao >= bytes.length) return null;

    const marcador = bytes[posicao];
    posicao += 1;
    if ((marcador >= 0xD0 && marcador <= 0xD9) || marcador === 0x01) continue;
    if (posicao + 2 > bytes.length) return null;

    const tamanho = u16be(bytes, posicao);
    if (tamanho < 2 || posicao + tamanho > bytes.length) return null;
    const eSof = marcador >= 0xC0 && marcador <= 0xCF && marcador !== 0xC4 && marcador !== 0xC8 && marcador !== 0xCC;
    if (eSof) {
      if (tamanho < 8 || posicao + 7 > bytes.length) return null;
      return { largura: u16be(bytes, posicao + 5), altura: u16be(bytes, posicao + 3) };
    }
    posicao += tamanho;
  }
  return null;
}

function dimensoesWebp(bytes) {
  if (bytes.length < 20 || !confere(bytes, 0, [0x52, 0x49, 0x46, 0x46]) || !confere(bytes, 8, [0x57, 0x45, 0x42, 0x50])) return null;
  if (confere(bytes, 12, [0x56, 0x50, 0x38, 0x58])) {
    if (bytes.length < 30) return null;
    return { largura: u24le(bytes, 24) + 1, altura: u24le(bytes, 27) + 1 };
  }
  if (confere(bytes, 12, [0x56, 0x50, 0x38, 0x4C])) {
    if (bytes.length < 25 || bytes[20] !== 0x2F) return null;
    const largura = 1 + bytes[21] + ((bytes[22] & 0x3F) << 8);
    const altura = 1 + ((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 0x0F) << 10));
    return { largura, altura };
  }
  if (confere(bytes, 12, [0x56, 0x50, 0x38, 0x20])) {
    if (bytes.length < 30 || !confere(bytes, 23, [0x9D, 0x01, 0x2A])) return null;
    return { largura: (bytes[26] | (bytes[27] << 8)) & 0x3FFF, altura: (bytes[28] | (bytes[29] << 8)) & 0x3FFF };
  }
  return null;
}

export function dimensoesPelosBytes(valor) {
  const bytes = comoBytes(valor);
  try {
    if (confere(bytes, 0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) {
      if (bytes.length < 24 || !confere(bytes, 12, [0x49, 0x48, 0x44, 0x52])) return null;
      return { largura: u32be(bytes, 16), altura: u32be(bytes, 20) };
    }
    const jpeg = dimensoesJpeg(bytes);
    return jpeg || dimensoesWebp(bytes);
  } catch (_) {
    return null;
  }
}

function tamanhoFinal(largura, altura, ladoMaximo) {
  const escala = Math.min(1, ladoMaximo / Math.max(largura, altura));
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala))
  };
}

function blobDoCanvas(canvas, qualidade) {
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type: 'image/jpeg', quality: qualidade });
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('foto-ilegivel'));
    }, 'image/jpeg', qualidade);
  });
}

export async function prepararFoto(arquivo, { ladoMaximo = 1024, qualidade = 0.82, tetoBytes = 15 * 1024 * 1024 } = {}) {
  if (arquivo.size > tetoBytes) throw new Error('foto-grande');

  let cabecalho;
  try {
    cabecalho = new Uint8Array(await arquivo.slice(0, LIMITE_CABECALHO).arrayBuffer());
  } catch (_) {
    throw new Error('foto-ilegivel');
  }
  if (!tipoPelosBytes(cabecalho)) throw new Error('tipo-invalido');

  let dimensoes = dimensoesPelosBytes(cabecalho);
  // metadados longos (mapa de profundidade, por exemplo) empurram o tamanho para depois dos 256 KB: lê a foto inteira
  if (!dimensoes && arquivo.size > LIMITE_CABECALHO) {
    try { dimensoes = dimensoesPelosBytes(new Uint8Array(await arquivo.arrayBuffer())); } catch (_) { throw new Error('foto-ilegivel'); }
  }
  if (!dimensoes) throw new Error('foto-ilegivel'); // sem saber o tamanho, não decodifica: uma foto gigante trava a aba
  if (dimensoes.largura * dimensoes.altura > 50e6) throw new Error('foto-grande'); // mais de 50 megapixels trava a aba
  let bitmap;
  try {
    // só o lado maior: o outro sai da proporção, e a foto girada pelo EXIF não fica achatada
    const tamanho = tamanhoFinal(dimensoes.largura, dimensoes.altura, ladoMaximo);
    const reducao = dimensoes.largura >= dimensoes.altura ? { resizeWidth: tamanho.largura } : { resizeHeight: tamanho.altura };
    try {
      bitmap = await createImageBitmap(arquivo, { ...reducao, resizeQuality: 'high', imageOrientation: 'from-image' });
    } catch (_) {
      bitmap = await createImageBitmap(arquivo);
    }
  } catch (_) {
    throw new Error('foto-ilegivel');
  }

  try {
    // o navegador arredonda o lado calculado (1024 x 769); com as medidas do cabeçalho, a proporção sai exata
    let tamanho = tamanhoFinal(bitmap.width, bitmap.height, ladoMaximo);
    const certo = tamanhoFinal(dimensoes.largura, dimensoes.altura, ladoMaximo);
    const girado = { largura: certo.altura, altura: certo.largura };
    const perto = (x, y) => Math.abs(x.largura - y.largura) <= 2 && Math.abs(x.altura - y.altura) <= 2;
    if (perto(tamanho, certo)) tamanho = certo; else if (perto(tamanho, girado)) tamanho = girado;
    let canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(tamanho.largura, tamanho.altura) : null;
    let contexto = canvas ? canvas.getContext('2d') : null;
    if (!contexto) { // Safari antes do 16.4: OffscreenCanvas sem 2D
      canvas = document.createElement('canvas');
      contexto = canvas.getContext('2d');
    }
    canvas.width = tamanho.largura;
    canvas.height = tamanho.altura;
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, tamanho.largura, tamanho.altura);
    contexto.drawImage(bitmap, 0, 0, tamanho.largura, tamanho.altura);
    return await blobDoCanvas(canvas, qualidade);
  } finally {
    bitmap.close();
  }
}

/* ---------- Gravação do adulto no microfone (tarefa 32) ---------- */
// WAV PCM de 16 bits, mono, 16 kHz, montado aqui: o mesmo arquivo em qualquer aparelho (o MediaRecorder muda de
// formato de um aparelho para outro, e o gravado no Android tem de tocar no iPad). Para sozinho em 30 s.
export const TAXA_WAV = 16000;
export const LIMITE_GRAVACAO_MS = 30000;

// Reamostra para 16 kHz pela média de cada janela e corta o que passa de -1 e 1.
export function paraWav(amostras, taxaOrigem) {
  if (!(taxaOrigem > 0)) throw new Error('taxa-invalida');
  const passo = taxaOrigem / TAXA_WAV;
  const n = Math.floor(amostras.length / passo);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, TAXA_WAV, true);
  v.setUint32(28, TAXA_WAV * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, n * 2, true);
  for (let k = 0; k < n; k++) {
    const ini = Math.floor(k * passo);
    const fim = Math.max(ini + 1, Math.min(amostras.length, Math.floor((k + 1) * passo)));
    let soma = 0;
    for (let i = ini; i < fim; i++) soma += amostras[i];
    const s = Math.max(-1, Math.min(1, soma / (fim - ini)));
    v.setInt16(44 + k * 2, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
  }
  return new Uint8Array(v.buffer);
}

// Abaixo deste pico a gravação inteira é silêncio (microfone tapado, fone que manda só zeros): não é guardada.
export const PICO_MINIMO = 0.02;

// No Safari, a sessão de áudio em 'playback' só toca: gravar pede 'play-and-record' (volta a 'playback' ao soltar).
function trocarSessao(sessao, tipo) {
  try { if (sessao) sessao.type = tipo; } catch (e) { /* sem sessão de áudio */ }
}

// Abre o microfone e grava. Devolve { parar() → Promise<Blob WAV>, cancelar() }. Sem microfone, ou com o acesso
// negado, lança 'sem-microfone'. aoNivel(0 a 1) recebe o pico de cada bloco (para a barrinha da tela); aoLimite()
// avisa que o teto de 30 s soltou o microfone. parar() lança 'gravacao-muda' se tudo foi silêncio e 'sem-som' se nada
// chegou em 1 s (o som do aparelho não começou). Microfone, contexto de som, sessão de áudio e relógios entram por
// parâmetro no teste.
export async function gravarDoMicrofone({ limiteMs = LIMITE_GRAVACAO_MS, aoNivel, aoLimite,
  midia = globalThis.navigator ? globalThis.navigator.mediaDevices : undefined,
  Contexto = globalThis.AudioContext || globalThis.webkitAudioContext,
  sessao = globalThis.navigator ? globalThis.navigator.audioSession : undefined,
  agora = () => Date.now(),
  agendar = (fn, ms) => setTimeout(fn, ms), desagendar = id => clearTimeout(id) } = {}) {
  if (!midia || typeof midia.getUserMedia !== 'function' || !Contexto) throw new Error('sem-microfone');
  trocarSessao(sessao, 'play-and-record');
  let fluxo;
  try { fluxo = await midia.getUserMedia({ audio: true }); } catch (e) { trocarSessao(sessao, 'playback'); throw new Error('sem-microfone'); }
  const limite = Number.isFinite(limiteMs) && limiteMs > 0 ? Math.min(limiteMs, LIMITE_GRAVACAO_MS) : LIMITE_GRAVACAO_MS;
  let ctx, fonte, proc;
  try {
    ctx = new Contexto();
    fonte = ctx.createMediaStreamSource(fluxo);
    proc = ctx.createScriptProcessor(4096, 1, 1);
  } catch (e) {
    for (const f of fluxo.getTracks()) try { f.stop(); } catch (x) { /* já parada */ }
    trocarSessao(sessao, 'playback');
    throw new Error('sem-microfone');
  }
  // contexto criado sem toque pode nascer suspenso e não mandar nada ao processador
  try { if (ctx.state === 'suspended' && typeof ctx.resume === 'function') { const r = ctx.resume(); if (r && typeof r.catch === 'function') r.catch(() => {}); } } catch (e) { /* segue */ }
  const taxa = ctx.sampleRate;
  const teto = Math.ceil(taxa * limite / 1000);
  const inicio = agora();
  const blocos = [];
  let total = 0;
  let picoTotal = 0;
  let aberto = true;
  proc.onaudioprocess = e => {
    if (!aberto || total >= teto) return;
    const d = e.inputBuffer.getChannelData(0);
    const parte = d.slice(0, Math.min(d.length, teto - total));
    blocos.push(parte);
    total += parte.length;
    let pico = 0;
    for (let i = 0; i < parte.length; i++) pico = Math.max(pico, Math.abs(parte[i]));
    picoTotal = Math.max(picoTotal, pico);
    if (typeof aoNivel === 'function') aoNivel(Math.min(1, pico));
  };
  let relogio = null;
  const soltar = () => {
    if (!aberto) return;
    aberto = false;
    desagendar(relogio);
    try { proc.onaudioprocess = null; proc.disconnect(); fonte.disconnect(); } catch (e) { /* já desligado */ }
    for (const f of fluxo.getTracks()) try { f.stop(); } catch (e) { /* já parada */ }
    try { const r = ctx.close(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch (e) { /* já fechado */ }
    trocarSessao(sessao, 'playback');
  };
  fonte.connect(proc);
  proc.connect(ctx.destination);
  relogio = agendar(() => { const ia = aberto; soltar(); if (ia && typeof aoLimite === 'function') aoLimite(); }, limite);
  return {
    async parar() {
      soltar();
      if (total === 0 && agora() - inicio >= 1000) throw new Error('sem-som');
      // curta (menos de 0,3 s) segue: quem chama recusa pelo tamanho, com o aviso de "curta demais"
      if (total >= taxa * 0.3 && picoTotal < PICO_MINIMO) throw new Error('gravacao-muda');
      const tudo = new Float32Array(total);
      let o = 0;
      for (const b of blocos) { tudo.set(b, o); o += b.length; }
      return new Blob([paraWav(tudo, taxa)], { type: 'audio/wav' });
    },
    cancelar() { soltar(); blocos.length = 0; total = 0; },
  };
}
