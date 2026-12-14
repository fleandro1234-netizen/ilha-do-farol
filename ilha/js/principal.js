// Abertura da Ilha do Farol V2: trava de escrita (uma janela grava), loja com prazo de 3 s (senão memória e aviso),
// formato, modo do aparelho, primeira tela, relógio central, gravação do pendente ao ir para o fundo.
import { VERSAO } from './versao.js';
import { adaptadorIndexedDB, adaptadorMemoria, criarLoja, sobrepor, espiar } from './nucleo/loja.js';
import { abrirEMigrar } from './nucleo/formato.js';
import { iniciarTelas, CARTOES_EMERGENCIA } from './nucleo/telas.js';
import { carregarArte } from './nucleo/arte.js';
import { carregarFalasGravadas, falar, observarFalas, observarEfeitos } from './nucleo/voz.js';
import { listarPerfis, criarPerfil, editarRascunho, publicar, lerPerfil } from './nucleo/perfis.js';
import { adiantar, agora } from './nucleo/relogio.js';
import { criarPin } from './nucleo/pin.js';
import { registrarFerramenta } from './ferramentas/indice.js';
import { criarArea } from './adulto/area.js';
import { ligarServico } from './nucleo/servico.js';
import { carregarSimbolos, mapaDeArquivos } from './nucleo/simbolos.js';
import { definirSimbolos } from './nucleo/ui.js';

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const TESTE = LOCAL && params.get('teste') === '1';
const inicio = performance.now();
const violacoes = [];
const erros = [];
if (TESTE) {
  document.addEventListener('securitypolicyviolation', e => violacoes.push({ diretiva: e.violatedDirective, bloqueado: e.blockedURI }));
  addEventListener('error', e => erros.push(String(e.message)));
  addEventListener('unhandledrejection', e => erros.push(String(e.reason && e.reason.stack || e.reason)));
}
let soltarPronto;
const pronto = new Promise(r => { soltarPronto = r; });
if (TESTE) window.__ilhaTeste = { pronto, violacoes, erros, adiantar, agora, versao: VERSAO, inicio, observarFalas, observarEfeitos };

function pegarTrava() {
  if (!navigator.locks || !navigator.locks.request) return Promise.resolve(true);
  return new Promise(resolver => {
    navigator.locks.request('ilha-escrita', { ifAvailable: true }, trava => {
      resolver(!!trava);
      return trava ? new Promise(() => {}) : undefined; // segura a trava enquanto a janela existir
    }).catch(() => resolver(true));
  });
}
const comPrazo = (p, ms) => Promise.race([p, new Promise((_, recusar) => setTimeout(() => recusar(new Error('banco-indisponivel')), ms))]);

// Último recurso: se a moldura não montar, os 6 cartões aparecem mesmo assim.
function emergenciaSemMoldura() {
  const raiz = document.getElementById('app');
  raiz.replaceChildren();
  const grade = document.createElement('div');
  grade.className = 'grade-cartoes emergencia-crua';
  for (const c of CARTOES_EMERGENCIA) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cartao-comunicar'; b.textContent = c.texto;
    b.addEventListener('click', () => falar({ texto: c.texto }, {}));
    grade.append(b);
  }
  raiz.append(grade);
}

async function abrir() {
  const raiz = document.getElementById('app');
  const avisos = [];
  // o prazo de 3 s do banco começa antes de tudo e corre junto com a carga da arte e das falas (o Comunicar de emergência não espera por elas)
  const pedido = params.get('banco') || '';
  const banco = TESTE && /^teste-[a-z0-9-]{1,40}$/.test(pedido) ? 'ilhaFarolV2-' + pedido : 'ilhaFarolV2';
  let adaptador = TESTE && params.get('parado') === '1' ? adaptadorMemoria({ parado: true }) : adaptadorIndexedDB(banco, { prazoMs: 3000 });
  if (TESTE) adaptador = espiar(adaptador);
  const aberturaDoBanco = comPrazo(adaptador.abrir(), 3000).then(() => true, () => false);
  if (TESTE) {
    try {
      const falsa = await import('../../testes/ajuda/ferramenta-falsa.mjs');
      registrarFerramenta(falsa.FERRAMENTA);
    } catch (e) { /* sem o servidor local (teste sem internet): segue sem a ferramenta falsa */ }
  }
  const [unica, bancoAbriu] = await Promise.all([pegarTrava(), aberturaDoBanco, carregarArte(), carregarFalasGravadas(),
    carregarSimbolos().then(indice => definirSimbolos(mapaDeArquivos(indice)))]);
  let semBanco = false;
  try { if (!bancoAbriu) throw new Error('banco-indisponivel'); } catch (e) {
    semBanco = true;
    adaptador = TESTE ? espiar(adaptadorMemoria()) : adaptadorMemoria();
    avisos.push('Este aparelho não deixa a Ilha guardar nada agora.');
  }
  let loja = criarLoja(adaptador);
  if (!unica) { loja = sobrepor(loja); avisos.push('A Ilha já está aberta em outra janela deste aparelho. Esta janela não grava nada.'); }

  let modo = null, defeito = false, soLeitura = false;
  try {
    await abrirEMigrar(loja);
    modo = (await loja.ler('aparelho', 'modo')) || null;
  } catch (e) {
    defeito = true;
    // dados de um formato mais novo que este app: nada vai ao disco (o app velho gravaria por cima) e a área do
    // adulto só mostra o aviso de atualizar
    if (e.message === 'formato-novo') { soLeitura = true; if (!loja.sobreposta) loja = sobrepor(loja); }
    avisos.push(e.message === 'formato-novo' ? 'Os dados deste aparelho são de uma versão mais nova da Ilha. Atualize a Ilha.'
      : 'Os dados deste aparelho não abriram.');
  }

  const voltasPin = TESTE && /^\d{3,7}$/.test(params.get('iter') || '') ? Number(params.get('iter')) : undefined;
  let area = null;
  const telas = iniciarTelas(raiz, { loja, modo, avisos, emergencia: semBanco || defeito, abrirAdulto: m => area && area.abrir(m) });
  // no computador de quem constrói, o service worker só liga com ?sw=1 (senão o cache esconde a mudança feita)
  const servico = ligarServico({ telas, ativo: !LOCAL || params.get('sw') === '1' });
  area = criarArea({ telas, loja, voltasPin, servico, soLeitura, primeiraTela: () => primeiraTela(telas, loja) });
  telas.voltarAoInicio = () => primeiraTela(telas, loja);
  // gravação adiada que falhou (aparelho sem espaço, banco fechado): o adulto fica sabendo que a mudança não ficou guardada
  loja.aoErro(() => telas.avisar('Não deu para guardar a última mudança neste aparelho. Confira se ela ficou e tente de novo.', 'erro-gravar'));

  addEventListener('pagehide', () => { loja.descarregar(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') loja.descarregar(); });

  if (TESTE) {
    Object.assign(window.__ilhaTeste, {
      loja, espiao: adaptador, telas, area, unica, servico,
      api: {
        criarPerfil: d => criarPerfil(loja, d), editarRascunho: (id, fn) => editarRascunho(loja, id, fn),
        publicar: (id, o = {}) => publicar(loja, id, { papel: 'profissional', ...o }), lerPerfil: id => lerPerfil(loja, id),
        listarPerfis: () => listarPerfis(loja), criarPin: (papel, pin) => criarPin(loja, papel, pin, { iter: voltasPin || 1000 }),
        definirModo: async m => { await loja.gravar('aparelho', 'modo', m); telas.definirModo(m); },
        descarregar: () => loja.descarregar(),
      },
    });
  }
  if (semBanco || defeito) telas.mostrarEmergencia();
  else await primeiraTela(telas, loja);
}

// No modo da profissional (e na primeira abertura), a tela neutra; no da família, o perfil, ou "Quem vai usar?".
export async function primeiraTela(telas, loja) {
  const modo = telas.app.modo;
  if (modo !== 'familia') { telas.irPara('neutra'); return; }
  const publicados = (await listarPerfis(loja)).filter(p => p.publicado);
  if (publicados.length === 1) { await telas.trocarPerfil(publicados[0].id); return; }
  telas.irPara(publicados.length > 1 ? 'quem' : 'neutra');
}

abrir().catch(e => {
  try { emergenciaSemMoldura(); } catch (x) { /* nada mais a fazer */ }
  if (TESTE) window.__ilhaTeste.erro = String(e && e.stack || e);
}).finally(() => soltarPronto());
