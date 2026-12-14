// Esquema do perfil: limites, personagens, pontos de partida, padrão de fábrica e saneamento.
import { sanear, padraoDe } from './sanear.js';
import { ESQ_CARTAO, CARTOES, PAINEL_RAPIDO_PADRAO, TIPOS_DE_CARTAO, cartao } from './cartao.js';
import { IDS, ferramenta, idsRegistrados } from '../ferramentas/indice.js';
import { ESQ_MOTOR } from './toque.js';

export { TIPOS_DE_CARTAO, cartao, CARTOES };

export const LIMITES = { apelido: 24, titulo: 60, cartao: 40, pagina: 200, notaAdulto: 500, versoes: 30 };
export const PERSONAGENS = ['lume', 'tuca', 'gigi', 'caco', 'fifi', 'bolota'];
export const NOMES_DOS_PERSONAGENS = { lume: 'Lume', tuca: 'Tuca', gigi: 'Gigi', caco: 'Caco', fifi: 'Fifi', bolota: 'Bolota' };
export const PONTOS_DE_PARTIDA = {
  comunicacao: ['preciso', 'voz', 'comoestou'],
  rotinaFichas: ['tesouro', 'rotina', 'tempo', 'preciso'],
  tudo: [...IDS],
  vazio: [],
};
const TAMANHOS = ['P', 'M', 'G'];

const ESQ_PARTES = {
  apelido: { t: 'texto', max: LIMITES.apelido, p: '' },
  personagem: { t: 'opcao', v: PERSONAGENS, p: 'lume' },
  comunicar: {
    t: 'obj', campos: {
      ligado: { t: 'bool', p: true },
      lado: { t: 'opcao', v: ['direita', 'esquerda'], p: 'direita' },
      abre: { t: 'opcao', v: ['rapido', 'preciso', 'voz'], p: 'rapido' },
      cartoesRapidos: { t: 'lista', item: ESQ_CARTAO, max: 8, p: () => PAINEL_RAPIDO_PADRAO.map(id => structuredClone(CARTOES[id])) },
    },
  },
  aparencia: {
    t: 'obj', campos: {
      texto: { t: 'opcao', v: TAMANHOS, p: 'M' },
      botoes: { t: 'opcao', v: TAMANHOS, p: 'M' },
      espaco: { t: 'opcao', v: TAMANHOS, p: 'M' },
      contraste: { t: 'opcao', v: ['padrao', 'alto'], p: 'padrao' },
      fundo: { t: 'opcao', v: ['liso', 'ilha'], p: 'liso' },
      menosMovimento: { t: 'opcao', v: ['aparelho', 'sim', 'nao'], p: 'aparelho' },
      somToque: { t: 'bool', p: false },
      cartaoGrandeMs: { t: 'int', min: 0, max: 5000, p: 3000 },
      // Etapa 6, E4: as opções motoras são da criança (valem nas ferramentas dela); antes ficavam na Minha Voz
      motor: ESQ_MOTOR,
    },
  },
  voz: {
    t: 'obj', campos: {
      fonte: { t: 'opcao', v: ['gravada', 'aparelho'], p: 'gravada' },
      vozAparelho: { t: 'texto', max: 120, p: '' },
      velocidade: { t: 'num', min: 0.5, max: 1.5, p: 1 },
      volume: { t: 'num', min: 0, max: 1, p: 0.9 },
    },
  },
  familia: {
    t: 'obj', campos: {
      darFicha: { t: 'bool', p: true },
      retirarFicha: { t: 'bool', p: false },
      confirmarTroca: { t: 'bool', p: true },
      organizarRotina: { t: 'bool', p: true },
      timer: { t: 'bool', p: true },
      editarOpcoes: { t: 'bool', p: false },
      gravarVoz: { t: 'bool', p: false },
      ajustarVoz: { t: 'bool', p: true },
    },
  },
  janelaAdultoMin: { t: 'int', min: 5, max: 30, p: 10 },
};
export const ESQ_PERFIL = { t: 'obj', campos: ESQ_PARTES };

function sanearFerramentas(f, conhecidas) {
  const fonte = f && typeof f === 'object' ? f : {};
  const ordem = [];
  for (const id of Array.isArray(fonte.ordem) ? fonte.ordem : []) if (conhecidas.includes(id) && !ordem.includes(id)) ordem.push(id);
  for (const id of conhecidas) if (!ordem.includes(id)) ordem.push(id);
  const pedidas = Array.isArray(fonte.ligadas) ? fonte.ligadas : [];
  const ligadas = ordem.filter(id => pedidas.includes(id));
  const abrirEm = typeof fonte.abrirEm === 'string' && ligadas.includes(fonte.abrirEm) ? fonte.abrirEm : null;
  return { ordem, ligadas, abrirEm };
}

function sanearCfg(cfg, conhecidas) {
  const fonte = cfg && typeof cfg === 'object' ? cfg : {};
  const saida = {};
  for (const id of conhecidas) {
    const f = ferramenta(id);
    saida[id] = id in fonte ? f.sanear(fonte[id]) : f.padrao();
  }
  return saida;
}

// Perfil de antes da Etapa 6 traz as opções motoras na Minha Voz (cfg.voz.motor): elas passam para a Aparência, sem perda.
function migrarMotor(f) {
  const a = f.aparencia && typeof f.aparencia === 'object' ? f.aparencia : null;
  if (a && a.motor && typeof a.motor === 'object') return f;
  const v = f.cfg && typeof f.cfg === 'object' && f.cfg.voz && typeof f.cfg.voz === 'object' ? f.cfg.voz.motor : null;
  return v && typeof v === 'object' ? { ...f, aparencia: { ...(a || {}), motor: v } } : f;
}

export function sanearPerfil(p) {
  const fonte = migrarMotor(p && typeof p === 'object' ? p : {});
  const conhecidas = idsRegistrados();
  const base = sanear(ESQ_PERFIL, fonte);
  return {
    apelido: base.apelido,
    personagem: base.personagem,
    ferramentas: sanearFerramentas(fonte.ferramentas, conhecidas),
    comunicar: base.comunicar,
    aparencia: base.aparencia,
    voz: base.voz,
    familia: base.familia,
    janelaAdultoMin: base.janelaAdultoMin,
    cfg: sanearCfg(fonte.cfg, conhecidas),
  };
}

export function perfilPadrao({ apelido, personagem, partida = 'vazio' } = {}) {
  const ligadas = PONTOS_DE_PARTIDA[partida] || [];
  const base = padraoDe(ESQ_PERFIL);
  return sanearPerfil({ ...base, apelido, personagem, ferramentas: { ordem: [...IDS], ligadas, abrirEm: null }, cfg: {} });
}
