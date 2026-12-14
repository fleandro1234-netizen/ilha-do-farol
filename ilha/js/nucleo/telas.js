// Moldura fixa e camadas. Barra de cima (Início, título, Adulto), menu lateral (só no tablet deitado, com as ferramentas
// ligadas), área da ferramenta, faixa do adulto e barra de baixo com o Comunicar, que nunca cobre um cartão.
// Camadas: base (painel e ferramentas), Comunicar por cima, adulto.
// Abrir o Comunicar não desmonta a ferramenta de baixo, que fica inerte. O estado mora na loja, nunca na tela.
import { el, figura, botaoGrande, botao, limpar, definirLeitorDeMidia, soltarMidias, segurarParaValer } from './ui.js';
import { ferramenta, ligacaoPermitida } from '../ferramentas/indice.js';
import { lerEstado, mudarEstado, mudarEm, virarDiaSePreciso } from './estado.js';
import { lerPerfil, listarPerfis } from './perfis.js';
import { lerMidia } from './midia.js';
import { pode } from './acesso.js';
import { hojeLocal } from './dia.js';
import { agora, ligarRelogio } from './relogio.js';
import { falar, falarSequencia, pararFala, prepararVoz, aoLegendar, somSuave, somDeToque, falando, definirLeitorDeGravacao } from './voz.js';
import { fala } from './falas.js';
import { deveSoarToque } from './efeitos.js';
import { falaComVoz } from './voz-chave.js';
import { aplicarVozDaFamilia, lerVozDaFamilia } from './voz-familia.js';
import { gestoDeToque, motorDoPerfil, MOTOR_ZERADO } from './toque.js';
import { NOMES_DOS_PERSONAGENS } from './esquema.js';
import { CARTOES, PAINEL_RAPIDO_PADRAO } from './cartao.js';
import { criarFaixa } from './faixa.js';

// Comunicar de emergência: 6 cartões fixos no código, sem depender de perfil nem de banco.
export const CARTOES_EMERGENCIA = PAINEL_RAPIDO_PADRAO.map(id => CARTOES[id]);
const VOZ_PADRAO = { fonte: 'gravada', vozAparelho: '', velocidade: 1, volume: 0.9 };
const OCIOSO_MS = 10 * 60 * 1000;

export function iniciarTelas(raiz, opcoes) {
  const app = {
    loja: opcoes.loja,
    modo: opcoes.modo || null,
    avisos: [...(opcoes.avisos || [])],
    emergencia: !!opcoes.emergencia,
    abrirAdulto: opcoes.abrirAdulto || null,     // (motivo) -> abre o PIN e a área do adulto (tarefa 10)
    perfilId: null, registro: null, perfil: null,
    previa: null,                                // { papel, loja, perfil } na pré-visualização
    rota: null,
    montadas: new Map(),                         // id -> { secao, tela, ctx }
    estados: new Map(),
    comunicarAberto: false,
    dia: hojeLocal(new Date(agora())),
    ultimoToque: agora(),
    ouvintes: { rota: [] },
    confirmar: texto => Promise.resolve(globalThis.confirm ? globalThis.confirm(texto) : true),
  };

  /* ---------- Esqueleto ---------- */
  const titulo = el('h1', { class: 'titulo', 'data-teste': 'titulo' }, 'Ilha do Farol');
  const btInicio = el('button', { type: 'button', class: 'btn-inicio', 'data-teste': 'inicio', 'aria-label': 'Início',
    onclick: () => { if (app.perfilId) irPara('painel'); } }, figura('arte:farol', 'Início'), el('span', { class: 'rotulo' }, 'Início'));
  const btAdulto = el('button', { type: 'button', class: 'btn-adulto', 'data-teste': 'adulto', 'aria-label': 'Adulto: segure para abrir' },
    el('span', { class: 'rotulo' }, 'Adulto'));
  segurarParaValer(btAdulto, 1600, () => { if (app.abrirAdulto) app.abrirAdulto('gesto'); });
  const avisoAdulto = el('p', { class: 'aviso-adulto', 'data-teste': 'aviso-adulto', hidden: true });
  const base = el('div', { class: 'camada-base', 'data-teste': 'camada-base' });
  const camadaComunicar = el('div', { class: 'camada-comunicar', 'data-teste': 'camada-comunicar', role: 'dialog',
    'aria-modal': 'true', 'aria-label': 'Comunicar', hidden: true });
  const cartaoGrande = el('div', { class: 'cartao-grande', 'data-teste': 'cartao-grande', hidden: true, role: 'status',
    onclick: () => esconderCartaoGrande() });
  const legenda = el('p', { class: 'legenda', 'data-teste': 'legenda', 'aria-live': 'polite' });
  const faixaEl = el('div', { class: 'faixa-adulto', 'data-teste': 'faixa', hidden: true });
  const area = el('main', { class: 'area', 'data-teste': 'area' }, base, camadaComunicar, cartaoGrande, legenda);
  const btComunicar = el('button', { type: 'button', class: 'btn-comunicar', 'data-teste': 'comunicar', 'aria-expanded': 'false',
    onclick: () => (app.comunicarAberto ? fecharComunicar() : abrirComunicar()) },
  figura('arte:comunicar', 'Comunicar'), el('span', { class: 'rotulo' }, 'Comunicar'));
  const barraBaixo = el('footer', { class: 'barra-baixo', 'data-teste': 'barra-baixo' }, btComunicar);
  const faixaPrevia = el('div', { class: 'faixa-previa', 'data-teste': 'faixa-previa', hidden: true });
  // menu lateral: as mesmas ferramentas do painel, na mesma ordem; o CSS só o mostra no tablet deitado
  const menu = el('nav', { class: 'menu-lateral', 'data-teste': 'menu', 'aria-label': 'Ferramentas', hidden: true });
  const moldura = el('div', { class: 'moldura', 'data-teste': 'moldura' },
    el('header', { class: 'barra-topo' }, btInicio, titulo, btAdulto), menu, faixaPrevia, avisoAdulto, area, faixaEl, barraBaixo);
  const camadaAdulto = el('div', { class: 'camada-adulto', 'data-teste': 'camada-adulto', hidden: true });
  limpar(raiz).append(moldura, camadaAdulto);

  const faixa = criarFaixa({ el: faixaEl, app, aoMudar: () => desenharFaixa() });

  /* ---------- Legenda e cartão grande ---------- */
  let legendaRelogio = null;
  aoLegendar(f => {
    legenda.textContent = f && f.texto ? f.texto : '';
    clearTimeout(legendaRelogio);
    legendaRelogio = setTimeout(() => { legenda.textContent = ''; }, Math.max(3000, (f && f.texto ? f.texto.length : 0) * 90));
  });
  let grandeRelogio = null;
  function mostrarCartaoGrande(c) {
    const ms = app.perfil ? app.perfil.aparencia.cartaoGrandeMs : 3000;
    if (!(ms > 0)) return;
    limpar(cartaoGrande).append(figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto));
    cartaoGrande.hidden = false;
    clearTimeout(grandeRelogio);
    grandeRelogio = setTimeout(esconderCartaoGrande, ms);
  }
  function esconderCartaoGrande() { clearTimeout(grandeRelogio); cartaoGrande.hidden = true; limpar(cartaoGrande); }
  const vozDoPerfil = () => (app.perfil ? app.perfil.voz : VOZ_PADRAO);
  function falarCartao(c) {
    const f = falaComVoz(c.texto, c.voz);
    if (f) falar(f, vozDoPerfil());
    mostrarCartaoGrande(c);
  }

  /* ---------- Avisos ao adulto ---------- */
  // avisos ao adulto, por chave (a mesma chave troca o texto)
  const avisos = new Map(app.avisos.map(t => [t, t]));
  function desenharAvisos() {
    avisoAdulto.textContent = [...avisos.values()].join(' ');
    avisoAdulto.hidden = !avisos.size;
  }
  function avisar(texto, chave = texto) { avisos.set(chave, texto); desenharAvisos(); }
  function tirarAviso(chave) { avisos.delete(chave); desenharAvisos(); }
  desenharAvisos();

  /* ---------- Contexto de cada ferramenta ---------- */
  const lojaAtiva = () => (app.previa ? app.previa.loja : app.loja);
  function cfgCompleto(id) { return app.perfil.cfg[id] !== undefined ? app.perfil.cfg[id] : ferramenta(id).padrao(); }

  function criarCtx(id) {
    const f = ferramenta(id);
    const ctx = {
      id,
      perfilId: app.perfilId,
      // o motor sai por motorDoPerfil: um perfil publicado antes da 2.6.0 ainda o traz na Minha Voz (Etapa 6, E4)
      perfil: { apelido: app.perfil.apelido, personagem: app.perfil.personagem, aparencia: { ...app.perfil.aparencia, motor: motorDoPerfil(app.perfil) } },
      cfg: f.cfgParaCrianca(cfgCompleto(id)),
      get estado() { return app.estados.get(id); },
      papel: 'crianca',
      pode: acao => pode('crianca', acao, app.perfil),
      // a faixa do adulto está aberta agora e o papel dela pode fazer a ação (para o que o adulto escolhe na tela da criança)
      adultoPode: acao => { const f = faixa.ativa(); return !!f && pode(f.papel, acao, app.perfil); },
      mudar: (acao, args = {}) => mudar(id, acao, args, app.perfilId),
      mudarEm: (para, acao, args = {}) => mudarDeOutra(id, para, acao, args, app.perfilId),
      consultar: (nome, args = {}) => f.consultas[nome](app.estados.get(id), cfgCompleto(id), { agora: agora(), ...args }),
      falar: fala => falar(fala, vozDoPerfil()),
      falarSequencia: falas => falarSequencia(falas, vozDoPerfil()),
      pararFala: () => pararFala(),
      fonteDaVoz: () => vozDoPerfil().fonte,
      cartaoGrande: c => mostrarCartaoGrande(c),
      // redesenha a faixa do adulto (o que ela mostra pode mudar com o toque da criança)
      atualizarFaixa: () => desenharFaixa(),
      abrir: rota => irPara(rota),
      agora,
      ui: { el, figura, botaoGrande, botao, limpar, segurarParaValer },
      emPrevia: !!app.previa,
    };
    return ctx;
  }
  // Controles da faixa: recebem o cfg completo (podem precisar da duração de um item) mas a faixa só mostra rótulos.
  function ctxDaFaixa(id, papel) {
    const f = ferramenta(id);
    return {
      ...criarCtx(id), papel, cfgAdulto: cfgCompleto(id), faixaId: faixa.ativa() ? faixa.ativa().id : null,
      // só nas ligações do desenho (Tesouro e Rotina perguntam ao Meu Tempo se já tem um tempo correndo)
      consultarEm: (outra, nome, args = {}) => {
        if (!ligacaoPermitida(id, outra)) throw new Error('ligacao-proibida');
        const g = ferramenta(outra);
        if (!app.estados.has(outra)) return null;
        return g.consultas[nome](app.estados.get(outra), cfgCompleto(outra), { agora: agora(), ...args });
      },
      confirmar: texto => app.confirmar(texto),
      pode: acao => pode(papel, acao, app.perfil),
      mudar: (acao, args = {}) => mudar(id, acao, { faixaId: faixa.ativa() ? faixa.ativa().id : null, ...args }, app.perfilId),
      consultar: (nome, args = {}) => f.consultas[nome](app.estados.get(id), cfgCompleto(id), { agora: agora(), ...args }),
    };
  }

  async function mudar(id, acao, args, perfilDaTela = app.perfilId) {
    if (perfilDaTela !== app.perfilId) throw new Error('perfil-trocado');
    const f = ferramenta(id);
    const comHora = { agora: agora(), ...args };
    let novo;
    if (f.guardaEstado) {
      novo = await mudarEstado(lojaAtiva(), app.perfilId, id, acao, comHora, { cfg: cfgCompleto(id) });
    } else {
      // ferramenta sem estado: só a memória da tela muda; nada vai para o disco (trava 6)
      novo = f.acoes[acao](structuredClone(app.estados.get(id)), cfgCompleto(id), comHora);
    }
    app.estados.set(id, novo);
    atualizarFerramenta(id);
    return novo;
  }
  async function mudarDeOutra(de, para, acao, args, perfilDaTela = app.perfilId) {
    if (perfilDaTela !== app.perfilId) throw new Error('perfil-trocado');
    const novo = await mudarEm(lojaAtiva(), app.perfilId, de, para, acao, { agora: agora(), ...args }, { cfg: cfgCompleto(para) });
    app.estados.set(para, novo);
    atualizarFerramenta(para);
    return novo;
  }
  function atualizarFerramenta(id) {
    const m = app.montadas.get(id);
    if (m && m.tela.atualizar) { try { m.tela.atualizar(); } catch (e) { /* tela com defeito não derruba a moldura */ } }
    desenharFaixa();
  }

  /* ---------- Montar e desmontar ---------- */
  function desmontar(id) {
    const m = app.montadas.get(id);
    if (!m) return;
    try { if (m.tela.desmontar) m.tela.desmontar(); } catch (e) { /* ok */ }
    m.secao.remove();
    app.montadas.delete(id);
    if (!ferramenta(id).guardaEstado) app.estados.delete(id);
  }
  function desmontarTudo() {
    for (const id of [...app.montadas.keys()]) desmontar(id);
    for (const s of base.querySelectorAll('section')) s.remove();
    app.estados.clear();
    soltarMidias();
  }
  function montar(id) {
    if (app.montadas.has(id)) return app.montadas.get(id);
    const f = ferramenta(id);
    if (!app.estados.has(id)) app.estados.set(id, f.estadoInicial(cfgCompleto(id)));
    const ctx = criarCtx(id);
    let tela;
    try { tela = f.tela(ctx) || {}; } catch (e) { tela = { raiz: el('p', { class: 'vazio' }, 'Esta ferramenta não abriu.') }; }
    const secao = el('section', { class: 'tela-ferramenta', 'data-tela': id, 'data-perfil': app.perfilId, 'aria-label': f.nome },
      tela.raiz || null);
    base.append(secao);
    const m = { secao, tela, ctx };
    app.montadas.set(id, m);
    return m;
  }

  /* ---------- Painel ---------- */
  // O painel e o menu falam o nome da ferramenta antes de abrir (volume 0: só a legenda). Ferramenta fora do catálogo
  // (a falsa dos testes) abre sem fala.
  function falarFerramenta(id) {
    let f = null;
    try { f = fala('ferramenta.' + id); } catch (e) { return; }
    falar(f, vozDoPerfil());
  }
  let painel = null;
  function desenharPainel() {
    if (painel) painel.remove();
    const ligadas = app.perfil.ferramentas.ligadas;
    painel = el('section', { class: 'painel-inicial', 'data-tela': 'painel', 'data-perfil': app.perfilId, 'aria-label': 'Painel' },
      el('h2', { class: 'pergunta' }, 'O que você precisa agora?'),
      el('div', { class: 'grade-painel', 'data-teste': 'painel' },
        ligadas.map(id => {
          const f = ferramenta(id);
          return botaoGrande({ rotulo: f.nome, figura: f.arte, dataTeste: 'abrir-' + id, classe: 'botao-painel cor-' + id,
            aoTocar: () => { falarFerramenta(id); irPara(id); } });
        })),
      ligadas.length ? null : el('p', { class: 'vazio' }, 'Nenhuma ferramenta ligada neste perfil.'));
    base.prepend(painel);
  }

  /* ---------- Menu lateral ---------- */
  function desenharMenu() {
    const ligadas = app.perfil ? app.perfil.ferramentas.ligadas : [];
    limpar(menu).append(
      el('div', { class: 'menu-logo' }, figura('arte:logo', 'Ilha do Farol')),
      el('div', { class: 'menu-lista' }, ligadas.map(id => {
        const f = ferramenta(id);
        return el('button', { type: 'button', class: ['pilula', 'cor-' + id], 'data-teste': 'menu-' + id, 'aria-label': f.nome,
          onclick: () => { falarFerramenta(id); irPara(id); } }, figura(f.arte, ''), el('span', { class: 'rotulo' }, f.nome));
      })));
  }
  // com uma ferramenta só, o menu não ajuda: fica escondido, como na tela neutra e no "Quem vai usar?"
  function marcarMenu() {
    const mostrar = !!app.perfil && app.rota !== 'neutra' && app.rota !== 'quem' && app.perfil.ferramentas.ligadas.length > 1;
    menu.hidden = !mostrar;
    moldura.classList.toggle('com-menu', mostrar);
    for (const b of menu.querySelectorAll('.pilula')) {
      const ativa = b.dataset.teste === 'menu-' + app.rota;
      b.classList.toggle('ativa', ativa);
      if (ativa) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
  }

  /* ---------- Rotas ---------- */
  function mostrarSo(secao) {
    for (const s of base.querySelectorAll(':scope > section')) s.hidden = s !== secao;
    if (secao && !menosMovimento()) { secao.classList.remove('entrando'); void secao.offsetWidth; secao.classList.add('entrando'); }
  }
  function menosMovimento() {
    const p = app.perfil && app.perfil.aparencia.menosMovimento;
    if (p === 'sim') return true;
    if (p === 'nao') return false;
    return !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function irPara(rota) {
    if (app.comunicarAberto) fecharComunicar({ foco: false });
    esconderCartaoGrande();
    const anterior = app.rota;
    if (rota === 'neutra' || rota === 'quem') {
      desmontarTudo();
      faixa.fechar();
      app.perfilId = null; app.registro = null; app.perfil = null; app.previa = null;
      faixaPrevia.hidden = true; limpar(faixaPrevia); // sem prévia, sem a faixa "Pré-visualização"
      painel = null;
      definirLeitorDeMidia(null);
      definirLeitorDeGravacao(null);
      aplicarAparencia();
      app.rota = rota;
      limpar(menu);
      if (rota === 'neutra') desenharNeutra(); else desenharQuem();
    } else {
      if (!app.perfil) return irPara('neutra');
      const ligada = rota === 'painel' || app.perfil.ferramentas.ligadas.includes(rota);
      if (!ligada) rota = 'painel';
      // ferramenta 'desmontar' sai do DOM ao trocar de tela
      for (const [id] of app.montadas) if (id !== rota && ferramenta(id).aoSair === 'desmontar') desmontar(id);
      for (const s of base.querySelectorAll('section.tela-neutra, section.tela-quem')) s.remove();
      if (anterior && anterior !== rota && app.montadas.has(anterior) && ferramenta(anterior).aoSairDaTela) {
        try { ferramenta(anterior).aoSairDaTela(ctxDaTela(anterior)); } catch (e) { /* ok */ }
      }
      app.rota = rota;
      if (rota === 'painel') {
        if (!painel) desenharPainel();
        mostrarSo(painel);
        titulo.textContent = app.perfil.apelido || 'Ilha do Farol';
      } else {
        const m = montar(rota);
        mostrarSo(m.secao);
        titulo.textContent = ferramenta(rota).nome;
        if (m.tela.atualizar) { try { m.tela.atualizar(); } catch (e) { /* ok */ } }
      }
    }
    btInicio.hidden = !app.perfilId;
    marcarMenu();
    desenharComunicar();
    desenharFaixa();
    for (const fn of app.ouvintes.rota) fn(app.rota);
  }
  const ctxDaTela = id => (app.montadas.get(id) ? app.montadas.get(id).ctx : criarCtx(id));

  function desenharNeutra() {
    titulo.textContent = 'Ilha do Farol';
    const s = el('section', { class: 'tela-neutra', 'data-tela': 'neutra', 'data-teste': 'tela-neutra' },
      figura('arte:logo', 'Ilha do Farol'),
      figura('arte:farol', 'Farol'),
      el('p', { class: 'ajuda-neutra' }, app.modo ? 'Adulto: segure o botão Adulto para escolher a criança.'
        : 'Primeira vez neste aparelho. Adulto: segure o botão Adulto para começar.'));
    base.append(s);
    mostrarSo(s);
  }
  async function desenharQuem() {
    titulo.textContent = 'Quem vai usar?';
    const lista = (await listarPerfis(app.loja)).filter(p => p.publicado);
    const s = el('section', { class: 'tela-quem', 'data-tela': 'quem', 'data-teste': 'tela-quem' },
      el('h2', { class: 'pergunta' }, 'Quem vai usar?'),
      el('div', { class: 'grade-painel' }, lista.map(p => botaoGrande({
        rotulo: p.apelido, figura: 'arte:' + personagemArte(p.personagem), dataTeste: 'quem-' + p.id, classe: 'botao-painel',
        ariaLabel: p.apelido + ', ' + NOMES_DOS_PERSONAGENS[p.personagem],
        aoTocar: () => trocarPerfil(p.id),
      }))));
    if (app.rota !== 'quem') return;
    base.append(s);
    mostrarSo(s);
  }

  /* ---------- Perfil ---------- */
  async function trocarPerfil(id, { previa = null } = {}) {
    desmontarTudo();
    faixa.fechar();
    painel = null;
    const registro = await lerPerfil(app.loja, id);
    let perfil = previa ? previa.perfil : registro && registro.publicado;
    // Etapa 6, G1: a voz que a família gravou e o volume e a velocidade dela (camada fora do perfil); a prévia da
    // profissional mostra o perfil como ela publicou
    if (perfil && !previa) {
      try { perfil = aplicarVozDaFamilia(perfil, await lerVozDaFamilia(app.loja, id)); } catch (e) { /* sem camada, o perfil publicado */ }
    }
    if (!registro || !perfil) { app.perfilId = null; app.perfil = null; mostrarEmergencia('Este perfil ainda não foi publicado.'); return false; }
    app.perfilId = id; app.registro = registro; app.perfil = perfil;
    app.previa = previa ? { ...previa } : null;
    faixaPrevia.hidden = !app.previa;
    if (app.previa) {
      limpar(faixaPrevia).append(el('span', {}, app.previa.papel === 'responsavel' ? 'Pré-visualização: como o responsável vê' : 'Pré-visualização: como a criança vê'),
        botao('Sair da prévia', () => { if (app.previa && app.previa.aoSair) app.previa.aoSair(); }, { dataTeste: 'sair-previa' }));
    }
    definirLeitorDeMidia(mid => lerMidia(app.loja, mid, id));
    definirLeitorDeGravacao(mid => lerMidia(app.loja, mid, id));
    aplicarAparencia();
    desenharMenu();
    try {
      if (!app.previa) await virarDiaSePreciso(app.loja, id, hojeLocal(new Date(agora())));
      for (const fid of perfil.ferramentas.ligadas) {
        const f = ferramenta(fid);
        if (f.guardaEstado) app.estados.set(fid, await lerEstado(lojaAtiva(), id, fid, { cfg: cfgCompleto(fid) }));
      }
    } catch (e) { mostrarEmergencia('O perfil não abriu.'); return false; }
    app.dia = hojeLocal(new Date(agora()));
    const inicio = perfil.ferramentas.abrirEm || 'painel';
    app.rota = null;
    irPara(inicio);
    return true;
  }

  function aplicarAparencia() {
    const a = app.perfil ? app.perfil.aparencia : null;
    moldura.className = 'moldura';
    if (a) {
      moldura.classList.add('texto-' + a.texto, 'botoes-' + a.botoes, 'espaco-' + a.espaco, 'contraste-' + a.contraste, 'fundo-' + a.fundo);
      if (a.menosMovimento === 'sim') moldura.classList.add('menos-movimento');
      if (app.perfil.comunicar.lado === 'esquerda') moldura.classList.add('comunicar-esquerda');
    }
    marcarMenu();
  }
  const personagemArte = p => (p === 'lume' ? 'lume-feliz' : p);

  /* ---------- Comunicar ---------- */
  let gestoComunicar = null;
  function cartoesDoComunicar() {
    if (app.emergencia || !app.perfil) return CARTOES_EMERGENCIA;
    const c = app.perfil.comunicar;
    if (c.abre !== 'rapido') {
      const f = ferramenta(c.abre);
      const lista = f && f.cartoesDoComunicar ? f.cartoesDoComunicar(cfgCompleto(c.abre)) : null;
      if (lista && lista.length) return lista;
    }
    return c.cartoesRapidos.length ? c.cartoesRapidos : CARTOES_EMERGENCIA;
  }
  function desenharComunicar() {
    const ligado = app.emergencia || !app.perfil || app.perfil.comunicar.ligado;
    btComunicar.hidden = !ligado;
  }
  function abrirComunicar() {
    prepararVoz();
    const cartoes = cartoesDoComunicar();
    // Etapa 6, E4: no Comunicar vale só "ignorar toque repetido" (ele sempre funciona: nada de segurar nem de esperar
    // soltar); no modo de emergência, sem perfil, nenhuma opção
    if (gestoComunicar) gestoComunicar.cancelar();
    gestoComunicar = gestoDeToque(app.emergencia || !app.perfil ? null : { ...MOTOR_ZERADO, ignorarRepetidoMs: motorDoPerfil(app.perfil).ignorarRepetidoMs }, { agora });
    limpar(camadaComunicar).append(
      el('h2', { class: 'pergunta' }, app.emergencia ? 'Comunicar' : 'O que você quer dizer?'),
      el('div', { class: 'grade-cartoes', 'data-teste': 'comunicar-cartoes' }, cartoes.map(c => el('button', {
        type: 'button', class: 'cartao-comunicar', 'data-teste': 'comunicar-cartao-' + c.id, 'data-tipo': c.tipo,
        ...gestoComunicar.props(() => falarCartao(c), c),
      }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)))));
    camadaComunicar.hidden = false;
    base.inert = true;
    faixaEl.inert = true;
    menu.inert = true;
    app.comunicarAberto = true;
    btComunicar.setAttribute('aria-expanded', 'true');
    btComunicar.querySelector('.rotulo').textContent = 'Fechar';
    const primeiro = camadaComunicar.querySelector('button');
    if (primeiro) primeiro.focus();
  }
  function fecharComunicar({ foco = true } = {}) {
    camadaComunicar.hidden = true;
    limpar(camadaComunicar);
    base.inert = false;
    faixaEl.inert = false;
    menu.inert = false;
    app.comunicarAberto = false;
    btComunicar.setAttribute('aria-expanded', 'false');
    btComunicar.querySelector('.rotulo').textContent = 'Comunicar';
    esconderCartaoGrande();
    if (foco) btComunicar.focus();
  }
  function mostrarEmergencia(motivo) {
    app.emergencia = true;
    if (motivo) avisar(motivo);
    desenharComunicar();
    if (!app.comunicarAberto) abrirComunicar();
  }

  /* ---------- Faixa do adulto ---------- */
  function desenharFaixa() {
    const ativa = faixa.ativa();
    if (!ativa || !app.perfil || app.rota === 'neutra' || app.rota === 'quem') { faixaEl.hidden = true; limpar(faixaEl); return; }
    const aberta = app.rota !== 'painel' && app.montadas.has(app.rota) ? ferramenta(app.rota) : null;
    const ctxF = aberta ? ctxDaFaixa(app.rota, ativa.papel) : null;
    faixa.desenhar({
      controles: aberta ? (aberta.controlesAdulto(ctxF) || []) : [],
      // linhas só de leitura para o adulto (Como Estou: o que a criança escolheu e o que o adulto observou)
      info: aberta && aberta.infoAdulto ? (aberta.infoAdulto(ctxF) || []) : [],
      perfil: app.perfil,
    });
  }

  /* ---------- Relógio central, toque e ócio ---------- */
  document.addEventListener('pointerdown', () => { app.ultimoToque = agora(); prepararVoz(); }, { capture: true });
  // Som de toque (Etapa 6, S1): na bolha, depois do botão, então uma fala que o toque começou já está em andamento e
  // o som não sai por cima dela. Só em controle (botão, link, campo) e nunca no que é do adulto. O caminho do evento é
  // o do momento do toque: o botão pode já ter saído da tela quando o clique chega aqui.
  const DO_ADULTO = '.camada-adulto, .faixa-adulto, .faixa-previa, .btn-adulto, .aviso-adulto';
  const CONTROLE = 'button, a[href], input, select, textarea, [role="button"]';
  let ultimoEfeito = -Infinity;
  moldura.addEventListener('click', ev => {
    const p = app.perfil;
    if (!p || !p.aparencia || !p.aparencia.somToque) return;
    const caminho = (ev.composedPath ? ev.composedPath() : [ev.target]).filter(n => n instanceof Element);
    if (!caminho.some(n => n.matches(CONTROLE))) return;
    const volume = vozDoPerfil().volume;
    const agoraMs = performance.now();
    if (!deveSoarToque({ ligado: true, volume, falando: falando(), doAdulto: caminho.some(n => n.matches(DO_ADULTO)), msDesdeUltimo: agoraMs - ultimoEfeito })) return;
    if (somDeToque({ volume })) ultimoEfeito = agoraMs;
  });
  document.addEventListener('keydown', () => { app.ultimoToque = agora(); }, { capture: true });
  const tique = ({ agora: a, anterior }) => {
    // virada do dia com o app aberto
    const hoje = hojeLocal(new Date(a));
    if (hoje !== app.dia && app.perfilId && !app.previa) {
      app.dia = hoje;
      const id = app.perfilId;
      virarDiaSePreciso(app.loja, id, hoje).then(async virou => {
        if (!virou || app.perfilId !== id) return;
        for (const fid of app.perfil.ferramentas.ligadas) {
          if (ferramenta(fid).guardaEstado) app.estados.set(fid, await lerEstado(app.loja, id, fid, { cfg: cfgCompleto(fid) }));
        }
        for (const fid of app.montadas.keys()) atualizarFerramenta(fid);
      }).catch(() => {});
    } else if (hoje !== app.dia) app.dia = hoje;
    // área do adulto, editor ou prévia esquecidos: fecham depois de 10 min parado (para entrar de novo, o PIN)
    if ((!camadaAdulto.hidden || app.previa) && a - app.ultimoToque >= OCIOSO_MS) {
      app.ultimoToque = a;
      faixa.fechar();
      if (!camadaAdulto.hidden) fecharCamadaAdulto();
      if (app.previa || app.modo !== 'familia') irPara('neutra');
      if (app.modo === 'familia' && !app.perfilId && controle.voltarAoInicio) controle.voltarAoInicio();
    }
    // tela neutra depois de 10 min parado, no aparelho da profissional
    if (app.modo === 'profissional' && app.perfilId && !app.previa && camadaAdulto.hidden && a - app.ultimoToque >= OCIOSO_MS) {
      irPara('neutra');
    }
    faixa.tique(a);
    // aviso e fim do Meu Tempo em qualquer tela, com a ferramenta aberta ou não
    if (app.perfil && !app.previa) {
      for (const fid of app.perfil.ferramentas.ligadas) {
        const f = ferramenta(fid);
        if (!f.aoTiqueSempre || !app.estados.has(fid)) continue;
        try {
          f.aoTiqueSempre({ estado: app.estados.get(fid), cfg: cfgCompleto(fid), agora: a, anterior,
            falar: fala => falar(fala, vozDoPerfil()), falarMudo: fala => falar(fala, { ...vozDoPerfil(), volume: 0 }), somSuave: () => somSuave({ volume: vozDoPerfil().volume }) });
        } catch (e) { /* uma ferramenta com defeito não para o relógio */ }
      }
    }
    for (const m of app.montadas.values()) if (m.tela.aoTique) { try { m.tela.aoTique({ agora: a, anterior }); } catch (e) { /* ok */ } }
  };
  ligarRelogio(tique);

  /* ---------- Camada do adulto ---------- */
  function abrirCamadaAdulto(no) {
    if (app.comunicarAberto) fecharComunicar({ foco: false });
    limpar(camadaAdulto).append(no);
    camadaAdulto.hidden = false;
    moldura.inert = true;
  }
  function fecharCamadaAdulto() {
    camadaAdulto.hidden = true;
    limpar(camadaAdulto);
    moldura.inert = false;
  }

  const controle = {
    app, irPara, trocarPerfil, abrirComunicar, fecharComunicar, mostrarEmergencia, avisar, tirarAviso,
    abrirCamadaAdulto, fecharCamadaAdulto, faixa, desenharFaixa, atualizarFerramenta, desmontarTudo,
    mudar, montar, moldura, btComunicar, btAdulto, camadaAdulto, aoMudarRota: fn => app.ouvintes.rota.push(fn),
    definirModo(m) { app.modo = m; },
  };
  return controle;
}
