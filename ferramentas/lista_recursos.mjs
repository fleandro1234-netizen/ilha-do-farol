// Gera ilha/recursos.json ({ versao, arquivos: [{ caminho, hash }] }) com todos os arquivos que o app serve, e
// escreve a mesma versão na linha VERSAO do ilha/sw.js (o navegador só acha versão nova quando o sw.js muda).
// O hash dos arquivos de texto ignora a diferença CRLF/LF (o git do Windows troca o fim de linha ao copiar).
//   node ferramentas/lista_recursos.mjs            grava
//   node ferramentas/lista_recursos.mjs --conferir sai 1 se recursos.json ou sw.js estiverem desatualizados
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ILHA = join(RAIZ, 'ilha');
const FORA = new Set(['sw.js', 'recursos.json', '_headers']);
const LINHA = /^const VERSAO = '[0-9a-f]*';/m;
const TEXTO = /\.(html|css|js|mjs|json|webmanifest|md|txt|svg)$/;

function todos(p) { return readdirSync(p).flatMap(n => { const c = join(p, n); return statSync(c).isDirectory() ? todos(c) : [c]; }); }
const resumo = (b, n = 16) => createHash('sha256').update(b).digest('hex').slice(0, n);

// o mesmo hash que o sw.js confere ao guardar cada arquivo (lá, a troca de CRLF é feita byte a byte)
export function hashDoArquivo(caminho, bytes) {
  const b = TEXTO.test(caminho) ? Buffer.from(Buffer.from(bytes).toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : bytes;
  return resumo(b);
}

export function montarRecursos(raiz = ILHA) {
  const arquivos = todos(raiz)
    .map(c => relative(raiz, c).split(sep).join('/'))
    .filter(c => !FORA.has(c))
    .sort()
    .map(caminho => ({ caminho, hash: hashDoArquivo(caminho, readFileSync(join(raiz, caminho))) }));
  // o código do sw.js entra na versão (sem a própria linha VERSAO): sw.js novo = cache novo, então uma troca que
  // falha nunca apaga o cache que a versão em uso está servindo
  let sw = '';
  try { sw = readFileSync(join(raiz, 'sw.js'), 'utf8').replace(/\r\n/g, '\n').replace(LINHA, "const VERSAO = '';"); } catch (e) { /* sem sw.js */ }
  const partes = arquivos.map(a => a.caminho + ':' + a.hash);
  if (sw) partes.push('sw.js:' + resumo(Buffer.from(sw, 'utf8')));
  const versao = resumo(partes.join('\n'), 12);
  return { versao, arquivos };
}

export const textoDosRecursos = r => JSON.stringify(r, null, 1) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = montarRecursos();
  const caminhoRec = join(ILHA, 'recursos.json');
  const caminhoSw = join(ILHA, 'sw.js');
  const sw = readFileSync(caminhoSw, 'utf8');
  const swNovo = sw.replace(LINHA, `const VERSAO = '${r.versao}';`);
  if (process.argv.includes('--conferir')) {
    let atual = '';
    try { atual = readFileSync(caminhoRec, 'utf8').replace(/\r\n/g, '\n'); } catch (e) { /* não existe */ }
    const ok = atual === textoDosRecursos(r) && sw === swNovo;
    console.log(ok ? `recursos.json em dia (versão ${r.versao})` : 'recursos.json ou sw.js DESATUALIZADO: rode node ferramentas/lista_recursos.mjs');
    process.exit(ok ? 0 : 1);
  }
  writeFileSync(caminhoRec, textoDosRecursos(r));
  if (swNovo !== sw) writeFileSync(caminhoSw, swNovo);
  const bytes = r.arquivos.reduce((s, a) => s + statSync(join(ILHA, a.caminho)).size, 0);
  console.log(`${r.arquivos.length} arquivos, ${(bytes / 1024 / 1024).toFixed(2)} MB, versão ${r.versao}`);
}
