import { el, botao } from '../nucleo/ui.js';
// Campo de voz do editor (tarefa 32): Voz do perfil, Sem voz ou a gravação do adulto, com Gravar, Parar, Ouvir e Apagar.
import { gravarDoMicrofone, TAXA_WAV } from '../nucleo/midia-aparelho.js';
import { guardarMidia, lerMidia, apagarMidiaSeSemUso, gravacoesDoPerfil, ordemParaReusar } from '../nucleo/midia.js';
import { naFila } from '../nucleo/fila.js';
import { tocarGravacao } from '../nucleo/voz.js';
import { campo } from './campos.js';

let gravacaoAtiva = null;
let observador = null;
const camposAbertos = new Set();
// aviso que tem de aparecer no campo desenhado de novo depois de guardar (o editor troca o campo inteiro)
const avisosPendentes = new Map();
const AVISO_LIMITE = 'A gravação parou sozinha nos 30 segundos e ficou guardada.';
const AVISO_PUBLICADA = 'Esta gravação ainda está numa versão publicada. Ela sai do aparelho quando essa versão sair da lista.';

// aviso que chega depois da fila do perfil: vai ao campo que está na tela agora (o editor pode ter desenhado outro
// no lugar) ou fica pendente para o próximo campo com o mesmo data-teste
function avisarDepois(dataTeste, texto) {
  const naTela = [...camposAbertos].filter(e => e.dataTeste === dataTeste && e.bloco.isConnected);
  if (!naTela.length) { avisosPendentes.set(dataTeste, texto); return; }
  for (const e of naTela) { e.aviso = texto; desenharCampo(e); }
}

// Etapa 6, G5: a gravação que saiu do campo sai do aparelho quando ninguém mais usa. A fila do perfil faz a
// conferência rodar depois da edição que tirou a referência. Gravação publicada fica (Restaurar versão precisa dela).
function soltarGravacao(estado, id, avisar) {
  if (!id) return;
  apagarMidiaSeSemUso(estado.loja, estado.perfilId, id)
    .then(r => { if (avisar && r === 'publicada') avisarDepois(estado.dataTeste, AVISO_PUBLICADA); })
    .catch(() => {});
}

// o texto do item agora (o editor pode passar uma função, quando o campo não é desenhado de novo a cada letra)
const textoDe = estado => {
  const t = typeof estado.textoDoItem === 'function' ? estado.textoDoItem() : estado.textoDoItem;
  return typeof t === 'string' ? t : '';
};

// Etapa 6, G3: gravações do perfil que este campo pode reaproveitar (as que o rascunho usa, menos a que já está
// aqui). Lê pela fila do perfil, depois das edições que estão na frente.
async function carregarReusaveis(estado) {
  let lista = [];
  try {
    lista = await naFila(estado.loja, 'perfil:' + estado.perfilId, async () => {
      const reg = await estado.loja.ler('perfis', estado.perfilId);
      return gravacoesDoPerfil(estado.loja, estado.perfilId, reg && reg.rascunho);
    });
  } catch (e) { lista = []; }
  const atual = idDaMidia(estado.valor);
  estado.reusaveis = ordemParaReusar(lista.filter(g => g.id !== atual), textoDe(estado));
  if (camposAbertos.has(estado)) desenharCampo(estado);
}

function usarGravacao(estado, id) {
  if (gravacaoAtiva) return;
  const antiga = idDaMidia(estado.valor);
  estado.reusarAberto = false;
  estado.aviso = '';
  estado.aoMudar('midia:' + id);
  // a gravação que estava aqui sai do aparelho se ninguém mais usa (sem aviso, como gravar por cima)
  if (antiga && antiga !== id) soltarGravacao(estado, antiga, false);
  atualizarCampos();
}

const nomeDaGravacao = g => (g.texto || 'Gravação sem nome') + ', ' + (g.segundos ? g.segundos + ' s' : 'menos de 1 s');

function encher(no, ...filhos) {
  while (no.firstChild) no.firstChild.remove();
  const colocar = filho => {
    if (filho === null || filho === undefined || filho === false) return;
    if (Array.isArray(filho)) { filho.forEach(colocar); return; }
    no.append(filho);
  };
  filhos.forEach(colocar);
  return no;
}

function idDaMidia(valor) {
  const achado = typeof valor === 'string' ? valor.match(/^midia:([A-Za-z0-9_-]+)$/) : null;
  return achado ? achado[1] : null;
}

function textoDoErro(erro) {
  if (erro && erro.message === 'sem-microfone') return 'Sem acesso ao microfone. Fica a voz que já estava.';
  if (erro && erro.message === 'sem-espaco') return 'Sem espaço no aparelho para a gravação. Fica a voz que já estava.';
  if (erro && erro.message === 'gravacao-curta') return 'A gravação ficou curta demais. Grave de novo; fica a voz que já estava.';
  if (erro && erro.message === 'gravacao-muda') return 'Não deu para ouvir nada na gravação. Fale perto do aparelho e grave de novo; fica a voz que já estava.';
  if (erro && erro.message === 'sem-som') return 'O microfone não mandou som. Confira o microfone e grave de novo; fica a voz que já estava.';
  return 'A gravação não deu certo. Fica a voz que já estava.';
}

function desenharCampo(estado) {
  const sessao = gravacaoAtiva && gravacaoAtiva.estado === estado ? gravacaoAtiva : null;
  const outraGravando = !!gravacaoAtiva && !sessao;
  estado.nivel = null;

  const acaoGravar = sessao && sessao.controle
    ? botao('Parar', () => parar(sessao), { dataTeste: estado.dataTeste + '-parar' })
    : botao('Gravar', () => iniciar(estado), { dataTeste: estado.dataTeste + '-gravar', desligado: outraGravando || !!sessao });
  const id = idDaMidia(estado.valor);
  const nivel = sessao && sessao.controle
    ? el('progress', { max: 1, value: sessao.nivel, 'data-teste': estado.dataTeste + '-nivel' })
    : null;
  estado.nivel = nivel;

  const reusaveis = estado.reusaveis || [];
  const dt = estado.dataTeste;
  encher(estado.botoes,
    acaoGravar,
    id ? botao('Ouvir', () => ouvir(estado, id), { dataTeste: dt + '-ouvir' }) : null,
    id ? botao('Apagar gravação', () => { estado.aviso = ''; estado.aoMudar('padrao'); soltarGravacao(estado, id, true); }, { dataTeste: dt + '-apagar' }) : null,
    reusaveis.length && !sessao
      ? botao(estado.reusarAberto ? 'Fechar a lista de gravações' : 'Usar uma gravação já feita', () => { estado.reusarAberto = !estado.reusarAberto; desenharCampo(estado); },
        { dataTeste: dt + '-reusar', desligado: outraGravando })
      : null);
  encher(estado.areaReusar, estado.reusarAberto && reusaveis.length && !sessao
    ? el('ul', { class: 'campo-voz-reusar', 'data-teste': dt + '-reusar-lista' }, reusaveis.map(g => el('li', {},
      el('span', { class: 'campo-voz-reusar-nome' }, nomeDaGravacao(g)),
      el('div', { class: 'linha-botoes' },
        botao('Ouvir', () => ouvir(estado, g.id), { dataTeste: dt + '-reusar-' + g.id + '-ouvir' }),
        botao('Usar esta', () => usarGravacao(estado, g.id), { dataTeste: dt + '-reusar-' + g.id + '-usar', desligado: outraGravando })))))
    : null);
  encher(estado.areaNivel, nivel);
  encher(estado.areaAviso, estado.aviso
    ? el('p', { class: 'aviso-lugar', 'data-teste': estado.dataTeste + '-aviso' }, estado.aviso)
    : null);
}

function atualizarCampos() {
  for (const estado of [...camposAbertos]) {
    if (estado.bloco.isConnected) estado.jaEsteveNaTela = true;
    if (estado.jaEsteveNaTela && !estado.bloco.isConnected && (!gravacaoAtiva || gravacaoAtiva.estado !== estado)) {
      camposAbertos.delete(estado);
      continue;
    }
    desenharCampo(estado);
  }
}

function cancelarSeSaiu() {
  for (const estado of camposAbertos) if (estado.bloco.isConnected) estado.jaEsteveNaTela = true;
  const sessao = gravacaoAtiva;
  let cancelou = false;
  if (sessao && sessao.estado.jaEsteveNaTela && !sessao.estado.bloco.isConnected) {
    gravacaoAtiva = null;
    sessao.cancelada = true;
    if (sessao.controle) sessao.controle.cancelar();
    cancelou = true;
  }
  for (const estado of [...camposAbertos]) {
    if (estado.jaEsteveNaTela && !estado.bloco.isConnected && (!gravacaoAtiva || gravacaoAtiva.estado !== estado)) camposAbertos.delete(estado);
  }
  if (cancelou) atualizarCampos();
}

function observarSaida() {
  if (observador || typeof MutationObserver !== 'function') return;
  const alvo = document.body || document.documentElement;
  if (!alvo) return;
  observador = new MutationObserver(cancelarSeSaiu);
  observador.observe(alvo, { childList: true, subtree: true });
}

async function iniciar(estado) {
  cancelarSeSaiu();
  if (gravacaoAtiva) return;
  estado.aviso = '';
  const sessao = { estado, controle: null, nivel: 0, cancelada: false };
  gravacaoAtiva = sessao;
  atualizarCampos();
  observarSaida();
  try {
    const controle = await estado.gravar({ aoNivel: valor => {
      if (gravacaoAtiva !== sessao || sessao.cancelada) return;
      sessao.nivel = Math.max(0, Math.min(1, Number(valor) || 0));
      if (estado.nivel) estado.nivel.value = sessao.nivel;
    }, aoLimite: () => { if (gravacaoAtiva === sessao && !sessao.cancelada) parar(sessao, true); } });
    if (gravacaoAtiva !== sessao || sessao.cancelada || (estado.jaEsteveNaTela && !estado.bloco.isConnected)) {
      controle.cancelar();
      if (gravacaoAtiva === sessao) gravacaoAtiva = null;
      atualizarCampos();
      return;
    }
    sessao.controle = controle;
    atualizarCampos();
  } catch (erro) {
    if (gravacaoAtiva === sessao) gravacaoAtiva = null;
    estado.aviso = textoDoErro(erro);
    atualizarCampos();
  }
}

// peloLimite: o teto de 30 s soltou o microfone e a gravação é guardada sozinha, com aviso
async function parar(sessao, peloLimite = false) {
  if (gravacaoAtiva !== sessao || !sessao.controle) return;
  gravacaoAtiva = null;
  atualizarCampos();
  try {
    const blob = await sessao.controle.parar();
    // menos de 0,3 s (WAV de 16 kHz, 16 bits): o cartão ficaria mudo
    if (!blob || blob.size < 44 + Math.round(TAXA_WAV * 2 * 0.3)) throw new Error('gravacao-curta');
    const id = await guardarMidia(sessao.estado.loja, {
      dono: sessao.estado.perfilId,
      tipo: 'wav',
      blob,
      origem: 'gravação do adulto',
      texto: textoDe(sessao.estado)
    });
    sessao.estado.aviso = peloLimite ? AVISO_LIMITE : '';
    if (peloLimite) avisosPendentes.set(sessao.estado.dataTeste, AVISO_LIMITE);
    const antiga = idDaMidia(sessao.estado.valor);
    sessao.estado.aoMudar('midia:' + id);
    // gravar de novo por cima: a gravação anterior sai do aparelho se ninguém mais usa (sem aviso)
    if (antiga && antiga !== id) soltarGravacao(sessao.estado, antiga, false);
    // editor que não desenhou o campo de novo: o aviso fica no campo de agora, nada pendente
    if (sessao.estado.bloco.isConnected) avisosPendentes.delete(sessao.estado.dataTeste);
    atualizarCampos();
  } catch (erro) {
    sessao.estado.aviso = textoDoErro(erro);
    atualizarCampos();
  }
}

async function ouvir(estado, id) {
  try {
    const blob = await lerMidia(estado.loja, id, estado.perfilId);
    if (!blob) throw new Error('gravacao-ausente');
    await estado.tocar(blob);
  } catch (erro) {
    estado.aviso = textoDoErro(erro);
    atualizarCampos();
  }
}

// familia: a tela da família (Etapa 6, G1): 'Voz de sempre' ou 'Gravação da família'; sem 'Sem voz' (só a
// profissional cala um cartão) e sem a lista de reaproveitar (as gravações da lista são da profissional)
export function criarCampoVoz({ loja, perfilId, gravar = gravarDoMicrofone, tocar = tocarGravacao, familia = false }) {
  observarSaida();
  // textoDoItem: o texto do cartão, página ou etapa (texto ou função que o devolve); dá nome à gravação (G3)
  return function campoVoz({ rotulo = 'Voz', valor, dataTeste, aoMudar, aviso = '', ajuda, textoDoItem = '' }) {
    const pendente = avisosPendentes.get(dataTeste);
    avisosPendentes.delete(dataTeste);
    const opcoes = familia ? [['padrao', 'Voz de sempre']] : [['padrao', 'Voz do perfil'], ['calado', 'Sem voz']];
    if (idDaMidia(valor)) opcoes.push([valor, familia ? 'Gravação da família' : 'Gravação']);
    const botoes = el('div', { class: 'campo-voz-botoes' });
    const areaNivel = el('div', { class: 'campo-voz-nivel' });
    const areaAviso = el('div', { class: 'campo-voz-aviso' });
    // trocar a gravação por 'Voz do perfil' ou 'Sem voz' no seletor também solta a gravação (a opção some da lista)
    const gravada = idDaMidia(valor);
    const aoMudarSeletor = v => { aoMudar(v); if (gravada && v !== valor) soltarGravacao(estado, gravada, true); };
    const seletor = campo({ rotulo, tipo: 'opcao', valor, opcoes, dataTeste, aoMudar: aoMudarSeletor, ajuda });
    const areaReusar = el('div', { class: 'campo-voz-reusar-area' });
    const bloco = el('div', { class: 'campo-voz', 'data-teste': dataTeste + '-bloco' }, seletor, botoes, areaReusar, areaNivel, areaAviso);
    const estado = { bloco, botoes, areaReusar, areaNivel, areaAviso, valor, dataTeste, aoMudar, loja, perfilId, gravar, tocar, textoDoItem,
      aviso: pendente || aviso || '', nivel: null, jaEsteveNaTela: false, reusaveis: [], reusarAberto: false };
    camposAbertos.add(estado);
    desenharCampo(estado);
    if (!familia) carregarReusaveis(estado);
    return bloco;
  };
}
