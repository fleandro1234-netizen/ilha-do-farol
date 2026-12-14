// Regra da prancha da Minha Voz, sem DOM: cada palavra mora numa casa fixa (a criança aprende pelo lugar), o tamanho
// mínimo da casa, as opções motoras do toque e a mensagem montada, que vive só na memória e nunca vai para a loja.

export const LIMITE_MENSAGEM = 20;
export const VAO_PX = 6;

const posicaoValida = (casas, i) => Number.isInteger(i) && i >= 0 && i < casas.length;

// Palavra nova na primeira casa vazia; nenhuma outra muda de lugar. Cheia: null.
export function acrescentar(casas, cartao) {
  const i = casas.findIndex(c => c === null);
  if (i < 0) return null;
  const novas = casas.slice();
  novas[i] = cartao;
  return novas;
}

// Só o editor, depois do aviso "a criança pode estranhar a troca": troca duas casas e só elas.
export function mover(casas, de, para) {
  const novas = casas.slice();
  if (!posicaoValida(casas, de) || !posicaoValida(casas, para)) return novas;
  [novas[de], novas[para]] = [novas[para], novas[de]];
  return novas;
}

// Grade nova guardando a linha e a coluna de cada palavra; o que não cabe volta em "fora" (o editor não deixa perder).
export function redimensionar(casas, de, para) {
  const novas = new Array(para.linhas * para.colunas).fill(null);
  const fora = [];
  casas.forEach((c, i) => {
    if (!c) return;
    const linha = Math.floor(i / de.colunas), coluna = i % de.colunas;
    if (linha < para.linhas && coluna < para.colunas) novas[linha * para.colunas + coluna] = c;
    else fora.push(c);
  });
  return { casas: novas, fora };
}

// 56 px no tablet, 48 no celular (pelo lado menor da tela).
export function minimoPara({ largura, altura }) { return Math.min(largura, altura) >= 600 ? 56 : 48; }

// A casa fica com o menor dos dois lados (largura e altura divididas pela grade, tirado o vão); abaixo do mínimo, não
// cabe. Quem chama mostra "esta prancha pede tela maior" e não muda nenhuma posição.
export function cabe({ linhas, colunas }, { largura, altura }, minimoPx, vao = VAO_PX) {
  const lado = Math.min((largura - vao * (colunas - 1)) / colunas, (altura - vao * (linhas - 1)) / linhas);
  return lado >= minimoPx;
}

// Opções motoras: segurar um tempo para valer, ignorar o toque repetido e valer ao soltar. O toque vale uma vez só.
// memoria guarda o instante do último toque que valeu; dois toques que a dividem ignoram o repetido entre si
// (Etapa 6, E4: o cartão que pede só "ignorar repetido" e os outros cartões da mesma tela).
export function criarToque({ segurarMs = 0, ignorarRepetidoMs = 0, valerAoSoltar = false } = {}, memoria = { ultimo: -Infinity }) {
  let inicio = null;
  let valeu = false;
  const contar = t => {
    valeu = true;
    if (t - memoria.ultimo < ignorarRepetidoMs) return false;
    memoria.ultimo = t;
    return true;
  };
  return {
    baixar(t) {
      inicio = t;
      valeu = false;
      return !valerAoSoltar && segurarMs === 0 ? contar(t) : false;
    },
    // com o dedo em cima: vale quando completa o tempo de segurar (sem "valer ao soltar")
    tique(t) {
      if (inicio === null || valeu || valerAoSoltar || segurarMs === 0) return false;
      return t - inicio >= segurarMs ? contar(t) : false;
    },
    soltar(t) {
      if (inicio === null) return false;
      const segurou = t - inicio;
      inicio = null;
      if (valeu || segurou < segurarMs) return false;
      return contar(t);
    },
    cancelar() { inicio = null; },
  };
}

// Repete uma sequência de { tipo: 'baixar' | 'soltar', t } e devolve os instantes em que o toque valeu.
export function toqueVale(eventos, motor) {
  const toque = criarToque(motor);
  const valeu = [];
  let baixouEm = null;
  for (const e of eventos) {
    if (baixouEm !== null && motor.segurarMs > 0 && !motor.valerAoSoltar && e.t >= baixouEm + motor.segurarMs) {
      if (toque.tique(baixouEm + motor.segurarMs)) valeu.push(baixouEm + motor.segurarMs);
    }
    if (e.tipo === 'baixar') { baixouEm = e.t; if (toque.baixar(e.t)) valeu.push(e.t); }
    if (e.tipo === 'soltar') { baixouEm = null; if (toque.soltar(e.t)) valeu.push(e.t); }
  }
  return valeu;
}

// Mensagem montada: listas novas a cada passo, só na memória.
export function juntar(mensagem, cartao) {
  if (mensagem.length >= LIMITE_MENSAGEM) return mensagem.slice();
  // a voz vai junto (Etapa 6, G2): o Falar usa a gravação do adulto e deixa "Sem voz" de fora
  return [...mensagem, { id: cartao.id, texto: cartao.texto, figura: cartao.figura, voz: cartao.voz }];
}
export function apagarUltima(mensagem) { return mensagem.slice(0, -1); }
export function limpar() { return []; }
