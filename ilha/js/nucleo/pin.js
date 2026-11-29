// PIN de 4 a 6 números, por papel (profissional e responsável), com PBKDF2-SHA256 e sal do aparelho.
// O que segura um PIN curto é a trava de tentativas, guardada na loja: 5 erros seguidos dão 60 s de espera,
// dobrando a cada novo erro até 900 s; acertar zera. Sem crypto.subtle, não se cria PIN.
const PAPEIS = ['profissional', 'responsavel'];
const FORMA = /^\d{4,6}$/;
export const VOLTAS_PIN = 100000;

const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const subtleDoAparelho = () => (globalThis.crypto && globalThis.crypto.subtle) || null;

async function salDoAparelho(loja) {
  let sal = await loja.ler('aparelho', 'sal');
  if (!(sal instanceof Uint8Array) || sal.length !== 16) {
    sal = new Uint8Array(16);
    globalThis.crypto.getRandomValues(sal);
    await loja.gravar('aparelho', 'sal', sal);
  }
  return sal;
}

async function derivar(subtle, pin, sal, iter) {
  const chave = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, chave, 256);
  return hex(new Uint8Array(bits));
}

function iguais(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function temPin(loja, papel) { return !!(await loja.ler('aparelho', 'pin:' + papel)); }

async function gravarPin(loja, papel, pin, { iter = VOLTAS_PIN, subtle = subtleDoAparelho() } = {}) {
  if (!PAPEIS.includes(papel)) throw new Error('papel-invalido');
  if (typeof pin !== 'string' || !FORMA.test(pin)) throw new Error('pin-invalido');
  if (!subtle) throw new Error('sem-cripto');
  const sal = await salDoAparelho(loja);
  const resumo = await derivar(subtle, pin, sal, iter);
  const outro = await loja.ler('aparelho', 'pin:' + PAPEIS.find(p => p !== papel));
  if (outro) {
    const doOutro = outro.iter === iter ? resumo : await derivar(subtle, pin, sal, outro.iter);
    if (iguais(doOutro, outro.resumo)) throw new Error('pin-repetido');
  }
  await loja.gravar('aparelho', 'pin:' + papel, { resumo, iter });
}

export async function criarPin(loja, papel, pin, opcoes = {}) { await gravarPin(loja, papel, pin, opcoes); }

// "Esqueci o PIN": o arquivo do perfil com a senha prova que é o adulto certo; o PIN novo vale e a espera sai.
export async function trocarPinPorArquivo(loja, papel, pin, opcoes = {}) {
  await gravarPin(loja, papel, pin, opcoes);
  await gravarTentativas(loja, { erros: 0, ate: 0 });
}

// Uma conferência por vez (toques seguidos em Entrar não leem a mesma contagem). O erro é gravado ANTES da conta
// lenta: fechar o app no meio não apaga a tentativa. A contagem também fica na memória: se a loja não grava
// (aparelho sem espaço), a trava continua valendo até fechar o app.
const filaPin = new WeakMap();
const tentativasNaMemoria = new WeakMap();

async function lerTentativas(loja) {
  let g = null;
  try { g = await loja.ler('aparelho', 'tentativas'); } catch (e) { /* vale a memória */ }
  const m = tentativasNaMemoria.get(loja) || { erros: 0, ate: 0 };
  return { erros: Math.max((g && g.erros) || 0, m.erros), ate: Math.max((g && g.ate) || 0, m.ate) };
}

async function gravarTentativas(loja, t) {
  tentativasNaMemoria.set(loja, t);
  try { await loja.gravar('aparelho', 'tentativas', t); } catch (e) { /* a memória segura a trava nesta abertura */ }
}

export function conferirPin(loja, pin, opcoes = {}) {
  const anterior = filaPin.get(loja) || Promise.resolve();
  const vez = anterior.then(() => conferirUmPin(loja, pin, opcoes));
  filaPin.set(loja, vez.catch(() => {}));
  return vez;
}

async function conferirUmPin(loja, pin, { agora = Date.now(), subtle = subtleDoAparelho() } = {}) {
  const t = await lerTentativas(loja);
  if (agora < t.ate) return { erro: 'travado', esperaMs: t.ate - agora };
  const registros = [];
  for (const papel of PAPEIS) {
    const r = await loja.ler('aparelho', 'pin:' + papel);
    if (r) registros.push({ papel, ...r });
  }
  if (!registros.length) return { erro: 'sem-pin', esperaMs: 0 };
  const erros = t.erros + 1;
  const esperaMs = erros >= 5 ? Math.min(900000, 60000 * 2 ** (erros - 5)) : 0;
  await gravarTentativas(loja, { erros, ate: esperaMs ? agora + esperaMs : 0 });
  let papelCerto = null;
  if (typeof pin === 'string' && FORMA.test(pin) && subtle) {
    const sal = await salDoAparelho(loja);
    const contas = new Map(); // uma conta de PBKDF2 por número de voltas (normalmente uma só)
    for (const r of registros) {
      if (!contas.has(r.iter)) contas.set(r.iter, await derivar(subtle, pin, sal, r.iter));
      if (iguais(contas.get(r.iter), r.resumo)) { papelCerto = r.papel; break; }
    }
  }
  if (papelCerto) {
    await gravarTentativas(loja, { erros: 0, ate: 0 });
    return { papel: papelCerto };
  }
  return { erro: 'pin-errado', esperaMs };
}
