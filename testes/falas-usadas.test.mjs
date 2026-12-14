// Etapa 6, S3: trava contra fala órfã. Toda frase do catálogo FALAS (ilha/js/nucleo/falas.js) precisa ser usada em
// algum lugar do código; senão a gravação existe e nunca toca. A lista de exceções é explícita e fica vazia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { FALAS } from '../ilha/js/nucleo/falas.js';
import { todasAsFerramentas } from '../ilha/js/ferramentas/indice.js';

const RAIZ_JS = fileURLToPath(new URL('../ilha/js/', import.meta.url));
const EXCECOES = []; // ids de fala que podem ficar sem uso, cada um com o motivo. Vazia de propósito.

function arquivos(dir) {
  return readdirSync(dir).flatMap(n => {
    const c = join(dir, n);
    return statSync(c).isDirectory() ? arquivos(c) : n.endsWith('.js') ? [c] : [];
  });
}
const tiraComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
// No Windows o join devolve "\"; a comparação de caminho abaixo usa sempre "/".
const barra = c => c.split('\\').join('/');
const FONTES = arquivos(RAIZ_JS).map(barra).filter(c => !c.endsWith('nucleo/falas.js')).map(c => ({ c, s: tiraComentarios(readFileSync(c, 'utf8')) }));
const todo = FONTES.map(f => f.s).join('\n');
const FAMILIAS_GERADAS = [/^rotina\.primeiro\./, /^rotina\.depois\./, /^tempo\.agora\./]; // montadas por MOLDES, tocam por texto

export function orfas() {
  const ferramentas = todasAsFerramentas();
  const cartoes = FONTES.find(f => f.c.endsWith('nucleo/cartao.js')).s;
  return FALAS.filter(f => {
    if (EXCECOES.includes(f.id) || FAMILIAS_GERADAS.some(r => r.test(f.id))) return false;
    if (f.id.startsWith('ferramenta.')) {
      // o painel e o menu montam o id com 'ferramenta.' + id da ferramenta
      const id = f.id.slice('ferramenta.'.length);
      const existe = ferramentas.some(x => x.id === id && x.nome === f.texto);
      // a definição de falarFerramenta (telas.js) e as duas chamadas: botão do painel e pílula do menu
      const chamadas = (todo.match(/falarFerramenta\(id\)/g) || []).length;
      return !(existe && /fala\('ferramenta\.' \+ id\)/.test(todo) && chamadas >= 3);
    }
    if (f.id.startsWith('cartao.')) return !cartoes.includes(`texto: '${f.texto}'`);
    return !(todo.includes(`'${f.id}'`) || todo.includes(`"${f.id}"`));
  }).map(f => f.id);
}

test('nenhuma fala do catálogo fica órfã (gravada e nunca usada)', () => {
  assert.deepEqual(EXCECOES, [], 'a lista de exceções é vazia de propósito');
  assert.deepEqual(orfas(), []);
});
