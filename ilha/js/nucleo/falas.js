// Catálogo das frases fixas da V2. Toda frase fixa falada sai daqui (a esteira de voz lê este catálogo).
// Texto que a profissional escreve não entra aqui: fala na voz do aparelho.
const L = 'lume';

// Itens de rotina de fábrica: [texto falado no meio da frase, rótulo do cartão, figura].
export const ITENS_DE_ROTINA = [
  ['acordar', 'Acordar', 'arte:rotina-acordar'],
  ['tomar café', 'Tomar café', 'arte:rotina-cafe'],
  ['escovar os dentes', 'Escovar os dentes', 'arte:rotina-escovar'],
  ['se vestir', 'Se vestir', 'arte:rotina-vestir'],
  ['ir à escola', 'Ir à escola', 'arte:atividade-escola'],
  ['lanchar', 'Lanchar', 'arte:atividade-lanche'],
  ['brincar', 'Brincar', 'arte:atividade-brincar'],
  ['tomar banho', 'Tomar banho', 'arte:atividade-banho'],
  ['dormir', 'Dormir', 'arte:atividade-dormir'],
  ['passear', 'Passear', 'arte:atividade-passear'],
];

const NOMES = [['tesouro', 'Meu Tesouro'], ['rotina', 'Minha Rotina'], ['preciso', 'Eu Preciso'], ['voz', 'Minha Voz'],
  ['comoestou', 'Como Estou'], ['tempo', 'Meu Tempo'], ['historias', 'Minhas Histórias'], ['passos', 'Passo a Passo'],
  ['escolhas', 'Minhas Escolhas']];
const CARTOES = [['naoQuero', 'Não quero'], ['pausa', 'Pausa'], ['ajuda', 'Me ajuda'], ['maisTempo', 'Mais tempo'],
  ['agua', 'Água'], ['banheiro', 'Banheiro'], ['dor', 'Dor']];

const minuscula = s => s.charAt(0).toLowerCase() + s.slice(1);

// Frases com parte variável: a mesma regra monta a frase na tela e no catálogo.
export const MOLDES = {
  primeiro: item => `Primeiro: ${minuscula(item)}.`,
  depois: item => `Depois: ${minuscula(item)}.`,
  agora: item => `Agora: ${minuscula(item)}.`,
  escolhi: item => `Eu escolhi ${minuscula(item)}.`,
};

export const FALAS = [
  ...NOMES.map(([id, texto]) => ({ id: 'ferramenta.' + id, texto, quem: L })),
  ...CARTOES.map(([id, texto]) => ({ id: 'cartao.' + id, texto, quem: L })),
  { id: 'tempo.acabou', texto: 'Acabou o tempo.', quem: L },
  { id: 'tempo.falta', texto: 'Falta pouco.', quem: L },
  { id: 'tempo.pedido', texto: 'Eu quero mais tempo.', quem: L },
  { id: 'tesouro.trocar', texto: 'Quero trocar.', quem: L },
  { id: 'rotina.feito', texto: 'Feito.', quem: L },
  { id: 'rotina.mudou', texto: 'Mudou.', quem: L },
  ...ITENS_DE_ROTINA.flatMap(([falado]) => [
    { id: 'rotina.primeiro.' + falado, texto: MOLDES.primeiro(falado), quem: L },
    { id: 'rotina.depois.' + falado, texto: MOLDES.depois(falado), quem: L },
    { id: 'tempo.agora.' + falado, texto: MOLDES.agora(falado), quem: L },
  ]),
];

const PORID = new Map(FALAS.map(f => [f.id, f]));
export function fala(id) { const f = PORID.get(id); if (!f) throw new Error('fala-desconhecida: ' + id); return f; }
// Frase de texto livre (escrito pelo adulto ou montado com item configurado): gravada só se o texto bater.
export function falaDeTexto(texto, quem = L) { return { texto: String(texto), quem }; }
