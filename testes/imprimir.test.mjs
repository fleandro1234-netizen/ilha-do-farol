// Tarefa 25: impressão das pranchas e dos cartões (regra da página, nó de impressão e CSS de impressão).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paginar, porPagina, montarImpressao, CREDITO_ARASAAC, ipadInstalado,
  cartoesDeSequencia, cartoesDoQuadro, paginarHistoria, montarImpressaoHistoria } from '../ilha/js/adulto/imprimir.js';
import { sequenciasDeFabrica } from '../ilha/js/ferramentas/passos.js';
import { historiasDeFabrica } from '../ilha/js/ferramentas/historias.js';
import { FERRAMENTA as ESCOLHAS } from '../ilha/js/ferramentas/escolhas.js';
import { sanear } from '../ilha/js/nucleo/sanear.js';

const cartoes = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, texto: 'Teste ' + i, figura: 'simbolo:agua' }));

// el() de mentira: árvore de objetos com a lista de atributos, para ler sem DOM
const el = (tag, props = {}, ...filhos) => ({ tag, props: props || {}, filhos: filhos.flat(Infinity).filter(f => f !== null && f !== undefined && f !== false) });
const figura = (ref, rotulo) => el('img', { alt: rotulo, 'data-ref': ref });
const textoDe = n => (typeof n === 'string' ? n : n.filhos.map(textoDe).join(' '));
const todos = (n, f, saida = []) => { if (typeof n !== 'string') { if (f(n)) saida.push(n); n.filhos.forEach(x => todos(x, f, saida)); } return saida; };

test('12 cartões de 4 cm: 3 colunas, 4 linhas, 1 página; 13 cartões dão 2 páginas', () => {
  const a = paginar(cartoes(12), 4);
  assert.deepEqual([a.colunas, a.linhas, a.paginas.length], [3, 4, 1]);
  const b = paginar(cartoes(13), 4);
  assert.deepEqual(b.paginas.map(p => p.length), [12, 1]);
});

test('3 cm cabem 4 colunas; 5 cm cabem 3; outro tamanho é recusado', () => {
  assert.equal(porPagina(3).colunas, 4);
  assert.equal(porPagina(5).colunas, 3);
  assert.deepEqual(porPagina(3), { colunas: 4, linhas: 5 });
  assert.deepEqual(porPagina(5), { colunas: 3, linhas: 3 });
  assert.throws(() => paginar(cartoes(1), 6), /tamanho-invalido/);
});

test('casa vazia e cartão sem texto nem figura não vão para o papel', () => {
  assert.equal(paginar([null, { texto: ' ', figura: null }, ...cartoes(2)], 4).paginas[0].length, 2);
});

test('o nó de impressão tem o crédito do ARASAAC em toda página e nenhum style=', () => {
  const no = montarImpressao({ titulo: 'Prancha de Teste A', cartoes: cartoes(30), tamanhoCm: 4 }, { el, figura });
  const paginas = todos(no, n => n.props['data-teste'] === 'impressao-pagina');
  assert.equal(paginas.length, 3);
  for (const p of paginas) assert.ok(textoDe(p).includes(CREDITO_ARASAAC), 'crédito na página');
  assert.equal(todos(no, n => 'style' in n.props).length, 0);
  assert.deepEqual(no.props.class, ['impressao', 'cartao-4cm']);
  assert.match(textoDe(paginas[1]), /Prancha de Teste A \(2 de 3\)/);
});

test('estilo.css: o @media print esconde a moldura e mostra só o nó de impressão; tamanhos por classe', () => {
  const css = readFileSync(new URL('../ilha/estilo.css', import.meta.url), 'utf8');
  const bloco = css.slice(css.indexOf('@media print'));
  assert.ok(css.includes('@media print'), 'tem @media print');
  assert.match(bloco, /\.moldura[^{]*\{[^}]*display:\s*none/, 'esconde a moldura');
  assert.match(bloco, /\.impressao[^{]*\{[^}]*display:\s*block/, 'mostra o nó de impressão');
  for (const t of [3, 4, 5]) assert.ok(css.includes('.cartao-' + t + 'cm'), 'classe .cartao-' + t + 'cm');
  assert.match(css, /\.impressao\s*\{[^}]*display:\s*none/, 'fora da impressão, o nó não aparece na tela');
});

/* ---------- Etapa 6, E3: Passo a Passo, Minhas Escolhas e Minhas Histórias no papel ---------- */

test('Passo a Passo: a sequência vira cartões numerados na ordem das etapas, numa página só', () => {
  const maos = sequenciasDeFabrica().find(s => s.id === 'q-maos');
  const lista = cartoesDeSequencia(maos);
  assert.deepEqual(lista.map(c => c.texto), ['1. Abrir a torneira', '2. Molhar as mãos', '3. Passar sabão', '4. Esfregar', '5. Secar']);
  assert.deepEqual(lista.map(c => c.figura), [1, 2, 3, 4, 5].map(n => 'arte:passo-maos-' + n));
  const p = paginar(lista, 4);
  assert.deepEqual(p.paginas.map(x => x.length), [5]);
});

test('Passo a Passo: etapa sem texto e sem figura não vai para o papel nem conta no número', () => {
  const lista = cartoesDeSequencia({ etapas: [
    { id: 't-1', texto: 'Teste um', figura: null }, { id: 't-2', texto: '  ', figura: null }, { id: 't-3', texto: '', figura: 'arte:passo-maos-2' },
  ] });
  assert.deepEqual(lista.map(c => [c.texto, c.figura]), [['1. Teste um', null], ['2.', 'arte:passo-maos-2']]);
});

test('Minhas Escolhas: opções do quadro, depois "Outro" e "Não quero" quando ligados (como na tela da criança)', () => {
  const q = sanear(ESCOLHAS.esquema, {}).quadros[0];
  const lista = cartoesDoQuadro(q);
  assert.deepEqual(lista.map(c => c.texto), ['Blocos', 'Bola', 'Desenhar', 'Massinha', 'Outro', 'Não quero']);
  assert.equal(lista[5].figura, 'arte:carta-naoobrigado');
  assert.equal(lista[4].figura, null);
  assert.equal(cartoesDoQuadro({ ...q, outro: false, naoQuero: false }).length, 4);
  // opção fora do dia (indisponível) vai para o papel; opção vazia não
  const outro = { ...q, opcoes: [...q.opcoes.slice(0, 2), { id: 'o-x', texto: '', figura: null, disponivel: true }, { ...q.opcoes[2], disponivel: false }], outro: false, naoQuero: false };
  assert.deepEqual(cartoesDoQuadro(outro).map(c => c.texto), ['Blocos', 'Bola', 'Desenhar']);
});

test('Minhas Histórias: 2 páginas por folha; página vazia sai; "Ir ao médico" dá 3 folhas', () => {
  const pag = n => Array.from({ length: n }, (_, i) => ({ id: 'g' + i, texto: 'Teste ' + i, figura: null }));
  assert.deepEqual(paginarHistoria(pag(5)).folhas.map(f => f.length), [2, 2, 1]);
  assert.deepEqual(paginarHistoria([...pag(2), { id: 'gv', texto: ' ', figura: null }, ...pag(1)]).folhas.map(f => f.length), [2, 1]);
  const medico = historiasDeFabrica().find(h => h.id === 'h-medico');
  assert.equal(paginarHistoria(medico.paginas).folhas.length, 3);
});

test('Minhas Histórias: crédito em toda folha, texto de 200 caracteres inteiro, "página N de M" e nenhum style=', () => {
  const longo = 'a'.repeat(199) + 'b';
  const paginas = [{ id: 'g1', texto: longo, figura: 'arte:medico-1' }, { id: 'g2', texto: 'Teste dois', figura: null }, { id: 'g3', texto: 'Teste três', figura: null }];
  const no = montarImpressaoHistoria({ titulo: 'Teste A', paginas }, { el, figura });
  assert.deepEqual(no.props.class, ['impressao', 'impressao-historia']);
  const folhas = todos(no, n => n.props['data-teste'] === 'impressao-pagina');
  assert.equal(folhas.length, 2);
  for (const f of folhas) assert.ok(textoDe(f).includes(CREDITO_ARASAAC), 'crédito na folha');
  assert.ok(textoDe(no).includes(longo), 'o texto de 200 caracteres sai inteiro');
  assert.match(textoDe(folhas[0]), /página 1 de 3/);
  assert.match(textoDe(folhas[1]), /página 3 de 3/);
  assert.equal(todos(no, n => 'style' in n.props).length, 0);
});

test('rótulo longo (Passo a Passo e Escolhas): 2 cm de rótulo, a conta de linhas acompanha, classe própria', () => {
  assert.deepEqual(porPagina(3, 2), { colunas: 4, linhas: 4 });
  assert.deepEqual(porPagina(4, 2), { colunas: 3, linhas: 3 });
  assert.deepEqual(porPagina(5, 2), { colunas: 3, linhas: 3 });
  const paginas = n => todos(n, x => x.props['data-teste'] === 'impressao-pagina').length;
  const longo = montarImpressao({ titulo: 'T', cartoes: cartoes(10), tamanhoCm: 4, rotuloLongo: true }, { el, figura });
  assert.deepEqual(longo.props.class.filter(Boolean), ['impressao', 'cartao-4cm', 'rotulo-longo']);
  assert.equal(paginas(longo), 2, '10 cartões de 4 cm com rótulo longo: 9 na primeira folha, 1 na segunda');
  const curto = montarImpressao({ titulo: 'T', cartoes: cartoes(10), tamanhoCm: 4 }, { el, figura });
  assert.deepEqual(curto.props.class.filter(Boolean), ['impressao', 'cartao-4cm'], 'a prancha e os cartões seguem como eram');
  assert.equal(paginas(curto), 1);
});

test('estilo.css: o rótulo longo tem 2 cm de altura e letra de 9 pt (8 pt no cartão de 3 cm), só no @media print', () => {
  const css = readFileSync(new URL('../ilha/estilo.css', import.meta.url), 'utf8');
  const inicio = css.indexOf('@media print');
  const bloco = css.slice(inicio, css.indexOf('\n}', inicio));
  assert.match(bloco, /\.rotulo-longo \.cartao-impresso\{[^}]*grid-template-rows:auto 2cm/);
  assert.match(bloco, /\.rotulo-longo \.cartao-impresso \.rotulo\{[^}]*height:2cm[^}]*font-size:9pt/);
  assert.match(bloco, /\.cartao-3cm\.rotulo-longo \.cartao-impresso \.rotulo\{[^}]*font-size:8pt/);
});

test('estilo.css: a história impressa tem figura de 7,5 cm e texto de 18 pt, só no @media print', () => {
  const css = readFileSync(new URL('../ilha/estilo.css', import.meta.url), 'utf8');
  const inicio = css.indexOf('@media print');
  const bloco = css.slice(inicio, css.indexOf('\n}', inicio));
  assert.match(bloco, /\.impressao-historia[^{]*\.historia-impressa-pagina[^{]*\.figura[^{]*\{[^}]*width:\s*7\.5cm[^}]*height:\s*7\.5cm/, 'figura de 7,5 cm');
  assert.match(bloco, /\.historia-impressa-texto\s*\{[^}]*font-size:\s*18pt/, 'texto de 18 pt');
});

test('iPad com a Ilha instalada: aviso para abrir no Safari; no Safari ou em outro aparelho, não', () => {
  const mm = m => () => ({ matches: m });
  assert.equal(ipadInstalado({ userAgent: 'iPad', standalone: true }, mm(false)), true);
  assert.equal(ipadInstalado({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 }, mm(true)), true);
  assert.equal(ipadInstalado({ userAgent: 'iPad', standalone: false }, mm(false)), false);
  assert.equal(ipadInstalado({ userAgent: 'Android', standalone: false }, mm(true)), false);
});
