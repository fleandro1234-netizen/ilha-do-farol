// Efeitos curtos (Etapa 6, S1): o som de toque e o som suave do Meu Tempo. Regras puras, sem DOM: o tocador de voz
// (voz.js) decide por onde o som sai. O WAV é montado aqui com o mesmo envelope do jogo 0.4.4 (wavDasNotas), que ela
// já ouviu: cada nota sobe de 0,0001 ao pico em 0,06 s e cai de volta a 0,0001 no fim da nota.
export const TAXA = 22050;
export const PICO_TOQUE = 0.16;
export const NOTAS_TOQUE = [520];
export const DURACAO_TOQUE = 0.18;
// dois toques a menos de 150 ms (dedo que treme, toque duplo) soam uma vez só
export const INTERVALO_MINIMO_MS = 150;

export function montarWav(notas, passo, dur, pico = PICO_TOQUE) {
  const total = Math.ceil(((notas.length - 1) * passo + dur + 0.08) * TAXA);
  const amostras = new Float32Array(total);
  const sobe = Math.round(0.06 * TAXA), fimNota = Math.round(dur * TAXA);
  notas.forEach((freq, i) => {
    const ini = Math.round((0.02 + i * passo) * TAXA);
    for (let k = 0; k < fimNota && ini + k < total; k++) {
      const g = k < sobe ? 0.0001 * Math.pow(pico / 0.0001, k / sobe) : pico * Math.pow(0.0001 / pico, (k - sobe) / (fimNota - sobe));
      amostras[ini + k] += g * Math.sin(2 * Math.PI * freq * k / TAXA);
    }
  });
  const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
  const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); txt(8, 'WAVE'); txt(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, TAXA, true); v.setUint32(28, TAXA * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, total * 2, true);
  for (let k = 0; k < total; k++) v.setInt16(44 + k * 2, Math.round(Math.max(-1, Math.min(1, amostras[k])) * 32767), true);
  return buf;
}

// Quando o toque soa: a chave do perfil ligada, volume acima de zero, nenhuma fala começou neste toque (a fala já é a
// resposta), o toque não é do adulto (faixa, área do adulto, prévia) e passou o intervalo mínimo desde o último som.
export function deveSoarToque({ ligado, volume, falando, doAdulto, msDesdeUltimo }) {
  return !!ligado && volume > 0 && !falando && !doAdulto && msDesdeUltimo >= INTERVALO_MINIMO_MS;
}
