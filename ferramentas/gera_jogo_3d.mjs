// Gera docs/jogo-3d (a versão de teste do jogo com cenário em 3D) a partir de docs/jogo, com uma lista curta de trocas
// exatas. Ninguém edita os arquivos gerados: conserto no jogo entra aqui rodando de novo.
//   node ferramentas/gera_jogo_3d.mjs
// O 3D mora em docs/jogo-3d/cena3d, escrito à mão. As figuras e as vozes não são copiadas: vêm de ../jogo/.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const JOGO = new URL('../docs/jogo/', import.meta.url);
export const DESTINO = new URL('../docs/jogo-3d/', import.meta.url);
export const VERSAO_3D = '0.5.0-3d.1';
const lf = s => s.replace(/\r\n/g, '\n');
export const lerDoJogo = arq => lf(readFileSync(new URL(arq, JOGO), 'utf8'));

/** O que o navegador baixa da pasta cena3d (sem licença, sem texto e sem os `._*` do macOS). */
export function arquivosDo3d() {
  const lista = (pasta, antes) => readdirSync(new URL(pasta, DESTINO), { withFileTypes: true }).flatMap(d =>
    d.name.startsWith('._') || d.name === 'entrada.js' ? [] : d.isDirectory() ? lista(pasta + d.name + '/', antes + d.name + '/') : /\.(js|css)$/.test(d.name) ? [antes + d.name] : []);
  try { return lista('cena3d/', 'cena3d/').sort(); } catch (e) { return []; }
}

const POLITICA = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
  + "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";

/** Trocas por arquivo: cada trecho tem de aparecer exatamente uma vez no jogo. */
export const TROCAS = {
  'app.js': [
    [/const VERSAO = '[^']+';/, `const VERSAO = '${VERSAO_3D}';`],
    ["const CHAVE = 'ilhaFarol.v1';", "const CHAVE = 'ilhaFarol3d.v1';"],
    ["fetch('img/arte.json'", "fetch('../jogo/img/arte.json'"],
    ['src="img/${IMG[chave]}"', 'src="../jogo/img/${IMG[chave]}"'],
    ["fetch('audio/falas.json'", "fetch('../jogo/audio/falas.json'"],
    ["fetch('audio/' + arquivo)", "fetch('../jogo/audio/' + arquivo)"],
    ["deleteDatabase('ilhaFarol')", "deleteDatabase('ilhaFarol3d')"],
    ['modoCalmo: false }', "modoCalmo: false, cenario: '3d' }"],
    ["  if (!['quieta', 'danca', 'som'].includes(c.reforco.comemoracao))", "  if (!['3d', '2d'].includes(c.sensorial.cenario)) c.sensorial.cenario = p.sensorial.cenario;\n  if (!['quieta', 'danca', 'som'].includes(c.reforco.comemoracao))"],
    ["ajuda: 'Tira as animações e deixa as trocas instantâneas.' })}\n", "ajuda: 'Tira as animações e deixa as trocas instantâneas.' })}\n"
      + "    ${campo({ caminho: 'sensorial.cenario', rotulo: 'Cenário', tipo: 'select', opcoes: [['3d', 'em 3D'], ['2d', 'em 2D']], ajuda: 'Em 2D, o jogo fica como sempre foi. Aparelho que não desenha 3D já usa o 2D sozinho.' })}\n"],
  ],
  'lugares.js': [["indexedDB.open('ilhaFarol', 1)", "indexedDB.open('ilhaFarol3d', 1)"]],
  'arte.js': [],
  'estilo.css': [['url(img/fundo.webp)', 'url(../jogo/img/fundo.webp)']],
  'index.html': [
    ['<title>Ilha do Farol</title>', '<title>Ilha do Farol em 3D (teste)</title>\n<meta http-equiv="Content-Security-Policy" content="' + POLITICA + '">'],
    ['name="apple-mobile-web-app-title" content="Ilha do Farol"', 'name="apple-mobile-web-app-title" content="Ilha 3D teste"'],
    ['href="icones/icone-192.png"', 'href="../jogo/icones/icone-192.png"'],
    ['href="icones/icone-180.png"', 'href="../jogo/icones/icone-180.png"'],
    ['<link rel="stylesheet" href="estilo.css">', '<link rel="stylesheet" href="estilo.css">\n<link rel="stylesheet" href="cena3d/cena3d.css">'],
    ['<script src="lugares.js"></script>', '<script src="lugares.js"></script>\n<script type="module" async src="cena3d/motor.js"></script>'],
  ],
  'manifest.webmanifest': [
    ['"name": "Ilha do Farol"', '"name": "Ilha do Farol em 3D (teste)"'],
    ['"short_name": "Ilha do Farol"', '"short_name": "Ilha 3D teste"'],
    ['"src": "icones/icone-192.png"', '"src": "../jogo/icones/icone-192.png"'],
    ['"src": "icones/icone-512.png"', '"src": "../jogo/icones/icone-512.png"'],
    ['"src": "icones/icone-maskable-512.png"', '"src": "../jogo/icones/icone-maskable-512.png"'],
  ],
  'sw.js': [
    [/const CACHE = '[^']+';/, (arq3d, selo) => `const CACHE = 'jogo3d-${VERSAO_3D}-${selo}';`],
    ["k.startsWith('ilha-farol')", "k.startsWith('jogo3d-')"],
    ["  './icones/icone-192.png', './icones/icone-512.png', './icones/icone-180.png',\n  './audio/falas.json', './img/arte.json',\n",
      arq3d => "  '../jogo/icones/icone-192.png', '../jogo/icones/icone-512.png', '../jogo/icones/icone-180.png',\n  '../jogo/audio/falas.json', '../jogo/img/arte.json',\n"
        + arq3d.map(a => `  './${a}',\n`).join('')],
    ["fetch('./img/arte.json'", "fetch('../jogo/img/arte.json'"],
    ["map(f => './img/' + f)", "map(f => '../jogo/img/' + f)"],
    ["fetch('./audio/falas.json'", "fetch('../jogo/audio/falas.json'"],
    ["map(a => './audio/' + a.f)", "map(a => '../jogo/audio/' + a.f)"],
  ],
};

const lerDo3d = arq => lf(readFileSync(new URL(arq, DESTINO), 'utf8'));
/**
 * @param {(arq: string) => string} ler do jogo @param {string[]} arq3d @param {(arq: string) => string} ler3d
 * @returns {Map<string, string>}
 */
export function gerar(ler, arq3d, ler3d = lerDo3d) {
  const feitos = new Map(), resumo = createHash('sha256');
  for (const [arq, trocas] of Object.entries(TROCAS)) {
    let t = ler(arq), selo = '';
    resumo.update(t);
    if (arq === 'sw.js') { // o último: o nome da cópia sem internet muda sozinho com qualquer mudança no jogo, na voz, nas figuras ou no 3D
      for (const a of ['audio/falas.json', 'img/arte.json']) resumo.update(ler(a));
      for (const a of arq3d) resumo.update(a + ler3d(a));
      for (const [a, texto] of feitos) resumo.update(a + texto);
      selo = resumo.digest('hex').slice(0, 8);
    }
    for (const [de, para] of trocas) {
      const vezes = typeof de === 'string' ? t.split(de).length - 1 : (t.match(new RegExp(de.source, 'g')) || []).length;
      if (vezes !== 1) throw new Error(`${arq}: o trecho aparece ${vezes} vez(es), e não uma: ${de}`);
      const novo = typeof para === 'function' ? para(arq3d, selo) : para;
      t = t.replace(de, () => novo);
    }
    feitos.set(arq, t);
  }
  return feitos;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(DESTINO, { recursive: true });
  const feitos = gerar(lerDoJogo, arquivosDo3d());
  for (const [arq, texto] of feitos) writeFileSync(new URL(arq, DESTINO), texto);
  console.log(`docs/jogo-3d: ${feitos.size} arquivos gerados, ${arquivosDo3d().length} do 3D na cópia sem internet`);
}
