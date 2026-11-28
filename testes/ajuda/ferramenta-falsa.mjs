// Ferramenta falsa 'teste-contador': contador com estado, para testar loja, camadas e faixa antes das ferramentas
// de verdade. Usada pelos testes do Node e, no modo de teste (?teste=1, só em localhost), pelo app.
import { definirFerramenta } from '../../ilha/js/ferramentas/base.js';

export const FERRAMENTA = definirFerramenta({
  id: 'teste-contador',
  nome: 'Contador de teste',
  arte: 'arte:estrela',
  guardaEstado: true,
  aoSair: 'manter',
  esquema: {
    t: 'obj', campos: {
      passo: { t: 'int', min: 1, max: 5, p: 1 },
      figura: { t: 'ref', p: null },
      orientacao: { t: 'texto', max: 500, p: '', adulto: true },
    },
  },
  estadoInicial: () => ({ n: 0 }),
  viraDia: () => ({ n: 0 }),
  reconciliar: estado => estado,
  acoes: {
    somar: (e, cfg) => ({ n: (e.n || 0) + (cfg.passo || 1) }),
    zerar: () => ({ n: 0 }),
  },
  consultas: { valor: e => e.n || 0 },
  controlesAdulto: ctx => [
    { id: 'mais1', rotulo: '+1', acesso: 'darFicha', fazer: () => ctx.mudar('somar') },
  ],
  tela(ctx) {
    const { el, botaoGrande } = ctx.ui;
    const valor = el('p', { class: 'contador-valor', 'data-teste': 'contador-valor', 'aria-live': 'polite' }, String(ctx.estado.n || 0));
    const raiz = el('div', { class: 'ferramenta-falsa' },
      valor,
      botaoGrande({ rotulo: 'Somar', figura: 'arte:estrela', dataTeste: 'contador-somar', aoTocar: () => ctx.mudar('somar') }));
    return { raiz, atualizar() { valor.textContent = String(ctx.estado.n || 0); } };
  },
});
