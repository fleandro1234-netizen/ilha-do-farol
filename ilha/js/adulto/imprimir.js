// Impressão das pranchas e dos cartões: A4 com margem de 1,5 cm (área de 18 x 26,7 cm), vão de 1 cm entre os cartões
// e rótulo de 1 cm embaixo de cada figura; linha de corte tracejada e o crédito do ARASAAC em toda página.
// O nó é montado pelo el() (sem HTML cru) e o tamanho vai por classe: a política de segurança não deixa estilo inline.

export const TAMANHOS_CM = [3, 4, 5];
const AREA = { largura: 18, altura: 26.7 };
const VAO = 1;
const ROTULO = 1;
export const CREDITO_ARASAAC = 'Pictogramas: Sergio Palao. Origem: ARASAAC (Governo de Aragão). Licença: CC BY-NC-SA.';

export function porPagina(tamanhoCm) {
  return {
    colunas: Math.floor((AREA.largura + VAO) / (tamanhoCm + VAO)),
    linhas: Math.floor((AREA.altura + VAO) / (tamanhoCm + ROTULO + VAO)),
  };
}

// Só cartões com texto ou figura; páginas cheias na ordem, a última com o que sobrar.
export function paginar(cartoes, tamanhoCm) {
  if (!TAMANHOS_CM.includes(tamanhoCm)) throw new Error('tamanho-invalido');
  const { colunas, linhas } = porPagina(tamanhoCm);
  const lista = (cartoes || []).filter(c => c && ((c.texto || '').trim() || c.figura));
  const cabe = colunas * linhas;
  const paginas = [];
  for (let i = 0; i < lista.length; i += cabe) paginas.push(lista.slice(i, i + cabe));
  return { colunas, linhas, paginas };
}

// ui = { el, figura }: o nó só de impressão, uma seção por página.
export function montarImpressao({ titulo, cartoes, tamanhoCm }, { el, figura }) {
  const { colunas, paginas } = paginar(cartoes, tamanhoCm);
  return el('div', { class: ['impressao', 'cartao-' + tamanhoCm + 'cm'], 'data-teste': 'impressao' },
    paginas.map((pagina, i) => el('section', { class: 'pagina-impressao', 'data-teste': 'impressao-pagina' },
      el('h1', { class: 'titulo-impressao' }, paginas.length > 1 ? `${titulo} (${i + 1} de ${paginas.length})` : titulo),
      el('div', { class: ['grade-impressao', 'colunas-' + colunas] },
        pagina.map(c => el('div', { class: 'cartao-impresso' }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)))),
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
  const no = montarImpressao(dados, ui);
  doc.body.append(no);
  const tirar = () => { no.remove(); win.removeEventListener('afterprint', tirar); if (ui.aoTirar) ui.aoTirar(); };
  win.addEventListener('afterprint', tirar);
  await Promise.all([...no.querySelectorAll('img')].map(i => (typeof i.decode === 'function' ? i.decode().catch(() => {}) : null)));
  win.print();
  return no;
}
