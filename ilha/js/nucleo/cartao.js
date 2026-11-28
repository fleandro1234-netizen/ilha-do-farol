// Modelo de cartão de comunicação: o mesmo no Eu Preciso, no painel rápido do Comunicar e nas palavras da
// Minha Voz. Fica num módulo sem dependência para as ferramentas e o esquema usarem sem ciclo de importação.
import { sanear } from './sanear.js';

export const TIPOS_DE_CARTAO = ['recusa', 'pausa', 'ajuda', 'necessidade', 'outro'];

// voz do cartão: 'padrao' (a voz do perfil), 'calado' ou 'midia:<id>' (gravação do adulto, Etapa 5)
function sanearVozDoCartao(v) {
  if (v === 'padrao' || v === 'calado') return v;
  if (typeof v === 'string' && /^midia:[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return 'padrao';
}

export const ESQ_CARTAO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'c' },
    texto: { t: 'texto', max: 40, p: '' },
    figura: { t: 'ref', p: null },
    tipo: { t: 'opcao', v: TIPOS_DE_CARTAO, p: 'outro' },
    voz: { t: 'fn', sanear: sanearVozDoCartao, p: 'padrao' },
  },
};

export function cartao(c) { return sanear(ESQ_CARTAO, c); }

// Cartões de fábrica. As figuras são da arte da Ilha; a chave que ainda não tem arte usa o desenho de reserva.
export const CARTOES = {
  naoQuero: cartao({ id: 'naoQuero', texto: 'Não quero', tipo: 'recusa', figura: 'arte:carta-naoobrigado' }),
  pausa: cartao({ id: 'pausa', texto: 'Pausa', tipo: 'pausa', figura: 'arte:ferramenta-onda' }),
  ajuda: cartao({ id: 'ajuda', texto: 'Me ajuda', tipo: 'ajuda', figura: 'arte:carta-ajuda' }),
  maisTempo: cartao({ id: 'maisTempo', texto: 'Mais tempo', tipo: 'outro', figura: 'arte:ferr-tempo' }),
  agua: cartao({ id: 'agua', texto: 'Água', tipo: 'necessidade', figura: 'arte:cartao-agua' }),
  banheiro: cartao({ id: 'banheiro', texto: 'Banheiro', tipo: 'necessidade', figura: 'arte:cartao-banheiro' }),
  dor: cartao({ id: 'dor', texto: 'Dor', tipo: 'necessidade', figura: 'arte:cartao-dor' }),
};

export const PAINEL_RAPIDO_PADRAO = ['naoQuero', 'pausa', 'ajuda', 'agua', 'banheiro', 'dor'];
