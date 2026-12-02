// Tela dos modelos do aparelho (por cima do editor): lista os modelos de um tipo, "Usar" põe uma cópia no perfil
// aberto, "Apagar" pede um segundo toque. Resolve com a cópia (ids novos) ou null.
import { el, botao, figura, limpar } from '../nucleo/ui.js';
import { listarModelos, apagarModelo, copiaDoModelo, TIPOS_DE_MODELO } from '../nucleo/modelos.js';

const figuraDo = (tipo, valor) => (tipo === 'rotina' ? (valor.itens.find(i => i.figura) || {}).figura || null : valor.figura);

export function escolherModelo({ telas, loja, tipo }) {
  return new Promise(resolve => {
    const painel = el('section', { class: 'biblioteca', 'data-teste': 'modelos', role: 'dialog', 'aria-modal': 'true', 'aria-label': TIPOS_DE_MODELO[tipo].nome });
    const fechar = valor => { painel.remove(); resolve(valor); };
    let apagando = null;
    const desenhar = async () => {
      let lista;
      try { lista = await listarModelos(loja, tipo); } catch (e) {
        if (!painel.isConnected) return;
        limpar(painel).append(el('header', { class: 'biblioteca-topo' }, el('h2', {}, TIPOS_DE_MODELO[tipo].nome), botao('Fechar', () => fechar(null), { dataTeste: 'modelos-fechar' })),
          el('p', { class: 'erro', 'data-teste': 'modelos-erro' }, 'Não deu para ler os modelos agora. Feche e tente de novo.'));
        return;
      }
      if (!painel.isConnected) return;
      limpar(painel).append(
        el('header', { class: 'biblioteca-topo' }, el('h2', {}, TIPOS_DE_MODELO[tipo].nome), botao('Fechar', () => fechar(null), { dataTeste: 'modelos-fechar' })),
        lista.length ? el('ul', { class: 'lista-modelos', 'data-teste': 'modelos-lista' }, lista.map(m => el('li', { class: 'cartao-editor', 'data-teste': 'modelo-' + m.id },
          figura(figuraDo(tipo, m.valor), m.nome),
          el('span', { class: 'rotulo' }, m.nome),
          el('div', { class: 'linha-botoes' },
            botao('Usar', () => fechar(copiaDoModelo(tipo, m)), { classe: 'botao-p cheio', dataTeste: 'modelo-usar-' + m.id }),
            apagando === m.id
              ? botao('Apagar mesmo', async () => { try { await apagarModelo(loja, tipo, m.id); } catch (e) { /* desenhar de novo mostra o que ficou */ } apagando = null; desenhar(); }, { classe: 'botao-p perigo', dataTeste: 'modelo-apagar-mesmo-' + m.id })
              : botao('Apagar', () => { apagando = m.id; desenhar(); }, { dataTeste: 'modelo-apagar-' + m.id })))))
          : el('p', { 'data-teste': 'modelos-vazio' }, 'Nenhum modelo guardado ainda. No editor, toque em "Guardar como modelo" ao lado do que quer reaproveitar.'),
        el('p', { class: 'ajuda' }, 'O modelo vale para todos os perfis deste aparelho. Usar põe uma cópia: o modelo e os outros perfis não mudam. Fotos não vão para o modelo.'));
    };
    telas.camadaAdulto.append(painel);
    desenhar();
  });
}

// botão "Guardar como modelo": guarda e mostra "Guardado" no próprio botão
export function botaoGuardarModelo({ modelos, tipo, valor, dataTeste }) {
  if (!modelos) return null;
  const b = botao('Guardar como modelo', async () => {
    try { await modelos.guardar(tipo, valor()); b.textContent = 'Guardado como modelo'; }
    catch (e) { b.textContent = e && e.message === 'modelos-cheio' ? 'Já há 50 modelos deste tipo' : 'Não deu para guardar'; }
  }, { dataTeste });
  return b;
}
