// Biblioteca do aparelho: símbolos ARASAAC (busca sem acento), arte da Ilha e as imagens do perfil (ou de todos).
// Foto que identifica alguém fica só no perfil; "pode usar em todos" só para imagem que não identifica.
import { el, botao, figura, limpar } from '../nucleo/ui.js';
import { guardarMidia } from '../nucleo/midia.js';
import { prepararFoto } from '../nucleo/midia-aparelho.js';
import { buscarSimbolos, imagensDaBiblioteca } from '../nucleo/simbolos.js';
import { campo } from './campos.js';

// licença da foto que o adulto põe: ele diz de onde veio e com que direito usa
export const LICENCAS = [['própria', 'Foto minha'], ['com autorização', 'Com autorização de quem aparece ou do autor'], ['uso livre', 'Uso livre (domínio público ou licença aberta)'], ['outra', 'Outra (escrever em De onde veio)']];

const mensagensDeErro = {
  'foto-grande': 'Foto maior que 15 MB.',
  'tipo-invalido': 'Este arquivo não é uma foto JPEG, PNG ou WebP.',
  'foto-ilegivel': 'Não deu para ler esta foto.',
  'sem-espaco': 'Sem espaço para esta foto.',
};

export function escolherFigura({ telas, loja, perfilId, indice, figuras, atual }) {
  return new Promise(resolve => {
    let aba = 'simbolos';
    let busca = '';
    let categoria = '';
    let identifica = true;
    let todos = false;
    let origem = 'foto do adulto';
    let licenca = 'própria';
    const painel = el('section', { class: 'biblioteca', 'data-teste': 'biblioteca', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Biblioteca de figuras' });
    const conteudo = el('div', { class: 'biblioteca-conteudo' });
    const fechar = valor => { painel.remove(); resolve(valor); };
    const escolher = valor => fechar(valor);
    const abas = [
      ['simbolos', 'Símbolos', 'biblioteca-aba-simbolos'],
      ['arte', 'Arte da Ilha', 'biblioteca-aba-arte'],
      ['imagens', 'Minhas imagens', 'biblioteca-aba-imagens'],
    ];
    const cabecalho = () => el('div', { class: 'biblioteca-topo' },
      el('h2', {}, 'Escolher figura'),
      el('div', { class: 'linha-botoes' }, botao('Sem figura', () => escolher(''), { dataTeste: 'biblioteca-nenhuma' }), botao('Cancelar', () => fechar(null), { dataTeste: 'biblioteca-cancelar' })));
    const selecionarAba = nova => { aba = nova; desenhar(); };
    const botaoDeFigura = (referencia, rotulo, dataTeste) => el('button', {
      type: 'button', class: 'biblioteca-item', 'data-teste': dataTeste, 'aria-pressed': String(referencia === atual),
      onclick: () => escolher(referencia),
    }, figura(referencia, rotulo), el('span', {}, rotulo));
    const desenharSimbolos = () => {
      const categorias = [...new Set((indice || []).map(item => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      const grade = el('div', { class: 'biblioteca-grade', 'data-teste': 'biblioteca-resultados' });
      const mostrar = () => limpar(grade).append(...buscarSimbolos(indice, busca, { categoria: categoria || undefined }).map(item => botaoDeFigura('simbolo:' + item.id, item.palavra, 'biblioteca-simbolo-' + item.id)));
      mostrar();
      return el('div', { class: 'biblioteca-painel', 'data-teste': 'biblioteca-painel-simbolos' },
        el('div', { class: 'biblioteca-filtros' },
          el('input', { type: 'text', value: busca, placeholder: 'Buscar símbolo', autocomplete: 'off', 'data-teste': 'biblioteca-busca', oninput: e => { busca = e.target.value; mostrar(); } }),
          el('select', { 'data-teste': 'biblioteca-categoria', onchange: e => { categoria = e.target.value; mostrar(); } },
            el('option', { value: '', selected: !categoria }, 'Todas as categorias'),
            categorias.map(nome => el('option', { value: nome, selected: nome === categoria }, nome)))),
        grade);
    };
    const desenharArte = () => el('div', { class: 'biblioteca-painel', 'data-teste': 'biblioteca-painel-arte' },
      el('div', { class: 'biblioteca-grade' }, (figuras || []).map(([referencia, rotulo]) => {
        const chave = String(referencia).replace(/^arte:/, '');
        return botaoDeFigura(referencia, rotulo, 'biblioteca-arte-' + chave);
      })));
    const desenharImagens = async () => {
      const lista = await imagensDaBiblioteca(loja, perfilId);
      if (!painel.isConnected || aba !== 'imagens') return;
      const area = painel.querySelector('[data-teste="biblioteca-painel-imagens"]');
      if (!area) return;
      limpar(area).append(
        el('div', { class: 'biblioteca-grade' }, lista.map(item => botaoDeFigura('midia:' + item.id, item.origem || 'Imagem', 'biblioteca-midia-' + item.id))),
        formularioDeImagem());
    };
    const formularioDeImagem = () => {
      const erro = el('p', { class: 'erro', 'data-teste': 'biblioteca-erro', 'aria-live': 'polite' });
      const todosInput = el('input', { type: 'checkbox', checked: todos, disabled: identifica, 'data-teste': 'biblioteca-todos', onchange: e => { todos = e.target.checked; } });
      const identificaInput = el('input', { type: 'checkbox', checked: identifica, 'data-teste': 'biblioteca-identifica', onchange: e => {
        identifica = e.target.checked;
        if (identifica) { todos = false; todosInput.checked = false; }
        todosInput.disabled = identifica;
      } });
      const arquivo = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', 'data-teste': 'biblioteca-arquivo', onchange: async e => {
        const selecionado = e.target.files && e.target.files[0];
        if (!selecionado) return;
        erro.textContent = '';
        try {
          const blob = await prepararFoto(selecionado);
          const id = await guardarMidia(loja, { dono: todos ? 'aparelho' : perfilId, tipo: 'jpeg', blob, origem: origem.trim() || 'foto do adulto', licenca, identifica });
          escolher('midia:' + id);
        } catch (excecao) {
          erro.textContent = mensagensDeErro[excecao && excecao.message] || 'Não deu para guardar esta foto.';
          e.target.value = '';
        }
      } });
      return el('div', { class: 'biblioteca-enviar' }, el('h3', {}, 'Pôr uma foto'),
        campo({ rotulo: 'De onde veio', tipo: 'texto', valor: origem, maximo: 60, ajuda: 'Por exemplo: foto minha, site, livro, material da escola.', dataTeste: 'biblioteca-origem', aoMudar: v => { origem = v; } }),
        campo({ rotulo: 'Licença', tipo: 'opcao', valor: licenca, opcoes: LICENCAS, dataTeste: 'biblioteca-licenca', aoMudar: v => { licenca = v; } }),
        arquivo,
        el('label', {}, identificaInput, ' Esta imagem mostra uma criança ou identifica alguém'),
        el('label', {}, todosInput, ' Pode usar em todos os perfis'), erro);
    };
    const desenhar = () => {
      limpar(painel).append(cabecalho(), el('nav', { class: 'biblioteca-abas', 'aria-label': 'Tipo de figura' }, abas.map(([id, nome, teste]) =>
        el('button', { type: 'button', class: ['aba', aba === id && 'ativa'], 'data-teste': teste, 'aria-selected': String(aba === id), onclick: () => selecionarAba(id) }, nome))), conteudo);
      limpar(conteudo);
      if (aba === 'simbolos') conteudo.append(desenharSimbolos());
      else if (aba === 'arte') conteudo.append(desenharArte());
      else {
        conteudo.append(el('div', { class: 'biblioteca-painel', 'data-teste': 'biblioteca-painel-imagens' }, el('p', {}, 'Carregando imagens...')));
        desenharImagens();
      }
    };
    telas.camadaAdulto.append(painel);
    desenhar();
  });
}
