import { el, botao, limpar } from '../nucleo/ui.js';
import { campo, campoFigura } from './campos.js';
import { cartao } from '../nucleo/cartao.js';
import { botaoGuardarModelo } from './modelos-tela.js';

export const FIGURAS_DA_ILHA = [
  ['arte:carta-ajuda', 'Ajuda'], ['arte:carta-naoobrigado', 'Não, obrigado'], ['arte:carta-euquero', 'Eu quero'],
  ['arte:carta-maisbaixo', 'Mais baixo'], ['arte:carta-tchau', 'Tchau'], ['arte:carta-embora', 'Ir embora'],
  ['arte:ferramenta-onda', 'Pausa'], ['arte:ferramenta-cantinho', 'Cantinho'], ['arte:ferramenta-silencio', 'Silêncio'],
  ['arte:ferramenta-apertar', 'Apertar'], ['arte:ferr-tempo', 'Tempo'], ['arte:cartao-agua', 'Água'],
  ['arte:cartao-banheiro', 'Banheiro'], ['arte:cartao-dor', 'Dor'], ['arte:bau', 'Baú'], ['arte:estrela', 'Estrela'],
];

export function editorDeCartoes({ cartoes, minimo = 0, maximo = 8, figuras = FIGURAS_DA_ILHA, dataTeste, aoMudar, escolherFigura, modelos, campoVoz }) {
  let lista = (cartoes || []).map(cartao);
  const raiz = el('div', { class: 'editor-cartoes', 'data-teste': dataTeste + '-cartoes' });
  const avisar = proxima => aoMudar(proxima.map(cartao));
  const desenhar = () => {
    limpar(raiz);
    lista.forEach((item, i) => {
      const mudar = (chave, valor) => {
        lista = lista.map((c, n) => n === i ? cartao({ ...c, [chave]: valor }) : c);
        avisar(lista);
      };
      raiz.append(el('div', { class: 'cartao-editor', 'data-teste': dataTeste + '-' + i },
        campo({ rotulo: 'Texto', tipo: 'texto', valor: item.texto, maximo: 40, dataTeste: dataTeste + '-' + i + '-texto', aoMudar: v => mudar('texto', v) }),
        campo({ rotulo: 'Tipo', tipo: 'opcao', valor: item.tipo, dataTeste: dataTeste + '-' + i + '-tipo', opcoes: [['recusa', 'Recusa'], ['pausa', 'Pausa'], ['ajuda', 'Ajuda'], ['necessidade', 'Necessidade'], ['outro', 'Outro']], aoMudar: v => mudar('tipo', v) }),
        campoFigura({ valor: item.figura, opcoes: figuras, dataTeste: dataTeste + '-' + i + '-figura', escolherFigura, aoMudar: v => mudar('figura', v) }),
        campoVoz
          ? campoVoz({ valor: item.voz, dataTeste: dataTeste + '-' + i + '-voz', aoMudar: v => { mudar('voz', v); desenhar(); } })
          : campo({ rotulo: 'Voz', tipo: 'opcao', valor: item.voz, dataTeste: dataTeste + '-' + i + '-voz', opcoes: [['padrao', 'Fala'], ['calado', 'Calado']], aoMudar: v => mudar('voz', v) }),
        el('div', { class: 'linha-botoes' },
          botao('Subir', () => { if (i) { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; avisar(lista); desenhar(); } }, { dataTeste: dataTeste + '-' + i + '-subir', desligado: i === 0 }),
          botao('Descer', () => { if (i < lista.length - 1) { [lista[i], lista[i + 1]] = [lista[i + 1], lista[i]]; avisar(lista); desenhar(); } }, { dataTeste: dataTeste + '-' + i + '-descer', desligado: i === lista.length - 1 }),
          lista.length > minimo ? botao('Remover', () => { lista.splice(i, 1); avisar(lista); desenhar(); }, { dataTeste: dataTeste + '-' + i + '-remover' }) : null,
          botaoGuardarModelo({ modelos, tipo: 'cartao', valor: () => lista[i], dataTeste: dataTeste + '-' + i + '-guardar-modelo' }))));
    });
    if (lista.length < maximo) raiz.append(el('div', { class: 'linha-botoes' },
      botao('Adicionar cartão', () => { lista.push(cartao({ texto: 'Novo cartão', tipo: 'outro' })); avisar(lista); desenhar(); }, { dataTeste: dataTeste + '-adicionar' }),
      modelos ? botao('Pôr um modelo', async () => { const c = await modelos.escolher('cartao'); if (c && lista.length < maximo) { lista.push(cartao(c)); avisar(lista); desenhar(); } }, { dataTeste: dataTeste + '-por-modelo' }) : null));
  };
  desenhar();
  return raiz;
}
