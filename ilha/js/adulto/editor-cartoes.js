import { el, botao, limpar } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { cartao } from '../nucleo/cartao.js';

export const FIGURAS_DA_ILHA = [
  ['arte:carta-ajuda', 'Ajuda'], ['arte:carta-naoobrigado', 'Não, obrigado'], ['arte:carta-euquero', 'Eu quero'],
  ['arte:carta-maisbaixo', 'Mais baixo'], ['arte:carta-tchau', 'Tchau'], ['arte:carta-embora', 'Ir embora'],
  ['arte:ferramenta-onda', 'Pausa'], ['arte:ferramenta-cantinho', 'Cantinho'], ['arte:ferramenta-silencio', 'Silêncio'],
  ['arte:ferramenta-apertar', 'Apertar'], ['arte:ferr-tempo', 'Tempo'], ['arte:cartao-agua', 'Água'],
  ['arte:cartao-banheiro', 'Banheiro'], ['arte:cartao-dor', 'Dor'], ['arte:bau', 'Baú'], ['arte:estrela', 'Estrela'],
];

export function editorDeCartoes({ cartoes, minimo = 0, maximo = 8, figuras = FIGURAS_DA_ILHA, dataTeste, aoMudar, escolherFigura }) {
  let lista = (cartoes || []).map(cartao);
  const raiz = el('div', { class: 'editor-cartoes', 'data-teste': dataTeste + '-cartoes' });
  const avisar = proxima => aoMudar(proxima.map(cartao));
  const desenhar = () => {
    limpar(raiz);
    lista.forEach((item, i) => {
      const opcoesFigura = [['', 'Sem figura'], ...figuras];
      if (item.figura && !opcoesFigura.some(([v]) => v === item.figura)) opcoesFigura.push([item.figura, item.figura]);
      const mudar = (chave, valor) => {
        lista = lista.map((c, n) => n === i ? cartao({ ...c, [chave]: valor }) : c);
        avisar(lista);
      };
      raiz.append(el('div', { class: 'cartao-editor', 'data-teste': dataTeste + '-' + i },
        campo({ rotulo: 'Texto', tipo: 'texto', valor: item.texto, maximo: 40, dataTeste: dataTeste + '-' + i + '-texto', aoMudar: v => mudar('texto', v) }),
        campo({ rotulo: 'Tipo', tipo: 'opcao', valor: item.tipo, dataTeste: dataTeste + '-' + i + '-tipo', opcoes: [['recusa', 'Recusa'], ['pausa', 'Pausa'], ['ajuda', 'Ajuda'], ['necessidade', 'Necessidade'], ['outro', 'Outro']], aoMudar: v => mudar('tipo', v) }),
        el('div', { class: 'campo' },
          campo({ rotulo: 'Figura', tipo: 'opcao', valor: item.figura || '', dataTeste: dataTeste + '-' + i + '-figura', opcoes: opcoesFigura, aoMudar: v => mudar('figura', v || null) }),
          escolherFigura ? botao('Biblioteca', async () => { const referencia = await escolherFigura(item.figura || ''); if (referencia !== null) { mudar('figura', referencia || null); desenhar(); } }, { dataTeste: dataTeste + '-' + i + '-biblioteca' }) : null,
        ),
        campo({ rotulo: 'Voz', tipo: 'opcao', valor: item.voz, dataTeste: dataTeste + '-' + i + '-voz', opcoes: [['padrao', 'Fala'], ['calado', 'Calado']], aoMudar: v => mudar('voz', v) }),
        el('div', { class: 'linha-botoes' },
          botao('Subir', () => { if (i) { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; avisar(lista); desenhar(); } }, { dataTeste: dataTeste + '-' + i + '-subir', desligado: i === 0 }),
          botao('Descer', () => { if (i < lista.length - 1) { [lista[i], lista[i + 1]] = [lista[i + 1], lista[i]]; avisar(lista); desenhar(); } }, { dataTeste: dataTeste + '-' + i + '-descer', desligado: i === lista.length - 1 }),
          lista.length > minimo ? botao('Remover', () => { lista.splice(i, 1); avisar(lista); desenhar(); }, { dataTeste: dataTeste + '-' + i + '-remover' }) : null)));
    });
    if (lista.length < maximo) raiz.append(botao('Adicionar cartão', () => { lista.push(cartao({ texto: 'Novo cartão', tipo: 'outro' })); avisar(lista); desenhar(); }, { dataTeste: dataTeste + '-adicionar' }));
  };
  desenhar();
  return raiz;
}
