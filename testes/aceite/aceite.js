// Robô de aceite da Ilha do Farol V2. Roda no navegador, na mesma origem do app (servidor local).
// Cada caso: banco próprio (ilhaFarolV2-teste-<caso>), app num quadro com ?teste=1, toques por data-teste.
const CASOS = [];
const lista = document.getElementById('casos');
const quadros = document.getElementById('quadros');
const resumo = document.getElementById('resumo');
window.__aceite = { resultados: {} };

export function caso(nome, fn, { lento = false } = {}) { CASOS.push({ nome, fn, lento }); }

/* ---------- Utilidades ---------- */
const dormir = ms => new Promise(r => setTimeout(r, ms));
export async function esperar(cond, ms = 5000, msg = 'condição') {
  const ate = performance.now() + ms;
  for (;;) {
    let v;
    try { v = await cond(); } catch (e) { v = false; }
    if (v) return v;
    if (performance.now() > ate) throw new Error('esperou ' + ms + ' ms por ' + msg);
    await dormir(25);
  }
}
export function apagarBanco(nome) {
  return new Promise((resolver, recusar) => {
    const p = indexedDB.deleteDatabase(nome);
    const t = setTimeout(() => recusar(new Error('banco preso: ' + nome)), 5000);
    p.onsuccess = () => { clearTimeout(t); resolver(); };
    p.onerror = () => { clearTimeout(t); recusar(p.error); };
  });
}
function igualProfundo(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

class Verificador {
  constructor(nome) { this.nome = nome; this.falhas = []; this.provas = []; this.apps = []; }
  ok(cond, msg) { if (cond) this.provas.push(msg); else this.falhas.push(msg); return !!cond; }
  igual(a, b, msg) { return this.ok(igualProfundo(a, b), `${msg} (veio ${JSON.stringify(a)}, esperado ${JSON.stringify(b)})`); }
  // Abre o app num quadro. params vira query; banco = teste-<caso> por padrão.
  async abrirApp({ banco = 'teste-' + this.nome, params = {}, largura = 1024, altura = 720, limpar = true } = {}) {
    if (limpar && !this.apps.some(a => a.banco === banco)) await apagarBanco('ilhaFarolV2-' + banco);
    const f = document.createElement('iframe');
    const q = new URLSearchParams({ teste: '1', banco, iter: '1000', ...params });
    f.src = '/ilha/?' + q;
    f.width = largura; f.height = altura;
    f.title = this.nome;
    quadros.append(f);
    await new Promise(r => f.addEventListener('load', r, { once: true }));
    const w = f.contentWindow;
    await esperar(() => w.__ilhaTeste, 8000, '__ilhaTeste');
    await w.__ilhaTeste.pronto;
    const app = criarControle(f, banco);
    this.apps.push(app);
    return app;
  }
  async fecharApps() {
    for (const a of this.apps) a.f.remove();
    this.apps = [];
    await dormir(50);
  }
}

function criarControle(f, banco) {
  const w = () => f.contentWindow;
  const d = () => f.contentWindow.document;
  const sel = t => `[data-teste="${t}"]`;
  const app = {
    f, banco,
    get w() { return w(); }, get d() { return d(); }, get T() { return w().__ilhaTeste; },
    q: t => d().querySelector(sel(t)),
    todos: t => [...d().querySelectorAll(sel(t))],
    existe: t => !!d().querySelector(sel(t)),
    visivel(t) { const e = d().querySelector(sel(t)); return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); },
    async achar(t, ms = 4000) { return esperar(() => { const e = d().querySelector(sel(t)); return e && e.getClientRects().length ? e : null; }, ms, t); },
    async tocar(t) {
      const e = typeof t === 'string' ? await app.achar(t) : t;
      const op = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
      e.dispatchEvent(new w().PointerEvent('pointerdown', op));
      e.dispatchEvent(new w().PointerEvent('pointerup', op));
      e.click();
      await dormir(30);
    },
    async segurar(t, ms) {
      const e = typeof t === 'string' ? await app.achar(t) : t;
      const op = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
      e.dispatchEvent(new w().PointerEvent('pointerdown', op));
      await dormir(ms);
      e.dispatchEvent(new w().PointerEvent('pointerup', op));
      await dormir(40);
    },
    async digitar(t, texto) {
      const e = typeof t === 'string' ? await app.achar(t) : t;
      e.focus(); e.value = texto;
      e.dispatchEvent(new w().Event('input', { bubbles: true }));
      e.dispatchEvent(new w().Event('change', { bubbles: true }));
      await dormir(20);
    },
    async pin(numeros) { for (const n of numeros) await app.tocar('pin-tecla-' + n); await dormir(80); },
    texto: () => d().body.innerText,
    violacoes: () => w().__ilhaTeste.violacoes.length,
  };
  return app;
}

/* ---------- Execução ---------- */
function linha(c) {
  const li = document.createElement('li');
  li.dataset.caso = c.nome;
  const nome = document.createElement('span'); nome.className = 'nome'; nome.textContent = c.nome;
  const estado = document.createElement('span'); estado.className = 'estado'; estado.textContent = ' (não rodou)';
  const botao = document.createElement('button'); botao.type = 'button'; botao.textContent = 'Rodar';
  botao.addEventListener('click', () => rodar([c]));
  const det = document.createElement('span'); det.className = 'detalhe';
  li.append(nome, ' ', botao, estado, det);
  lista.append(li);
  return li;
}

async function rodarCaso(c) {
  const li = lista.querySelector(`[data-caso="${c.nome}"]`);
  li.className = ''; li.querySelector('.estado').textContent = ' rodando...'; li.querySelector('.detalhe').textContent = '';
  const v = new Verificador(c.nome);
  const inicio = performance.now();
  try {
    await c.fn(v);
    for (const a of v.apps) {
      try { v.ok(a.violacoes() === 0, `0 violação de CSP em ${a.banco} (veio ${a.violacoes()})`); } catch (e) { /* quadro fechado */ }
    }
  } catch (e) {
    v.falhas.push('erro: ' + (e && e.stack || e));
  }
  await v.fecharApps();
  const ms = Math.round(performance.now() - inicio);
  const passou = v.falhas.length === 0;
  li.className = passou ? 'ok' : 'falha';
  li.querySelector('.estado').textContent = passou ? ` passou (${v.provas.length} provas, ${ms} ms)` : ` FALHOU (${v.falhas.length})`;
  li.querySelector('.detalhe').textContent = (passou ? v.provas : v.falhas).join('\n');
  window.__aceite.resultados[c.nome] = { passou, falhas: v.falhas, provas: v.provas, ms };
  return passou;
}

async function rodar(casos) {
  let ok = 0;
  for (const c of casos) if (await rodarCaso(c)) ok++;
  const todos = Object.values(window.__aceite.resultados);
  resumo.textContent = `${todos.filter(r => r.passou).length} de ${todos.length} casos passaram`;
  window.__aceite.fim = true;
  return ok;
}
window.__aceite.rodar = nomes => rodar(CASOS.filter(c => !nomes || nomes.includes(c.nome)));

/* ============================================================
   Casos
   ============================================================ */

// Tarefa 2: o contrato da loja contra o IndexedDB de verdade.
caso('contrato-loja', async v => {
  const { adaptadorIndexedDB, criarLoja } = await import('/ilha/js/nucleo/loja.js');
  const NOME = 'ilhaFarolV2-teste';
  await apagarBanco(NOME);
  const ad = adaptadorIndexedDB(NOME);
  const loja = criarLoja(ad);
  await loja.gravar('perfis', 'p1', { apelido: 'Teste A', cfg: { n: [1, 2] } });
  v.igual(await loja.ler('perfis', 'p1'), { apelido: 'Teste A', cfg: { n: [1, 2] } }, 'gravar e ler');
  await loja.gravar('versoes', 'p1:0001', { n: 1 });
  await loja.gravar('versoes', 'p10:0001', { n: 2 });
  v.igual((await loja.listar('versoes', 'p1:')).map(([k]) => k), ['p1:0001'], 'listar pelo prefixo');
  // um put resolvido é lido por uma conexão nova aberta logo depois
  const ad2 = adaptadorIndexedDB(NOME);
  v.igual(await ad2.get('perfis', 'p1'), { apelido: 'Teste A', cfg: { n: [1, 2] } }, 'conexão nova lê o put resolvido');
  ad2.fechar();
  // lote: um put que não pode ser guardado aborta tudo
  let falhou = false;
  try {
    await loja.lote([
      { tipo: 'put', colecao: 'perfis', chave: 'p2', valor: { v: 1 } },
      { tipo: 'put', colecao: 'estado', chave: 'p2:x', valor: { f: () => 1 } },
    ]);
  } catch (e) { falhou = true; }
  v.ok(falhou, 'lote com valor impossível falha');
  v.igual(await loja.ler('perfis', 'p2'), undefined, 'lote que falhou não deixou nada');
  // lote certo grava em duas coleções
  await loja.lote([
    { tipo: 'put', colecao: 'perfis', chave: 'p3', valor: { v: 3 } },
    { tipo: 'del', colecao: 'perfis', chave: 'p1' },
  ]);
  v.igual([await loja.ler('perfis', 'p3'), await loja.ler('perfis', 'p1')], [{ v: 3 }, undefined], 'lote put e del');
  // blob guardado e lido
  await loja.gravar('midia', 'm1', { blob: new Blob(['abc'], { type: 'image/png' }) });
  const m = await loja.ler('midia', 'm1');
  v.ok(m.blob instanceof Blob && m.blob.size === 3, 'blob ida e volta');
  // gravação adiada chega ao banco depois do descarregar
  loja.gravarDepois('perfis', 'p4', { v: 4 });
  await loja.descarregar();
  const ad3 = adaptadorIndexedDB(NOME);
  v.igual(await ad3.get('perfis', 'p4'), { v: 4 }, 'descarregar grava no banco');
  ad3.fechar();
  ad.fechar();
  // banco que não abre no prazo
  const parado = { open: () => ({}) };
  const t0 = performance.now();
  let erro = '';
  try { await adaptadorIndexedDB('x', { prazoMs: 300, idb: parado }).get('perfis', 'p'); } catch (e) { erro = e.message; }
  v.ok(erro === 'banco-indisponivel' && performance.now() - t0 < 1000, 'banco parado lança banco-indisponivel no prazo');
  await apagarBanco(NOME);
});

for (const c of CASOS) linha(c);
document.getElementById('todos').addEventListener('click', () => rodar(CASOS));
const pedido = new URLSearchParams(location.search).get('caso');
if (pedido) rodar(CASOS.filter(c => pedido.split(',').includes(c.nome)));
