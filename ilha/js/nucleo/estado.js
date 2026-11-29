// Estado de uso das ferramentas (saldo, rotina do dia, timer, página, passo). Grava na hora, numa fila por chave:
// duas ações seguidas nunca leem o mesmo valor velho. A tela não guarda estado; a loja guarda.
import { ferramenta, ligacaoPermitida, idsRegistrados } from '../ferramentas/indice.js';
import { hojeLocal } from './dia.js';
import { naFila } from './fila.js';

const chaveDe = (perfilId, ferramentaId) => `${perfilId}:${ferramentaId}`;

async function cfgPublicado(loja, perfilId, ferramentaId) {
  const reg = await loja.ler('perfis', perfilId);
  const cfg = reg && reg.publicado && reg.publicado.cfg ? reg.publicado.cfg[ferramentaId] : undefined;
  return cfg !== undefined ? cfg : ferramenta(ferramentaId).padrao();
}

function conhecida(id) {
  const f = ferramenta(id);
  if (!f) throw new Error('ferramenta-desconhecida');
  return f;
}

export async function lerEstado(loja, perfilId, ferramentaId, { cfg } = {}) {
  const f = conhecida(ferramentaId);
  const c = cfg !== undefined ? cfg : await cfgPublicado(loja, perfilId, ferramentaId);
  const gravado = await loja.ler('estado', chaveDe(perfilId, ferramentaId));
  return gravado !== undefined ? gravado : f.estadoInicial(c);
}

export async function mudarEstado(loja, perfilId, ferramentaId, acao, args = {}, { cfg } = {}) {
  const f = conhecida(ferramentaId);
  if (!f.guardaEstado) throw new Error('ferramenta-sem-estado');
  const fazer = f.acoes[acao];
  if (typeof fazer !== 'function') throw new Error('acao-desconhecida');
  const chave = chaveDe(perfilId, ferramentaId);
  return naFila(loja, chave, async () => {
    const c = cfg !== undefined ? cfg : await cfgPublicado(loja, perfilId, ferramentaId);
    const gravado = await loja.ler('estado', chave);
    const atual = gravado !== undefined ? gravado : f.estadoInicial(c);
    const novo = fazer(structuredClone(atual), c, args);
    await loja.gravar('estado', chave, novo);
    return novo;
  });
}

export async function mudarEm(loja, perfilId, deFerramenta, paraFerramenta, acao, args = {}, opcoes = {}) {
  if (!ligacaoPermitida(deFerramenta, paraFerramenta)) throw new Error('ligacao-proibida');
  return mudarEstado(loja, perfilId, paraFerramenta, acao, args, opcoes);
}

const comEstado = () => idsRegistrados().map(ferramenta).filter(f => f.guardaEstado);

// Conteúdo mudou (publicação, importação): cada ferramenta ajusta o seu estado sem perder o que vale.
export async function reconciliarTudo(loja, perfilId) {
  for (const f of comEstado()) {
    const chave = chaveDe(perfilId, f.id);
    await naFila(loja, chave, async () => {
      const gravado = await loja.ler('estado', chave);
      if (gravado === undefined) return;
      const novo = f.reconciliar(structuredClone(gravado), await cfgPublicado(loja, perfilId, f.id));
      if (JSON.stringify(novo) !== JSON.stringify(gravado)) await loja.gravar('estado', chave, novo);
    });
  }
}

const diasEntre = (de, ate) => Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000);

// Meia-noite pela hora do aparelho. A primeira vez só marca o dia. Devolve true quando virou.
// O dia só vira para a frente: relógio que volta 1 dia (fuso, ajuste) não zera nada; relógio que estava adiantado
// e foi corrigido (2 dias ou mais para trás) só adota a data certa, para o dia seguinte virar normalmente.
export async function virarDiaSePreciso(loja, perfilId, hoje = hojeLocal()) {
  const chaveDia = chaveDe(perfilId, '_dia');
  return naFila(loja, chaveDia, async () => {
    const gravado = await loja.ler('estado', chaveDia);
    if (gravado === hoje) return false;
    if (gravado === undefined) { await loja.gravar('estado', chaveDia, hoje); return false; }
    const passou = diasEntre(gravado, hoje);
    if (!(passou > 0)) {
      if (Number.isNaN(passou) || passou <= -2) await loja.gravar('estado', chaveDia, hoje); // relógio corrigido ou data gravada estragada: adota a de hoje
      return false;
    }
    for (const f of comEstado()) {
      const chave = chaveDe(perfilId, f.id);
      await naFila(loja, chave, async () => {
        const e = await loja.ler('estado', chave);
        if (e === undefined) return;
        await loja.gravar('estado', chave, f.viraDia(structuredClone(e), await cfgPublicado(loja, perfilId, f.id)));
      });
    }
    await loja.gravar('estado', chaveDia, hoje);
    return true;
  });
}
