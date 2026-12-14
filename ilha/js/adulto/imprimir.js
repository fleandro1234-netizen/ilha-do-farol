// Impressão das pranchas e dos cartões: A4 com margem de 1,5 cm (área de 18 x 26,7 cm), vão de 1 cm entre os cartões
// e rótulo de 1 cm embaixo de cada figura; linha de corte tracejada e o crédito do ARASAAC em toda página.
// O nó é montado pelo el() (sem HTML cru) e o tamanho vai por classe: a política de segurança não deixa estilo inline.

export const TAMANHOS_CM = [3, 4, 5];
const AREA = { largura: 18, altura: 26.7 };
const VAO = 1;
const ROTULO = 1;
// Passo a Passo (etapa de até 80 caracteres, com o número) e Minhas Escolhas (opção de até 40): o rótulo de 1 cm cortava o
// texto; o de 2 cm, com letra de 9 pt, mostra tudo nos 3 tamanhos (medido no Chrome com a mídia de impressão).
export const ROTULO_LONGO = 2;
export const CREDITO_ARASAAC = 'Pictogramas: Sergio Palao. Origem: ARASAAC (Governo de Aragão). Licença: CC BY-NC-SA.';

export function porPagina(tamanhoCm, rotuloCm = ROTULO) {
  return {
    colunas: Math.floor((AREA.largura + VAO) / (tamanhoCm + VAO)),
    linhas: Math.floor((AREA.altura + VAO) / (tamanhoCm + rotuloCm + VAO)),
  };
}

// Só cartões com texto ou figura; páginas cheias na ordem, a última com o que sobrar.
export function paginar(cartoes, tamanhoCm, rotuloCm = ROTULO) {
  if (!TAMANHOS_CM.includes(tamanhoCm)) throw new Error('tamanho-invalido');
  const { colunas, linhas } = porPagina(tamanhoCm, rotuloCm);
  const lista = (cartoes || []).filter(c => c && ((c.texto || '').trim() || c.figura));
  const cabe = colunas * linhas;
  const paginas = [];
  for (let i = 0; i < lista.length; i += cabe) paginas.push(lista.slice(i, i + cabe));
  return { colunas, linhas, paginas };
}

// ui = { el, figura }: o nó só de impressão, uma seção por página.
export function montarImpressao({ titulo, cartoes, tamanhoCm, rotuloLongo = false }, { el, figura }) {
  const { colunas, paginas } = paginar(cartoes, tamanhoCm, rotuloLongo ? ROTULO_LONGO : ROTULO);
  return el('div', { class: ['impressao', 'cartao-' + tamanhoCm + 'cm', ...(rotuloLongo ? ['rotulo-longo'] : [])], 'data-teste': 'impressao' },
    paginas.map((pagina, i) => el('section', { class: 'pagina-impressao', 'data-teste': 'impressao-pagina' },
      el('h1', { class: 'titulo-impressao' }, paginas.length > 1 ? `${titulo} (${i + 1} de ${paginas.length})` : titulo),
      el('div', { class: ['grade-impressao', 'colunas-' + colunas] },
        pagina.map(c => el('div', { class: 'cartao-impresso' }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)))),
      el('p', { class: 'credito-impressao', 'data-teste': 'impressao-credito' }, CREDITO_ARASAAC))));
}

/* ---------- Etapa 6, E3: Passo a Passo, Minhas Escolhas e Minhas Histórias ---------- */

const temConteudo = x => !!(x && ((x.texto || '').trim() || x.figura));

// Passo a Passo: uma tira na ordem das etapas, com o número na frente do texto, para recortar e pôr no velcro.
export function cartoesDeSequencia(seq) {
  return ((seq && seq.etapas) || []).filter(temConteudo)
    .map((e, i) => ({ id: e.id, texto: ((i + 1) + '. ' + (e.texto || '').trim()).trim(), figura: e.figura || null }));
}

// Minhas Escolhas: as opções do quadro (a do dia e a guardada para outro dia), depois "Outro" e "Não quero", na
// mesma ordem da tela da criança: numa prancha de papel a recusa também precisa estar na folha.
export function cartoesDoQuadro(q) {
  if (!q) return [];
  const lista = (q.opcoes || []).filter(temConteudo).map(o => ({ id: o.id, texto: (o.texto || '').trim(), figura: o.figura || null }));
  if (q.outro) lista.push({ id: 'outro', texto: 'Outro', figura: null });
  if (q.naoQuero) lista.push({ id: 'naoQuero', texto: 'Não quero', figura: 'arte:carta-naoobrigado' });
  return lista;
}

// Minhas Histórias: o texto da página (até 200 caracteres) não cabe no rótulo do cartão; vão 2 páginas por folha A4,
// figura de 7,5 cm e texto de 18 pt, na ordem da tela (medido no Chrome: 200 caracteres em maiúsculas cabem).
export const PAGINAS_POR_FOLHA = 2;
export function paginarHistoria(paginas, porFolha = PAGINAS_POR_FOLHA) {
  const lista = (paginas || []).filter(temConteudo);
  const folhas = [];
  for (let i = 0; i < lista.length; i += porFolha) folhas.push(lista.slice(i, i + porFolha));
  return { porFolha, folhas, total: lista.length };
}

export function montarImpressaoHistoria({ titulo, paginas }, { el, figura }) {
  const { porFolha, folhas, total } = paginarHistoria(paginas);
  return el('div', { class: ['impressao', 'impressao-historia'], 'data-teste': 'impressao' },
    folhas.map((folha, f) => el('section', { class: 'pagina-impressao', 'data-teste': 'impressao-pagina' },
      el('h1', { class: 'titulo-impressao' }, titulo),
      el('div', { class: 'historia-impressa-folha' },
        folha.map((p, i) => el('div', { class: 'historia-impressa-pagina' },
          p.figura ? figura(p.figura, p.texto) : null,
          el('p', { class: 'historia-impressa-texto' }, (p.texto || '').trim()),
          el('span', { class: 'historia-impressa-numero' }, `página ${f * porFolha + i + 1} de ${total}`)))),
      el('p', { class: 'credito-impressao', 'data-teste': 'impressao-credito' }, CREDITO_ARASAAC))));
}

// O iPad com a Ilha instalada na Tela de Início pode não abrir o imprimir: a tela avisa o caminho pelo Safari.
export function ipadInstalado(nav = globalThis.navigator, mm = globalThis.matchMedia) {
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const instalado = nav.standalone === true || (typeof mm === 'function' && mm('(display-mode: standalone)').matches);
  return ios && instalado;
}

// Põe o nó no fim do corpo, espera as figuras carregarem (senão o papel sai com o desenho de reserva), abre o
// imprimir e tira o nó depois. ui.aoTirar solta o que a tela preparou (os endereços das fotos).
export async function imprimir(dados, ui, { doc = document, win = window } = {}) {
  for (const velho of doc.querySelectorAll('.impressao')) velho.remove();
  const no = dados.formato === 'historia' ? montarImpressaoHistoria(dados, ui) : montarImpressao(dados, ui);
  doc.body.append(no);
  const tirar = () => { no.remove(); win.removeEventListener('afterprint', tirar); if (ui.aoTirar) ui.aoTirar(); };
  win.addEventListener('afterprint', tirar);
  await Promise.all([...no.querySelectorAll('img')].map(i => (typeof i.decode === 'function' ? i.decode().catch(() => {}) : null)));
  win.print();
  return no;
}
