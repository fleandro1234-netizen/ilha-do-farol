// Etapa 6, E4: as opções motoras do perfil (segurar para valer, ignorar toque repetido, valer ao soltar) valendo nas
// telas da criança por uma função só. Um gesto por tela: o "ignorar repetido" vale entre todos os cartões dela, que é o
// que evita o tremor tocar dois cartões. Com tudo zerado, o botão fica só com o clique, igual ao de antes.
import { criarToque } from './prancha.js';
import { sanear } from './sanear.js';

export const ESQ_MOTOR = {
  t: 'obj', campos: {
    segurarMs: { t: 'int', min: 0, max: 2000, p: 0 },
    ignorarRepetidoMs: { t: 'int', min: 0, max: 2000, p: 0 },
    valerAoSoltar: { t: 'bool', p: false },
  },
};
export const MOTOR_ZERADO = Object.freeze({ segurarMs: 0, ignorarRepetidoMs: 0, valerAoSoltar: false });
export const motorLigado = m => !!m && (m.segurarMs > 0 || m.ignorarRepetidoMs > 0 || m.valerAoSoltar === true);

// O motor fica na Aparência do perfil. Um perfil publicado antes da 2.6.0 ainda traz o da Minha Voz (cfg.voz.motor):
// vale esse até a próxima publicação, que já leva o valor para a Aparência (sanearPerfil).
export function motorDoPerfil(perfil) {
  const a = perfil && perfil.aparencia && perfil.aparencia.motor;
  const v = perfil && perfil.cfg && perfil.cfg.voz && perfil.cfg.voz.motor;
  const fonte = a && typeof a === 'object' ? a : (v && typeof v === 'object' ? v : null);
  return fonte ? sanear(ESQ_MOTOR, fonte) : { ...MOTOR_ZERADO };
}

// props(aoValer, item) devolve os eventos do botão. imediato(item) verdadeiro: o item vale ao baixar o dedo, sem
// segurar nem esperar soltar, mas o toque repetido continua ignorado. ponteiroSempre: a Minha Voz vale no baixar o dedo
// mesmo com tudo zerado (é assim desde a tarefa 23). O teclado (Enter, Espaço) chega como clique sem ponteiro e vale.
export function gestoDeToque(motor, { agora = () => performance.now(), agendar = setTimeout, cancelar: desagendar = clearTimeout,
  imediato = () => false, ponteiroSempre = false } = {}) {
  const m = { ...MOTOR_ZERADO, ...(motor || {}) };
  if (!motorLigado(m) && !ponteiroSempre) return { ligado: false, props: aoValer => ({ onclick: e => aoValer(e) }), cancelar() {} };

  const memoria = { ultimo: -Infinity };
  const comum = criarToque(m, memoria);
  const rapido = criarToque({ ignorarRepetidoMs: m.ignorarRepetidoMs }, memoria);
  let relogio = null;
  let ultimoPonteiro = -Infinity;
  const parar = () => { if (relogio !== null) desagendar(relogio); relogio = null; };
  return {
    ligado: true,
    cancelar() { parar(); comum.cancelar(); rapido.cancelar(); },
    props(aoValer, item) {
      const t = imediato(item) ? rapido : comum;
      const segura = t === comum && m.segurarMs > 0 && !m.valerAoSoltar;
      // dedo parado em cima (segurar ou valer ao soltar): o toque longo do Chrome no Android abriria o menu da
      // imagem e rolaria a tela, e o navegador cancelaria o toque (pointercancel); o CSS de [data-gesto=segurar] e o
      // contextmenu impedido seguram o dedo no cartão, como a Minha Voz já fazia
      const pedeSegurar = t === comum && (m.segurarMs > 0 || m.valerAoSoltar);
      const extra = pedeSegurar ? { 'data-gesto': 'segurar', oncontextmenu: e => e.preventDefault() } : {};
      return {
        ...extra,
        onpointerdown: e => {
          ultimoPonteiro = agora();
          parar();
          if (t.baixar(agora())) aoValer(e);
          if (segura) relogio = agendar(() => { relogio = null; if (t.tique(agora())) aoValer(e); }, m.segurarMs);
        },
        onpointerup: e => { ultimoPonteiro = agora(); parar(); if (t.soltar(agora())) aoValer(e); },
        onpointercancel: () => { ultimoPonteiro = agora(); parar(); t.cancelar(); },
        onpointerleave: () => { parar(); t.cancelar(); },
        // o clique que segue um toque de dedo não conta de novo (conta do soltar: segurar 2 s não abre a porta)
        // teclado, leitor de tela ou acionador: não há como segurar, mas o toque repetido vale igual
        onclick: e => {
          if (!e || e.detail !== 0 || agora() - ultimoPonteiro <= 1500) return;
          if (agora() - memoria.ultimo < m.ignorarRepetidoMs) return;
          memoria.ultimo = agora();
          aoValer(e);
        },
      };
    },
  };
}
