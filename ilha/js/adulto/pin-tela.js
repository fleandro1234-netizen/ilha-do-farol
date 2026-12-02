// Tela do PIN: teclado grande, pontos, espera em minutos e segundos quando a trava está ativa.
import { el, botao, limpar } from '../nucleo/ui.js';
import { conferirPin, criarPin } from '../nucleo/pin.js';
import { agora } from '../nucleo/relogio.js';
import { esqueciPin } from './arquivo-tela.js';

export function formatarEspera(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}

function teclado({ titulo, explicacao, aoEntrar, aoCancelar, aoEsqueci, rotuloEntrar = 'Entrar' }) {
  let digitos = '';
  const pontos = el('div', { class: 'pontos', 'data-teste': 'pin-pontos', 'aria-live': 'polite', 'aria-label': 'Números digitados: 0' });
  const erro = el('p', { class: 'erro', 'data-teste': 'pin-erro', role: 'alert' });
  const desenharPontos = () => {
    limpar(pontos).append(...Array.from({ length: Math.max(4, digitos.length) }, (_, i) => el('i', { class: i < digitos.length ? 'cheio' : '' })));
    pontos.setAttribute('aria-label', 'Números digitados: ' + digitos.length);
  };
  const tecla = n => el('button', { type: 'button', 'data-teste': 'pin-tecla-' + n, onclick: () => { if (digitos.length < 6) { digitos += n; desenharPontos(); } } }, n);
  const raiz = el('div', { class: 'pin', 'data-teste': 'tela-pin' },
    el('div', { class: 'pin-caixa' },
      el('h1', {}, titulo),
      explicacao ? el('p', {}, explicacao) : null,
      pontos, erro,
      el('div', { class: 'teclas' }, ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(tecla),
        el('button', { type: 'button', 'data-teste': 'pin-apagar', 'aria-label': 'Apagar', onclick: () => { digitos = digitos.slice(0, -1); desenharPontos(); } }, 'Apagar'),
        tecla('0'),
        el('button', { type: 'button', 'data-teste': 'pin-entrar', class: 'entrar', onclick: () => { const d = digitos; digitos = ''; desenharPontos(); aoEntrar(d); } }, rotuloEntrar)),
      el('div', { class: 'linha-botoes centro' },
        aoEsqueci ? botao('Esqueci o PIN', aoEsqueci, { dataTeste: 'pin-esqueci' }) : null,
        botao('Cancelar', aoCancelar, { dataTeste: 'pin-cancelar' }))));
  desenharPontos();
  return { raiz, erro, limparDigitos: () => { digitos = ''; desenharPontos(); } };
}

// Pede o PIN e resolve com { papel } ou null (cancelado).
// iter: voltas do PIN novo, se o adulto usar "Esqueci o PIN" (o modo de teste passa menos).
export function pedirPin(telas, loja, { titulo = 'Área do adulto', subtle, iter } = {}) {
  return new Promise(resolver => {
    let relogioEspera = null;
    let conferindo = false;
    const fim = v => { clearInterval(relogioEspera); telas.fecharCamadaAdulto(); resolver(v); };
    const mostrarEspera = ms => {
      clearInterval(relogioEspera);
      const ate = agora() + ms;
      const escrever = () => {
        const falta = ate - agora();
        if (falta <= 0) { clearInterval(relogioEspera); t.erro.textContent = 'Pode tentar de novo.'; return; }
        t.erro.textContent = `Muitas tentativas. Espere ${formatarEspera(falta)} para tentar de novo.`;
      };
      escrever();
      relogioEspera = setInterval(escrever, 1000);
    };
    const t = teclado({
      titulo, explicacao: 'Digite o PIN de 4 a 6 números.',
      aoCancelar: () => fim(null),
      // o arquivo do perfil com a senha troca o PIN de quem usa este aparelho: responsável na família, profissional no outro
      aoEsqueci: async () => {
        clearInterval(relogioEspera);
        const papel = telas.app.modo === 'familia' ? 'responsavel' : 'profissional';
        const ok = await esqueciPin({ telas, loja, papel, criarPinNovo: trocar => criarPinTela(telas, loja, papel, {
          titulo: 'Criar o PIN novo', gravar: pin => trocar(pin, iter ? { iter } : {}) }) });
        if (ok) { fim({ papel }); return; }
        t.limparDigitos();
        t.erro.textContent = '';
        telas.abrirCamadaAdulto(t.raiz);
      },
      aoEntrar: async d => {
        if (conferindo) return; // um Entrar por vez
        conferindo = true;
        try {
          const r = await conferirPin(loja, d, { agora: agora(), ...(subtle ? { subtle } : {}) });
          if (r.papel) { fim({ papel: r.papel }); return; }
          if (r.erro === 'sem-pin') { t.erro.textContent = 'Nenhum PIN criado neste aparelho.'; return; }
          if (r.esperaMs > 0) mostrarEspera(r.esperaMs);
          else t.erro.textContent = 'PIN errado. Tente de novo.';
        } catch (e) {
          t.erro.textContent = 'Não deu para conferir o PIN. Tente de novo.';
        } finally { conferindo = false; }
      },
    });
    telas.abrirCamadaAdulto(t.raiz);
  });
}

// Cria o PIN de um papel: digitar e confirmar. Resolve com true ou false (cancelado).
// gravar: troca o jeito de gravar (o "Esqueci o PIN" grava pela prova do arquivo).
export function criarPinTela(telas, loja, papel, { iter, titulo, gravar } = {}) {
  return new Promise(resolver => {
    let primeiro = null;
    const nome = papel === 'profissional' ? 'da profissional' : 'do responsável';
    const t = teclado({
      titulo: titulo || `Criar o PIN ${nome}`,
      explicacao: 'De 4 a 6 números. Guarde num lugar seguro: ele abre a área do adulto.',
      rotuloEntrar: 'Seguir',
      aoCancelar: () => { telas.fecharCamadaAdulto(); resolver(false); },
      aoEntrar: async d => {
        if (!/^\d{4,6}$/.test(d)) { t.erro.textContent = 'O PIN tem de 4 a 6 números.'; return; }
        if (primeiro === null) { primeiro = d; t.erro.textContent = 'Digite o mesmo PIN de novo para confirmar.'; return; }
        if (d !== primeiro) { primeiro = null; t.erro.textContent = 'Os dois não bateram. Comece de novo.'; return; }
        try {
          await (gravar ? gravar(d) : criarPin(loja, papel, d, iter ? { iter } : {}));
          telas.fecharCamadaAdulto();
          resolver(true);
        } catch (e) {
          primeiro = null;
          t.erro.textContent = e.message === 'pin-repetido' ? 'Este PIN já é do outro adulto. Escolha outro.'
            : e.message === 'sem-cripto' ? 'Este navegador não tem a proteção que o PIN precisa. Atualize o aparelho.'
              : 'Não deu para criar o PIN.';
        }
      },
    });
    telas.abrirCamadaAdulto(t.raiz);
  });
}
