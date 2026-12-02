// Minha Voz (comunicação aumentativa): prancha de palavras com casas fixas, pastas que abrem por cima e a barra da
// mensagem no alto. A mensagem e a pasta aberta ficam só na memória enquanto o app está aberto (nada vai para a
// loja). O Comunicar pode abrir a prancha principal; a trava do Comunicar conta só a principal.
import { definirFerramenta } from './base.js';
import { sanear, padraoDe } from '../nucleo/sanear.js';
import { cartao } from '../nucleo/cartao.js';

const TAMANHOS = ['P', 'M', 'G'];
const MAX_CASAS = 6 * 8;

// As 19 palavras essenciais do desenho, nesta ordem, nas primeiras casas da prancha principal.
export const ESSENCIAIS = ['eu', 'voce', 'quero', 'nao', 'mais', 'pare', 'sim', 'acabou', 'de-novo', 'ajuda', 'olha', 'legal',
  'oi', 'tchau', 'por-favor', 'obrigado', 'o-que', 'onde', 'quem'];
const PALAVRAS_ESSENCIAIS = { eu: 'Eu', voce: 'Você', quero: 'Quero', nao: 'Não', mais: 'Mais', pare: 'Pare', sim: 'Sim',
  acabou: 'Acabou', 'de-novo': 'De novo', ajuda: 'Ajuda', olha: 'Olha', legal: 'Legal', oi: 'Oi', tchau: 'Tchau',
  'por-favor': 'Por favor', obrigado: 'Obrigado', 'o-que': 'O quê', onde: 'Onde', quem: 'Quem' };
const TIPOS = { nao: 'recusa', pare: 'pausa', ajuda: 'ajuda', agua: 'necessidade', banheiro: 'necessidade', dor: 'necessidade',
  fome: 'necessidade', sede: 'necessidade' };

// Pastas de fábrica, com os pictogramas que já estão em ilha/simbolos (ordem de ferramentas/simbolos.txt).
const PASTAS_PADRAO = [
  ['pessoas', 'Pessoas', 'familia', [['mae', 'Mãe'], ['pai', 'Pai'], ['irmao', 'Irmão'], ['irma', 'Irmã'], ['avo', 'Avó'], ['avo-homem', 'Avô'], ['amigo', 'Amigo'], ['amiga', 'Amiga'], ['professora', 'Professora'], ['professor', 'Professor'], ['psicologa', 'Psicóloga'], ['medico', 'Médico'], ['familia', 'Família'], ['tio', 'Tio'], ['tia', 'Tia'], ['cuidador', 'Cuidador']]],
  ['comer', 'Comer', 'comida', [['arroz', 'Arroz'], ['feijao', 'Feijão'], ['comida', 'Comida'], ['pao', 'Pão'], ['fruta', 'Fruta'], ['banana', 'Banana'], ['maca', 'Maçã'], ['biscoito', 'Biscoito'], ['iogurte', 'Iogurte'], ['sopa', 'Sopa'], ['lanche', 'Lanche'], ['macarrao', 'Macarrão'], ['queijo', 'Queijo'], ['ovo', 'Ovo'], ['carne', 'Carne'], ['frango', 'Frango'], ['bolo', 'Bolo'], ['chocolate', 'Chocolate'], ['pipoca', 'Pipoca'], ['salgadinho', 'Salgadinho'], ['peixe', 'Peixe'], ['batata', 'Batata'], ['salada', 'Salada']]],
  ['beber', 'Beber', 'copo', [['agua', 'Água'], ['suco', 'Suco'], ['leite', 'Leite'], ['cha', 'Chá'], ['refrigerante', 'Refrigerante'], ['vitamina', 'Vitamina'], ['copo', 'Copo'], ['garrafa', 'Garrafa'], ['achocolatado', 'Achocolatado']]],
  ['brincar', 'Brincar', 'brincar', [['brincar', 'Brincar'], ['bola', 'Bola'], ['blocos', 'Blocos'], ['boneca', 'Boneca'], ['carrinho', 'Carrinho'], ['desenhar', 'Desenhar'], ['pintar', 'Pintar'], ['massinha', 'Massinha'], ['quebra-cabeca', 'Quebra-cabeça'], ['musica', 'Música'], ['celular', 'Celular'], ['tablet', 'Tablet'], ['parque', 'Parque'], ['livro', 'Livro'], ['video-game', 'Videogame'], ['casinha', 'Casinha'], ['escorregador', 'Escorregador'], ['balanco', 'Balanço']]],
  ['lugares', 'Lugares', 'casa', [['banheiro', 'Banheiro'], ['casa', 'Casa'], ['escola', 'Escola'], ['clinica', 'Clínica'], ['quarto', 'Quarto'], ['cozinha', 'Cozinha'], ['carro', 'Carro'], ['mercado', 'Mercado'], ['pracinha', 'Pracinha'], ['restaurante', 'Restaurante'], ['consultorio', 'Consultório'], ['sala', 'Sala'], ['rua', 'Rua'], ['farmacia', 'Farmácia'], ['padaria', 'Padaria'], ['hospital', 'Hospital']]],
  ['sentimentos', 'Sentimentos', 'feliz', [['feliz', 'Feliz'], ['triste', 'Triste'], ['bravo', 'Bravo'], ['cansado', 'Cansado'], ['com-medo', 'Com medo'], ['calmo', 'Calmo'], ['agitado', 'Agitado'], ['nao-sei', 'Não sei'], ['preocupado', 'Preocupado'], ['animado', 'Animado'], ['surpreso', 'Surpreso'], ['envergonhado', 'Envergonhado']]],
  ['corpo', 'Corpo e dor', 'dor', [['dor', 'Dor'], ['cabeca', 'Cabeça'], ['barriga', 'Barriga'], ['dente', 'Dente'], ['mao', 'Mão'], ['pe', 'Pé'], ['machucado', 'Machucado'], ['frio', 'Frio'], ['calor', 'Calor'], ['fome', 'Fome'], ['sede', 'Sede'], ['sono', 'Sono'], ['ouvido', 'Ouvido']]],
];

const palavra = (id, texto) => cartao({ id: 'v-' + id, texto, figura: 'simbolo:' + id, tipo: TIPOS[id] || 'outro' });
const casasCom = (cartoes, total) => [...cartoes, ...new Array(Math.max(0, total - cartoes.length)).fill(null)].slice(0, total);

function principalPadrao() { return casasCom(ESSENCIAIS.map(id => palavra(id, PALAVRAS_ESSENCIAIS[id])), 24); }
function pastasPadrao() {
  return PASTAS_PADRAO.map(([id, nome, figura, lista]) => ({ id: 'p-' + id, nome, figura: 'simbolo:' + figura,
    casas: casasCom(lista.map(([pid, texto]) => palavra(pid, texto)), 24) }));
}

// casa = null (vazia) ou cartão; o que não é objeto vira casa vazia
const ESQ_CASAS = {
  t: 'fn',
  sanear: v => (Array.isArray(v) ? v.slice(0, MAX_CASAS).map(x => (x && typeof x === 'object' && !Array.isArray(x) ? cartao(x) : null)) : []),
};
const ESQ_GRADE = { t: 'obj', campos: { linhas: { t: 'int', min: 2, max: 6, p: 4 }, colunas: { t: 'int', min: 2, max: 8, p: 6 } } };
const ESQ_PASTA = { t: 'obj', campos: { id: { t: 'id', prefixo: 'p' }, nome: { t: 'texto', max: 24, p: '' }, figura: { t: 'ref', p: null }, casas: ESQ_CASAS } };

const ESQUEMA = {
  t: 'obj', campos: {
    grade: ESQ_GRADE,
    principal: { ...ESQ_CASAS, p: principalPadrao },
    pastas: { t: 'lista', item: ESQ_PASTA, max: 8, p: pastasPadrao },
    simbolo: { t: 'opcao', v: TAMANHOS, p: 'M' },
    espaco: { t: 'opcao', v: TAMANHOS, p: 'M' },
    motor: {
      t: 'obj', campos: {
        segurarMs: { t: 'int', min: 0, max: 2000, p: 0 },
        ignorarRepetidoMs: { t: 'int', min: 0, max: 2000, p: 0 },
        valerAoSoltar: { t: 'bool', p: false },
      },
    },
    falarAoTocar: { t: 'bool', p: true },
    voltarAPrincipal: { t: 'bool', p: true },
    orientacao: { t: 'texto', max: 500, p: '', adulto: true },
  },
};

// Toda lista de casas fica com o tamanho da grade: completa com vazias ou corta o excesso.
const acertar = (casas, total) => casasCom(casas, total);
function sanearVoz(cfg) {
  const s = sanear(ESQUEMA, cfg);
  const total = s.grade.linhas * s.grade.colunas;
  s.principal = acertar(s.principal, total);
  s.pastas = s.pastas.map(p => ({ ...p, casas: acertar(p.casas, total) }));
  return s;
}

// Modelo do aparelho: a prancha inteira (grade, principal e pastas), sem as opções da criança.
export const ESQ_MODELO_PRANCHA = {
  t: 'fn',
  sanear: v => {
    const s = sanearVoz(v && typeof v === 'object' ? { grade: v.grade, principal: v.principal || [], pastas: v.pastas || [] } : {});
    return { grade: s.grade, principal: s.principal, pastas: s.pastas };
  },
};

// "Falar": voz gravada, palavra por palavra na ordem; voz do aparelho, a frase inteira de uma vez.
export function falarMensagem(ctx, mensagem, fonte) {
  if (!mensagem.length) return Promise.resolve();
  if (fonte === 'aparelho') {
    const frase = mensagem.map((p, i) => (i === 0 ? p.texto : p.texto.charAt(0).toLowerCase() + p.texto.slice(1))).join(' ');
    return ctx.falar({ texto: frase, quem: 'lume' });
  }
  return ctx.falarSequencia(mensagem.map(p => ({ texto: p.texto, quem: 'lume' })));
}

export const FERRAMENTA = definirFerramenta({
  id: 'voz',
  nome: 'Minha Voz',
  arte: 'arte:ferr-voz',
  guardaEstado: false,
  aoSair: 'manter',
  esquema: ESQUEMA,
  padrao: () => sanearVoz(padraoDe(ESQUEMA)),
  sanear: sanearVoz,
  problemas(cfg) {
    const p = [];
    if (!cfg || !cfg.principal.some(c => c && c.texto.trim())) p.push('voz-sem-palavra');
    if (cfg && cfg.pastas.some(x => !x.nome.trim())) p.push('voz-pasta-sem-nome');
    return p;
  },
  mensagens: {
    'voz-sem-palavra': 'A prancha principal da Minha Voz não tem nenhuma palavra.',
    'voz-pasta-sem-nome': 'Há pasta da Minha Voz sem nome.',
  },
  // o Comunicar pode abrir a Minha Voz: o primeiro nível é a prancha principal
  cartoesDoComunicar: cfg => (cfg ? cfg.principal.filter(c => c && c.texto.trim()) : []),
});
