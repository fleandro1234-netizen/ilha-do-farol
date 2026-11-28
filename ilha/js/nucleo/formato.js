// Versão do formato dos dados, lida de verdade na abertura.
export const FORMATO = 1;

// Migrações de uma versão para a seguinte: MIGRACOES[n] leva do formato n para n + 1.
const MIGRACOES = {};

export async function abrirEMigrar(loja) {
  const gravado = await loja.ler('aparelho', 'formato');
  if (gravado == null) { await loja.gravar('aparelho', 'formato', FORMATO); return FORMATO; }
  if (!Number.isInteger(gravado) || gravado < 1) throw new Error('formato-invalido');
  if (gravado > FORMATO) throw new Error('formato-novo');
  for (let v = gravado; v < FORMATO; v++) {
    await MIGRACOES[v](loja);
    await loja.gravar('aparelho', 'formato', v + 1);
  }
  return FORMATO;
}
