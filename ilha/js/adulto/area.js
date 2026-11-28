// Área do adulto: o que acontece depois do gesto "segurar Adulto 1,6 s".
// Na tela da criança, o PIN abre a faixa de controles. Na tela neutra (ou pelo botão "Área do adulto" da faixa),
// abre a área: perfis da profissional, ou o menu da família. Na primeira abertura, pergunta o modo do aparelho.
import { el, botao, limpar, figura } from '../nucleo/ui.js';
import { pedirPin, criarPinTela } from './pin-tela.js';
import { listarPerfis } from '../nucleo/perfis.js';
import { NOMES_DOS_PERSONAGENS } from '../nucleo/esquema.js';

const arteDoPersonagem = p => 'arte:' + (p === 'lume' ? 'lume-feliz' : p);

export function criarArea({ telas, loja, voltasPin, primeiraTela }) {
  const pinOpcoes = voltasPin ? { iter: voltasPin } : {};

  async function abrir(motivo) {
    if (motivo === 'faixa') { const f = telas.faixa.ativa(); if (f) await mostrarArea(f.papel); return; }
    if (!telas.app.modo) { await primeiraAbertura(); return; }
    const r = await pedirPin(telas, loja);
    if (!r) return;
    const naCrianca = telas.app.perfilId && !['neutra', 'quem'].includes(telas.app.rota);
    if (naCrianca) { telas.faixa.abrir(r.papel, telas.app.perfil.janelaAdultoMin); telas.desenharFaixa(); return; }
    await mostrarArea(r.papel);
  }

  function moldura(titulo, ...conteudo) {
    return el('div', { class: 'adulto', 'data-teste': 'area-adulto' },
      el('div', { class: 'adulto-topo' }, el('div', {}, el('strong', {}, titulo), el('span', {}, 'Área do adulto')),
        botao('Fechar', () => telas.fecharCamadaAdulto(), { dataTeste: 'area-fechar' })),
      el('div', { class: 'painel-adulto' }, ...conteudo));
  }

  async function mostrarArea(papel) {
    const perfis = (await listarPerfis(loja)).filter(p => p.publicado);
    const usar = id => { telas.fecharCamadaAdulto(); telas.trocarPerfil(id); };
    const lista = el('div', { class: 'lista-perfis', 'data-teste': 'area-perfis' },
      perfis.length ? perfis.map(p => el('button', { type: 'button', class: 'perfil-linha', 'data-teste': 'usar-' + p.id, onclick: () => usar(p.id) },
        figura(arteDoPersonagem(p.personagem), NOMES_DOS_PERSONAGENS[p.personagem]), el('span', {}, p.apelido)))
        : el('p', { class: 'vazio' }, 'Nenhum perfil publicado neste aparelho.'));
    telas.abrirCamadaAdulto(moldura(papel === 'profissional' ? 'Perfis' : 'Família',
      el('section', { class: 'bloco' }, el('h2', {}, 'Usar com a criança'), lista),
      el('section', { class: 'bloco' }, botao('Ir para a tela neutra', () => { telas.fecharCamadaAdulto(); telas.irPara('neutra'); }, { dataTeste: 'area-neutra' }))));
  }

  async function primeiraAbertura() {
    const escolher = modo => async () => {
      const papel = modo === 'profissional' ? 'profissional' : 'responsavel';
      const ok = await criarPinTela(telas, loja, papel, pinOpcoes);
      if (!ok) return;
      await loja.gravar('aparelho', 'modo', modo);
      telas.definirModo(modo);
      await primeiraTela();
    };
    telas.abrirCamadaAdulto(moldura('Primeira abertura',
      el('section', { class: 'bloco' },
        el('h2', {}, 'De quem é este aparelho?'),
        el('p', {}, 'A escolha fica gravada neste aparelho.'),
        el('div', { class: 'linha-botoes' },
          botao('Da profissional', escolher('profissional'), { classe: 'botao-p cheio', dataTeste: 'modo-profissional' }),
          botao('Da família', escolher('familia'), { classe: 'botao-p cheio', dataTeste: 'modo-familia' })))));
  }

  return { abrir, mostrarArea, primeiraAbertura };
}
