// Lado da página do service worker: registra, mostra o progresso de "guardando a Ilha" na primeira abertura, avisa
// o adulto quando uma versão nova ficou guardada e faz a troca: pelo "Atualizar agora", na abertura a frio e quando
// o app volta do fundo depois de 30 min escondido estando no painel ou na tela neutra. Pede "guardar para sempre".
const TRINTA_MIN = 30 * 60 * 1000;

export function ligarServico({ telas, ativo }) {
  const estado = { registro: null, novaVersao: false, progresso: null, maxProgresso: 0, persistente: null,
    instalado: !!((globalThis.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true) };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { estado.persistente = v; }).catch(() => {});
  if (!('serviceWorker' in navigator)) return { estado, trocarAgora: () => false, procurarVersao: async () => {} };
  if (!ativo) {
    // no computador de quem constrói: nada de cache que esconde a mudança recém-feita
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
    return { estado, trocarAgora: () => false, procurarVersao: async () => {} };
  }
  let pediuTroca = false;
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (pediuTroca && !recarregando) { recarregando = true; location.reload(); }
  });
  navigator.serviceWorker.addEventListener('message', ev => {
    const m = ev.data || {};
    if (m.tipo === 'guardando' && !navigator.serviceWorker.controller) {
      estado.progresso = Math.floor(100 * m.feito / m.total);
      estado.maxProgresso = Math.max(estado.maxProgresso, estado.progresso);
      telas.avisar(`Guardando a Ilha neste aparelho: ${estado.progresso}%.`, 'guardando');
    }
    if (m.tipo === 'guardado' && !navigator.serviceWorker.controller) {
      estado.maxProgresso = 100;
      telas.avisar('A Ilha está guardada neste aparelho e funciona sem internet.', 'guardando');
      setTimeout(() => telas.tirarAviso('guardando'), 6000);
    }
  });

  function trocarAgora() {
    const w = estado.registro && estado.registro.waiting;
    if (!w) return false;
    pediuTroca = true;
    w.postMessage({ tipo: 'pular' });
    return true;
  }
  function vigiar(reg) {
    reg.addEventListener('updatefound', () => {
      const n = reg.installing;
      if (!n) return;
      n.addEventListener('statechange', () => {
        if (n.state === 'installed' && navigator.serviceWorker.controller) {
          estado.novaVersao = true;
          if (telas.aoVersaoNova) telas.aoVersaoNova();
        }
      });
    });
  }
  navigator.serviceWorker.register('sw.js').then(reg => {
    estado.registro = reg;
    vigiar(reg);
    if (reg.waiting && navigator.serviceWorker.controller) {
      // abertura a frio com versão nova já guardada: troca antes de a criança começar
      if (['neutra', 'painel', 'quem', null].includes(telas.app.rota)) trocarAgora(); else estado.novaVersao = true;
    }
  }).catch(() => { /* sem service worker: o app funciona com internet */ });

  let escondidoEm = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { escondidoEm = Date.now(); return; }
    const longe = escondidoEm !== null && Date.now() - escondidoEm >= TRINTA_MIN;
    escondidoEm = null;
    if (!longe || !estado.registro) return;
    if (['painel', 'neutra'].includes(telas.app.rota) && !trocarAgora()) estado.registro.update().catch(() => {});
  });

  return {
    estado, trocarAgora,
    procurarVersao: async () => { if (estado.registro) await estado.registro.update(); },
  };
}
