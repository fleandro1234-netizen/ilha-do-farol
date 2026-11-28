// Timer por carimbo de hora: guarda início, duração, pausas e extensões; o restante é calculado. Fechar, reabrir,
// trocar de tela ou ficar sem internet não muda a conta. Relógio do aparelho que volta não deixa o timer negativo
// nem maior. Um relógio central só, que todas as telas ouvem.

export function novoTimer(duracaoMs, agora, origem = null) {
  return { duracaoMs, inicio: agora, pausadoEm: null, pausadoTotalMs: 0, extensoesMs: 0, extensoes: 0, parado: false, origem };
}
export function pausar(t, agora) { return t.parado || t.pausadoEm !== null ? { ...t } : { ...t, pausadoEm: agora }; }
export function continuar(t, agora) {
  if (t.pausadoEm === null) return { ...t };
  return { ...t, pausadoEm: null, pausadoTotalMs: t.pausadoTotalMs + Math.max(0, agora - t.pausadoEm) };
}
export function estender(t, ms) { return { ...t, extensoesMs: t.extensoesMs + Math.max(0, ms), extensoes: t.extensoes + 1 }; }
export function parar(t) { return { ...t, parado: true }; }

export function restanteMs(t, agora) {
  const total = t.duracaoMs + t.extensoesMs;
  const ate = t.pausadoEm !== null ? t.pausadoEm : agora;
  const decorrido = Math.max(0, ate - t.inicio - t.pausadoTotalMs);
  return Math.min(total, Math.max(0, total - decorrido));
}

export function fase(t, agora, avisoMs = 0) {
  if (t.parado) return 'parado';
  if (t.pausadoEm !== null) return 'pausado';
  const r = restanteMs(t, agora);
  if (r <= 0) return 'acabou';
  if (avisoMs > 0 && r <= avisoMs) return 'aviso';
  return 'correndo';
}

/* ---------- Relógio central ---------- */
let fonte = () => Date.now();
let deslocamento = 0;
let intervalo = null;
let anterior = null;
const ouvintes = new Map(); // função -> desligar

export function agora() { return fonte() + deslocamento; }

function tique() {
  const a = agora();
  const ant = anterior === null ? a : anterior;
  anterior = a;
  for (const f of [...ouvintes.keys()]) {
    try { f({ agora: a, anterior: ant }); } catch (e) { /* uma tela com defeito não para o relógio */ }
  }
}

export function ligarRelogio(aoTique, { intervaloMs = 250, agora: outraFonte } = {}) {
  if (outraFonte) fonte = outraFonte;
  if (ouvintes.has(aoTique)) return ouvintes.get(aoTique);
  const desligar = () => {
    ouvintes.delete(aoTique);
    if (!ouvintes.size && intervalo !== null) { clearInterval(intervalo); intervalo = null; anterior = null; }
  };
  ouvintes.set(aoTique, desligar);
  if (intervalo === null) { anterior = agora(); intervalo = setInterval(tique, intervaloMs); }
  return desligar;
}

// Modo de teste: anda o relógio e tica na hora.
export function adiantar(ms) { deslocamento += ms; tique(); }
export function tiqueAgora() { tique(); }
export function reiniciarRelogio() {
  if (intervalo !== null) clearInterval(intervalo);
  intervalo = null; anterior = null; deslocamento = 0; fonte = () => Date.now(); ouvintes.clear();
}
