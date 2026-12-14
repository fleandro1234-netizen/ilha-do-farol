// Minha Voz (comunicação aumentativa): prancha de palavras com casas fixas, pastas que abrem por cima e a barra da
// mensagem no alto. A mensagem e a pasta aberta ficam só na memória enquanto o app está aberto (nada vai para a
// loja). O Comunicar pode abrir a prancha principal; a trava do Comunicar conta só a principal.
import { definirFerramenta } from './base.js';
import { sanear, padraoDe, novoId } from '../nucleo/sanear.js';
import { cartao } from '../nucleo/cartao.js';
import { falaComVoz, ID_GRAVACAO, vozComTextoNovo, AVISO_TEXTO_MUDOU } from '../nucleo/voz-chave.js';
import { gestoDeToque } from '../nucleo/toque.js';
import { acrescentar, mover, redimensionar, cabe, minimoPara, juntar, apagarUltima, limpar as limparMensagem } from '../nucleo/prancha.js';

const TAMANHOS = ['P', 'M', 'G'];
// limpa o nó e põe os filhos, pulando os vazios (o append do DOM escreveria "null" e não abre listas)
function encher(no, ...filhos) {
  while (no.firstChild) no.firstChild.remove();
  for (const f of filhos.flat(Infinity)) if (f !== null && f !== undefined && f !== false) no.append(f);
  return no;
}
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
    // as opções motoras foram para a Aparência do perfil (Etapa 6, E4)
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

// "Falar": voz gravada, palavra por palavra na ordem; voz do aparelho, a frase inteira de uma vez. Palavra com
// "Sem voz" fica na barra e fora da fala. Etapa 6, G2: se alguma palavra tem gravação do adulto, vai palavra por
// palavra mesmo com a voz do aparelho (a gravada toca a gravação; as outras, uma a uma, na voz de sempre).
export function falarMensagem(ctx, mensagem, fonte) {
  const faladas = mensagem.filter(p => p.voz !== 'calado');
  if (!faladas.length) return Promise.resolve();
  const gravada = p => typeof p.voz === 'string' && ID_GRAVACAO.test(p.voz);
  if (fonte === 'aparelho' && !faladas.some(gravada)) {
    const frase = faladas.map((p, i) => (i === 0 ? p.texto : p.texto.charAt(0).toLowerCase() + p.texto.slice(1))).join(' ');
    return ctx.falar({ texto: frase, quem: 'lume' });
  }
  return ctx.falarSequencia(faladas.map(p => ({ texto: p.texto, quem: 'lume', ...(gravada(p) ? { gravacao: p.voz } : {}) })));
}

// Casa da prancha com um campo mudado. Texto novo tira a gravação do adulto (ela diz o texto antigo), como no Eu Preciso.
export function casaAlterada(casa, chave, valor) {
  const nova = cartao({ ...casa, [chave]: valor });
  if (chave === 'texto') nova.voz = vozComTextoNovo(casa.voz, casa.texto, nova.texto);
  return nova;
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
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    let mensagem = [];
    let pastaAberta = null;
    // Etapa 6, E4: as opções motoras vêm do perfil (Aparência); a Minha Voz vale no baixar o dedo, como sempre
    const gesto = gestoDeToque(ctx.perfil && ctx.perfil.aparencia && ctx.perfil.aparencia.motor, { agora: ctx.agora, ponteiroSempre: true });
    const barra = el('div', { class: 'voz-mensagem', 'data-teste': 'voz-mensagem' });
    const filaPastas = el('div', { class: 'voz-pastas', 'data-teste': 'voz-pastas' });
    const grade = el('div', { class: ['grade-voz', 'colunas-' + ctx.cfg.grade.colunas, 'linhas-' + ctx.cfg.grade.linhas], 'data-teste': 'voz-grade' });

    const desenharMensagem = () => {
      encher(barra, 
        el('div', { class: 'voz-palavras', 'aria-live': 'polite' }, mensagem.map(p =>
          el('div', { class: 'voz-palavra', 'data-teste': 'voz-palavra' }, figura(p.figura, p.texto), el('span', {}, p.texto)))),
        el('div', { class: 'voz-acoes' },
          botao('Falar', () => falarMensagem(ctx, mensagem, ctx.fonteDaVoz()), { dataTeste: 'voz-falar', desligado: !mensagem.length }),
          botao('Apagar', () => { ctx.pararFala(); mensagem = apagarUltima(mensagem); desenharMensagem(); }, { dataTeste: 'voz-apagar', desligado: !mensagem.length }),
          botao('Limpar', () => { ctx.pararFala(); mensagem = limparMensagem(); desenharMensagem(); }, { dataTeste: 'voz-limpar', desligado: !mensagem.length })));
      // com mais palavras do que cabem, a barra rola sozinha até a última: a criança vê a palavra que acabou de tocar
      const palavras = barra.querySelector('.voz-palavras');
      if (palavras) palavras.scrollLeft = palavras.scrollWidth;
    };

    const pastaAtual = () => ctx.cfg.pastas.find(p => p.id === pastaAberta) || null;
    const desenharPastas = () => {
      const atual = pastaAtual();
      encher(filaPastas, 
        atual ? el('button', { type: 'button', class: 'voz-pasta voz-principal', 'data-teste': 'voz-principal', onclick: () => {
          pastaAberta = null; desenharPastas(); desenharGrade();
        } }, el('span', { class: 'rotulo' }, 'Principal')) : null,
        ctx.cfg.pastas.map(p => el('button', {
          type: 'button', class: ['voz-pasta', p.id === pastaAberta && 'ativa'], 'data-teste': 'voz-pasta-' + p.id,
          'aria-pressed': String(p.id === pastaAberta), onclick: () => { pastaAberta = p.id; desenharPastas(); desenharGrade(); },
        }, figura(p.figura, p.nome), el('span', { class: 'rotulo' }, p.nome))));
    };

    const usar = c => {
      // a leitura da mensagem antiga para: senão ela continua e corta a palavra que a criança acabou de tocar
      ctx.pararFala();
      mensagem = juntar(mensagem, c);
      desenharMensagem();
      const f = ctx.cfg.falarAoTocar ? falaComVoz(c.texto, c.voz) : null;
      if (f) ctx.falar(f);
      if (pastaAberta && ctx.cfg.voltarAPrincipal) {
        pastaAberta = null;
        desenharPastas();
        desenharGrade();
      }
    };
    const desenharGrade = () => {
      const atual = pastaAtual();
      const casas = atual ? atual.casas : ctx.cfg.principal;
      encher(grade, casas.map(c => c ? el('button', {
        type: 'button', class: 'voz-casa', 'data-teste': 'voz-casa-' + c.id, 'data-tipo': c.tipo,
        ...gesto.props(() => usar(c), c),
      }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)) :
        el('div', { class: 'casa-vazia', 'aria-hidden': 'true' })));
    };

    const raiz = el('div', {
      class: ['voz', 'simbolo-' + ctx.cfg.simbolo, 'espaco-' + ctx.cfg.espaco], 'data-teste': 'tela-voz',
    }, barra, filaPastas, grade);
    desenharMensagem();
    desenharPastas();
    desenharGrade();
    return { raiz };
  },
  editor(ctx) {
    const { el, figura, botao } = ctx.ui;
    const { campo, campoFigura } = ctx.campos;
    const raiz = el('div', { class: 'editor-ferramenta editor-voz', 'data-teste': 'editor-voz' });
    let cfg = structuredClone(ctx.cfg);
    let qual = 'principal';
    let casaSelecionada = null;
    let movendo = false;
    let destino = 0;
    let apagandoPasta = false;
    let modeloPendente = null;
    let erroGrade = '';
    let erroAcrescentar = '';

    const pastaEscolhida = () => cfg.pastas.find(p => p.id === qual) || null;
    const casasEscolhidas = () => pastaEscolhida() ? pastaEscolhida().casas : cfg.principal;
    const trocarCasasEscolhidas = casas => {
      const p = pastaEscolhida();
      if (p) p.casas = casas;
      else cfg.principal = casas;
    };
    const redesenharMantendoFoco = () => {
      const ativo = document.activeElement;
      const dataTeste = ativo && ativo.getAttribute ? ativo.getAttribute('data-teste') : null;
      const inicio = ativo && typeof ativo.selectionStart === 'number' ? ativo.selectionStart : null;
      const fim = ativo && typeof ativo.selectionEnd === 'number' ? ativo.selectionEnd : null;
      desenhar();
      if (!dataTeste) return;
      const novo = raiz.querySelector('[data-teste="' + dataTeste + '"]');
      if (!novo) return;
      novo.focus();
      if (inicio !== null && novo.setSelectionRange) novo.setSelectionRange(inicio, fim);
    };
    const guardar = mutacao => {
      mutacao(cfg);
      const copia = structuredClone(cfg);
      ctx.mudar(atual => Object.assign(atual, copia));
      redesenharMantendoFoco();
    };
    const mudarGrade = (chave, valor) => {
      const limites = chave === 'linhas' ? [2, 6] : [2, 8];
      // campo apagado ou número abaixo do mínimo (no meio da digitação): não muda nada
      if (!Number.isFinite(valor) || valor < limites[0]) return;
      const n = Math.min(limites[1], Math.round(valor));
      const proxima = { ...cfg.grade, [chave]: n };
      const principal = redimensionar(cfg.principal, cfg.grade, proxima);
      const pastas = cfg.pastas.map(p => ({ pasta: p, resultado: redimensionar(p.casas, cfg.grade, proxima) }));
      const fora = [...principal.fora, ...pastas.flatMap(x => x.resultado.fora)];
      if (fora.length) {
        erroGrade = 'Tire antes as palavras das casas que vão sumir: ' + fora.map(c => c.texto).join(', ');
        redesenharMantendoFoco();
        return;
      }
      erroGrade = '';
      guardar(c => {
        c.grade = proxima;
        c.principal = principal.casas;
        c.pastas = pastas.map(({ pasta, resultado }) => ({ ...pasta, casas: resultado.casas }));
      });
      if (casaSelecionada !== null && casaSelecionada >= proxima.linhas * proxima.colunas) casaSelecionada = null;
    };
    let avisoVoz = null; // casa cuja gravação saiu porque o texto mudou
    const alterarCartao = (chave, valor) => guardar(() => {
      const casas = casasEscolhidas().slice();
      const antes = casas[casaSelecionada];
      casas[casaSelecionada] = casaAlterada(antes, chave, valor);
      if (casas[casaSelecionada].voz !== antes.voz) avisoVoz = antes.id;
      trocarCasasEscolhidas(casas);
    });
    // Etapa 6, G2: a gravação termina de guardar depois do Parar; o alvo é a casa pelo id, na prancha em que o campo
    // foi desenhado (a seleção ou a pasta podem ter mudado no meio). Casa que saiu: nada muda.
    const mudarVozDaCasa = (pastaId, casaId, voz) => guardar(c => {
      const pasta = pastaId === 'principal' ? null : c.pastas.find(p => p.id === pastaId);
      if (pastaId !== 'principal' && !pasta) return;
      const casas = (pasta ? pasta.casas : c.principal).slice();
      const n = casas.findIndex(x => x && x.id === casaId);
      if (n < 0) return;
      casas[n] = cartao({ ...casas[n], voz });
      if (pasta) pasta.casas = casas;
      else c.principal = casas;
      avisoVoz = null;
    });
    const areaDaTela = () => ({ largura: globalThis.innerWidth - 32, altura: globalThis.innerHeight - 240 });
    const tela = () => ({ largura: globalThis.innerWidth, altura: globalThis.innerHeight });
    const rotuloDaCasa = i => 'Linha ' + (Math.floor(i / cfg.grade.colunas) + 1) + ', coluna ' + (i % cfg.grade.colunas + 1);
    const campoVozDaCasa = casa => {
      if (!ctx.campos.campoVoz) return null;
      const pastaId = qual, casaId = casa.id;
      return ctx.campos.campoVoz({ valor: casa.voz, dataTeste: 'voz-ed-voz', aviso: avisoVoz === casaId ? AVISO_TEXTO_MUDOU : '', textoDoItem: casa.texto,
        ajuda: 'A gravação toca no Falar. Ao tocar na casa, só com "Falar a palavra ao tocar" ligado.',
        aoMudar: v => mudarVozDaCasa(pastaId, casaId, v) });
    };

    function desenhar() {
      const pasta = pastaEscolhida();
      if (qual !== 'principal' && !pasta) qual = 'principal';
      const casas = casasEscolhidas();
      if (casaSelecionada !== null && (casaSelecionada < 0 || casaSelecionada >= casas.length)) casaSelecionada = null;
      const minimo = minimoPara(tela());
      const naoCabe = !cabe(cfg.grade, areaDaTela(), minimo);
      encher(raiz, 
        campo({ rotulo: 'Qual prancha editar', tipo: 'opcao', valor: qual, dataTeste: 'voz-ed-qual',
          opcoes: [['principal', 'Principal'], ...cfg.pastas.map(p => [p.id, p.nome])], aoMudar: v => {
            qual = v; casaSelecionada = null; movendo = false; apagandoPasta = false; redesenharMantendoFoco();
          } }),
        el('h3', {}, 'Grade'),
        campo({ rotulo: 'Linhas', tipo: 'numero', valor: cfg.grade.linhas, min: 2, max: 6, passo: 1, dataTeste: 'voz-ed-linhas', aoMudar: v => mudarGrade('linhas', v) }),
        campo({ rotulo: 'Colunas', tipo: 'numero', valor: cfg.grade.colunas, min: 2, max: 8, passo: 1, dataTeste: 'voz-ed-colunas', aoMudar: v => mudarGrade('colunas', v) }),
        el('p', { class: 'erro', 'data-teste': 'voz-grade-erro', hidden: !erroGrade }, erroGrade),
        el('p', { class: 'aviso-lugar', 'data-teste': 'voz-tela-pequena', hidden: !naoCabe },
          'Esta prancha pede tela maior neste aparelho: as casas ficam menores que ' + minimo + ' px.'),
        el('div', { class: ['grade-voz', 'voz-editor-grade', 'colunas-' + cfg.grade.colunas] }, casas.map((c, i) =>
          el('button', { type: 'button', class: ['voz-ed-casa', !c && 'casa-vazia', i === casaSelecionada && 'selecionada'],
            'data-teste': 'voz-ed-casa-' + i, 'aria-pressed': String(i === casaSelecionada), onclick: () => {
              casaSelecionada = i; movendo = false; redesenharMantendoFoco();
            } }, c ? [figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)] : '+'))),
        casaSelecionada !== null && casas[casaSelecionada] ? el('div', { class: 'voz-edicao-casa' },
          el('h3', {}, 'Palavra da casa'),
          campo({ rotulo: 'Texto', tipo: 'texto', valor: casas[casaSelecionada].texto, maximo: 40, dataTeste: 'voz-ed-texto', aoMudar: v => alterarCartao('texto', v) }),
          campoFigura({ valor: casas[casaSelecionada].figura, opcoes: ctx.figurasDaIlha, dataTeste: 'voz-ed-figura',
            escolherFigura: ctx.escolherFigura, aoMudar: v => alterarCartao('figura', v) }),
          campo({ rotulo: 'Tipo', tipo: 'opcao', valor: casas[casaSelecionada].tipo, dataTeste: 'voz-ed-tipo',
            opcoes: [['recusa', 'Recusa'], ['pausa', 'Pausa'], ['ajuda', 'Ajuda'], ['necessidade', 'Necessidade'], ['outro', 'Outro']],
            aoMudar: v => alterarCartao('tipo', v) }),
          campoVozDaCasa(casas[casaSelecionada]),
          el('div', { class: 'linha-botoes' },
            botao('Tirar da casa', () => guardar(() => { const novas = casasEscolhidas().slice(); novas[casaSelecionada] = null; trocarCasasEscolhidas(novas); }), { dataTeste: 'voz-ed-tirar' }),
            botao('Trocar de lugar', () => { movendo = true; destino = casaSelecionada === 0 && casas.length > 1 ? 1 : 0; redesenharMantendoFoco(); }, { dataTeste: 'voz-ed-mover' })),
          movendo ? el('div', { class: 'confirmar' },
            el('p', { class: 'aviso-lugar', 'data-teste': 'voz-ed-mover-aviso' }, 'A criança acha a palavra pelo lugar. Trocar de lugar pode confundir.'),
            campo({ rotulo: 'Casa de destino', tipo: 'opcao', valor: String(destino), dataTeste: 'voz-ed-destino',
              opcoes: casas.map((_, i) => [String(i), rotuloDaCasa(i)]), aoMudar: v => { destino = Number(v); redesenharMantendoFoco(); } }),
            botao('Confirmar troca', () => guardar(() => { trocarCasasEscolhidas(mover(casasEscolhidas(), casaSelecionada, destino)); movendo = false; }), { dataTeste: 'voz-ed-mover-confirmar' })) : null) : null,
        botao('Acrescentar palavra', () => {
          const novas = acrescentar(casasEscolhidas(), cartao({ texto: 'Palavra nova', tipo: 'outro' }));
          if (!novas) { erroAcrescentar = 'A prancha está cheia. Tire uma palavra ou aumente a grade.'; redesenharMantendoFoco(); return; }
          erroAcrescentar = '';
          casaSelecionada = novas.findIndex((c, i) => c && !casasEscolhidas()[i]);
          guardar(() => trocarCasasEscolhidas(novas));
        }, { dataTeste: 'voz-ed-acrescentar' }),
        el('p', { class: 'erro', 'data-teste': 'voz-ed-erro', hidden: !erroAcrescentar }, erroAcrescentar),
        ctx.blocoImprimir({ titulo: 'Minha Voz: ' + (pasta ? pasta.nome : 'Principal'), cartoes: () => casasEscolhidas(), dataTeste: 'imprimir-voz' }),
        el('h3', {}, 'Pastas'),
        botao('Nova pasta', () => {
          if (cfg.pastas.length >= 8) return;
          const id = novoId('p');
          guardar(c => { c.pastas.push({ id, nome: 'Pasta nova', figura: null, casas: new Array(c.grade.linhas * c.grade.colunas).fill(null) }); qual = id; casaSelecionada = null; });
        }, { dataTeste: 'voz-ed-nova-pasta', desligado: cfg.pastas.length >= 8 }),
        pasta ? el('div', { class: 'voz-edicao-pasta' },
          campo({ rotulo: 'Nome da pasta', tipo: 'texto', valor: pasta.nome, maximo: 24, dataTeste: 'voz-ed-pasta-nome', aoMudar: v => guardar(() => { pastaEscolhida().nome = v; }) }),
          campoFigura({ rotulo: 'Figura da pasta', valor: pasta.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'voz-ed-pasta-figura',
            escolherFigura: ctx.escolherFigura, aoMudar: v => guardar(() => { pastaEscolhida().figura = v; }) }),
          !apagandoPasta ? botao('Apagar pasta', () => { apagandoPasta = true; redesenharMantendoFoco(); }, { dataTeste: 'voz-ed-apagar-pasta', classe: 'botao-p perigo' }) :
            el('div', { class: 'confirmar' }, el('p', {}, 'A pasta e todas as palavras dela serão apagadas.'),
              botao('Confirmar exclusão', () => guardar(c => { c.pastas = c.pastas.filter(p => p.id !== qual); qual = 'principal'; casaSelecionada = null; apagandoPasta = false; }),
                { dataTeste: 'voz-ed-apagar-pasta-confirmar', classe: 'botao-p perigo' }))) : null,
        el('h3', {}, 'Só para o adulto'),
        campo({ rotulo: 'Tamanho do símbolo', tipo: 'opcao', valor: cfg.simbolo, dataTeste: 'voz-ed-simbolo', opcoes: [['P', 'Pequeno'], ['M', 'Médio'], ['G', 'Grande']], aoMudar: v => guardar(c => { c.simbolo = v; }) }),
        campo({ rotulo: 'Espaço', tipo: 'opcao', valor: cfg.espaco, dataTeste: 'voz-ed-espaco', opcoes: [['P', 'Pequeno'], ['M', 'Médio'], ['G', 'Grande']], aoMudar: v => guardar(c => { c.espaco = v; }) }),
        campo({ rotulo: 'Falar a palavra ao tocar', tipo: 'interruptor', valor: cfg.falarAoTocar, dataTeste: 'voz-ed-falar', aoMudar: v => guardar(c => { c.falarAoTocar = v; }) }),
        campo({ rotulo: 'Voltar à principal depois da pasta', tipo: 'interruptor', valor: cfg.voltarAPrincipal, dataTeste: 'voz-ed-voltar', aoMudar: v => guardar(c => { c.voltarAPrincipal = v; }) }),
        campo({ rotulo: 'Orientação ao cuidador', tipo: 'texto', valor: cfg.orientacao, maximo: 500, dataTeste: 'voz-ed-orientacao', aoMudar: v => guardar(c => { c.orientacao = v; }) }),
        el('h3', {}, 'Modelos'),
        ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'prancha', valor: () => ({ grade: structuredClone(cfg.grade), principal: structuredClone(cfg.principal), pastas: structuredClone(cfg.pastas) }), dataTeste: 'voz-guardar-modelo' }),
        botao('Pôr um modelo', async () => { const m = await ctx.modelos.escolher('prancha'); if (m) { modeloPendente = m; redesenharMantendoFoco(); } }, { dataTeste: 'voz-por-modelo' }),
        modeloPendente ? el('div', { class: 'confirmar' }, botao('Isto troca a prancha inteira deste perfil.', () => {
          const m = modeloPendente; modeloPendente = null; qual = 'principal'; casaSelecionada = null;
          guardar(c => { c.grade = structuredClone(m.grade); c.principal = structuredClone(m.principal); c.pastas = structuredClone(m.pastas); });
        }, { dataTeste: 'voz-por-modelo-confirmar' })) : null);
    }

    desenhar();
    return raiz;
  },
});
