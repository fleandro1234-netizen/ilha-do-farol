// Faixa de controles do adulto dentro da tela da criança: aparece depois do PIN por 10 min (5 a 30) ou até "Sair".
// Cada controle só vale segurado 1 s, e só aparece se pode(papel, acao, perfil) deixa. Toque rápido não faz nada.
import { el, botao, limpar, segurarParaValer } from './ui.js';
import { pode } from './acesso.js';
import { agora } from './relogio.js';
import { novoId } from './sanear.js';

export function criarFaixa({ el: faixaEl, app, aoMudar }) {
  let atual = null; // { id, papel, ate }
  let contagem = null;
  const restanteMin = a => Math.max(1, Math.ceil((atual.ate - a) / 60000));
  const faixa = {
    abrir(papel, minutos = 10) {
      const m = Math.min(30, Math.max(5, Number(minutos) || 10));
      atual = { id: novoId('f'), papel, ate: agora() + m * 60000 };
      aoMudar();
      return atual.id;
    },
    fechar() { if (atual) { atual = null; aoMudar(); } },
    ativa() {
      if (atual && agora() >= atual.ate) atual = null;
      return atual ? { id: atual.id, papel: atual.papel } : null;
    },
    tique(a) {
      if (!atual) return;
      if (a >= atual.ate) { atual = null; aoMudar(); return; }
      if (contagem) contagem.textContent = `Adulto, ${restanteMin(a)} min`;
    },
    // controles: [{ id, rotulo, acesso, fazer }] da ferramenta aberta; info: linhas só de leitura para o adulto
    desenhar({ controles, perfil, info = [] }) {
      if (!atual) { faixaEl.hidden = true; limpar(faixaEl); return; }
      const papel = atual.papel;
      contagem = el('span', { class: 'faixa-contagem', 'data-teste': 'faixa-contagem' }, `Adulto, ${restanteMin(agora())} min`);
      const visiveis = controles.filter(c => pode(papel, c.acesso, perfil));
      const botoes = visiveis.map(c => {
        const b = el('button', { type: 'button', class: 'controle-adulto', 'data-teste': 'faixa-' + c.id, 'aria-label': c.rotulo + ' (segure)' },
          el('span', { class: 'rotulo' }, c.rotulo));
        return segurarParaValer(b, 1000, () => {
          const viva = faixa.ativa();
          if (!viva || viva.papel !== papel || !pode(papel, c.acesso, perfil)) return; // a faixa venceu durante o segurar
          Promise.resolve(c.fazer()).catch(e => { if (app.aoErroDaFaixa) app.aoErroDaFaixa(e); });
        });
      });
      const linhas = (info || []).filter(t => typeof t === 'string' && t);
      limpar(faixaEl).append(
        contagem,
        ...(linhas.length ? [el('div', { class: 'faixa-info', 'data-teste': 'faixa-info' }, linhas.map(t => el('p', {}, t)))] : []),
        el('div', { class: 'faixa-controles' }, botoes),
        botao('Área do adulto', () => { if (app.abrirAdulto) app.abrirAdulto('faixa'); }, { dataTeste: 'faixa-area' }),
        botao('Sair', () => faixa.fechar(), { dataTeste: 'faixa-sair' }));
      faixaEl.hidden = false;
    },
  };
  return faixa;
}
