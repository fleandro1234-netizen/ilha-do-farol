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
    await Promise.race([w.__ilhaTeste.pronto, dormir(8000).then(() => { throw new Error('o app não ficou pronto em 8 s'); })]);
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
      e.dispatchEvent(new (w().PointerEvent)('pointerdown', op));
      e.dispatchEvent(new (w().PointerEvent)('pointerup', op));
      e.click();
      await dormir(30);
    },
    async segurar(t, ms) {
      const e = typeof t === 'string' ? await app.achar(t) : t;
      const op = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
      e.dispatchEvent(new (w().PointerEvent)('pointerdown', op));
      await dormir(ms);
      e.dispatchEvent(new (w().PointerEvent)('pointerup', op));
      e.click(); // o dedo de verdade solta um clique no fim
      await dormir(40);
    },
    async digitar(t, texto) {
      const e = typeof t === 'string' ? await app.achar(t) : t;
      e.focus(); e.value = texto;
      e.dispatchEvent(new (w().Event)('input', { bubbles: true }));
      e.dispatchEvent(new (w().Event)('change', { bubbles: true }));
      await dormir(20);
    },
    async pin(numeros) { for (const n of numeros) await app.tocar('pin-tecla-' + n); await app.tocar('pin-entrar'); await dormir(150); },
    async recarregar() {
      const antigo = w().__ilhaTeste;
      w().location.reload();
      await esperar(() => w().__ilhaTeste && w().__ilhaTeste !== antigo, 8000, 'recarregar');
      await Promise.race([w().__ilhaTeste.pronto, dormir(8000).then(() => { throw new Error('o app não ficou pronto em 8 s'); })]);
      await dormir(50);
    },
    rect: t => d().querySelector(sel(t)).getBoundingClientRect(),
    // Perfis publicados, modo do aparelho e PINs, pela API do modo de teste. Devolve { apelido: id }.
    async semear({ modo = 'profissional', perfis = [], pins = {} } = {}) {
      const T = w().__ilhaTeste;
      await T.api.definirModo(modo);
      for (const [papel, p] of Object.entries(pins)) await T.api.criarPin(papel, p);
      const ids = {};
      for (const p of perfis) {
        const id = await T.api.criarPerfil({ apelido: p.apelido, personagem: p.personagem || 'lume', partida: 'vazio' });
        await T.api.editarRascunho(id, r => { r.ferramentas.ligadas = [...p.ligadas]; if (p.mudar) p.mudar(r); });
        await T.api.descarregar();
        await T.api.publicar(id);
        ids[p.apelido] = id;
      }
      return ids;
    },
    texto: () => d().body.innerText,
    violacoes: () => w().__ilhaTeste.violacoes.length,
  };
  return app;
}

// Voz espiada (tarefa 33): o tocador e a voz do aparelho terminam na hora, sem som. Devolve os textos falados, na
// ordem (gravação do catálogo, do adulto ou voz do aparelho); falou.origens diz por onde cada fala saiu.
function espiarVoz(app) {
  const falou = [];
  falou.origens = [];
  Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', { configurable: true, value: function () {
    setTimeout(() => this.onended && this.onended(), 5);
    return Promise.resolve();
  } });
  Object.defineProperty(app.w.speechSynthesis, 'speak', { configurable: true, value: u => { setTimeout(() => u.onend && u.onend(), 5); } });
  app.T.observarFalas(f => { falou.push(f.texto); falou.origens.push(f); });
  return falou;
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
      try { const er = a.w.__ilhaTeste.erros || []; v.ok(er.length === 0, `0 erro de JavaScript em ${a.banco}` + (er.length ? ': ' + er.join(' | ').slice(0, 300) : '')); } catch (e) { /* quadro fechado */ }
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

/* ---------- Tarefa 6: foto reduzida no aparelho ---------- */
caso('foto', async v => {
  const { prepararFoto, dimensoesPelosBytes } = await import('/ilha/js/nucleo/midia-aparelho.js');
  // imagem de 8.000 x 6.000 px gerada pelo código (quadrados coloridos), nunca foto de gente
  const c = document.createElement('canvas');
  c.width = 8000; c.height = 6000;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = ['#2A7778', '#D8952A', '#86AACB', '#EEE7D3'][i % 4]; g.fillRect(i * 1000, 0, 1000, 6000); }
  const jpeg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.7))).arrayBuffer());
  c.width = 1; c.height = 1;
  // enfia um bloco EXIF (APP1) logo depois do FF D8, como o de uma foto de celular com GPS
  const dado = new TextEncoder().encode('Exif\u0000\u0000GPS-TESTE-123');
  const app1 = new Uint8Array([0xFF, 0xE1, 0, dado.length + 2, ...dado]);
  const comExif = new Uint8Array(jpeg.length + app1.length);
  comExif.set(jpeg.subarray(0, 2)); comExif.set(app1, 2); comExif.set(jpeg.subarray(2), 2 + app1.length);
  v.igual(dimensoesPelosBytes(comExif), { largura: 8000, altura: 6000 }, 'a original tem 8.000 x 6.000');
  let maiorPausa = 0, ultimo = performance.now();
  const batida = setInterval(() => { const a = performance.now(); maiorPausa = Math.max(maiorPausa, a - ultimo); ultimo = a; }, 16);
  const t0 = performance.now();
  const saida = await prepararFoto(new Blob([comExif], { type: 'image/jpeg' }));
  const ms = performance.now() - t0;
  clearInterval(batida);
  const b = new Uint8Array(await saida.arrayBuffer());
  v.igual(saida.type, 'image/jpeg', 'sai JPEG');
  v.igual(dimensoesPelosBytes(b), { largura: 1024, altura: 768 }, 'lado maior 1.024');
  let temApp1 = false;
  for (let i = 0; i + 1 < Math.min(b.length, 4096); i++) if (b[i] === 0xFF && b[i + 1] === 0xE1) temApp1 = true;
  v.ok(!temApp1, 'o JPEG gerado não tem o bloco EXIF (FF E1)');
  v.ok(!new TextDecoder().decode(b).includes('GPS-TESTE-123'), 'nada do EXIF original sobrou');
  v.ok(maiorPausa < 1500, `a página não travou (maior pausa ${Math.round(maiorPausa)} ms; redução em ${Math.round(ms)} ms)`);
  let recusa = '';
  try { await prepararFoto(new Blob([new TextEncoder().encode('<html>')], { type: 'image/png' })); } catch (e) { recusa = e.message; }
  v.igual(recusa, 'tipo-invalido', 'HTML com tipo image/png é recusado pelos bytes');
});

/* ---------- Tarefa 9: moldura, camadas e primeira tela ---------- */
const CONTADOR = 'teste-contador';
const valor = app => app.q('contador-valor') && app.q('contador-valor').textContent;
const cruza = (a, b) => !(a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left);

// Aceite 1: dois perfis com ferramentas diferentes; cada um mostra só as suas.
caso('painel', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', perfis: [
    { apelido: 'Teste A', ligadas: ['tesouro', CONTADOR] },
    { apelido: 'Teste B', personagem: 'tuca', ligadas: ['comoestou'] },
  ] });
  await app.recarregar();
  v.ok(app.visivel('tela-quem'), 'família com 2 perfis abre em "Quem vai usar?"');
  await app.tocar('quem-' + ids['Teste A']);
  await app.achar('abrir-tesouro');
  const botoesA = [...app.q('painel').querySelectorAll('button')].map(b => b.dataset.teste);
  v.igual(botoesA.sort(), ['abrir-' + CONTADOR, 'abrir-tesouro'].sort(), 'painel de A com 2 botões');
  v.ok(!app.existe('abrir-comoestou'), 'ferramenta de B não existe na página de A');
  app.T.telas.irPara('quem');
  await app.tocar('quem-' + ids['Teste B']);
  await app.achar('abrir-comoestou');
  const botoesB = [...app.q('painel').querySelectorAll('button')].map(b => b.dataset.teste);
  v.igual(botoesB, ['abrir-comoestou'], 'painel de B com 1 botão');
  v.ok(['tesouro', CONTADOR, 'rotina', 'preciso', 'voz', 'tempo', 'historias', 'passos', 'escolhas'].every(id => !app.existe('abrir-' + id)),
    'nenhum botão de ferramenta desligada existe na página');
});

caso('camadas', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR, 'comoestou', 'tesouro'] }] });
  await app.T.telas.trocarPerfil(ids['Teste A']);
  await app.d.fonts.ready; // a largura do botão muda quando a Lexend termina de carregar
  const r0 = app.rect('comunicar');
  const mesmo = r => Math.abs(r.x - r0.x) <= 1 && Math.abs(r.y - r0.y) <= 1 && Math.abs(r.width - r0.width) <= 1 && Math.abs(r.height - r0.height) <= 1;
  v.ok(!cruza(r0, app.rect('area')), 'o Comunicar não cruza a área no painel');
  for (const id of [CONTADOR, 'comoestou', 'tesouro']) {
    await app.tocar('inicio');
    await app.tocar('abrir-' + id);
    v.ok(mesmo(app.rect('comunicar')), 'Comunicar no mesmo lugar em ' + id);
    v.ok(!cruza(app.rect('comunicar'), app.rect('area')), 'Comunicar fora da área em ' + id);
  }
  await app.tocar('inicio');
  await app.tocar('abrir-' + CONTADOR);
  for (let i = 0; i < 3; i++) await app.tocar('contador-somar');
  await esperar(() => valor(app) === '3', 2000, 'contador 3');
  await app.tocar('comunicar');
  v.ok(app.q('camada-base').inert === true, 'camada de baixo inerte com o Comunicar aberto');
  v.ok(app.d.activeElement && (app.d.activeElement.dataset.teste || '').startsWith('comunicar-cartao-'), 'foco no primeiro cartão');
  v.ok(app.visivel('contador-valor') === false || app.q('camada-comunicar').hidden === false, 'Comunicar por cima');
  await app.tocar('comunicar');
  v.igual(valor(app), '3', 'contador continua 3 depois de fechar');
  v.ok(app.d.activeElement === app.q('comunicar'), 'foco de volta no botão Comunicar');
  // 'desmontar' sai do DOM; 'manter' fica montada e escondida
  await app.tocar('inicio');
  await app.tocar('abrir-comoestou');
  v.ok(!!app.d.querySelector('section[data-tela="comoestou"]'), 'Como Estou montado enquanto aberto');
  await app.tocar('inicio');
  v.ok(!app.d.querySelector('section[data-tela="comoestou"]'), 'Como Estou (desmontar) saiu do DOM');
  const contador = app.d.querySelector(`section[data-tela="${CONTADOR}"]`);
  v.ok(contador && contador.hidden, 'contador (manter) continua montado e escondido');
});

caso('tela-neutra', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }, { apelido: 'Teste B', ligadas: [CONTADOR] }] });
  await app.recarregar();
  v.ok(app.visivel('tela-neutra'), 'aparelho da profissional abre na tela neutra');
  v.ok(!app.texto().includes('Teste A') && !app.texto().includes('Teste B'), 'a tela neutra não mostra nenhum apelido');
  await app.T.telas.trocarPerfil(ids['Teste A']);
  await app.tocar('abrir-' + CONTADOR);
  app.T.adiantar(10 * 60 * 1000);
  await esperar(() => app.visivel('tela-neutra'), 2000, 'volta à neutra');
  v.ok(true, '10 min parado: volta à tela neutra');
  v.igual(app.d.querySelectorAll(`[data-perfil="${ids['Teste A']}"]`).length, 0, '0 nós de A depois da neutra');
  await app.T.telas.trocarPerfil(ids['Teste A']);
  await app.tocar('abrir-' + CONTADOR);
  await app.T.telas.trocarPerfil(ids['Teste B']);
  v.igual(app.d.querySelectorAll(`[data-perfil="${ids['Teste A']}"]`).length, 0, 'trocar de perfil deixa 0 nós do anterior');
  v.ok(app.d.querySelectorAll(`[data-perfil="${ids['Teste B']}"]`).length > 0, 'B montado');
});

caso('emergencia', async v => {
  const app = await v.abrirApp({ params: { parado: '1' } });
  await app.achar('camada-comunicar', 4000);
  const ms = app.w.performance.now() - app.T.inicio; // desde o começo do app (no aparelho, os arquivos saem do cache)
  v.ok(ms <= 3500, `Comunicar de emergência em ${Math.round(ms)} ms desde o começo do app (prazo de 3,5 s; com a carga dos arquivos, ${Math.round(app.w.performance.now())} ms)`);
  const cartoes = app.q('comunicar-cartoes').querySelectorAll('button');
  v.igual(cartoes.length, 6, '6 cartões fixos');
  await app.tocar('comunicar-cartao-ajuda');
  await esperar(() => app.q('legenda').textContent === 'Me ajuda', 2000, 'legenda');
  v.ok(true, 'o cartão fala (legenda "Me ajuda")');
  v.ok(app.visivel('aviso-adulto'), 'aviso ao adulto: não grava nada');
});

caso('segunda-janela', async v => {
  const app1 = await v.abrirApp({ banco: 'teste-segunda-janela' });
  const ids = await app1.semear({ perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  await app1.T.telas.trocarPerfil(ids['Teste A']);
  await app1.tocar('abrir-' + CONTADOR);
  await app1.tocar('contador-somar');
  await esperar(() => valor(app1) === '1', 2000, 'primeira janela 1');
  const app2 = await v.abrirApp({ banco: 'teste-segunda-janela', limpar: false });
  v.ok(app2.visivel('aviso-adulto') && /outra janela/.test(app2.q('aviso-adulto').textContent), 'segunda janela mostra o aviso');
  await app2.T.telas.trocarPerfil(ids['Teste A']);
  await app2.tocar('abrir-' + CONTADOR);
  await app2.tocar('contador-somar');
  await app2.T.loja.esperarGravacoes();
  v.igual(await app1.T.loja.ler('estado', ids['Teste A'] + ':' + CONTADOR), { n: 1 }, 'o toque na segunda janela não gravou');
  await app2.tocar('comunicar');
  v.ok(app2.visivel('camada-comunicar'), 'o Comunicar funciona na segunda janela');
  await app2.tocar('comunicar');
  await app2.segurar('adulto', 1700);
  v.ok(!app2.visivel('tela-pin') && /área do adulto/.test(app2.q('aviso-adulto').textContent), 'a segunda janela não abre o PIN nem a área do adulto (a trava de tentativas não ficaria gravada)');
});

// Tarefa 21 (pendência da Etapa 2): aparelho com dados de um formato maior que o do app. Nada vai ao disco e a área
// do adulto só mostra o aviso de atualizar (antes, o PIN abria o editor e o app velho gravava por cima do formato novo).
caso('formato-novo', async v => {
  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  await app.T.loja.gravar('aparelho', 'formato', 2);
  await app.recarregar();
  v.ok(app.visivel('aviso-adulto') && /versão mais nova/.test(app.q('aviso-adulto').textContent), 'aviso ao adulto: dados de uma versão mais nova');
  v.ok(app.visivel('camada-comunicar'), 'o Comunicar de emergência funciona');
  await app.segurar('adulto', 1700);
  await app.achar('area-so-leitura', 2000);
  v.ok(!app.visivel('tela-pin') && !app.existe('area-perfis') && !app.existe('novo-perfil') && !app.existe('editar-' + 'x'), 'a área do adulto só mostra o aviso: sem PIN, sem lista de perfis, sem editar');
  v.ok(app.visivel('so-leitura-procurar'), 'o aviso oferece procurar a versão nova da Ilha');
  await app.T.loja.gravar('aparelho', 'modo', 'familia');
  const escritas = app.T.espiao.chamadas.filter(c => c.op === 'put' || c.op === 'del' || c.op.startsWith('lote'));
  v.igual(escritas.length, 0, '0 escritas no banco depois de abrir com o formato novo (nem um gravar direto pela loja)');
  v.igual(await app.T.espiao.get('aparelho', 'formato'), 2, 'o formato gravado continua 2');
  v.igual(app.violacoes(), 0, '0 violações de CSP');
});

/* ---------- Tarefa 22: arquivo .ilha na família e "Esqueci o PIN" ---------- */
async function porArquivo(app, dataTeste, arquivos) {
  const input = await app.achar(dataTeste);
  const dt = new (app.w.DataTransfer)();
  for (const a of arquivos) dt.items.add(a);
  input.files = dt.files;
  input.dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  await dormir(50);
}
// o arquivo como o iPad entrega: sem tipo conhecido
const arquivoIlha = (app, bytes, nome) => new (app.w.File)([bytes], nome, { type: '' });

caso('familia-importa', async v => {
  // aparelho da profissional: exporta Teste A pela tela, em dois toques; o compartilhar do aparelho vira um espião
  const pro = await v.abrirApp({ banco: 'teste-familia-importa-pro' });
  const ids = await pro.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro', 'rotina'] }, { apelido: 'Teste B', ligadas: ['preciso'] }] });
  await pro.recarregar();
  let compartilhado = null;
  Object.defineProperty(pro.w.navigator, 'canShare', { configurable: true, value: d => !!(d && d.files && d.files.length) });
  Object.defineProperty(pro.w.navigator, 'share', { configurable: true, value: async d => { compartilhado = d.files[0]; } });
  await pro.segurar('adulto', 1700);
  await pro.pin('2468');
  await pro.tocar('exportar-' + ids['Teste A']);
  v.ok(pro.existe('exportar-preparar') && !pro.existe('exportar-compartilhar'), 'primeiro toque: só "Preparar arquivo"');
  await pro.tocar('exportar-preparar');
  const senha = (await pro.achar('exportar-senha', 10000)).textContent;
  v.ok(/^[a-z]+( [a-z]+){4}$/.test(senha), 'a senha de 5 palavras aparece na tela');
  await pro.tocar('exportar-compartilhar');
  await esperar(() => compartilhado, 3000, 'compartilhar');
  v.igual(compartilhado.name, 'Teste A.ilha', 'segundo toque: o compartilhar do aparelho recebe "Teste A.ilha"');
  const bytes = new Uint8Array(await compartilhado.arrayBuffer());
  v.igual([...bytes.subarray(0, 5)], [0x49, 0x4c, 0x48, 0x41, 1], 'o arquivo começa com ILHA, versão 1');
  v.igual(new DataView(bytes.buffer).getUint32(5), 600000, 'a exportação usa 600 mil voltas');
  v.igual(pro.violacoes(), 0, 'sem violação no aparelho da profissional');
  await v.fecharApps();

  // aparelho da família, novo
  const fam = await v.abrirApp({ banco: 'teste-familia-importa-fam' });
  await fam.segurar('adulto', 1700);
  await fam.tocar('modo-familia');
  await porArquivo(fam, 'receber-arquivo', [await pngDeTeste(fam, '#c33')]);
  await fam.digitar('receber-senha', senha);
  await fam.tocar('receber-abrir');
  await esperar(() => /não é da Ilha/.test(fam.q('receber-erro').textContent), 2000, 'não é da Ilha');
  v.ok(true, 'uma imagem no lugar do arquivo: "não é da Ilha", pelos bytes');
  await porArquivo(fam, 'receber-arquivo', [arquivoIlha(fam, bytes, 'Teste A.ilha')]);
  await fam.digitar('receber-senha', 'gato cachorro cavalo ovelha');
  await fam.tocar('receber-abrir');
  await esperar(() => /não abrem/.test(fam.q('receber-erro').textContent), 10000, 'senha errada');
  v.igual((await fam.T.loja.listar('perfis')).length, 0, 'senha errada: a frase aparece e nada é gravado');
  await fam.digitar('receber-senha', '  ' + senha.toUpperCase() + ' ');
  await fam.tocar('receber-abrir');
  await fam.achar('tela-pin', 10000);
  v.ok(/responsável/.test(fam.q('tela-pin').textContent), 'senha com maiúscula e espaço abre; em seguida, criar o PIN do responsável');
  await fam.pin('1357');
  await fam.pin('1357');
  await esperar(() => fam.T.telas.app.perfilId, 3000, 'perfil aberto');
  v.igual((await fam.T.api.listarPerfis()).map(p => [p.id, p.apelido]), [[ids['Teste A'], 'Teste A']], 'só Teste A chegou, com o mesmo id; Teste B não veio');
  v.igual(fam.T.telas.app.perfilId, ids['Teste A'], 'a criança já está no perfil Teste A');
  v.ok(!fam.visivel('area-adulto') && !fam.visivel('tela-pin'), 'a área do adulto fechou');
  v.ok(!!(await fam.T.loja.ler('aparelho', 'pin:responsavel')), 'PIN do responsável gravado');
  // o PIN novo abre a área da família, com "Abrir arquivo novo"
  await fam.segurar('adulto', 1700);
  await fam.pin('1357');
  await fam.tocar('faixa-area');
  await fam.pin('1357');
  await fam.achar('atualizar-perfil');
  v.ok(true, 'a área da família tem "Abrir arquivo novo"');
  v.igual(fam.violacoes(), 0, 'sem violação no aparelho da família');
}, { lento: true });

caso('esqueci-pin', async v => {
  // os arquivos saem de um aparelho de mentira, na memória desta página, com 100 mil voltas (o mínimo que a Ilha abre)
  const { criarLoja, adaptadorMemoria } = await import('/ilha/js/nucleo/loja.js');
  const P = await import('/ilha/js/nucleo/perfis.js');
  const { exportarPerfil } = await import('/ilha/js/nucleo/pacote.js');
  const origem = criarLoja(adaptadorMemoria());
  const A = await P.criarPerfil(origem, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const B = await P.criarPerfil(origem, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  await origem.descarregar();
  await P.publicar(origem, A);
  await P.publicar(origem, B);
  const SENHA_A = 'gato-cachorro-cavalo-ovelha';
  const SENHA_B = 'cavalo-ovelha-gato-cachorro';
  const bytesDe = async f => new Uint8Array(await f.arrayBuffer());
  const arqA = await bytesDe(await exportarPerfil(origem, A, SENHA_A, { iter: 100000 }));
  const arqB = await bytesDe(await exportarPerfil(origem, B, SENHA_B, { iter: 100000 }));

  // aparelho da família: recebe Teste A, PIN 1357, saldo 3
  const fam = await v.abrirApp();
  await fam.segurar('adulto', 1700);
  await fam.tocar('modo-familia');
  await porArquivo(fam, 'receber-arquivo', [arquivoIlha(fam, arqA, 'Teste A.ilha')]);
  await fam.digitar('receber-senha', SENHA_A);
  await fam.tocar('receber-abrir');
  await fam.achar('tela-pin', 10000);
  await fam.pin('1357');
  await fam.pin('1357');
  await esperar(() => fam.T.telas.app.perfilId === A, 3000, 'perfil A');
  for (let i = 0; i < 3; i++) await fam.T.telas.mudar('tesouro', 'darFicha', { faixaId: 'teste' });
  await esperar(async () => ((await fam.T.loja.ler('estado', A + ':tesouro')) || {}).saldo === 3, 2000, 'saldo 3');

  // esqueceu: o PIN errado 5 vezes trava; "Esqueci o PIN" continua lá
  await fam.segurar('adulto', 1700);
  for (let i = 0; i < 5; i++) await fam.pin('0000');
  await esperar(() => /Espere/.test(fam.q('pin-erro').textContent), 2000, 'espera');
  await fam.tocar('pin-esqueci');
  await fam.achar('esqueci-arquivo');
  // arquivo de outro perfil, com a senha certa dele: recusado
  await porArquivo(fam, 'esqueci-arquivo', [arquivoIlha(fam, arqB, 'Teste B.ilha')]);
  await fam.digitar('esqueci-senha', SENHA_B);
  await fam.tocar('esqueci-abrir');
  await esperar(() => /não está neste aparelho/.test(fam.q('esqueci-erro').textContent), 5000, 'outro perfil');
  v.ok(true, 'o arquivo de outro perfil (com a senha certa) é recusado');
  // o arquivo certo com a senha errada: nada muda
  await porArquivo(fam, 'esqueci-arquivo', [arquivoIlha(fam, arqA, 'Teste A.ilha')]);
  await fam.digitar('esqueci-senha', SENHA_B);
  await fam.tocar('esqueci-abrir');
  await esperar(() => /não abrem/.test(fam.q('esqueci-erro').textContent), 5000, 'senha errada');
  v.ok(!fam.existe('tela-pin'), 'senha errada: não chega a pedir PIN novo');
  // o arquivo certo com a senha certa: PIN novo
  await fam.digitar('esqueci-senha', SENHA_A);
  await fam.tocar('esqueci-abrir');
  await fam.achar('tela-pin', 5000);
  v.ok(/PIN novo/.test(fam.q('tela-pin').textContent), 'arquivo e senha certos: criar o PIN novo');
  await fam.pin('2468');
  await fam.pin('2468');
  await fam.achar('faixa', 3000);
  v.ok(true, 'o PIN novo já abre a faixa do adulto, sem esperar a trava');
  await fam.tocar('faixa-sair');
  await fam.segurar('adulto', 1700);
  await fam.pin('1357');
  v.ok(/errado/.test(fam.q('pin-erro').textContent), 'o PIN antigo não vale mais');
  await fam.pin('2468');
  await fam.achar('faixa', 3000);
  v.ok(true, 'o PIN novo vale');
  await fam.tocar('faixa-sair');
  v.igual((await fam.T.loja.ler('estado', A + ':tesouro')).saldo, 3, 'o saldo 3 continua');
  v.igual((await fam.T.api.listarPerfis()).map(p => p.apelido), ['Teste A'], 'conferir o arquivo de Teste B não importou nada');
  v.igual(fam.violacoes(), 0, 'sem violação');
}, { lento: true });

/* ---------- Tarefa 23: Minha Voz ---------- */
const palavrasDaBarra = app => [...app.q('voz-mensagem').querySelectorAll('[data-teste="voz-palavra"]')].map(n => n.textContent.trim());

caso('minha-voz', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['voz'], mudar: r => {
    r.comunicar.abre = 'voz';
    r.cfg.voz.principal[19] = { id: 'v-agua', texto: 'Água', figura: 'simbolo:agua', tipo: 'necessidade', voz: 'padrao' };
  } }] });
  await app.recarregar();
  await app.tocar('abrir-voz');
  await app.achar('voz-grade');
  const lugares = () => [...app.q('voz-grade').children].map(n => n.dataset.teste || 'vazia');
  const antes = lugares();
  v.igual(antes.length, 24, 'grade 4 x 6: 24 casas');
  v.igual(antes.slice(0, 4), ['voz-casa-v-eu', 'voz-casa-v-voce', 'voz-casa-v-quero', 'voz-casa-v-nao'], 'as palavras essenciais nas primeiras casas, na ordem');
  v.igual(antes.slice(20), ['vazia', 'vazia', 'vazia', 'vazia'], 'casas vazias guardam o lugar');
  // espião da voz do aparelho (as palavras não têm gravação: cada uma vai pela voz do aparelho)
  const falou = espiarVoz(app);

  app.T.espiao.chamadas.length = 0;
  await app.tocar('voz-casa-v-eu');
  await app.tocar('voz-casa-v-quero');
  await app.tocar('voz-pasta-p-brincar');
  await app.achar('voz-casa-v-bola');
  v.ok(!app.existe('voz-casa-v-eu'), 'a pasta abre por cima da principal');
  await app.tocar('voz-casa-v-brincar');
  await app.achar('voz-casa-v-eu');
  v.ok(true, 'depois da escolha na pasta, volta à principal');
  v.igual(palavrasDaBarra(app), ['Eu', 'Quero', 'Brincar'], 'a barra mostra EU QUERO BRINCAR, um toque por palavra');
  const escritas = app.T.espiao.chamadas.filter(c => c.op === 'put' || c.op === 'del' || c.op.startsWith('lote'));
  v.igual(escritas.length, 0, 'montar a mensagem não grava nada na loja');
  v.igual(lugares(), antes, 'nenhuma casa mudou de lugar');

  falou.length = 0;
  await app.tocar('voz-falar');
  await esperar(() => falou.length >= 3, 6000, 'as 3 palavras');
  v.igual(falou, ['Eu', 'Quero', 'Brincar'], '"Falar" com a voz gravada: palavra por palavra, na ordem');
  v.igual(app.q('legenda').textContent, 'Eu Quero Brincar', 'a legenda mostra a mensagem inteira');

  await app.tocar('voz-apagar');
  v.igual(palavrasDaBarra(app), ['Eu', 'Quero'], '"Apagar" tira a última');
  await app.tocar('inicio');
  await app.tocar('abrir-voz');
  v.igual(palavrasDaBarra(app), ['Eu', 'Quero'], 'sair e voltar: a mensagem continua (só na memória, com o app aberto)');
  await app.tocar('voz-limpar');
  v.igual(palavrasDaBarra(app), [], '"Limpar" esvazia a barra');

  // Comunicar que abre a Minha Voz: o primeiro nível é a prancha principal
  await app.tocar('comunicar');
  await app.achar('comunicar-cartao-v-eu');
  v.ok(app.existe('comunicar-cartao-v-agua') && !app.existe('comunicar-cartao-v-bola'), 'o Comunicar mostra a prancha principal, sem as pastas');
  await app.tocar('comunicar');

  // opções motoras: segurar 1 s para valer (desde a Etapa 6, E4, ficam na Aparência do perfil)
  await app.T.api.editarRascunho(ids['Teste A'], r => { r.aparencia.motor.segurarMs = 1000; });
  await app.T.api.descarregar();
  await app.T.api.publicar(ids['Teste A']);
  await app.recarregar();
  await app.tocar('abrir-voz');
  await app.segurar('voz-casa-v-sim', 800);
  v.igual(palavrasDaBarra(app), [], 'segurar 800 ms com 1.000 de limite não vale');
  await app.segurar('voz-casa-v-sim', 1150);
  v.igual(palavrasDaBarra(app), ['Sim'], 'segurar 1.150 ms vale uma vez');
  v.igual(app.violacoes(), 0, 'sem violação');
});

caso('minha-voz-tela-pequena', async v => {
  const app = await v.abrirApp({ largura: 375, altura: 667 });
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['voz'] }] });
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('editar-' + ids['Teste A']);
  await app.tocar('aba-voz');
  await app.achar('editor-voz');
  v.ok(!app.visivel('voz-tela-pequena'), '4 x 6 cabe no celular: sem aviso');
  const naPosicao = async () => {
    const r = await app.T.api.lerPerfil(ids['Teste A']);
    const g = r.rascunho.cfg.voz.grade;
    const p = r.rascunho.cfg.voz.principal;
    return ['v-eu', 'v-pare', 'v-sim', 'v-quem'].map(id => { const i = p.findIndex(c => c && c.id === id); return [Math.floor(i / g.colunas), i % g.colunas]; });
  };
  const antes = await naPosicao();
  app.q('voz-ed-linhas').value = '6';
  app.q('voz-ed-linhas').dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  app.q('voz-ed-linhas').dispatchEvent(new (app.w.Event)('input', { bubbles: true }));
  await esperar(async () => (await app.T.api.lerPerfil(ids['Teste A'])).rascunho.cfg.voz.grade.linhas === 6, 3000, '6 linhas');
  const colunas = await app.achar('voz-ed-colunas');
  colunas.value = '8';
  colunas.dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  colunas.dispatchEvent(new (app.w.Event)('input', { bubbles: true }));
  await esperar(async () => (await app.T.api.lerPerfil(ids['Teste A'])).rascunho.cfg.voz.grade.colunas === 8, 3000, '8 colunas');
  await esperar(() => app.visivel('voz-tela-pequena'), 3000, 'aviso de tela');
  v.ok(/tela maior/.test(app.q('voz-tela-pequena').textContent), '6 x 8 num quadro de 375 x 667: "esta prancha pede tela maior"');
  v.igual(await naPosicao(), antes, 'nenhuma palavra mudou de linha nem de coluna');
  v.igual(app.violacoes(), 0, 'sem violação');
});

/* ---------- Tarefa 24: Como Estou ---------- */
caso('como-estou', async v => {
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['comoestou'], mudar: r => {
    r.cfg.comoestou.coregulacao = 'TESTE-COREG-123';
    r.cfg.comoestou.estrategias[1].estados = ['triste'];
  } }] });
  await app.recarregar();
  const falou = espiarVoz(app);
  const escritas = () => app.T.espiao.chamadas.filter(c => c.op === 'put' || c.op === 'del' || c.op.startsWith('lote')).map(c => c.colecao + ':' + c.chave)
    .filter(k => k !== 'aparelho:tentativas'); // o PIN digitado para abrir a faixa conta as tentativas

  await app.tocar('abrir-comoestou');
  await app.achar('comoestou-estados');
  v.ok(!app.w.document.documentElement.outerHTML.includes('TESTE-COREG-123'), 'a co-regulação não chega à tela da criança (nem no HTML)');
  app.T.espiao.chamadas.length = 0;

  await app.tocar('comoestou-estado-feliz');
  await app.achar('comoestou-estrategias');
  v.ok(!app.existe('comoestou-estrategia-agua'), '"Beber água" ligada só ao triste não aparece no feliz');
  await app.tocar('comoestou-voltar');
  await app.achar('comoestou-estados');
  falou.length = 0;
  await app.tocar('comoestou-estado-triste');
  await app.achar('comoestou-estrategias');
  await esperar(() => falou.length >= 1, 3000, 'a fala do estado');
  await dormir(200);
  v.igual(falou, ['Eu estou triste.'], 'a Ilha fala só "Eu estou triste."');
  v.igual(app.q('legenda').textContent, 'Eu estou triste.', 'a legenda mostra a mesma frase');
  v.ok(app.existe('comoestou-estrategia-agua') && app.existe('comoestou-estrategia-pausa'), 'no triste: a estratégia dele e as gerais');

  // faixa do adulto: "Observei" não muda a tela da criança nem a frase; as duas marcas aparecem só na faixa
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa', 2000);
  await app.segurar('faixa-observei-triste', 1150);
  await esperar(() => app.existe('faixa-info') && app.q('faixa-info').textContent.includes('Observado pelo adulto: Triste'), 2000, 'a marca do adulto');
  const info = [...app.q('faixa-info').querySelectorAll('p')].map(p => p.textContent);
  v.igual(info, ['A criança escolheu: Triste', 'Observado pelo adulto: Triste'], 'a faixa mostra os dois caminhos, separados');
  v.igual(falou, ['Eu estou triste.'], 'a marca do adulto não vira fala');
  v.ok(!/Observ|criança escolheu/.test(app.q('legenda').textContent), 'nem legenda');
  v.ok(app.existe('comoestou-estrategias'), 'a tela da criança continua onde estava');
  v.igual(escritas(), [], 'escolher o estado e marcar o observado não grava nada na loja');

  // sair da ferramenta esquece tudo (aoSair = desmontar)
  await app.tocar('inicio');
  await app.tocar('abrir-comoestou');
  await app.achar('comoestou-estados');
  v.ok(!app.existe('comoestou-estrategias'), 'voltar do painel: a tela recomeça nos estados');
  await dormir(100);
  v.ok(!app.existe('faixa-info'), 'e as marcas foram esquecidas');

  // a co-regulação aparece para a família, atrás do PIN
  await app.tocar('faixa-area');
  await app.pin('1357');
  await app.achar('orientacao-comoestou-coregulacao', 3000);
  v.ok(app.q('orientacao-comoestou-coregulacao').textContent.includes('TESTE-COREG-123'), 'a família lê a co-regulação na área dela');
});

/* ---------- Tarefa 24: editor do Como Estou ---------- */
caso('como-estou-editor', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['comoestou'] }] });
  const A = ids['Teste A'];
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('editar-' + A);
  await app.tocar('aba-comoestou');
  await app.achar('editor-comoestou');
  // o editor grava o rascunho sem esperar: a leitura espera a gravação chegar
  const rascunho = async () => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg.comoestou; };
  const ate = (cond, msg) => esperar(async () => cond(await rascunho()), 3000, msg).then(() => true, () => false);
  v.ok(app.q('ce-ed-novo-estado').disabled, 'com 8 estados, "Acrescentar estado" desligado');
  await app.tocar('ce-ed-estr-0-estado-triste');
  v.ok(await ate(c => JSON.stringify(c.estrategias[0].estados) === '["triste"]', 'estratégia só do triste'), '"Fazer uma pausa" só para o triste');
  await app.tocar('ce-ed-tirar-3');
  v.ok(await ate(c => !c.estados.some(e => e.id === 'triste'), 'estado tirado'), 'tirar o estado "Triste"');
  v.igual((await rascunho()).estrategias[0].estados, [], 'e o id dele sai da estratégia (volta a valer para todos)');
  await app.digitar('ce-ed-coregulacao', 'TESTE-COREG-123');
  await app.digitar('ce-ed-cor-0', 'azul');
  v.ok(await ate(c => c.coregulacao === 'TESTE-COREG-123' && c.estados[0].cor === 'azul', 'co-regulação e cor'), 'co-regulação e cor gravadas no rascunho');
  for (let i = 0; i < 5; i++) if (!app.q('ce-ed-tirar-0').disabled) { await app.tocar('ce-ed-tirar-0'); await dormir(150); }
  v.ok(app.q('ce-ed-tirar-0').disabled, 'com 2 estados, "Tirar" desligado');
  v.ok(await ate(c => c.estados.length === 2, '2 estados'), 'o rascunho fica com 2 estados');
  v.igual(app.violacoes(), 0, 'sem violação');
});

/* ---------- Tarefas 27 a 29: editores das Minhas Histórias, do Passo a Passo e das Minhas Escolhas ---------- */
caso('editores-etapa4', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['historias', 'passos', 'escolhas', 'tesouro'], mudar: r => {
    r.cfg.tesouro.catalogo = [{ id: 'item-bola', texto: 'Bola', figura: 'simbolo:bola', custo: 3, disponivel: true, duracaoMin: 0 }];
  } }] });
  const A = ids['Teste A'];
  // uma gravação de mentira na primeira página e na primeira etapa de fábrica (para o texto mudado, no fim)
  await app.T.api.editarRascunho(A, r => {
    r.cfg.historias.historias[0].paginas[0].voz = 'midia:mtestevoz1';
    r.cfg.passos.sequencias[0].etapas[0].voz = 'midia:mtestevoz2';
  });
  await app.T.api.descarregar();
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('editar-' + A);
  const cfg = async id => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg[id]; };
  const ate = (id, cond, msg) => esperar(async () => cond(await cfg(id)), 3000, msg).then(() => true, () => false);

  // Minhas Histórias
  await app.tocar('aba-historias');
  await app.achar('editor-historias');
  v.ok(/Sem perguntas de prova/.test(app.q('hist-ed-regra').textContent), 'a regra da história fica no alto do editor');
  const antes = (await cfg('historias')).historias.length;
  await app.tocar('hist-ed-nova');
  await app.achar('hist-ed-pag-texto-0');
  v.ok(app.q('hist-ed-pag-tirar-0').disabled, 'história com 1 página: "Tirar" desligado');
  await app.digitar('hist-ed-pag-texto-0', 'Eu escovo os dentes.');
  v.ok(await ate('historias', c => c.historias.length === antes + 1 && c.historias[antes].titulo === 'História nova'
    && c.historias[antes].paginas[0].texto === 'Eu escovo os dentes.', 'história nova'), 'a história nova chega ao rascunho com o texto');
  v.igual(app.q('hist-ed-pag-conta-0').textContent, '20 de 200', 'o contador mostra 20 de 200');
  await app.tocar('hist-ed-pag-nova');
  await app.achar('hist-ed-pag-texto-1');
  v.ok(!app.q('hist-ed-pag-tirar-0').disabled, 'com 2 páginas, "Tirar" liga');
  await app.tocar('hist-ed-duplicar-0');
  v.ok(await ate('historias', c => c.historias.length === antes + 2 && / \(cópia\)$/.test(c.historias[1].titulo)
    && c.historias[1].id !== c.historias[0].id && c.historias[1].paginas.every((p, j) => p.id !== c.historias[0].paginas[j].id),
  'duplicar'), 'duplicar dá id novo à história e às páginas, com "(cópia)" no título');

  // Passo a Passo
  await app.tocar('aba-passos');
  await app.achar('editor-passos');
  await app.digitar('passos-ed-mostrar', 'atual');
  v.ok(await ate('passos', c => c.mostrar === 'atual', 'mostrar'), '"Só a etapa atual" gravado');
  const seqs = (await cfg('passos')).sequencias.length;
  await app.tocar('passos-ed-nova');
  await app.achar('passos-ed-etapa-texto-1');
  v.ok(app.q('passos-ed-etapa-tirar-0').disabled, 'sequência com 2 etapas: "Tirar" desligado');
  await app.digitar('passos-ed-etapa-texto-0', 'Pegar a escova.');
  v.ok(await ate('passos', c => c.sequencias.length === seqs + 1 && c.sequencias[seqs].etapas.length === 2
    && c.sequencias[seqs].etapas[0].texto === 'Pegar a escova.', 'sequência nova'), 'a sequência nova chega ao rascunho com 2 etapas');

  // Minhas Escolhas
  await app.tocar('aba-escolhas');
  await app.achar('editor-escolhas');
  await app.tocar('esc-ed-novo');
  await app.achar('esc-ed-opcao-texto-1');
  v.ok(app.q('esc-ed-opcao-tirar-0').disabled, 'quadro com 2 opções: "Tirar" desligado');
  const tesouro = app.q('esc-ed-opcao-tesouro-0');
  v.igual([...tesouro.options].map(o => o.textContent), ['Nenhum', 'Bola'], 'o campo do Tesouro lista "Nenhum" e os itens do catálogo');
  await app.digitar('esc-ed-opcao-tesouro-0', 'item-bola');
  const q = (await cfg('escolhas')).quadros.length - 1;
  v.ok(await ate('escolhas', c => c.quadros[q].titulo === 'Quadro novo' && c.quadros[q].opcoes[0].itemTesouro === 'item-bola', 'ligação'),
    'a opção fica ligada ao item do Meu Tesouro');

  // a fila do editor grava na ferramenta de quem a criou, mesmo quando a aba troca antes de ela rodar
  await app.tocar('aba-historias');
  await app.achar('hist-ed-orientacao');
  const orientacaoDosPassos = (await cfg('passos')).orientacao;
  const campoOrientacao = app.q('hist-ed-orientacao');
  campoOrientacao.value = 'Teste orientação das histórias';
  campoOrientacao.dispatchEvent(new app.w.Event('input', { bubbles: true }));
  app.q('aba-passos').click();
  v.ok(await ate('historias', c => c.orientacao === 'Teste orientação das histórias', 'orientação'),
    'trocar de aba logo depois de digitar: o texto vai para as Histórias');
  v.igual((await cfg('passos')).orientacao, orientacaoDosPassos, 'e o Passo a Passo fica como estava');

  // texto mudado numa página ou etapa com gravação: a gravação dizia o texto antigo e sai, com aviso
  const avisoDe = t => (app.existe(t) ? app.q(t).textContent : '');
  await app.tocar('aba-historias');
  await app.tocar('hist-ed-abrir-0');
  await app.achar('hist-ed-pag-voz-0-ouvir');
  await app.digitar('hist-ed-pag-texto-0', 'Teste A vai ao parque.');
  v.ok(await ate('historias', c => c.historias[0].paginas[0].texto === 'Teste A vai ao parque.' && c.historias[0].paginas[0].voz === 'padrao',
    'voz da página'), 'Histórias: texto mudado tira a gravação antiga da página');
  v.ok(/O texto mudou/.test(avisoDe('hist-ed-pag-voz-0-aviso')), 'Histórias: o aviso diz por quê');
  await app.tocar('aba-passos');
  await app.tocar('passos-ed-abrir-0');
  await app.achar('passos-ed-etapa-voz-0-ouvir');
  await app.digitar('passos-ed-etapa-texto-0', 'Teste A pega a mochila.');
  v.ok(await ate('passos', c => c.sequencias[0].etapas[0].texto === 'Teste A pega a mochila.' && c.sequencias[0].etapas[0].voz === 'padrao',
    'voz da etapa'), 'Passo a Passo: texto mudado tira a gravação antiga da etapa');
  v.ok(/O texto mudou/.test(avisoDe('passos-ed-etapa-voz-0-aviso')), 'Passo a Passo: o aviso diz por quê');
  v.igual(app.violacoes(), 0, 'sem violação');
});

/* ---------- Tarefa 25: impressão ---------- */
caso('imprimir', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso', 'voz', 'passos', 'escolhas', 'historias'] }] });
  const A = ids['Teste A'];
  await app.recarregar();
  // uma foto do perfil num cartão do Eu Preciso: ela tem de sair no papel, não o desenho de reserva
  await app.T.loja.gravar('midia', 'mfototeste1', { id: 'mfototeste1', dono: A, tipo: 'png', blob: await pngDeTeste(app, '#36c'), origem: 'adulto', licenca: '', identifica: false, criadoEm: Date.now() });
  await app.T.api.editarRascunho(A, r => { r.cfg.preciso.cartoes[0].figura = 'midia:mfototeste1'; });
  await app.T.api.descarregar();
  const impressos = [];
  Object.defineProperty(app.w, 'print', { configurable: true, value: () => {
    const n = app.d.querySelector('.impressao');
    impressos.push(n ? { classe: n.className, paginas: n.querySelectorAll('[data-teste="impressao-pagina"]').length,
      cartoes: n.querySelectorAll('.cartao-impresso').length, creditos: n.querySelectorAll('[data-teste="impressao-credito"]').length,
      titulos: [...n.querySelectorAll('h1')].map(h => h.textContent), rotulos: [...n.querySelectorAll('.cartao-impresso .rotulo')].map(r => r.textContent),
      paginasHistoria: [...n.querySelectorAll('.historia-impressa-pagina')].map(p => p.querySelector('.historia-impressa-numero').textContent),
      fotos: [...n.querySelectorAll('.cartao-impresso img')].filter(i => i.src.startsWith('blob:') && i.complete && i.naturalWidth > 0).length } : null);
  } });
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('editar-' + A);

  await app.tocar('aba-preciso');
  await app.achar('imprimir-preciso');
  const cartoes = (await app.T.api.lerPerfil(A)).rascunho.cfg.preciso.cartoes.filter(x => x.texto.trim() || x.figura).length;
  await app.digitar('imprimir-preciso-tamanho', '3');
  await app.tocar('imprimir-preciso');
  await esperar(() => impressos.length >= 1, 5000, 'o imprimir do Eu Preciso');
  v.igual(impressos[0] && impressos[0].classe, 'impressao cartao-3cm', 'Eu Preciso em 3 cm');
  v.igual(impressos[0] && impressos[0].fotos, 1, 'a foto do perfil já está carregada quando o imprimir abre');
  v.igual(impressos[0] && [impressos[0].paginas, impressos[0].cartoes, impressos[0].creditos], [1, cartoes, 1], 'uma página com todos os cartões e o crédito do ARASAAC');
  v.ok(!app.visivel('imprimir-preciso-safari'), 'fora do iPad instalado, sem o aviso do Safari');
  app.w.dispatchEvent(new (app.w.Event)('afterprint'));
  await dormir(50);
  v.ok(!app.d.querySelector('.impressao'), 'depois de imprimir, o nó de impressão sai da página');

  await app.tocar('aba-voz');
  await app.achar('imprimir-voz');
  await app.tocar('imprimir-voz');
  await esperar(() => impressos.length >= 2, 5000, 'o imprimir da Minha Voz');
  v.igual(impressos[1] && [impressos[1].classe, impressos[1].paginas, impressos[1].cartoes, impressos[1].creditos],
    ['impressao cartao-4cm', 2, 19, 2], 'a prancha principal (19 palavras) em 4 cm: 12 por página, 2 páginas, crédito nas duas');
  v.igual(impressos[1] && impressos[1].titulos, ['Minha Voz: Principal (1 de 2)', 'Minha Voz: Principal (2 de 2)'], 'título com a página');
  app.w.dispatchEvent(new (app.w.Event)('afterprint'));

  await app.tocar('aba-comunicar');
  await app.achar('imprimir-comunicar');
  await app.tocar('imprimir-comunicar');
  await esperar(() => impressos.length >= 3, 5000, 'o imprimir do Comunicar');
  v.ok(impressos[2] && impressos[2].cartoes >= 3, 'o painel rápido do Comunicar também imprime');
  app.w.dispatchEvent(new (app.w.Event)('afterprint'));

  // Etapa 6, E3: Passo a Passo, Minhas Escolhas e Minhas Histórias imprimem o item aberto no editor
  const cfg = (await app.T.api.lerPerfil(A)).rascunho.cfg;
  const depoisDe = async (n, quem) => {
    await esperar(() => impressos.length >= n, 5000, 'o imprimir de ' + quem);
    app.w.dispatchEvent(new (app.w.Event)('afterprint'));
    await dormir(50);
    v.ok(!app.d.querySelector('.impressao'), quem + ': depois de imprimir, o nó de impressão sai da página');
    return impressos[n - 1];
  };
  await app.tocar('aba-passos');
  await app.tocar('passos-ed-abrir-' + cfg.passos.sequencias.findIndex(s => s.id === 'q-maos'));
  await app.tocar('imprimir-passos');
  const passos = await depoisDe(4, 'Passo a Passo');
  v.igual(passos && [passos.classe, passos.paginas, passos.creditos, passos.titulos], ['impressao cartao-4cm rotulo-longo', 1, 1, ['Passo a Passo: Lavar as mãos']], 'a sequência aberta em 4 cm, numa página, com o rótulo longo');
  v.igual(passos && passos.rotulos, ['1. Abrir a torneira', '2. Molhar as mãos', '3. Passar sabão', '4. Esfregar', '5. Secar'], 'etapas numeradas, na ordem');

  await app.tocar('aba-escolhas');
  await app.tocar('esc-ed-abrir-0');
  await app.tocar('imprimir-escolhas');
  const escolhas = await depoisDe(5, 'Minhas Escolhas');
  v.igual(escolhas && escolhas.rotulos, ['Blocos', 'Bola', 'Desenhar', 'Massinha', 'Outro', 'Não quero'], 'o quadro com "Outro" e "Não quero" na folha');
  v.igual(escolhas && escolhas.classe, 'impressao cartao-4cm rotulo-longo', 'as opções também com o rótulo longo');

  await app.tocar('aba-historias');
  await app.tocar('hist-ed-abrir-' + cfg.historias.historias.findIndex(h => h.id === 'h-medico'));
  await app.achar('imprimir-historias');
  v.ok(!app.existe('imprimir-historias-tamanho'), 'a história não pergunta o tamanho do cartão');
  await app.tocar('imprimir-historias');
  const hist = await depoisDe(6, 'Minhas Histórias');
  v.igual(hist && [hist.classe, hist.paginas, hist.creditos, hist.cartoes], ['impressao impressao-historia', 3, 3, 0], '"Ir ao médico": 3 folhas, crédito nas 3');
  v.igual(hist && hist.paginasHistoria, [1, 2, 3, 4, 5, 6].map(i => 'página ' + i + ' de 6'), 'duas páginas da história por folha, na ordem');
  const estilo = [...app.d.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } })
    .filter(r => r.media && /print/.test(r.media.mediaText)).map(r => r.cssText).join(' ');
  v.ok(/\.moldura\s*\{[^}]*display:\s*none/.test(estilo), 'no papel, a moldura do app some');
  v.igual(app.violacoes(), 0, 'sem violação');
});

caso('como-estou-sem-estrategia', async v => {
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['comoestou'], mudar: r => {
    for (const s of r.cfg.comoestou.estrategias) s.estados = ['triste'];
  } }] });
  await app.recarregar();
  await app.tocar('abrir-comoestou');
  await app.achar('comoestou-estados');
  await app.tocar('comoestou-estado-feliz');
  const escolhido = await app.achar('comoestou-escolhido');
  v.ok(!app.existe('comoestou-estrategias'), 'estado sem estratégia: só o estado escolhido e o Voltar');
  v.ok(!/null/.test(escolhido.parentElement.textContent), 'nada de "null" escrito na tela da criança');
  v.igual(app.violacoes(), 0, 'sem violação');
});

caso('copia-restaurar', async v => {
  // a cópia sai de um aparelho de mentira, na memória desta página
  const { criarLoja, adaptadorMemoria } = await import('/ilha/js/nucleo/loja.js');
  const P = await import('/ilha/js/nucleo/perfis.js');
  const { exportarTudo } = await import('/ilha/js/nucleo/pacote.js');
  const origem = criarLoja(adaptadorMemoria());
  const C = await P.criarPerfil(origem, { apelido: 'Teste C', personagem: 'lume', partida: 'rotinaFichas' });
  await origem.descarregar();
  await P.publicar(origem, C);
  const SENHA = 'gato-cachorro-cavalo-ovelha';
  const [copia] = await exportarTudo(origem, SENHA, { iter: 100000 });
  const bytes = new Uint8Array(await copia.arrayBuffer());

  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'] }] });
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('abrir-aparelho');
  await app.tocar('abrir-copia');
  const tentar = async () => {
    await porArquivo(app, 'restaurar-arquivo', [arquivoIlha(app, bytes, 'Teste C.ilha')]);
    await app.digitar('restaurar-senha', SENHA);
    await app.tocar('restaurar-abrir');
    return app.achar('restaurar-ok-pergunta', 10000);
  };
  const pergunta = await tentar();
  v.ok(/Teste C: chega a este aparelho \(versão 1\)/.test(pergunta.textContent), 'antes de gravar, a tela diz o que muda');
  await app.tocar('restaurar-ok-nao');
  await esperar(() => /Nada foi restaurado/.test(app.q('restaurar-feito').textContent), 3000, 'cancelar');
  v.igual((await app.T.api.listarPerfis()).length, 1, '"Cancelar" não grava nada');
  await tentar();
  await app.tocar('restaurar-ok-sim');
  await esperar(async () => (await app.T.api.listarPerfis()).length === 2, 5000, 'restaurado');
  v.ok(true, 'com o sim, o perfil da cópia chega');
  const selos = await app.T.loja.ler('aparelho', 'selosCopia');
  v.igual(Array.isArray(selos) && selos.length, 1, 'o selo da cópia fica no aparelho (vale para o Esqueci o PIN)');
  v.igual(app.violacoes(), 0, 'sem violação');
});

caso('familia-arquivo-antigo', async v => {
  const { criarLoja, adaptadorMemoria } = await import('/ilha/js/nucleo/loja.js');
  const P = await import('/ilha/js/nucleo/perfis.js');
  const { exportarPerfil, exportarTudo } = await import('/ilha/js/nucleo/pacote.js');
  const origem = criarLoja(adaptadorMemoria());
  const A = await P.criarPerfil(origem, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  await origem.descarregar();
  await P.publicar(origem, A);
  const SENHA = 'gato-cachorro-cavalo-ovelha';
  const bytesDe = async f => new Uint8Array(await f.arrayBuffer());
  const arqV1 = await bytesDe(await exportarPerfil(origem, A, SENHA, { iter: 100000 }));
  await P.editarRascunho(origem, A, r => { r.cfg.tesouro.meta = 6; });
  await origem.descarregar();
  await P.publicar(origem, A);
  const arqV2 = await bytesDe(await exportarPerfil(origem, A, SENHA, { iter: 100000 }));
  const arqCopia = await bytesDe((await exportarTudo(origem, SENHA, { iter: 100000 }))[0]);

  const fam = await v.abrirApp();
  await fam.segurar('adulto', 1700);
  await fam.tocar('modo-familia');
  await porArquivo(fam, 'receber-arquivo', [arquivoIlha(fam, arqV2, 'Teste A.ilha')]);
  await fam.digitar('receber-senha', SENHA);
  await fam.tocar('receber-abrir');
  await fam.achar('tela-pin', 10000);
  await fam.pin('1357');
  await fam.pin('1357');
  await esperar(() => fam.T.telas.app.perfilId === A, 3000, 'perfil A');

  await fam.segurar('adulto', 1700);
  await fam.pin('1357');
  await fam.tocar('faixa-area');
  await fam.pin('1357');
  await fam.tocar('atualizar-perfil');
  const tentar = async bytes => {
    await porArquivo(fam, 'atualizar-arquivo', [arquivoIlha(fam, bytes, 'Teste A.ilha')]);
    await fam.digitar('atualizar-senha', SENHA);
    await fam.tocar('atualizar-abrir');
  };
  await tentar(arqV1);
  const pergunta = await fam.achar('atualizar-antigo-pergunta', 10000);
  v.ok(/versão 1 do perfil/.test(pergunta.textContent) && /versão 2, mais nova/.test(pergunta.textContent), 'o arquivo velho pergunta antes, com as duas versões');
  await fam.tocar('atualizar-antigo-nao');
  await esperar(() => /Nada mudou/.test(fam.q('atualizar-erro').textContent), 3000, 'manter');
  v.igual((await fam.T.api.lerPerfil(A)).ultimaVersao, 2, '"Manter" não muda o perfil');
  await tentar(arqV1);
  await fam.achar('atualizar-antigo-pergunta', 10000);
  await fam.tocar('atualizar-antigo-sim');
  await esperar(() => /voltou para a versão 1/.test(fam.q('atualizar-feito').textContent), 5000, 'voltou');
  v.igual((await fam.T.api.lerPerfil(A)).ultimaVersao, 1, 'com o sim, o perfil volta à versão 1');
  await tentar(arqCopia);
  await esperar(() => /cópia de segurança da profissional/.test(fam.q('atualizar-erro').textContent), 5000, 'cópia recusada');
  v.ok(true, 'a cópia de segurança não entra pelo "Abrir arquivo novo"');
  v.igual(fam.violacoes(), 0, 'sem violação');
});

/* ---------- Tarefa 27: Minhas Histórias ---------- */
caso('historias', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['historias'] }] });
  await app.recarregar();
  const falou = espiarVoz(app);
  const numero = () => app.q('historias-numero').textContent.trim();

  await app.tocar('abrir-historias');
  await app.achar('historias-estante');
  v.igual([...app.q('historias-estante').children].map(n => n.dataset.teste), ['historia-h-medico', 'historia-h-perder', 'historia-h-planos'], 'a estante com as 3 histórias de fábrica');
  await app.tocar('historia-h-medico');
  v.igual(numero(), '1 / 6', 'abre na primeira página');
  v.ok(!app.existe('historias-anterior') || app.q('historias-anterior').disabled, 'na primeira, ‹ desligado');
  await app.tocar('historias-proxima');
  await app.tocar('historias-proxima');
  v.igual(numero(), '3 / 6', '› avança');
  falou.length = 0;
  await app.tocar('historias-ouvir');
  await esperar(() => falou.length >= 1, 3000, 'a leitura da página');
  v.igual(falou, [app.q('historias-texto').textContent], '"Ouvir" lê o texto da página');

  await app.tocar('historias-voltar');
  await app.tocar('historia-h-perder');
  v.igual(numero(), '1 / 5', 'outra história começa na dela');
  await app.recarregar();
  await app.tocar('abrir-historias');
  await app.tocar('historia-h-medico');
  v.igual(numero(), '3 / 6', 'depois de recarregar, a história do médico continua na página 3');
  await app.tocar('historias-voltar');
  await app.tocar('historia-h-perder');
  v.igual(numero(), '1 / 5', 'e a outra na 1');
  const estado = await app.T.loja.ler('estado', ids['Teste A'] + ':historias');
  v.igual(estado, { 'h-medico': 2 }, 'a loja guarda só a página em que cada história parou (a que não saiu da página 1 nem entra)');

  for (let i = 0; i < 4; i++) await app.tocar('historias-proxima');
  await app.tocar('historias-fim');
  await app.achar('historias-estante');
  v.ok(true, 'o fim volta à estante');
  await app.tocar('historia-h-perder');
  v.igual(numero(), '1 / 5', 'depois do fim, recomeça da primeira');
});

/* ---------- Tarefa 28: Passo a Passo ---------- */
caso('passo-a-passo', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['passos'] }] });
  await app.recarregar();
  const numero = () => app.q('passos-numero').textContent.trim();

  await app.tocar('abrir-passos');
  await app.achar('passos-lista');
  await app.tocar('passos-q-maos');
  v.igual(numero(), '1 / 5', 'lavar as mãos: etapa 1 de 5');
  v.igual(app.q('passos-fileira').querySelectorAll('li').length, 5, 'a fileira mostra as 5 etapas');
  await app.tocar('passos-feito');
  v.igual(numero(), '2 / 5', '"Feito" avança');
  await app.recarregar();
  await app.tocar('abrir-passos');
  await app.tocar('passos-q-maos');
  v.igual(numero(), '2 / 5', 'depois de recarregar, continua na etapa 2');
  await app.tocar('passos-recomecar');
  v.igual(numero(), '1 / 5', '"Recomeçar" volta à 1');
  for (let i = 0; i < 5; i++) await app.tocar('passos-feito');
  await app.achar('passos-fim');
  v.ok(app.q('passos-fim').textContent.includes('Pronto.'), 'no fim, "Pronto."');
  const estado = await app.T.loja.ler('estado', ids['Teste A'] + ':passos');
  v.igual(estado, { 'q-maos': 0 }, 'a loja guarda só a etapa atual (de volta à 1), sem contagem nem hora');
  v.ok(!/conseguiu|sozinho|acert|vezes/i.test(app.texto()), 'nada de "conseguiu sozinho", acerto ou contagem na tela');

  await app.T.api.editarRascunho(ids['Teste A'], r => { r.cfg.passos.permitirPular = false; r.cfg.passos.permitirVoltar = false; r.cfg.passos.mostrar = 'atual'; });
  await app.T.api.descarregar();
  await app.T.api.publicar(ids['Teste A']);
  await app.recarregar();
  await app.tocar('abrir-passos');
  await app.tocar('passos-q-dentes');
  v.ok(!app.existe('passos-proxima') && !app.existe('passos-anterior'), 'sem pular e sem voltar: sem ‹ e ›');
  v.ok(!app.existe('passos-fileira'), '"Só a etapa atual": sem a fileira');
  v.ok(app.existe('passos-feito'), '"Feito" continua');
});

/* ---------- Tarefa 29: Minhas Escolhas ---------- */
caso('escolhas', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['escolhas', 'tesouro'], mudar: r => {
    r.familia.editarOpcoes = true;
    r.cfg.tesouro.catalogo = [{ id: 'item-bola', texto: 'Bola', figura: 'simbolo:bola', custo: 3, disponivel: true, duracaoMin: 0 },
      { id: 'item-livro', texto: 'Livro', figura: 'simbolo:livro', custo: 3, disponivel: true, duracaoMin: 0 }];
    r.cfg.escolhas.quadros = [{ id: 'k-teste', titulo: 'Teste A', arranjo: 'grade', outro: true, naoQuero: true, opcoes: [
      { id: 'o-bola', texto: 'Bola', figura: 'simbolo:bola', disponivel: true, itemTesouro: 'item-bola' },
      { id: 'o-blocos', texto: 'Blocos', figura: 'simbolo:blocos', disponivel: true, itemTesouro: null },
      { id: 'o-massinha', texto: 'Massinha', figura: 'simbolo:massinha', disponivel: false, itemTesouro: null },
      { id: 'o-sumiu', texto: 'Pipa', figura: null, disponivel: true, itemTesouro: 'item-que-saiu' }] }];
  } }] });
  await app.recarregar();
  const falou = espiarVoz(app);
  const tesouro = ids['Teste A'] + ':tesouro';
  const escritas = () => app.T.espiao.chamadas.filter(c => c.op === 'put' || c.op === 'del' || c.op.startsWith('lote'))
    .map(c => c.colecao + ':' + c.chave).filter(k => k !== 'aparelho:tentativas');

  await app.tocar('abrir-escolhas');
  await app.tocar('escolhas-quadro-k-teste');
  await app.achar('escolhas-opcoes');
  v.ok(!app.existe('escolhas-opcao-o-massinha'), 'opção indisponível não aparece');
  app.T.espiao.chamadas.length = 0;
  falou.length = 0;
  await app.tocar('escolhas-opcao-o-blocos');
  await esperar(() => falou.length >= 1, 3000, 'a frase');
  v.igual(falou, ['Eu escolho blocos.'], 'a criança ouve "Eu escolho blocos."');
  v.ok(app.visivel('cartao-grande'), 'e a opção aparece grande');
  await dormir(150);
  v.igual(escritas(), [], 'escolha sem ligação: nada vai para a loja');
  await app.tocar('escolhas-opcao-o-sumiu');
  await dormir(200);
  v.ok(escritas().every(k => k === 'estado:' + tesouro), 'item que saiu do catálogo: só o Tesouro é chamado');
  const antes = await app.T.loja.ler('estado', tesouro);
  v.ok(!antes || antes.escolhido === null, 'e o "Escolhi" não muda');
  await app.tocar('escolhas-opcao-o-bola');
  await esperar(async () => { const e = await app.T.loja.ler('estado', tesouro); return e && e.escolhido === 'item-bola'; }, 3000, 'o Escolhi do Tesouro');
  v.ok(escritas().every(k => k === 'estado:' + tesouro), 'a única gravação é a do Meu Tesouro');
  falou.length = 0;
  await app.tocar('escolhas-nao-quero');
  await esperar(() => falou.length >= 1, 3000, 'a recusa');
  v.igual(falou, ['Eu não quero.'], '"Não quero" fala "Eu não quero."');
  v.ok(app.existe('escolhas-opcoes'), 'e a criança continua no quadro, sem pedido de outra escolha');

  // faixa do adulto: desligar e ligar uma opção na hora
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa', 2000);
  await app.segurar('faixa-opcao-o-blocos', 1150);
  await esperar(() => !app.existe('escolhas-opcao-o-blocos'), 2000, 'Blocos sai');
  v.ok(true, 'a faixa desliga "Blocos" na hora');
  await app.segurar('faixa-opcao-o-blocos', 1150);
  await esperar(() => app.existe('escolhas-opcao-o-blocos'), 2000, 'Blocos volta');
  v.ok(true, 'e liga de novo');
  v.igual(escritas().filter(k => k !== 'estado:' + tesouro), [], 'ligar e desligar pela faixa não grava nada');

  await app.tocar('faixa-sair');
  await app.tocar('inicio');
  await app.tocar('abrir-tesouro');
  await app.achar('tesouro-escolhi');
  v.ok(app.q('tesouro-escolhi').textContent.includes('Bola'), 'o Meu Tesouro mostra "Bola" no Escolhi');
});

/* ---------- Etapa 6, E1: o adulto confirma a escolha (acolhe e dá uma ficha) ---------- */
caso('escolhas-confirmar', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['escolhas', 'tesouro'], mudar: r => {
    r.familia.editarOpcoes = true;
    r.cfg.tesouro.catalogo = [{ id: 'item-bola', texto: 'Bola', figura: 'simbolo:bola', custo: 3, disponivel: true, duracaoMin: 0 }];
    r.cfg.escolhas.quadros = [{ id: 'k-teste', titulo: 'Teste A', arranjo: 'grade', outro: true, naoQuero: true, opcoes: [
      { id: 'o-bola', texto: 'Bola', figura: 'simbolo:bola', disponivel: true, itemTesouro: 'item-bola' },
      { id: 'o-blocos', texto: 'Blocos', figura: 'simbolo:blocos', disponivel: true, itemTesouro: null }] }];
  } }] });
  await app.recarregar();
  const falou = espiarVoz(app);
  const chaveTesouro = ids['Teste A'] + ':tesouro';
  const saldo = async () => { const e = await app.T.loja.ler('estado', chaveTesouro); return e ? e.saldo : 0; };
  const escritas = () => app.T.espiao.chamadas.filter(c => c.op === 'put' || c.op === 'del' || c.op.startsWith('lote'))
    .map(c => c.colecao + ':' + c.chave).filter(k => k !== 'aparelho:tentativas');
  const confirmar = async () => {
    await esperar(() => !app.visivel('cartao-grande'), 5000, 'o cartão grande some');
    falou.length = 0;
    await app.segurar('faixa-confirmar-escolha', 1150);
    await esperar(() => falou.length >= 1, 3000, 'a fala do acolhimento');
  };

  await app.tocar('abrir-escolhas');
  await app.tocar('escolhas-quadro-k-teste');
  await app.achar('escolhas-opcoes');
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa', 2000);
  v.ok(!app.existe('faixa-confirmar-escolha'), 'a criança ainda não escolheu: não há botão de confirmar');

  await app.tocar('escolhas-opcao-o-blocos');
  await esperar(() => app.existe('faixa-confirmar-escolha'), 2000, 'o botão de confirmar aparece');
  v.ok(app.q('faixa-confirmar-escolha').textContent.includes('Confirmar: Blocos'), 'o botão diz "Confirmar: Blocos"');
  v.ok(!app.q('escolhas-opcao-o-blocos').classList.contains('confirmada'), 'antes de confirmar o cartão não tem a marca');
  v.igual(await saldo(), 0, 'saldo do Tesouro antes: 0');
  app.T.espiao.chamadas.length = 0;
  await confirmar();
  v.igual(falou, ['Eu escolho blocos.'], 'confirmar repete a fala que a criança já ouviu');
  v.ok(app.visivel('cartao-grande'), 'e mostra o cartão grande de novo');
  await esperar(() => app.q('escolhas-opcao-o-blocos').classList.contains('confirmada'), 2000, 'a marca');
  v.ok(app.q('escolhas-opcao-o-blocos').getAttribute('aria-label').includes('visto pelo adulto'), 'o aria-label diz que o adulto viu');
  v.ok(!app.q('escolhas-opcao-o-blocos').textContent.includes('✓'), 'a marca não é um sinal de certo');
  await esperar(async () => (await saldo()) === 1, 3000, 'a ficha');
  v.igual(await saldo(), 1, 'saldo do Tesouro depois: 1');
  v.igual(escritas().filter(k => k !== 'estado:' + chaveTesouro), [], 'a escolha não é gravada: só o estado do Tesouro');

  await confirmar();
  await dormir(300);
  v.igual(falou, ['Eu escolho blocos.'], 'confirmar de novo acolhe de novo');
  v.igual(await saldo(), 1, 'mas a mesma escolha não soma outra ficha');

  await app.tocar('escolhas-opcao-o-bola');
  await esperar(() => !app.q('escolhas-opcao-o-blocos').classList.contains('confirmada'), 2000, 'a marca sai com a escolha nova');
  await confirmar();
  await esperar(async () => (await saldo()) === 2, 3000, 'a ficha da escolha nova');
  v.igual(await saldo(), 2, 'escolha nova da criança libera nova ficha: 2');

  await app.tocar('escolhas-nao-quero');
  await esperar(() => (app.q('faixa-confirmar-escolha') || { textContent: '' }).textContent.includes('Entendi: Não quero'), 2000, 'o rótulo da recusa');
  v.ok(true, 'depois de "Não quero" o botão vira "Entendi: Não quero"');
  await confirmar();
  v.igual(falou, ['Eu não quero.'], 'a recusa confirmada repete "Eu não quero."');
  await esperar(async () => (await saldo()) === 3, 3000, 'a ficha da recusa');
  v.igual(await saldo(), 3, 'a recusa também soma uma ficha');
  v.ok(app.q('escolhas-nao-quero').classList.contains('confirmada'), 'o botão da recusa ganha a marca');

  await app.tocar('escolhas-outro');
  await esperar(() => (app.q('faixa-confirmar-escolha') || { textContent: '' }).textContent.includes('Entendi: Outro'), 2000, 'o rótulo do Outro');
  v.ok(true, 'depois de "Outro" o botão vira "Entendi: Outro"');
});

caso('virada-do-dia', async v => {
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  await app.recarregar();
  await app.tocar('abrir-' + CONTADOR);
  await app.tocar('contador-somar');
  await app.tocar('contador-somar');
  await esperar(() => valor(app) === '2', 2000, 'contador 2');
  const d = new Date(app.T.agora());
  const meiaNoite = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 1).getTime();
  app.T.adiantar(meiaNoite - app.T.agora());
  await esperar(() => valor(app) === '0', 3000, 'redesenho depois da virada');
  v.ok(true, 'virada do dia: viraDia chamado e a tela redesenhada (2 para 0)');
});

/* ---------- Tarefa 10: PIN na tela e faixa do adulto ---------- */
caso('adulto', async v => {
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  await app.recarregar();
  await app.tocar('abrir-' + CONTADOR);
  await app.segurar('adulto', 1000);
  v.ok(!app.visivel('tela-pin'), 'segurar Adulto 1.000 ms não abre o PIN');
  await app.segurar('adulto', 1700);
  v.ok(app.visivel('tela-pin'), 'segurar 1.600 ms abre o PIN');
  await app.pin('1357');
  await app.achar('faixa', 2000);
  v.ok(app.visivel('faixa-mais1'), 'faixa com o controle +1');
  await app.segurar('faixa-mais1', 300);
  await app.tocar('faixa-mais1');
  await dormir(200);
  v.igual(valor(app), '0', '+1 tocado rápido ou por 300 ms não muda');
  await app.segurar('faixa-mais1', 1150);
  await esperar(() => valor(app) === '1', 2000, '+1 segurado');
  v.ok(true, '+1 segurado 1.000 ms muda o contador');
  app.T.adiantar(10 * 60 * 1000 + 1000);
  await esperar(() => !app.visivel('faixa'), 2000, 'faixa some');
  v.ok(true, 'depois de 10 min a faixa some');
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa', 2000);
  await app.tocar('faixa-area');
  await app.achar('tela-pin');
  v.ok(!app.existe('area-adulto'), '"Área do adulto" na faixa pede o PIN de novo (não abre a área direto)');
  await app.tocar('pin-cancelar');
  await app.tocar('faixa-sair');
  v.ok(!app.visivel('faixa'), '"Sair" fecha na hora');
  await app.segurar('adulto', 1700);
  for (let i = 0; i < 5; i++) await app.pin('0000');
  await esperar(() => /Espere \d+ min \d+ s/.test(app.q('pin-erro').textContent), 2000, 'espera');
  v.ok(true, '5 PINs errados: a tela mostra a espera em minutos e segundos (' + app.q('pin-erro').textContent + ')');
});

/* ---------- Tarefa 11: área profissional ---------- */
caso('primeira-abertura', async v => {
  const app = await v.abrirApp();
  await app.segurar('adulto', 1700);
  await app.achar('modo-profissional');
  v.ok(app.existe('modo-familia'), 'pergunta o modo do aparelho');
  await app.tocar('modo-familia');
  await app.achar('receber-arquivo');
  v.igual(await app.T.loja.ler('aparelho', 'modo'), 'familia', 'grava o modo da família');
  v.ok(!app.q('receber-arquivo').hasAttribute('accept'), 'o seletor de arquivo não filtra por extensão (o iPad deixaria o .ilha cinza)');
  await app.tocar('receber-abrir');
  await esperar(() => /Escolha o arquivo/.test(app.q('receber-erro').textContent), 2000, 'sem arquivo');
  v.ok(true, '"Abrir" sem arquivo pede o arquivo');
  await app.tocar('area-fechar');
  await app.segurar('adulto', 1700);
  await app.achar('receber-arquivo');
  v.ok(true, 'família sem perfil volta a "Receber um perfil" sem pedir PIN');
  // outro aparelho: da profissional (fecha o primeiro quadro: a trava de escrita é da origem, e dois quadros abertos
  // ao mesmo tempo seriam duas janelas do mesmo aparelho)
  await v.fecharApps();
  const pro = await v.abrirApp({ banco: 'teste-primeira-abertura-pro' });
  await pro.segurar('adulto', 1700);
  await pro.tocar('modo-profissional');
  await pro.pin('2468');
  await pro.pin('2468');
  await pro.achar('novo-perfil');
  v.igual(await pro.T.loja.ler('aparelho', 'modo'), 'profissional', 'grava o modo da profissional');
  v.ok((await pro.T.loja.ler('aparelho', 'pin:profissional')).iter === 1000, 'PIN da profissional criado');
});

caso('perfis', async v => {
  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' } });
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('novo-perfil');
  await app.tocar('novo-criar');
  v.ok(app.visivel('novo-erro'), 'apelido vazio não cria');
  await app.digitar('novo-apelido', 'Teste A');
  await app.tocar('novo-personagem-tuca');
  app.q('novo-partida').value = 'rotinaFichas';
  app.q('novo-partida').dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  await app.tocar('novo-criar');
  await app.achar('editor');
  v.ok(true, '"Criar" abre o editor do perfil novo');
  await app.tocar('editor-voltar');
  await app.achar('area-perfis');
  const perfis = await app.T.api.listarPerfis();
  v.igual(perfis.map(p => [p.apelido, p.personagem, p.publicado]), [['Teste A', 'tuca', false]], 'perfil criado, ainda não publicado');
  const id = perfis[0].id;
  const reg = await app.T.api.lerPerfil(id);
  v.igual([...reg.rascunho.ferramentas.ligadas].sort(), ['preciso', 'rotina', 'tempo', 'tesouro'], '"Rotina e fichas" liga Tesouro, Rotina, Tempo e Eu Preciso');
  // duplicar
  await app.tocar('duplicar-' + id);
  await app.digitar('duplicar-apelido', 'Teste B');
  await app.tocar('duplicar-confirmar');
  await app.achar('area-perfis');
  v.igual((await app.T.api.listarPerfis()).map(p => p.apelido), ['Teste A', 'Teste B'], 'duplicar cria a cópia');
  // apagar: texto diferente não apaga
  await app.tocar('apagar-' + id);
  await app.digitar('apagar-apelido', 'Teste');
  await app.tocar('apagar-confirmar');
  v.ok(app.visivel('apagar-erro'), 'texto diferente: aviso');
  v.ok(!!(await app.T.api.lerPerfil(id)), 'texto diferente: nada apagado');
  await app.digitar('apagar-apelido', 'Teste A');
  await app.tocar('apagar-confirmar');
  await app.achar('area-perfis');
  v.ok(!(await app.T.api.lerPerfil(id)), 'com o apelido certo, apaga');
  v.igual((await app.T.api.listarPerfis()).map(p => p.apelido), ['Teste B'], 'sobra só a cópia');
});

caso('apagar-em-uso', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tempo', CONTADOR] }] });
  const A = ids['Teste A'];
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-' + CONTADOR);
  await app.tocar('contador-somar');
  await esperar(async () => (await app.T.loja.listar('estado', A + ':')).length > 0, 2000, 'estado gravado');
  // apagado pela "Área do adulto" com a criança ainda na tela
  await app.T.area.mostrarArea('profissional');
  await app.tocar('apagar-' + A);
  await app.digitar('apagar-apelido', 'Teste A');
  await app.tocar('apagar-confirmar');
  await app.achar('area-perfis');
  v.igual(app.T.telas.app.perfilId, null, 'o perfil apagado sai da tela');
  app.T.telas.fecharCamadaAdulto();
  app.T.adiantar(24 * 60 * 60 * 1000); // virada do dia com o app aberto
  await dormir(600);
  v.igual((await app.T.loja.listar('estado', A + ':')).length, 0, 'nada do perfil apagado volta a ser gravado');
  v.ok(app.visivel('tela-neutra'), 'fica a tela neutra');
});

/* ---------- Tarefas 12 e 13: editor, prévia, publicar, família e aparelho ---------- */
async function abrirEditorDe(app, id) {
  await app.T.area.mostrarArea('profissional');
  await app.tocar('editar-' + id);
  await app.achar('editor');
}
const botoesDoPainel = app => [...app.q('painel').querySelectorAll('button')].map(b => b.dataset.teste);

caso('publicar', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('aba-ferramentas');
  await app.tocar('ligar-tesouro');
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.ferramentas.ligadas.includes('tesouro'), 2000, 'rascunho');
  v.igual((await app.T.api.lerPerfil(A)).rascunho.ferramentas.ligadas.sort(), ['tesouro', CONTADOR].sort(), 'ligar uma ferramenta não liga as outras');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  v.igual(botoesDoPainel(app), ['abrir-' + CONTADOR], 'editar o rascunho não muda a tela da criança');
  await abrirEditorDe(app, A);
  await app.tocar('publicar');
  await app.achar('publicar-partes');
  v.ok(/Ferramentas/.test(app.q('publicar-partes').textContent), 'publicar mostra o que mudou (Ferramentas)');
  await app.tocar('publicar-confirmar');
  await app.achar('publicado-ok');
  v.igual(app.q('publicado-ok').textContent, 'Publicado: versão 2.', 'versão 2 publicada');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  v.igual(botoesDoPainel(app).sort(), ['abrir-tesouro', 'abrir-' + CONTADOR].sort(), 'depois de publicar, a criança vê o Tesouro');
  await abrirEditorDe(app, A);
  await app.tocar('aba-versoes');
  await app.tocar('restaurar-1');
  await app.tocar('publicar');
  await app.tocar('publicar-confirmar');
  await app.achar('publicado-ok');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  v.igual(botoesDoPainel(app), ['abrir-' + CONTADOR], 'restaurar a versão 1 e publicar: a criança vê a versão 1');
});

caso('previa', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('previa-crianca');
  await app.achar('faixa-previa');
  await app.tocar('abrir-' + CONTADOR);
  await app.tocar('contador-somar');
  await app.tocar('contador-somar');
  await esperar(() => valor(app) === '2', 2000, 'contador na prévia');
  v.igual(await app.T.loja.ler('estado', A + ':' + CONTADOR), undefined, 'tocar o contador na prévia não grava nada');
  await app.tocar('sair-previa');
  await app.achar('tela-pin');
  await app.tocar('pin-cancelar');
  v.ok(app.visivel('faixa-previa') && !app.existe('editor'), 'cancelar o PIN continua na prévia: sem PIN, nada de editor');
  await app.tocar('sair-previa');
  await app.pin('2468');
  await app.achar('editor');
  v.ok(true, '"Sair da prévia" com o PIN volta ao editor');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-' + CONTADOR);
  v.igual(valor(app), '0', 'a criança de verdade continua com 0');
});

caso('ocio-adulto', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  const A = ids['Teste A'];
  // área do adulto esquecida aberta
  await app.T.area.mostrarArea('profissional');
  await app.achar('area-perfis');
  app.T.adiantar(10 * 60 * 1000);
  await esperar(() => !app.visivel('camada-adulto') && app.visivel('tela-neutra'), 2000, 'área fechada');
  v.ok(true, 'área do adulto parada 10 min: fecha e volta à tela neutra');
  // editor esquecido aberto
  await abrirEditorDe(app, A);
  app.T.adiantar(9 * 60 * 1000);
  await dormir(400);
  v.ok(app.visivel('editor'), 'com 9 min parado, o editor continua aberto');
  app.T.adiantar(60 * 1000);
  await esperar(() => !app.visivel('camada-adulto') && app.visivel('tela-neutra'), 2000, 'editor fechado');
  v.ok(true, 'editor parado 10 min: fecha e volta à tela neutra');
  // prévia esquecida aberta
  await abrirEditorDe(app, A);
  await app.tocar('previa-crianca');
  await app.achar('faixa-previa');
  app.T.adiantar(10 * 60 * 1000);
  await esperar(() => !app.visivel('faixa-previa') && app.visivel('tela-neutra'), 2000, 'prévia fechada');
  v.ok(true, 'prévia parada 10 min: sai da prévia para a tela neutra');
  await app.segurar('adulto', 1700);
  await app.achar('tela-pin');
  v.ok(true, 'para entrar de novo, o PIN');
});

caso('erro-gravar', async v => {
  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  const ad = app.T.loja.adaptador;
  const putDeVerdade = ad.put;
  ad.put = () => Promise.reject(new Error('sem-espaco'));
  try {
    app.T.loja.gravarDepois('aparelho', 'teste-erro', { n: 1 });
    await app.T.loja.descarregar();
    await esperar(() => app.visivel('aviso-adulto'), 2000, 'aviso');
    v.ok(/Não deu para guardar a última mudança/.test(app.q('aviso-adulto').textContent), 'gravação adiada que falhou: aparece o aviso para o adulto');
  } finally { ad.put = putDeVerdade; }
});

caso('estados-vazios', async v => {
  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' } });
  const id = await app.T.api.criarPerfil({ apelido: 'Teste A', personagem: 'lume', partida: 'vazio' });
  await abrirEditorDe(app, id);
  await app.tocar('publicar');
  await app.achar('publicar-problemas');
  v.ok(/Ligue pelo menos uma ferramenta\./.test(app.q('publicar-problemas').textContent), 'perfil sem ferramenta não publica e diz "Ligue pelo menos uma ferramenta."');
  v.igual((await app.T.api.lerPerfil(id)).publicado, null, 'nada publicado');
});

caso('familia-permissoes', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('previa-responsavel');
  await app.tocar('abrir-' + CONTADOR);
  await app.achar('faixa');
  v.ok(app.visivel('faixa-mais1'), 'com darFicha ligado, o responsável vê o +1');
  await app.tocar('sair-previa');
  await app.pin('2468');
  await app.achar('editor');
  await app.tocar('aba-familia');
  await app.tocar('familia-darFicha');
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.familia.darFicha === false, 2000, 'permissão desligada');
  await app.tocar('previa-responsavel');
  await app.tocar('abrir-' + CONTADOR);
  await app.achar('faixa');
  v.ok(!app.existe('faixa-mais1'), 'desligado familia.darFicha: o +1 não aparece na faixa do responsável');
});

caso('aparelho', async v => {
  const app = await v.abrirApp();
  await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: [CONTADOR] }] });
  await app.T.area.mostrarArea('profissional');
  await app.tocar('abrir-aparelho');
  await app.achar('aparelho');
  v.ok(app.q('aparelho-creditos').textContent.includes('Pictogramas: Sergio Palao. Origem: ARASAAC (Governo de Aragão). Licença: CC BY-NC-SA.'), 'crédito do ARASAAC na tela de créditos');
  v.ok(/Usando \d+(\.\d{3})*,\d [MG]B de \d+(\.\d{3})*,\d [MG]B$/.test(app.q('aparelho-espaco').textContent), 'espaço usado, com vírgula: ' + app.q('aparelho-espaco').textContent);
  await app.digitar('apagar-tudo-frase', 'apagar tudo');
  await app.tocar('apagar-tudo-confirmar');
  v.ok(app.visivel('apagar-tudo-erro'), 'frase diferente: aviso');
  v.igual((await app.T.api.listarPerfis()).length, 1, 'frase diferente: nada apagado');
  const antigo = app.w.__ilhaTeste;
  await app.digitar('apagar-tudo-frase', 'APAGAR TUDO');
  await app.tocar('apagar-tudo-confirmar');
  await esperar(() => app.w.__ilhaTeste && app.w.__ilhaTeste !== antigo, 8000, 'recarga');
  await app.w.__ilhaTeste.pronto;
  const contagem = {};
  for (const c of ['aparelho', 'perfis', 'versoes', 'estado', 'midia']) contagem[c] = (await app.T.loja.listar(c)).map(([k]) => k);
  v.igual(contagem, { aparelho: ['formato'], perfis: [], versoes: [], estado: [], midia: [] }, 'depois de apagar tudo, o banco de teste está vazio (só o formato gravado na reabertura)');
});

/* ---------- Tarefa 14: símbolos ARASAAC e biblioteca ---------- */
async function pngDeTeste(app, cor) {
  const c = app.d.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = cor; g.fillRect(0, 0, 64, 64);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return new (app.w.File)([blob], 'quadrado.png', { type: 'image/png' });
}
async function porFoto(app, arquivo) {
  const input = await app.achar('biblioteca-arquivo');
  const dt = new (app.w.DataTransfer)();
  dt.items.add(arquivo);
  input.files = dt.files;
  input.dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
}
caso('biblioteca', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'] }, { apelido: 'Teste B', ligadas: ['preciso'] }] });
  const A = ids['Teste A'], B = ids['Teste B'];
  // a criança vê o pictograma nos cartões de fábrica
  await app.T.telas.trocarPerfil(A);
  await app.tocar('comunicar');
  const img = app.q('comunicar-cartao-agua').querySelector('img');
  v.ok(img && /simbolos\/agua\.webp$/.test(img.getAttribute('src')), 'o cartão Água mostra o pictograma ARASAAC');
  await app.tocar('comunicar');
  // escolher um símbolo pela busca sem acento
  await abrirEditorDe(app, A);
  await app.tocar('aba-comunicar');
  await app.tocar('rapido-0-figura-biblioteca');
  await app.achar('biblioteca');
  await app.digitar('biblioteca-busca', 'agua');
  await app.achar('biblioteca-simbolo-agua');
  v.ok(true, 'a busca "agua" acha "Água"');
  await app.tocar('biblioteca-simbolo-agua');
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.comunicar.cartoesRapidos[0].figura === 'simbolo:agua', 2000, 'figura escolhida');
  v.ok(true, 'o símbolo escolhido vai para o cartão no rascunho');
  // foto do perfil A, que identifica (padrão): fica só com A
  await app.tocar('rapido-1-figura-biblioteca');
  await app.tocar('biblioteca-aba-imagens');
  v.ok(app.q('biblioteca-identifica').checked === true, '"mostra uma criança" vem marcado');
  await app.digitar('biblioteca-origem', 'Teste origem');
  app.q('biblioteca-licenca').value = 'com autorização';
  app.q('biblioteca-licenca').dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  await porFoto(app, await pngDeTeste(app, '#2A7778'));
  await esperar(async () => (await app.T.loja.listar('midia')).length === 1, 4000, 'foto guardada');
  const [[idMidia, midia]] = await app.T.loja.listar('midia');
  v.igual([midia.dono, midia.identifica, midia.tipo], [A, true, 'jpeg'], 'a foto fica com dono Teste A, marcada como identificadora, recodificada em JPEG');
  v.igual([midia.origem, midia.licenca], ['Teste origem', 'com autorização'], 'de onde veio e a licença ficam com a foto, do jeito que o adulto preencheu');
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.comunicar.cartoesRapidos[1].figura === 'midia:' + idMidia, 2000, 'foto no cartão');
  v.ok(true, 'a foto mandada vira a figura do cartão');
  await app.tocar('rapido-2-figura-biblioteca');
  await app.tocar('biblioteca-aba-imagens');
  await app.achar('biblioteca-midia-' + idMidia);
  v.ok(true, 'a foto aparece em "Minhas imagens" de Teste A');
  await app.tocar('biblioteca-cancelar');
  // na biblioteca de B, a foto de A não aparece
  await app.tocar('editor-voltar');
  await app.tocar('editar-' + B);
  await app.achar('editor');
  await app.tocar('aba-comunicar');
  await app.tocar('rapido-0-figura-biblioteca');
  await app.tocar('biblioteca-aba-imagens');
  await dormir(200);
  v.ok(!app.existe('biblioteca-midia-' + idMidia), 'a imagem de Teste A não aparece na biblioteca de Teste B');
});

/* ---------- Tarefa 16: Eu Preciso e Comunicar ---------- */
caso('editor-preciso', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('aba-preciso');
  await app.achar('editor-preciso');
  await app.digitar('preciso-0-texto', 'Me ajuda aqui');
  await app.digitar('preciso-orientacao', 'TESTE-ORIENTACAO-123');
  await app.tocar('preciso-gesto');
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.cfg.preciso.orientacao === 'TESTE-ORIENTACAO-123', 2000, 'rascunho');
  const cfg = (await app.T.api.lerPerfil(A)).rascunho.cfg.preciso;
  v.igual([cfg.cartoes[0].texto, cfg.modalidades.includes('gesto')], ['Me ajuda aqui', false], 'o editor do Eu Preciso muda o cartão e as modalidades no rascunho');
  await app.tocar('publicar');
  await app.tocar('publicar-confirmar');
  await app.achar('publicado-ok');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-preciso');
  v.ok(/Me ajuda aqui/.test(app.q('preciso-cartoes').textContent), 'a criança vê o cartão novo depois de publicar');
  v.ok(!app.d.documentElement.outerHTML.includes('TESTE-ORIENTACAO-123'), 'a orientação escrita no editor não chega à criança');
});

/* ---------- Tarefa 32: gravação do adulto ---------- */
caso('gravar-voz', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'] }] });
  const A = ids['Teste A'];
  // microfone de mentira: o processador recebe os blocos que o teste empurra (48 kHz)
  let proc = null, negar = false;
  class CtxFalso {
    constructor() { this.sampleRate = 48000; this.destination = {}; this.state = 'running'; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { proc = { connect() {}, disconnect() {}, onaudioprocess: null }; return proc; }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
  }
  const ctxDeVerdade = app.w.AudioContext;
  app.w.AudioContext = CtxFalso;
  const pedir = async () => { if (negar) throw Object.assign(new Error('negado'), { name: 'NotAllowedError' }); return { getTracks: () => [{ stop() {} }] }; };
  if (app.w.navigator.mediaDevices) Object.defineProperty(app.w.navigator.mediaDevices, 'getUserMedia', { configurable: true, value: pedir });
  else Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: pedir } });
  // tocador espiado: o endereço tocado leva ao blob criado pelo app
  const blobs = new Map(), tocados = [], falou = [];
  const criarUrl = app.w.URL.createObjectURL.bind(app.w.URL);
  app.w.URL.createObjectURL = b => { const u = criarUrl(b); blobs.set(u, b); return u; };
  Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', { configurable: true, value: function () {
    tocados.push(this.src);
    setTimeout(() => this.onended && this.onended(), 5);
    return Promise.resolve();
  } });
  Object.defineProperty(app.w.speechSynthesis, 'speak', { configurable: true, value: u => { falou.push(u.text); setTimeout(() => u.onend && u.onend(), 5); } });
  // o silêncio que libera o som também passa pelo play: vale o maior blob tocado
  const tamanhoTocado = () => Math.max(-1, ...tocados.map(u => (blobs.get(u) ? blobs.get(u).size : -1)));
  const rascunho = async () => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg.preciso; };
  const falar1s = (valor = 0.3) => { for (let i = 0; i < 12; i++) proc.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4000).fill(valor) } }); };
  const avisoDe = n => (app.existe('preciso-' + n + '-voz-aviso') ? app.q('preciso-' + n + '-voz-aviso').textContent : '');
  // sessão de áudio do Safari, de mentira: o Chrome não tem
  const sessaoAudio = { type: 'playback' };
  Object.defineProperty(app.w.navigator, 'audioSession', { configurable: true, value: sessaoAudio });
  // o relógio dos 30 s fica com o teste: só o prazo de 30.000 ms é guardado em vez de agendado
  const agendarReal = app.w.setTimeout;
  let limite30 = null;
  app.w.setTimeout = (fn, ms, ...resto) => { if (ms === 30000) { limite30 = fn; return 0; } return agendarReal.call(app.w, fn, ms, ...resto); };
  const playEspiao = Object.getOwnPropertyDescriptor(app.w.HTMLMediaElement.prototype, 'play');
  try {
    await abrirEditorDe(app, A);
    await app.tocar('aba-preciso');
    await app.achar('preciso-0-voz-gravar');
    const cartao0 = (await rascunho()).cartoes[0];

    // gravar 1 s e parar: vira um WAV de 16 kHz (32.044 bytes) na mídia do perfil
    await app.tocar('preciso-0-voz-gravar');
    await app.achar('preciso-0-voz-parar');
    v.igual(sessaoAudio.type, 'play-and-record', 'durante a gravação, a sessão de áudio é a de gravar');
    app.d.body.dispatchEvent(new app.w.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true }));
    v.igual(sessaoAudio.type, 'play-and-record', 'um toque na tela durante a gravação não troca a sessão de áudio');
    falar1s();
    v.ok(app.q('preciso-0-voz-nivel').value > 0, 'a barrinha mostra o nível durante a gravação');
    await app.tocar('preciso-0-voz-parar');
    await esperar(async () => /^midia:/.test((await rascunho()).cartoes[0].voz), 3000, 'voz gravada no rascunho');
    v.igual(sessaoAudio.type, 'playback', 'depois de Parar, a sessão volta a tocar com o aparelho no silencioso');
    const id = (await rascunho()).cartoes[0].voz.slice(6);
    const m = await app.T.loja.ler('midia', id);
    v.igual([m.tipo, m.dono, m.blob.size], ['wav', A, 44 + 16000 * 2], 'a gravação é um WAV do perfil, 1 s a 16 kHz');
    await app.achar('preciso-0-voz-ouvir');
    tocados.length = 0;
    await app.tocar('preciso-0-voz-ouvir');
    await esperar(() => tocados.length >= 1, 2000, 'ouvir');
    v.igual(tamanhoTocado(), 44 + 16000 * 2, '"Ouvir" toca a gravação');

    // parar logo depois de gravar: nada é guardado
    await app.tocar('preciso-1-voz-gravar');
    await app.achar('preciso-1-voz-parar');
    await app.tocar('preciso-1-voz-parar');
    await app.achar('preciso-1-voz-aviso');
    v.ok(/curta demais/.test(app.q('preciso-1-voz-aviso').textContent), 'gravação curta: aviso');
    v.igual((await rascunho()).cartoes[1].voz, 'padrao', 'e o cartão fica com a voz que tinha');

    // microfone negado: aviso e o cartão não muda
    negar = true;
    await app.tocar('preciso-1-voz-gravar');
    await esperar(() => app.existe('preciso-1-voz-aviso') && /Sem acesso ao microfone/.test(app.q('preciso-1-voz-aviso').textContent), 2000, 'aviso');
    v.igual(app.q('preciso-1-voz-aviso').textContent, 'Sem acesso ao microfone. Fica a voz que já estava.', 'microfone negado: o aviso');
    v.igual((await rascunho()).cartoes[1].voz, 'padrao', 'microfone negado: o cartão continua com a voz que tinha');
    negar = false;

    // 1 s de silêncio: não vira gravação (o cartão ficaria mudo para a criança)
    await app.tocar('preciso-1-voz-gravar');
    await app.achar('preciso-1-voz-parar');
    falar1s(0);
    await app.tocar('preciso-1-voz-parar');
    await esperar(() => /Não deu para ouvir nada/.test(avisoDe(1)), 2000, 'aviso de gravação muda');
    v.ok(true, 'gravação em silêncio: aviso "Não deu para ouvir nada"');
    v.igual((await rascunho()).cartoes[1].voz, 'padrao', 'gravação em silêncio: o cartão fica com a voz que tinha');

    // publicado: a criança toca o cartão e ouve a gravação, não a voz do aparelho
    await app.tocar('publicar');
    await app.tocar('publicar-confirmar');
    await app.achar('publicado-ok');
    app.T.telas.fecharCamadaAdulto();
    await app.T.telas.trocarPerfil(A);
    await app.tocar('abrir-preciso');
    tocados.length = 0; falou.length = 0;
    await app.tocar('preciso-cartao-' + cartao0.id);
    await esperar(() => tocados.length >= 1, 3000, 'a criança ouve');
    v.igual(tamanhoTocado(), 44 + 16000 * 2, 'a criança ouve a gravação do adulto');
    v.igual(falou, [], 'e a voz do aparelho não fala');

    // o aparelho recusa a gravação do adulto: toca a gravação de fábrica do cartão, não a voz do aparelho
    const { chaveFala } = await import('../../ilha/js/nucleo/voz-chave.js');
    const gravadas = await (await fetch('/ilha/audio/falas.json')).json();
    v.ok(!!gravadas[chaveFala({ texto: cartao0.texto, quem: 'lume' })], '"' + cartao0.texto + '" tem gravação de fábrica');
    Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', { configurable: true, value: function () {
      tocados.push(this.src);
      const b = blobs.get(this.src);
      if (b && b.size === 44 + 16000 * 2) return Promise.reject(new Error('recusado'));
      setTimeout(() => this.onended && this.onended(), 5);
      return Promise.resolve();
    } });
    const origens = [];
    app.T.observarFalas(f => origens.push(f.origem));
    await dormir(300);
    tocados.length = 0; falou.length = 0;
    await app.tocar('preciso-cartao-' + cartao0.id);
    await esperar(() => origens.includes('catalogo') && tocados.length >= 2, 3000, 'a gravação de fábrica');
    await dormir(200);
    v.igual(origens, ['adulto', 'catalogo'], 'gravação do adulto recusada: segue para a gravação de fábrica');
    v.igual(falou, [], 'e a voz do aparelho não fala');
    app.T.observarFalas(null);
    Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', playEspiao);

    // Apagar gravação: o cartão volta à voz do perfil
    await abrirEditorDe(app, A);
    await app.tocar('aba-preciso');
    await app.tocar('preciso-0-voz-apagar');
    await esperar(async () => (await rascunho()).cartoes[0].voz === 'padrao', 2000, 'apagar');
    v.ok(true, '"Apagar gravação" volta o cartão à voz do perfil');
    // G5: a gravação já foi publicada, então fica no aparelho (Restaurar versão precisa dela) e a tela diz isso
    await esperar(() => /versão publicada/.test(avisoDe(0)), 2000, 'aviso da gravação publicada');
    v.ok(!!(await app.T.loja.ler('midia', id)), 'G5: gravação publicada não sai do aparelho no Apagar, e o aviso explica');

    // 30 s: a gravação para sozinha, fica guardada e a tela sai de "Parar"
    limite30 = null;
    await app.tocar('preciso-1-voz-gravar');
    await app.achar('preciso-1-voz-parar');
    await esperar(() => limite30, 2000, 'o relógio dos 30 s');
    falar1s();
    limite30();
    await esperar(async () => /^midia:/.test((await rascunho()).cartoes[1].voz), 3000, 'guardada nos 30 s');
    await esperar(() => /parou sozinha nos 30 segundos/.test(avisoDe(1)), 2000, 'aviso dos 30 s');
    v.ok(app.existe('preciso-1-voz-ouvir') && !app.existe('preciso-1-voz-parar'), 'nos 30 s: a gravação fica guardada, com aviso, e a tela mostra "Ouvir"');
    v.igual(sessaoAudio.type, 'playback', 'nos 30 s: a sessão de áudio volta a tocar');

    // texto mudado: a gravação dizia o texto antigo, então sai; o cursor fica no texto
    await app.tocar('preciso-0-voz-gravar');
    await app.achar('preciso-0-voz-parar');
    falar1s();
    await app.tocar('preciso-0-voz-parar');
    await esperar(async () => /^midia:/.test((await rascunho()).cartoes[0].voz), 3000, 'gravada de novo');
    await app.digitar('preciso-0-texto', 'Me ajuda agora');
    // a edição entra na fila do perfil: espera o texto novo chegar ao rascunho antes de conferir a voz
    await esperar(async () => (await rascunho()).cartoes[0].texto === 'Me ajuda agora', 3000, 'o texto novo no rascunho');
    const mudado = (await rascunho()).cartoes[0];
    v.igual([mudado.texto, mudado.voz], ['Me ajuda agora', 'padrao'], 'texto mudado: a gravação antiga sai e o cartão volta à voz do perfil');
    v.ok(/O texto mudou/.test(avisoDe(0)), 'texto mudado: o aviso diz por quê');
    const ativo = app.d.activeElement;
    v.igual(ativo && ativo.getAttribute('data-teste'), 'preciso-0-texto', 'texto mudado: o cursor continua no campo do texto');

    // Parar e Descer quase juntos: a gravação fica no cartão que gravou, mesmo que ele tenha mudado de lugar
    const cartao1 = (await rascunho()).cartoes[1];
    const antiga1 = cartao1.voz.slice(6); // a dos 30 s, nunca publicada
    await app.tocar('preciso-1-voz-gravar');
    await app.achar('preciso-1-voz-parar');
    falar1s();
    await Promise.all([app.tocar('preciso-1-voz-parar'), app.tocar('preciso-0-descer')]);
    await esperar(async () => { const c = (await rascunho()).cartoes.find(x => x.id === cartao1.id); return c && c.voz !== cartao1.voz; }, 3000, 'a gravação nova');
    const depois = (await rascunho()).cartoes;
    v.igual(depois.slice(0, 2).map(c => c.id), [cartao1.id, cartao0.id], 'Descer trocou os dois primeiros cartões');
    v.ok(/^midia:/.test(depois[0].voz), 'Parar e Descer juntos: a gravação nova está no cartão que gravou');
    v.igual(depois[1].voz, 'padrao', 'e o cartão que passou para o lugar dele continua sem gravação');
    // G5: gravar de novo por cima tira a gravação anterior do aparelho (ninguém mais usa)
    await esperar(async () => (await app.T.loja.ler('midia', antiga1)) === undefined, 2000, 'a gravação anterior sai');
    v.ok(true, 'G5: gravar de novo por cima apaga a gravação anterior do aparelho');
    // G5: Apagar uma gravação que nunca foi publicada tira o áudio do aparelho, sem aviso de versão
    const nova = depois[0].voz.slice(6);
    await app.tocar('preciso-0-voz-apagar');
    await esperar(async () => (await rascunho()).cartoes[0].voz === 'padrao', 2000, 'apagar a nova');
    await esperar(async () => (await app.T.loja.ler('midia', nova)) === undefined, 2000, 'a gravação nova sai');
    await dormir(100);
    v.ok(!/versão publicada/.test(avisoDe(0)), 'G5: Apagar gravação nunca publicada tira o áudio do aparelho, sem aviso de versão');
    v.igual(app.violacoes(), 0, 'sem violação');
  } finally {
    app.w.AudioContext = ctxDeVerdade;
    app.w.setTimeout = agendarReal;
    Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', playEspiao);
  }
});
// Etapa 6, G2: voz gravada em cada palavra da Minha Voz (gravar na casa, a criança ouve no toque e no Falar).
caso('minha-voz-gravar', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['voz'] }] });
  const A = ids['Teste A'];
  let proc = null;
  class CtxFalso {
    constructor() { this.sampleRate = 48000; this.destination = {}; this.state = 'running'; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { proc = { connect() {}, disconnect() {}, onaudioprocess: null }; return proc; }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
  }
  const ctxDeVerdade = app.w.AudioContext;
  app.w.AudioContext = CtxFalso;
  const pedir = async () => ({ getTracks: () => [{ stop() {} }] });
  if (app.w.navigator.mediaDevices) Object.defineProperty(app.w.navigator.mediaDevices, 'getUserMedia', { configurable: true, value: pedir });
  else Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: pedir } });
  const playEspiao = Object.getOwnPropertyDescriptor(app.w.HTMLMediaElement.prototype, 'play');
  Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', { configurable: true, value: function () {
    setTimeout(() => this.onended && this.onended(), 5);
    return Promise.resolve();
  } });
  const falou = [];
  Object.defineProperty(app.w.speechSynthesis, 'speak', { configurable: true, value: u => { falou.push(u.text); setTimeout(() => u.onend && u.onend(), 5); } });
  const prancha = async () => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg.voz; };
  const falar1s = () => { for (let i = 0; i < 12; i++) proc.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4000).fill(0.3) } }); };
  try {
    await abrirEditorDe(app, A);
    await app.tocar('aba-voz');
    await app.achar('editor-voz');
    await app.tocar('voz-ed-casa-0');
    await app.achar('voz-ed-voz-gravar');
    v.ok(/Falar a palavra ao tocar/.test(app.q('voz-ed-voz-bloco').textContent), 'o campo avisa que o toque na casa só fala com "Falar a palavra ao tocar"');
    await app.tocar('voz-ed-voz-gravar');
    await app.achar('voz-ed-voz-parar');
    falar1s();
    await app.tocar('voz-ed-voz-parar');
    await esperar(async () => /^midia:/.test((await prancha()).principal[0].voz), 3000, 'voz gravada na casa');
    const casa = (await prancha()).principal[0];
    const m = await app.T.loja.ler('midia', casa.voz.slice(6));
    v.igual([casa.id, m.tipo, m.dono], ['v-eu', 'wav', A], 'a casa "Eu" ganha a gravação: um WAV do perfil');
    await app.achar('voz-ed-voz-ouvir');

    // publicado: a criança toca a casa e ouve a gravação; no Falar, a gravada vai primeiro e a outra na voz de sempre
    await app.tocar('publicar');
    await app.tocar('publicar-confirmar');
    await app.achar('publicado-ok');
    app.T.telas.fecharCamadaAdulto();
    await app.T.telas.trocarPerfil(A);
    await app.tocar('abrir-voz');
    const ouvidas = [];
    app.T.observarFalas(f => ouvidas.push(f.origem + ':' + f.texto));
    await app.tocar('voz-casa-v-eu');
    await esperar(() => ouvidas.includes('adulto:Eu'), 3000, 'o toque na casa');
    v.ok(true, 'tocar a casa "Eu" toca a gravação do adulto');
    await app.tocar('voz-casa-v-quero');
    await dormir(400);
    ouvidas.length = 0; falou.length = 0;
    await app.tocar('voz-falar');
    await esperar(() => ouvidas.length + falou.length >= 2, 6000, 'o Falar');
    await dormir(200);
    v.igual(ouvidas[0], 'adulto:Eu', '"Falar": a palavra gravada toca a gravação');
    v.ok(ouvidas.includes('catalogo:Quero') || falou.includes('Quero'), '"Falar": a palavra sem gravação vai na voz de sempre');
    app.T.observarFalas(null);

    // texto mudado: a gravação dizia o texto antigo e sai, com aviso
    await abrirEditorDe(app, A);
    await app.tocar('aba-voz');
    await app.tocar('voz-ed-casa-0');
    await app.digitar('voz-ed-texto', 'Eu mesmo');
    const mudada = (await prancha()).principal[0];
    v.igual([mudada.texto, mudada.voz], ['Eu mesmo', 'padrao'], 'texto mudado: a casa volta à voz do perfil');
    await esperar(() => app.existe('voz-ed-voz-aviso') && /O texto mudou/.test(app.q('voz-ed-voz-aviso').textContent), 2000, 'o aviso');
    v.ok(true, 'texto mudado: o aviso diz por quê');
    v.igual(app.violacoes(), 0, 'sem violação');
  } finally {
    app.w.AudioContext = ctxDeVerdade;
    Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', playEspiao);
  }
});
// Microfone e tocador de mentira para os casos novos de voz: o processador recebe os blocos que o teste empurra
// (48 kHz) e o play só anota o endereço tocado.
function microfoneFalso(app) {
  let proc = null;
  class CtxFalso {
    constructor() { this.sampleRate = 48000; this.destination = {}; this.state = 'running'; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { proc = { connect() {}, disconnect() {}, onaudioprocess: null }; return proc; }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
  }
  const ctxDeVerdade = app.w.AudioContext;
  app.w.AudioContext = CtxFalso;
  const pedir = async () => ({ getTracks: () => [{ stop() {} }] });
  if (app.w.navigator.mediaDevices) Object.defineProperty(app.w.navigator.mediaDevices, 'getUserMedia', { configurable: true, value: pedir });
  else Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: pedir } });
  const playDeVerdade = Object.getOwnPropertyDescriptor(app.w.HTMLMediaElement.prototype, 'play');
  const tocados = [];
  Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', { configurable: true, value: function () {
    tocados.push(this.src);
    setTimeout(() => this.onended && this.onended(), 5);
    return Promise.resolve();
  } });
  return {
    tocados,
    falar1s: () => { for (let i = 0; i < 12; i++) proc.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4000).fill(0.3) } }); },
    devolver: () => { app.w.AudioContext = ctxDeVerdade; Object.defineProperty(app.w.HTMLMediaElement.prototype, 'play', playDeVerdade); },
  };
}

// Etapa 6, G3: reaproveitar uma gravação já feita no mesmo perfil (aponta a mesma mídia, não copia).
caso('reusar-voz', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'] }] });
  const A = ids['Teste A'];
  const mic = microfoneFalso(app);
  const rascunho = async () => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg.preciso; };
  try {
    await abrirEditorDe(app, A);
    await app.tocar('aba-preciso');
    await app.achar('preciso-0-voz-gravar');
    await dormir(300);
    v.ok(!app.existe('preciso-1-voz-reusar'), 'sem gravação no perfil: o botão de reaproveitar não aparece');
    const texto0 = (await rascunho()).cartoes[0].texto;
    await app.tocar('preciso-0-voz-gravar');
    await app.achar('preciso-0-voz-parar');
    mic.falar1s();
    await app.tocar('preciso-0-voz-parar');
    await esperar(async () => /^midia:/.test((await rascunho()).cartoes[0].voz), 3000, 'gravada');
    const id = (await rascunho()).cartoes[0].voz.slice(6);
    v.igual((await app.T.loja.ler('midia', id)).texto, texto0, 'a gravação guarda o texto do cartão');
    await app.achar('preciso-1-voz-reusar');
    v.ok(!app.existe('preciso-0-voz-reusar'), 'o cartão que já tem a gravação não oferece ela de novo');
    await app.tocar('preciso-1-voz-reusar');
    await app.achar('preciso-1-voz-reusar-lista');
    v.ok(app.q('preciso-1-voz-reusar-lista').textContent.includes(texto0 + ', 1 s'), 'a lista mostra o texto e a duração da gravação');
    mic.tocados.length = 0;
    await app.tocar('preciso-1-voz-reusar-' + id + '-ouvir');
    await esperar(() => mic.tocados.length >= 1, 2000, 'ouvir antes de usar');
    v.ok(true, 'dá para ouvir a gravação antes de usar');
    await app.tocar('preciso-1-voz-reusar-' + id + '-usar');
    await esperar(async () => (await rascunho()).cartoes[1].voz === 'midia:' + id, 2000, 'usar esta');
    const wavs = (await app.T.loja.listar('midia')).filter(([, m]) => m.tipo === 'wav');
    v.igual([(await rascunho()).cartoes[0].voz, wavs.length], ['midia:' + id, 1], '"Usar esta": os dois cartões apontam a mesma gravação, só uma no banco');
    // apagar no cartão 0: o cartão 1 ainda usa, o áudio fica
    await app.achar('preciso-0-voz-apagar');
    await app.tocar('preciso-0-voz-apagar');
    await esperar(async () => (await rascunho()).cartoes[0].voz === 'padrao', 2000, 'apagar no cartão 0');
    await dormir(300);
    v.ok(!!(await app.T.loja.ler('midia', id)), 'apagar no cartão 0 não tira o áudio que o cartão 1 usa');
    mic.tocados.length = 0;
    await app.achar('preciso-1-voz-ouvir');
    await app.tocar('preciso-1-voz-ouvir');
    await esperar(() => mic.tocados.length >= 1, 2000, 'o cartão 1 toca');
    v.ok(true, 'e o cartão 1 continua tocando');
    v.igual(app.violacoes(), 0, 'sem violação');
  } finally {
    mic.devolver();
  }
});
// Etapa 6, E4: as opções motoras são da criança (Aparência) e valem no Eu Preciso, no Passo a Passo, na Minha Voz e,
// só o "ignorar toque repetido", no Comunicar. Perfil publicado antes da 2.6.0 (motor na Minha Voz) segue valendo.
caso('motor', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso', 'passos', 'voz'], mudar: r => {
    r.aparencia.motor = { segurarMs: 0, ignorarRepetidoMs: 800, valerAoSoltar: false };
    r.cfg.passos.permitirPular = true;
  } }] });
  const A = ids['Teste A'];
  await app.recarregar();
  await app.T.telas.trocarPerfil(A);
  const falou = espiarVoz(app);
  const c0 = (await app.T.api.lerPerfil(A)).publicado.cfg.preciso.cartoes[0];
  // abrir a ferramenta fala o nome dela: conta só a fala do cartão
  const vezes = texto => falou.filter(x => x === texto).length;

  // Eu Preciso: dois toques rápidos falam uma vez; passado o tempo, o toque vale de novo
  await app.tocar('abrir-preciso');
  await app.tocar('preciso-cartao-' + c0.id);
  await app.tocar('preciso-cartao-' + c0.id);
  await dormir(200);
  v.igual(vezes(c0.texto), 1, 'Eu Preciso: o segundo toque em menos de 800 ms não conta');
  app.T.telas.irPara('painel');
  await dormir(900);
  await app.tocar('abrir-preciso');
  await app.tocar('preciso-cartao-' + c0.id);
  await esperar(() => vezes(c0.texto) === 2, 2000, 'o toque depois de 800 ms');
  v.ok(true, 'passado o tempo, o toque vale de novo');
  app.T.telas.irPara('painel');

  // Passo a Passo: o toque repetido no "Feito" não pula etapa
  await app.tocar('abrir-passos');
  await app.tocar('passos-q-maos');
  await app.tocar('passos-feito');
  await app.tocar('passos-feito');
  await dormir(400); // a tela redesenha depois de guardar: ler antes disso mede a corrida, não o toque
  v.igual(app.q('passos-numero').textContent.trim(), '2 / 5', 'Passo a Passo: dois toques rápidos no "Feito" avançam uma etapa');
  await dormir(900);
  await app.tocar('passos-proxima');
  await app.tocar('passos-proxima');
  await dormir(400);
  v.igual(app.q('passos-numero').textContent.trim(), '3 / 5', 'Passo a Passo: dois toques rápidos na seta de avançar pulam uma etapa só');
  app.T.telas.irPara('painel');

  // Comunicar com "segurar 1,5 s" ligado: o cartão fala na hora (lá só vale o toque repetido)
  await app.T.api.editarRascunho(A, r => { r.aparencia.motor = { segurarMs: 1500, ignorarRepetidoMs: 800, valerAoSoltar: true }; });
  await app.T.api.descarregar();
  await app.T.api.publicar(A);
  await app.T.telas.trocarPerfil(A);
  await dormir(900);
  falou.length = 0;
  await app.tocar('comunicar');
  const [pausa, ajuda] = ['pausa', 'ajuda'].map(i => app.q('comunicar-cartao-' + i).textContent.trim());
  await app.tocar('comunicar-cartao-pausa');
  await esperar(() => vezes(pausa) === 1, 2000, 'o Comunicar fala na hora');
  await app.tocar('comunicar-cartao-ajuda');
  await dormir(200);
  v.igual([vezes(pausa), vezes(ajuda)], [1, 0], 'Comunicar: fala na hora, sem segurar; o toque repetido em outro cartão não conta');
  await app.tocar('comunicar');

  // Minha Voz lê o mesmo valor: tocar rápido não vale, segurar 1,5 s e soltar vale
  await app.tocar('abrir-voz');
  await app.tocar('voz-casa-v-sim');
  v.igual(palavrasDaBarra(app), [], 'Minha Voz: tocar rápido não vale com "segurar 1,5 s"');
  await app.segurar('voz-casa-v-sim', 1600);
  v.igual(palavrasDaBarra(app), ['Sim'], 'Minha Voz: segurar 1,6 s e soltar vale uma vez');
  app.T.telas.irPara('painel');

  // perfil publicado antes da 2.6.0: o motor ainda está na Minha Voz e continua valendo
  const reg = await app.T.loja.ler('perfis', A);
  delete reg.publicado.aparencia.motor;
  reg.publicado.cfg.voz.motor = { segurarMs: 0, ignorarRepetidoMs: 800, valerAoSoltar: false };
  await app.T.loja.gravar('perfis', A, reg);
  await app.T.api.descarregar();
  await app.T.telas.trocarPerfil(A);
  await dormir(900);
  falou.length = 0;
  await app.tocar('abrir-preciso');
  await app.tocar('preciso-cartao-' + c0.id);
  await app.tocar('preciso-cartao-' + c0.id);
  await dormir(200);
  v.igual(vezes(c0.texto), 1, 'perfil antigo: o "ignorar repetido" da Minha Voz vale no Eu Preciso');
  app.T.telas.irPara('painel');

  // a aba Aparência mostra e grava os três campos (no modo da profissional, sem criança na tela, o Adulto abre a área)
  await app.recarregar();
  await app.segurar('adulto', 1700);
  await app.pin('2468');
  await app.tocar('editar-' + A);
  await app.tocar('aba-aparencia');
  await app.achar('ap-segurar');
  v.ok(app.existe('ap-repetido') && app.existe('ap-soltar'), 'os três campos estão na aba Aparência');
  v.ok(!app.existe('voz-ed-segurar'), 'e saíram do editor da Minha Voz');
  const faixa = app.q('ap-segurar');
  faixa.value = '500';
  faixa.dispatchEvent(new (app.w.Event)('input', { bubbles: true }));
  faixa.dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  await esperar(async () => (await app.T.api.lerPerfil(A)).rascunho.aparencia.motor.segurarMs === 500, 3000, 'segurar 500 no rascunho');
  v.ok(true, 'o campo grava no rascunho');
  v.igual(app.violacoes(), 0, 'sem violação');
});

// Etapa 6, G1: tela da família para gravar a voz de um cartão e ajustar volume e velocidade (só o que a profissional liberou).
// Revisão da 2.6.0: publicar pela tela da profissional também tira da camada da família a gravação de um cartão cujo
// texto mudou (antes só o arquivo novo tirava), e o áudio dela sai do aparelho; a do cartão que não mudou fica.
caso('familia-voz-publicar', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'], mudar: r => { r.familia.gravarVoz = true; } }] });
  const A = ids['Teste A'];
  await app.recarregar();
  const [c0, c1] = (await app.T.api.lerPerfil(A)).publicado.cfg.preciso.cartoes;
  const wav = new (app.w.Blob)([new Uint8Array(44 + 32000)], { type: 'audio/wav' });
  for (const m of ['mfam0', 'mfam1']) await app.T.loja.gravar('midia', m, { id: m, dono: A, tipo: 'wav', blob: wav, origem: 'adulto', licenca: '', identifica: false, criadoEm: Date.now() });
  await app.T.loja.gravar('estado', A + ':_voz', { cartoes: {
    ['preciso:' + c0.id]: { texto: c0.texto, voz: 'midia:mfam0' }, ['preciso:' + c1.id]: { texto: c1.texto, voz: 'midia:mfam1' } }, ajuste: {} });
  await app.T.api.editarRascunho(A, r => { r.cfg.preciso.cartoes[0].texto = c0.texto + ' agora'; });
  await app.T.api.descarregar();
  await abrirEditorDe(app, A);
  await app.tocar('publicar');
  await app.tocar('publicar-confirmar');
  await app.achar('publicado-ok');
  const camada = await app.T.loja.ler('estado', A + ':_voz');
  v.igual(Object.keys((camada && camada.cartoes) || {}), ['preciso:' + c1.id], 'sai a gravação do cartão de texto mudado; a do outro cartão fica');
  await esperar(async () => !(await app.T.loja.ler('midia', 'mfam0')), 3000, 'o áudio solto sair do aparelho');
  v.ok(!!(await app.T.loja.ler('midia', 'mfam1')), 'o áudio que a família ainda usa fica');
});
caso('familia-voz', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'], mudar: r => {
    r.cfg.preciso.cartoes[1].voz = 'calado';
  } }] });
  const A = ids['Teste A'];
  await app.recarregar();
  const mic = microfoneFalso(app);
  const camada = () => app.T.loja.ler('estado', A + ':_voz');
  const entrarNaArea = async () => {
    await app.segurar('adulto', 1700);
    await app.pin('1357');
    await app.tocar('faixa-area');
    await app.pin('1357');
    await app.achar('area-adulto');
  };
  try {
    // padrão da profissional: ajustar liberado, gravar não
    await entrarNaArea();
    await app.tocar('familia-voz-abrir-' + A);
    await app.achar('familia-voz-ajuste');
    v.ok(!app.existe('familia-voz-cartoes'), 'sem "gravar a voz" liberado, a tela não mostra os cartões');
    const faixa = app.q('familia-voz-volume');
    faixa.value = '0.5';
    faixa.dispatchEvent(new (app.w.Event)('input', { bubbles: true }));
    await esperar(async () => { const c = await camada(); return c && c.ajuste && c.ajuste.volume === 0.5; }, 2000, 'o volume da família');
    await app.tocar('familia-voz-voltar');
    await app.achar('area-adulto');
    await esperar(() => app.T.telas.app.perfil && app.T.telas.app.perfil.voz.volume === 0.5, 3000, 'o volume na tela da criança');
    v.ok(true, 'o volume que a família escolheu vale na tela da criança');
    const publicado = (await app.T.api.lerPerfil(A)).publicado;
    v.ok(publicado.voz.volume !== 0.5, 'e o perfil publicado continua com o volume da profissional');

    // a profissional libera gravar
    await app.T.api.editarRascunho(A, r => { r.familia.gravarVoz = true; });
    await app.T.api.descarregar();
    await app.T.api.publicar(A);
    const [c0, c1] = (await app.T.api.lerPerfil(A)).publicado.cfg.preciso.cartoes;
    await app.tocar('familia-voz-abrir-' + A);
    await app.achar('familia-voz-cartoes');
    v.ok(/só neste aparelho/.test(app.q('familia-voz-so-aqui').textContent), 'a tela avisa que as gravações da família ficam só neste aparelho');
    v.ok(app.existe('familia-voz-preciso-' + c1.id + '-travado') && !app.existe('familia-voz-preciso-' + c1.id + '-gravar'),
      'cartão que a profissional deixou sem voz fica travado, com aviso');
    await app.tocar('familia-voz-preciso-' + c0.id + '-gravar');
    await app.achar('familia-voz-preciso-' + c0.id + '-parar');
    mic.falar1s();
    await app.tocar('familia-voz-preciso-' + c0.id + '-parar');
    await esperar(async () => { const c = await camada(); return c && c.cartoes['preciso:' + c0.id]; }, 3000, 'a gravação da família');
    const id = (await camada()).cartoes['preciso:' + c0.id].voz.slice(6);
    const m = await app.T.loja.ler('midia', id);
    v.igual([m.tipo, m.dono], ['wav', A], 'a gravação da família é um WAV do perfil');
    v.igual((await app.T.api.lerPerfil(A)).publicado.cfg.preciso.cartoes[0].voz, 'padrao', 'o perfil publicado não muda: a gravação fica na camada da família');
    await app.achar('familia-voz-preciso-' + c0.id + '-ouvir');

    // a criança toca o cartão e ouve a gravação da família
    await app.tocar('familia-voz-voltar');
    await app.achar('area-adulto');
    app.T.telas.fecharCamadaAdulto();
    await app.tocar('abrir-preciso');
    const ouvidas = [];
    app.T.observarFalas(f => ouvidas.push(f.origem + ':' + f.texto));
    await app.tocar('preciso-cartao-' + c0.id);
    await esperar(() => ouvidas.includes('adulto:' + c0.texto), 3000, 'a criança ouve');
    v.ok(true, 'a criança toca o cartão e ouve a gravação da família');
    app.T.observarFalas(null);

    // arquivo novo da profissional com o mesmo cartão: a gravação da família continua
    const { exportarPerfil } = await import('../../ilha/js/nucleo/pacote.js');
    const SENHA = 'gato-cachorro-cavalo-ovelha';
    await app.T.api.editarRascunho(A, r => { r.cfg.tesouro.meta = 6; });
    await app.T.api.descarregar();
    await app.T.api.publicar(A);
    const bytes = new Uint8Array(await (await exportarPerfil(app.T.loja, A, SENHA, { iter: 100000 })).arrayBuffer());
    await entrarNaArea();
    await app.tocar('atualizar-perfil');
    await porArquivo(app, 'atualizar-arquivo', [arquivoIlha(app, bytes, 'Teste A.ilha')]);
    await app.digitar('atualizar-senha', SENHA);
    await app.tocar('atualizar-abrir');
    await esperar(() => app.existe('atualizar-feito') && /atualizado|chegou/.test(app.q('atualizar-feito').textContent), 10000, 'o arquivo novo');
    v.ok(!!(await app.T.loja.ler('midia', id)) && (await camada()).cartoes['preciso:' + c0.id].voz === 'midia:' + id,
      'arquivo novo com o mesmo cartão: a gravação da família continua');
    v.igual(app.T.telas.app.perfil.voz.volume, 0.5, 'e o volume da família também');
    v.igual(app.violacoes(), 0, 'sem violação');
  } finally {
    mic.devolver();
  }
});
// Etapa 6, S5: Como Estou com voz própria por estado e por estratégia (gravar, a criança ouve, apagar volta à de fábrica).
caso('comoestou-voz', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['comoestou'] }] });
  const A = ids['Teste A'];
  let proc = null;
  class CtxFalso {
    constructor() { this.sampleRate = 48000; this.destination = {}; this.state = 'running'; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { proc = { connect() {}, disconnect() {}, onaudioprocess: null }; return proc; }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
  }
  const ctxDeVerdade = app.w.AudioContext;
  app.w.AudioContext = CtxFalso;
  const pedir = async () => ({ getTracks: () => [{ stop() {} }] });
  if (app.w.navigator.mediaDevices) Object.defineProperty(app.w.navigator.mediaDevices, 'getUserMedia', { configurable: true, value: pedir });
  else Object.defineProperty(app.w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: pedir } });
  const falou = espiarVoz(app);
  const rascunho = async () => { await app.T.api.descarregar(); return (await app.T.api.lerPerfil(A)).rascunho.cfg.comoestou; };
  const falar1s = () => { for (let i = 0; i < 12; i++) proc.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4000).fill(0.3) } }); };
  const gravar = async dataTeste => {
    await app.tocar(dataTeste + '-gravar');
    await app.achar(dataTeste + '-parar');
    falar1s();
    await app.tocar(dataTeste + '-parar');
  };
  try {
    await abrirEditorDe(app, A);
    await app.tocar('aba-comoestou');
    await app.achar('ce-ed-voz-0-gravar');
    await app.achar('ce-ed-estr-voz-0-gravar');
    await gravar('ce-ed-voz-0');
    await esperar(async () => /^midia:/.test((await rascunho()).estados[0].voz), 3000, 'voz do estado gravada');
    await gravar('ce-ed-estr-voz-0');
    await esperar(async () => /^midia:/.test((await rascunho()).estrategias[0].voz), 3000, 'voz da estratégia gravada');
    const c1 = await rascunho();
    v.igual([c1.estados[0].palavra, c1.estrategias[0].texto], ['Calmo', 'Fazer uma pausa'], 'a gravação ficou no estado e na estratégia que gravaram');
    v.igual(c1.estados[1].voz, 'padrao', 'e os outros estados seguem com a voz do perfil');

    await app.tocar('publicar');
    await app.tocar('publicar-confirmar');
    await app.achar('publicado-ok');
    app.T.telas.fecharCamadaAdulto();
    await app.T.telas.trocarPerfil(A);
    await app.tocar('abrir-comoestou');
    await app.achar('comoestou-estados');
    falou.length = 0; falou.origens.length = 0;
    await app.tocar('comoestou-estado-calmo');
    await esperar(() => falou.origens.length >= 1, 3000, 'a criança ouve o estado');
    v.igual([falou[0], falou.origens[0].origem], ['Eu estou calmo.', 'adulto'], 'o estado fala a gravação do adulto');
    await app.achar('comoestou-estrategias');
    await app.tocar('comoestou-estrategia-pausa');
    await esperar(() => falou.origens.length >= 2, 3000, 'a criança ouve a estratégia');
    v.igual([falou[1], falou.origens[1].origem], ['Fazer uma pausa', 'adulto'], 'a estratégia fala a gravação do adulto');

    // apagar a gravação do estado: volta à gravação de fábrica
    await abrirEditorDe(app, A);
    await app.tocar('aba-comoestou');
    await app.tocar('ce-ed-voz-0-apagar');
    await esperar(async () => (await rascunho()).estados[0].voz === 'padrao', 2000, 'apagar');
    await app.tocar('publicar');
    await app.tocar('publicar-confirmar');
    await app.achar('publicado-ok');
    app.T.telas.fecharCamadaAdulto();
    await app.T.telas.trocarPerfil(A);
    await app.tocar('abrir-comoestou');
    await app.achar('comoestou-estados');
    const antes = falou.origens.length;
    await app.tocar('comoestou-estado-calmo');
    await esperar(() => falou.origens.length > antes, 3000, 'a criança ouve de novo');
    v.igual(falou.origens[antes].origem, 'catalogo', 'sem a gravação do adulto, o estado volta à gravação de fábrica');
    v.igual(app.violacoes(), 0, 'sem violação');
  } finally {
    app.w.AudioContext = ctxDeVerdade;
    app.T.observarFalas(null);
  }
});
/* ---------- Tarefa 33: falas fixas gravadas ---------- */
// O robô passa por todas as telas das Etapas 3 e 4 e toca tudo que fala frase de fábrica: nenhuma cai na voz do aparelho.
// Etapa 6, S1: a chave "Som de toque" agora toca. Conta os sons pelo observador do modo de teste.
caso('som-de-toque', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro'], mudar: r => {
    r.aparencia.somToque = true; r.voz.volume = 0.9;
    r.cfg.tesouro.catalogo = [{ id: 'bola', texto: 'Bola', figura: 'arte:estrela', custo: 1, disponivel: true, duracaoMin: 0 }];
    r.comunicar.cartoesRapidos.find(c => c.id === 'pausa').voz = 'calado';
  } }] });
  await app.recarregar();
  espiarVoz(app);
  const sons = [];
  app.T.observarEfeitos(e => sons.push(e));
  const conta = async (acao, esperado, nome) => { await dormir(200); const antes = sons.length; await acao(); await dormir(200); v.igual(sons.length - antes, esperado, nome); };
  // Etapa 6, S3: abrir a ferramenta agora fala o nome; o toque que começou uma fala não soa. O botão que não fala é o do catálogo.
  await conta(() => app.tocar('abrir-tesouro'), 0, 'abrir o Meu Tesouro fala o nome: 0 som de toque');
  await conta(() => app.tocar('tesouro-escolher'), 1, 'botão que não fala (Escolhi): 1 som de toque');
  await app.tocar('tesouro-catalogo-voltar');
  v.igual(JSON.stringify(sons.at(-1)), JSON.stringify({ tipo: 'toque', via: 'elemento' }), 'no computador (volume do elemento funciona) o toque sai por elemento, sem Web Audio');
  await app.tocar('inicio');
  await app.tocar('comunicar');
  await conta(() => app.tocar('comunicar-cartao-pausa'), 1, 'cartão Sem voz: 1 som de toque');
  await conta(() => app.tocar('comunicar-cartao-ajuda'), 0, 'cartão que fala: 0 som de toque (a fala responde ao toque)');
  await conta(async () => { const b = await app.achar('comunicar-cartao-pausa'); b.click(); b.click(); }, 1, 'dois toques seguidos (menos de 150 ms): 1 som');
  await app.tocar('comunicar');
  await conta(() => app.tocar('adulto'), 0, 'botão Adulto: 0 som');
  const T = app.T;
  await T.api.editarRascunho(ids['Teste A'], r => { r.aparencia.somToque = false; });
  await T.api.descarregar(); await T.api.publicar(ids['Teste A']);
  await app.recarregar();
  app.T.observarEfeitos(e => sons.push(e));
  await conta(() => app.tocar('abrir-tesouro'), 0, 'chave desligada: 0 som');
  await app.T.api.editarRascunho(ids['Teste A'], r => { r.aparencia.somToque = true; r.voz.volume = 0; });
  await app.T.api.descarregar(); await app.T.api.publicar(ids['Teste A']);
  await app.recarregar();
  app.T.observarEfeitos(e => sons.push(e));
  await conta(() => app.tocar('abrir-tesouro'), 0, 'volume 0: 0 som');
  app.T.observarEfeitos(null);
});

// 2.7.1: rotina toda feita na vista "um item por vez". Antes, o último Feito escrevia a palavra "null" na tela.
caso('rotina-toda-feita', async v => {
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['rotina'], mudar: r => {
    r.cfg.rotina.vista = 'umPorVez'; r.cfg.rotina.quemMarca = ['crianca'];
  } }] });
  await app.recarregar(); // um perfil só: o aparelho da família abre direto no painel dele
  await app.tocar('abrir-rotina');
  await app.achar('rotina-agora');
  let toques = 0;
  while (app.visivel('rotina-feito') && toques < 13) {
    const antes = app.q('rotina-agora').textContent;
    await app.tocar('rotina-feito');
    toques++;
    await esperar(() => !app.visivel('rotina-agora') || app.q('rotina-agora').textContent !== antes, 2000, 'o item seguinte');
  }
  v.ok(toques >= 2 && toques <= 12, 'marcou os itens do modelo de fábrica (' + toques + ')');
  await esperar(() => app.visivel('rotina-fim'), 2000, 'recado de fim');
  v.igual(app.q('rotina-fim').textContent, 'Tudo feito por hoje.', 'o recado de fim aparece');
  v.ok(!/null|undefined/.test(app.q('rotina').textContent), 'nada de "null" na tela: ' + app.q('rotina').textContent);
  v.ok(!app.visivel('rotina-agora') && !app.visivel('rotina-feito'), 'sem cartão e sem botão Feito');
});

// Etapa 6, S3: as 14 falas que existiam gravadas e nunca tocavam agora tocam, todas pela gravação do catálogo.
caso('falas-ferramentas', async v => {
  const app = await v.abrirApp();
  const NOMES = { tesouro: 'Meu Tesouro', rotina: 'Minha Rotina', preciso: 'Eu Preciso', voz: 'Minha Voz', comoestou: 'Como Estou', tempo: 'Meu Tempo', historias: 'Minhas Histórias', passos: 'Passo a Passo', escolhas: 'Minhas Escolhas' };
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: Object.keys(NOMES), mudar: r => {
    r.cfg.tesouro.catalogo = [{ id: 'bola', texto: 'Bola', figura: 'arte:estrela', custo: 1, disponivel: true, duracaoMin: 0 }];
    r.cfg.rotina.vista = 'agoraDepois'; r.cfg.rotina.quemMarca = ['crianca'];
    r.cfg.tempo.extensao.crianca = false;
  } }, { apelido: 'Teste B', ligadas: ['tempo', 'tesouro'], mudar: r => { r.cfg.tempo.som = 'desligado'; } }] });
  await app.recarregar();
  await app.tocar('quem-' + ids['Teste A']);
  const falou = espiarVoz(app);
  const ultima = () => falou.origens.at(-1);
  // painel e menu falam o nome da ferramenta, pela gravação do catálogo
  const nomes = [];
  for (const [id, nome] of Object.entries(NOMES)) {
    await app.tocar('inicio');
    const antes = falou.origens.length;
    await app.tocar('abrir-' + id);
    await esperar(() => falou.origens.length > antes, 2000, 'nome de ' + id);
    nomes.push(ultima());
    v.igual([ultima().texto, ultima().origem], [nome, 'catalogo'], 'painel: ' + id + ' fala o nome');
  }
  v.igual(new Set(nomes.map(n => n.texto)).size, 9, 'as 9 ferramentas dão 9 falas distintas');
  let antes = falou.origens.length;
  await app.tocar('menu-passos');
  await esperar(() => falou.origens.length > antes, 2000, 'nome pelo menu');
  v.igual([ultima().texto, ultima().origem], ['Passo a Passo', 'catalogo'], 'menu lateral: fala o nome');
  // Meu Tesouro: Quero trocar
  await app.tocar('menu-tesouro');
  await app.tocar('tesouro-escolher');
  await app.tocar('tesouro-item-bola');
  await app.T.telas.mudar('tesouro', 'darFicha', { faixaId: 'teste' });
  await app.achar('tesouro-trocar');
  antes = falou.origens.length;
  await app.tocar('tesouro-trocar');
  await esperar(() => falou.origens.length > antes, 2000, 'Quero trocar');
  v.igual([ultima().texto, ultima().origem], ['Quero trocar.', 'catalogo'], 'Meu Tesouro: Quero trocar. pela gravação');
  // Minha Rotina: Feito; Mudou. antes de Primeiro:
  await app.tocar('menu-rotina');
  await app.achar('rotina-agora');
  antes = falou.origens.length;
  await app.tocar('rotina-agora');
  await esperar(() => falou.origens.length > antes, 2000, 'Primeiro');
  v.igual(falou.slice(antes), ['Primeiro: acordar.'], 'item que não mudou: só "Primeiro: acordar."');
  const id0 = (await app.T.api.lerPerfil(ids['Teste A'])).publicado.cfg.rotina.modelos[0].itens[0].id;
  await app.T.telas.mudar('rotina', 'substituir', { id: id0, item: { texto: 'Brincar', figura: null } });
  await esperar(() => app.visivel('rotina-agora-mudou'), 2000, 'Mudou');
  antes = falou.origens.length;
  await app.tocar('rotina-agora');
  await esperar(() => falou.length >= antes + 2, 2000, 'Mudou. Primeiro');
  v.igual(falou.slice(antes), ['Mudou.', 'Primeiro: brincar.'], 'item que mudou: "Mudou." antes de "Primeiro: brincar."');
  v.igual(falou.origens.slice(antes).map(o => o.origem), ['catalogo', 'catalogo'], 'as duas pela gravação do catálogo');
  antes = falou.origens.length;
  await app.tocar('rotina-feito');
  await esperar(() => falou.origens.length > antes, 2000, 'Feito');
  v.igual([ultima().texto, ultima().origem], ['Feito.', 'catalogo'], 'botão Feito fala "Feito."');
  // Meu Tempo: aviso fala, Mais tempo fala, Sem som cala as falas (a legenda fica)
  await app.tocar('menu-tempo');
  await app.T.telas.mudar('tempo', 'comecar', { ms: 120000 });
  await app.achar('tempo-mais');
  antes = falou.origens.length;
  await app.tocar('tempo-mais');
  await esperar(() => falou.origens.length > antes, 2000, 'Mais tempo');
  v.igual([ultima().texto, ultima().origem], ['Eu quero mais tempo.', 'catalogo'], 'botão Mais tempo fala o pedido');
  antes = falou.origens.length;
  app.T.adiantar(59400); await dormir(30); app.T.adiantar(600); await dormir(30);
  await esperar(() => falou.slice(antes).includes('Falta pouco.'), 2000, 'aviso');
  v.igual(falou.origens.slice(antes).filter(o => o.texto === 'Falta pouco.').map(o => o.origem), ['catalogo'], 'o aviso fala "Falta pouco." pela gravação');
  // perfil com "Sem som": só a legenda
  app.T.telas.irPara('quem');
  await app.tocar('quem-' + ids['Teste B']);
  await app.tocar('abrir-tempo');
  await app.T.telas.mudar('tempo', 'comecar', { ms: 120000 });
  antes = falou.origens.length;
  app.T.adiantar(59400); await dormir(30); app.T.adiantar(600); await dormir(30);
  await esperar(() => app.q('legenda').textContent === 'Falta pouco.', 2000, 'legenda do aviso');
  v.ok(true, 'Sem som: a legenda "Falta pouco." aparece');
  app.T.adiantar(59400); await dormir(30); app.T.adiantar(600); await dormir(30);
  await esperar(() => app.q('legenda').textContent === 'Acabou o tempo.', 2000, 'legenda do fim');
  v.ok(true, 'Sem som: a legenda "Acabou o tempo." aparece');
  v.igual(falou.origens.slice(antes).filter(o => o.origem !== 'mudo').map(o => o.texto), [], 'Sem som: nenhuma das duas falas tocou (só a legenda)');
  v.igual(app.violacoes(), 0, 'sem violação');
});

caso('falas-fixas', async v => {
  const { frasesDeFabrica, padroesDeFabrica, SEM_GRAVACAO } = await import('../../ferramentas/frases_de_fabrica.mjs');
  const { estrategiasPara } = await import('../../ilha/js/ferramentas/comoestou.js');
  const fabrica = frasesDeFabrica();
  const { comoestou: ce, voz: vz, escolhas: es, historias: hi, passos: pa } = padroesDeFabrica();
  const app = await v.abrirApp();
  await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['comoestou', 'voz', 'escolhas', 'historias', 'passos'] }] });
  await app.recarregar();
  const falou = espiarVoz(app);

  await app.tocar('abrir-comoestou');
  const tocadas = new Set();
  for (const e of ce.estados.filter(x => x.palavra.trim())) {
    await app.tocar('comoestou-estado-' + e.id);
    for (const s of estrategiasPara(ce, e.id).filter(x => !tocadas.has(x.id))) { tocadas.add(s.id); await app.tocar('comoestou-estrategia-' + s.id); }
    await app.tocar('comoestou-voltar');
  }
  await app.tocar('inicio');

  await app.tocar('abrir-voz');
  for (const c of vz.principal.filter(Boolean)) await app.tocar('voz-casa-' + c.id);
  for (const pasta of vz.pastas) {
    for (const c of pasta.casas.filter(Boolean)) {
      if (!app.existe('voz-casa-' + c.id) || app.q('voz-pasta-' + pasta.id).getAttribute('aria-pressed') !== 'true') await app.tocar('voz-pasta-' + pasta.id);
      await app.tocar('voz-casa-' + c.id);
      if (app.existe('voz-limpar')) await app.tocar('voz-limpar');
    }
  }
  await app.tocar('inicio');

  await app.tocar('abrir-escolhas');
  for (const q of es.quadros.filter(x => x.opcoes.some(o => o.disponivel !== false && (o.texto.trim() || o.figura)))) {
    await app.tocar('escolhas-quadro-' + q.id);
    for (const o of q.opcoes.filter(x => x.disponivel !== false && x.texto.trim())) await app.tocar('escolhas-opcao-' + o.id);
    if (q.naoQuero) await app.tocar('escolhas-nao-quero');
    if (q.outro) await app.tocar('escolhas-outro');
    await app.tocar('escolhas-voltar');
  }
  await app.tocar('inicio');

  await app.tocar('abrir-historias');
  for (const h of hi.historias.filter(x => x.ativa)) {
    await app.tocar('historia-' + h.id);
    const paginas = h.paginas.filter(x => x.texto.trim() || x.figura);
    for (let j = 0; j < paginas.length; j++) {
      await app.tocar('historias-ouvir');
      if (j < paginas.length - 1) {
        await app.tocar('historias-proxima');
        await esperar(() => app.q('historias-numero').textContent.startsWith((j + 2) + ' '), 2000, 'página ' + (j + 2));
      }
    }
    await app.tocar('historias-voltar');
  }
  await app.tocar('inicio');

  await app.tocar('abrir-passos');
  for (const s of pa.sequencias) {
    await app.tocar('passos-' + s.id);
    const n = s.etapas.filter(x => x.texto.trim() || x.figura).length;
    for (let j = 0; j < n; j++) {
      await esperar(() => app.q('passos-numero').textContent.startsWith((j + 1) + ' '), 2000, 'etapa ' + (j + 1));
      await app.tocar('passos-ouvir');
      await app.tocar('passos-feito');
    }
    await app.tocar('passos-voltar');
  }
  await esperar(() => falou.length >= fabrica.length, 5000, 'as falas');

  const naVozDoAparelho = falou.origens.filter(o => o.origem === 'aparelho').map(o => o.texto).sort();
  v.igual(naVozDoAparelho, [...SEM_GRAVACAO].sort(), 'na voz do aparelho, só as falas fixas sem gravação aprovada (nenhuma desde a 2.7.0)');
  const doCatalogo = new Set(falou.origens.filter(o => o.origem === 'catalogo').map(o => o.texto));
  v.igual(fabrica.map(f => f.texto).filter(t => !doCatalogo.has(t) && !SEM_GRAVACAO.includes(t)), [],
    `as ${fabrica.length - SEM_GRAVACAO.length} frases de fábrica gravadas tocaram com a gravação do catálogo`);
  v.igual(app.violacoes(), 0, 'sem violação');
});

// Aceite 5 (a parte "sem internet" roda em __aceite.conferirSemInternet, com o servidor parado).
caso('comunicar', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [
    { apelido: 'Teste A', ligadas: [CONTADOR, 'preciso'] },
    { apelido: 'Teste B', ligadas: [CONTADOR], mudar: r => { r.aparencia.cartaoGrandeMs = 0; } },
  ] });
  await app.T.telas.trocarPerfil(ids['Teste A']);
  await app.tocar('abrir-' + CONTADOR);
  v.igual(valor(app), '0', 'contador falso em 0');
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-naoQuero');
  v.ok(app.visivel('cartao-grande') && /Não quero/.test(app.q('cartao-grande').textContent), '"Não quero" aparece grande');
  await esperar(() => app.q('legenda').textContent === 'Não quero', 2000, 'legenda');
  v.ok(true, '"Não quero" fala (legenda)');
  await app.tocar('comunicar');
  await app.tocar('inicio');
  await app.tocar('abrir-preciso');
  await app.tocar('preciso-cartao-agua');
  v.ok(app.visivel('cartao-grande') && /Água/.test(app.q('cartao-grande').textContent), 'Eu Preciso: Água aparece grande');
  // dentro da prévia
  const { sobrepor } = await import('/ilha/js/nucleo/loja.js');
  const reg = await app.T.api.lerPerfil(ids['Teste A']);
  await app.T.telas.trocarPerfil(ids['Teste A'], { previa: { papel: 'crianca', loja: sobrepor(app.T.loja), perfil: reg.rascunho } });
  v.ok(app.visivel('faixa-previa'), 'na prévia');
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-ajuda');
  await esperar(() => app.q('legenda').textContent === 'Me ajuda', 2000, 'legenda na prévia');
  v.ok(true, 'o Comunicar fala dentro da prévia');
  // cartão grande desligado
  await app.T.telas.trocarPerfil(ids['Teste B']);
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-naoQuero');
  await dormir(100);
  v.ok(!app.visivel('cartao-grande'), 'com cartaoGrandeMs = 0, não aumenta');
});

caso('travas', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [
    { apelido: 'Teste A', ligadas: [CONTADOR, 'preciso'], mudar: r => {
      r.cfg.preciso.orientacao = 'TESTE-ORIENTACAO-123'; r.cfg.preciso.codigoAgenda = 'TESTE-AGENDA-123';
      r.cfg[CONTADOR].orientacao = 'TESTE-ORIENTACAO-123';
    } },
    { apelido: 'Teste B', ligadas: [CONTADOR] },
  ] });
  await app.T.telas.trocarPerfil(ids['Teste A']);
  app.T.espiao.chamadas.length = 0;
  await app.tocar('abrir-' + CONTADOR);
  v.ok(app.visivel('comunicar'), 'trava 7: o Comunicar aparece com o contador em 0');
  await app.tocar('inicio');
  await app.tocar('abrir-preciso');
  const html = app.d.documentElement.outerHTML;
  v.ok(!html.includes('TESTE-ORIENTACAO-123') && !html.includes('TESTE-AGENDA-123'),
    'trava 5: orientação e código da agenda fora da tela da criança (inclusive na ferramenta montada e escondida)');
  await app.tocar('inicio');
  await app.tocar('abrir-' + CONTADOR);
  await app.tocar('contador-somar');
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-ajuda');
  await app.tocar('comunicar');
  await app.T.loja.esperarGravacoes();
  const deB = app.T.espiao.chamadas.filter(c => String(c.chave || '').includes(ids['Teste B']));
  v.igual(deB.length, 0, 'aceite 7: com Teste A ativo, nenhum pedido à loja usa o id de Teste B (' + app.T.espiao.chamadas.length + ' pedidos)');
});

/* ---------- Tarefa 17: Meu Tempo ---------- */
const estadoDe = (app, id) => app.T.telas.app.estados.get(id);
caso('tempo', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [{ apelido: 'Teste A', ligadas: ['tempo', CONTADOR], mudar: r => { r.cfg.tempo.aoSair = 'pausa'; } }] });
  await app.T.telas.trocarPerfil(ids['Teste A']);
  await app.tocar('abrir-tempo');
  v.igual(app.q('tempo-recado').textContent, 'Sem tempo correndo.', 'sem timer');
  await app.T.telas.mudar('tempo', 'comecar', { ms: 120000 });
  v.igual(app.q('tempo-restante').textContent, '2:00', 'timer de 2 min na tela');
  await app.tocar('comunicar');
  await app.tocar('comunicar');
  v.ok(estadoDe(app, 'tempo').timer.pausadoEm === null, "com aoSair = 'pausa', abrir o Comunicar não pausa");
  await app.tocar('inicio');
  await esperar(() => estadoDe(app, 'tempo').timer.pausadoEm !== null, 2000, 'pausa ao sair');
  v.ok(true, 'voltar ao painel pausa');
  await app.tocar('abrir-tempo');
  v.igual(app.q('tempo-recado').textContent, 'Pausado.', 'a tela mostra pausado');
  await app.T.telas.mudar('tempo', 'comecar', { ms: 1500 });
  for (let i = 0; i < 4; i++) { app.T.adiantar(600); await dormir(30); }
  await esperar(() => app.q('tempo-recado').textContent === 'Acabou o tempo.', 2000, 'fim');
  v.ok(true, '"Acabou o tempo." na tela');
  await esperar(() => app.q('legenda').textContent === 'Acabou o tempo.', 2000, 'fala do fim');
  v.ok(true, 'o fim fala uma vez');
  v.ok(app.visivel('comunicar'), 'trava 7: o fim não esconde o Comunicar');
  await app.tocar('comunicar');
  v.ok(app.visivel('camada-comunicar'), 'o Comunicar abre depois do fim');
});

/* ---------- Tarefa 18: Meu Tesouro ---------- */
caso('tesouro', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro', 'tempo'], mudar: r => {
    r.cfg.tesouro.alvo = 'TESTE-ALVO-123';
    r.cfg.tesouro.criterio = 'TESTE-CRITERIO-123';
    r.cfg.tesouro.catalogo = [{ id: 'blocos', texto: 'Blocos', figura: 'arte:bau', custo: 5, disponivel: true, duracaoMin: 0 },
      { id: 'bola', texto: 'Bola', figura: 'arte:estrela', custo: 3, disponivel: true, duracaoMin: 5 }];
  } }] });
  await app.recarregar();
  await app.tocar('abrir-tesouro');
  await app.tocar('tesouro-escolher');
  await app.tocar('tesouro-item-blocos');
  for (let i = 0; i < 3; i++) await app.T.telas.mudar('tesouro', 'darFicha', { faixaId: 'teste' });
  await esperar(() => app.q('tesouro-saldo').textContent === '3 de 5', 2000, 'saldo 3');
  const escolhi = app.q('tesouro-escolhi').textContent;
  v.ok(/Blocos/.test(escolhi), 'Escolhi: Blocos');
  // aceite 2: fichas, Comunicar, fichas de novo
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-ajuda');
  await app.tocar('comunicar');
  v.igual([app.q('tesouro-saldo').textContent, app.q('tesouro-escolhi').textContent], ['3 de 5', escolhi], 'aceite 2: depois do Comunicar o saldo é 3 e o Escolhi é o mesmo');
  v.igual(await app.T.loja.ler('estado', ids['Teste A'] + ':tesouro').then(e => e.saldo), 3, 'saldo 3 gravado');
  // dois "+ Ficha" seguidos na faixa (com PIN do responsável e segurar 1 s)
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa-ficha');
  await app.segurar('faixa-ficha', 1100);
  await app.segurar('faixa-ficha', 1100);
  await esperar(() => app.q('tesouro-saldo').textContent === '5 de 5', 3000, 'saldo 5');
  v.ok(true, 'dois "+ Ficha" seguidos na faixa: o saldo subiu 2');
  // duas mudanças disparadas juntas (duas janelas ou dois toques no mesmo instante)
  await Promise.all([app.T.telas.mudar('tesouro', 'darFicha', { faixaId: 'x' }), app.T.telas.mudar('tesouro', 'darFicha', { faixaId: 'x' })]);
  v.igual((await app.T.loja.ler('estado', ids['Teste A'] + ':tesouro')).saldo, 7, 'duas fichas no mesmo instante: +2 gravado');
  // trava 5
  const html = app.d.documentElement.outerHTML;
  v.ok(!html.includes('TESTE-ALVO-123') && !html.includes('TESTE-CRITERIO-123'), 'trava 5: alvo e critério fora da tela da criança');
  // troca e "Começar o tempo"
  await app.tocar('tesouro-escolher');
  await app.tocar('tesouro-item-bola');
  await app.tocar('tesouro-trocar');
  await app.achar('faixa-entreguei');
  await app.segurar('faixa-entreguei', 1100);
  await esperar(() => app.q('tesouro-saldo').textContent === '4 de 5', 2000, 'saldo depois da troca');
  v.ok(true, 'Entreguei desconta o custo (7 menos 3 = 4)');
  await app.achar('faixa-comecar-tempo');
  await app.segurar('faixa-comecar-tempo', 1100);
  await esperar(() => estadoDe(app, 'tempo') && estadoDe(app, 'tempo').timer, 2000, 'tempo começado');
  v.igual(estadoDe(app, 'tempo').timer.duracaoMs, 5 * 60000, '"Começar o tempo" do Tesouro liga o Meu Tempo com a duração do item');
});

caso('editor-tesouro', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro'] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('aba-tesouro');
  await app.achar('tesouro-editor');
  v.ok(app.q('tesouro-permitirRetirar').checked === false, '"Permitir retirar ficha" vem desligado');
  await app.digitar('tesouro-alvo', 'TESTE-ALVO-123');
  await app.tocar('tesouro-item-adicionar');
  await app.digitar('tesouro-item-0-texto', 'Blocos');
  await app.tocar('tesouro-simbolo-arte:estrela');
  await esperar(async () => { const c = (await app.T.api.lerPerfil(A)).rascunho.cfg.tesouro; return c.catalogo.length === 1 && c.catalogo[0].texto === 'Blocos' && c.simbolo === 'arte:estrela'; }, 2000, 'rascunho');
  v.ok(app.q('tesouro-simbolo-arte:estrela').getAttribute('aria-checked') === 'true', 'a escolha do símbolo aparece marcada');
  await app.tocar('publicar');
  await app.tocar('publicar-confirmar');
  await app.achar('publicado-ok');
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-tesouro');
  await app.tocar('tesouro-escolher');
  await app.achar('tesouro-catalogo');
  v.ok(/Blocos/.test(app.q('tesouro-catalogo').textContent), 'o item criado no editor aparece para a criança escolher');
  v.ok(!app.d.documentElement.outerHTML.includes('TESTE-ALVO-123'), 'o alvo escrito no editor não chega à criança');
});

caso('editor-abas', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro', 'rotina', 'preciso', 'tempo'] }] });
  await abrirEditorDe(app, ids['Teste A']);
  for (const aba of ['ferramentas', 'comunicar', 'aparencia', 'tesouro', 'rotina', 'preciso', 'tempo', 'familia', 'versoes']) {
    await app.tocar('aba-' + aba);
    await dormir(80);
    v.ok(app.q('aba-' + aba).classList.contains('ativa') && app.existe('editor'), 'a aba ' + aba + ' abre');
  }
  await app.tocar('aba-aparencia');
  const faixa = app.q('ap-cartao-grande');
  faixa.value = '0'; faixa.dispatchEvent(new (app.w.Event)('input', { bubbles: true }));
  await esperar(async () => (await app.T.api.lerPerfil(ids['Teste A'])).rascunho.aparencia.cartaoGrandeMs === 0, 2000, 'cartão grande 0');
  v.ok(true, 'o campo de faixa da Aparência grava no rascunho');
});

/* ---------- Tarefa 19: Minha Rotina ---------- */
const restante = (app, t) => Math.max(0, t.duracaoMs + t.extensoesMs - (app.T.agora() - t.inicio - t.pausadoTotalMs));
caso('rotina', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [
    { apelido: 'Teste A', ligadas: ['rotina', 'tempo'] },
  ] });
  await app.recarregar();
  // aceite 3: timer com 90 s restantes, mudar a rotina, o timer continua de onde estava
  await app.T.telas.mudar('tempo', 'comecar', { ms: 120000 });
  app.T.adiantar(30000);
  const timerAntes = structuredClone(estadoDe(app, 'tempo').timer);
  const antes = restante(app, timerAntes);
  const t0 = performance.now();
  v.ok(Math.abs(antes - 90000) <= 1000, `timer com ${Math.round(antes / 1000)} s restantes`);
  await app.tocar('abrir-rotina');
  await app.achar('rotina-item-0');
  v.ok(/Acordar/.test(app.q('rotina-item-0').textContent), 'rotina de fábrica: Acordar primeiro');
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.achar('faixa-trocar-item');
  await app.segurar('faixa-trocar-item', 1100);
  await app.achar('rotina-escolha');
  const opcao = app.q('rotina-escolha').querySelector('button');
  const novoTexto = opcao.textContent;
  await app.tocar(opcao);
  await dormir(150);
  v.ok(!/Mudou/.test(app.q('rotina-item-0').textContent), 'a escolha do adulto não vale com toque rápido (a criança não troca o item)');
  await app.segurar(opcao, 1100);
  await esperar(() => /Mudou/.test(app.q('rotina-item-0').textContent), 2000, 'Mudou');
  v.ok(app.q('rotina-item-0').querySelector('s') && app.q('rotina-item-0').querySelector('s').textContent === 'Acordar',
    `o item trocado mostra "Mudou" e o antigo riscado (agora: ${novoTexto})`);
  const timerDepois = estadoDe(app, 'tempo').timer;
  const depois = restante(app, timerDepois);
  const passou = performance.now() - t0;
  v.ok(timerDepois.inicio === timerAntes.inicio && timerDepois.duracaoMs === timerAntes.duracaoMs && Math.abs((antes - depois) - passou) <= 1000,
    `aceite 3: mudar a rotina não reiniciou o timer (mesmo início; ${Math.round(antes / 1000)} s para ${Math.round(depois / 1000)} s em ${Math.round(passou / 1000)} s de relógio)`);
  await app.segurar('faixa-feito', 1100);
  await esperar(() => /Feito/.test(app.q('rotina-item-0').textContent), 2000, 'feito');
  v.ok(app.q('rotina-item-1').classList.contains('agora'), '"Feito" no primeiro: o segundo vira o agora');
  // faixa fechada no meio da escolha: a escolha some e o segurar que já tinha começado não troca nada
  await app.segurar('faixa-trocar-item', 1100);
  await app.achar('rotina-escolha');
  const outra = app.q('rotina-escolha').querySelector('button');
  const antesDoSair = app.q('rotina-item-1').textContent;
  await app.tocar('faixa-sair');
  await app.segurar(outra, 1100);
  await esperar(() => !app.existe('rotina-escolha'), 2000, 'escolha fecha com a faixa');
  v.igual(app.q('rotina-item-1').textContent, antesDoSair, 'faixa fechada: a escolha some e segurar não troca o item');
  // vista "agora e depois" fala com as frases gravadas da 0.4.2
  const reg = await app.T.api.lerPerfil(ids['Teste A']);
  const { sobrepor } = await import('/ilha/js/nucleo/loja.js');
  const rascunho = structuredClone(reg.rascunho);
  rascunho.cfg.rotina.vista = 'agoraDepois';
  await app.T.telas.trocarPerfil(ids['Teste A'], { previa: { papel: 'crianca', loja: sobrepor(app.T.loja), perfil: rascunho } });
  await app.tocar('abrir-rotina');
  await app.tocar('rotina-agora');
  await esperar(() => /^Primeiro: /.test(app.q('legenda').textContent), 2000, 'fala do agora');
  v.ok(true, 'vista "agora e depois": tocar o Agora fala "' + app.q('legenda').textContent + '"');
});

/* ---------- Pedidos de 01/12: Meu Tempo no editor, figuras pela Biblioteca, horário e Mudou, modelos ---------- */
// o elemento é o que está por cima no meio dele (nada o cobre, como um cabeçalho fixo do editor)
function naFrente(app, t) {
  const e = app.q(t);
  if (!e) return false;
  e.scrollIntoView({ block: 'center' });
  const r = e.getBoundingClientRect();
  const topo = app.d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!topo && (topo === e || e.contains(topo));
}

async function escolherOpcao(app, t, valor) {
  const s = await app.achar(t);
  s.value = valor;
  s.dispatchEvent(new (app.w.Event)('change', { bubbles: true }));
  await dormir(40);
}

caso('orientacao-cuidador', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ modo: 'familia', pins: { responsavel: '1357' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso'], mudar: r => {
    r.cfg.preciso.orientacao = 'TESTE-ORIENTA-123';
  } }] });
  await app.recarregar();
  await app.tocar('abrir-preciso');
  v.ok(!app.d.documentElement.outerHTML.includes('TESTE-ORIENTA-123'), 'a orientação ao cuidador não chega à tela da criança');
  await app.segurar('adulto', 1700);
  await app.pin('1357');
  await app.tocar('faixa-area');
  await app.pin('1357');
  await app.achar('area-orientacao');
  v.ok(/Eu Preciso/.test(app.q('area-orientacao').textContent) && /TESTE-ORIENTA-123/.test(app.q('area-orientacao').textContent),
    'na área do adulto do responsável (com PIN) aparece a orientação da profissional, com o nome da ferramenta');
  v.ok(!/TESTE-ALVO|critério/i.test(app.q('area-orientacao').textContent), 'só a orientação; alvo e critério continuam só da profissional');
  void ids;
});

caso('editor-tempo', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tempo'] }] });
  const A = ids['Teste A'];
  await abrirEditorDe(app, A);
  await app.tocar('aba-tempo');
  await app.achar('tempo-editor');
  v.ok(!/ainda não tem ajustes/.test(app.q('editor').textContent), 'o Meu Tempo tem aba de ajustes no editor');
  await escolherOpcao(app, 'tempo-forma', 'barra');
  await escolherOpcao(app, 'tempo-aviso', '2');
  await escolherOpcao(app, 'tempo-som', 'desligado');
  await escolherOpcao(app, 'tempo-ao-sair', 'pausa');
  await app.tocar('tempo-crianca-controla');
  await app.tocar('tempo-extensao-crianca');
  await app.digitar('tempo-extensao-vezes', '3');
  await app.digitar('tempo-extensao-minutos', '4');
  await app.digitar('tempo-duracao', '7');
  await app.digitar('tempo-atalho-3', '0');
  await esperar(async () => { const c = (await app.T.api.lerPerfil(A)).rascunho.cfg.tempo; return c.forma === 'barra' && c.extensao.vezes === 3 && c.atalhosMin.length === 3 && c.duracaoPadraoMin === 7; }, 3000, 'rascunho do tempo');
  const c = (await app.T.api.lerPerfil(A)).rascunho.cfg.tempo;
  v.igual([c.forma, c.avisoMin, c.som, c.aoSair, c.criancaControla, c.extensao, c.duracaoPadraoMin, c.atalhosMin],
    ['barra', 2, 'desligado', 'pausa', true, { minutos: 4, vezes: 3, crianca: true }, 7, [1, 2, 5]], 'cada ajuste do Meu Tempo vai para o rascunho');
  await app.T.api.descarregar();
  await app.T.api.publicar(A);
  app.T.telas.fecharCamadaAdulto();
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-tempo');
  await app.T.telas.mudar('tempo', 'comecar', { ms: 120000 });
  await dormir(300);
  const barra = app.d.querySelector('.tempo-barra');
  v.ok(!!barra && barra.getClientRects().length > 0, 'publicado em barra: a criança vê a barra');
});

caso('editor-figuras', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['tesouro', 'rotina'], mudar: r => {
    r.cfg.tesouro.catalogo = [{ id: 'blocos', texto: 'Blocos', figura: 'arte:bau', custo: 3, disponivel: true, duracaoMin: 0 }];
  } }] });
  const A = ids['Teste A'];
  const rascunho = async () => (await app.T.api.lerPerfil(A)).rascunho;
  await abrirEditorDe(app, A);
  await app.tocar('aba-tesouro');
  await app.tocar('tesouro-item-0-figura-biblioteca');
  await app.achar('biblioteca-cancelar');
  v.ok(naFrente(app, 'biblioteca-cancelar') && naFrente(app, 'biblioteca-nenhuma'), 'a Biblioteca fica por cima do cabeçalho do editor (Cancelar e Sem figura dá para tocar)');
  await app.digitar('biblioteca-busca', 'agua');
  await app.tocar('biblioteca-simbolo-agua');
  await esperar(async () => (await rascunho()).cfg.tesouro.catalogo[0].figura === 'simbolo:agua', 2000, 'símbolo no item do catálogo');
  v.ok(!!app.q('tesouro-item-0-figura-previa').querySelector('img'), 'Meu Tesouro: o item do catálogo recebe o pictograma pela Biblioteca e mostra a figura');
  const lista = app.q('tesouro-item-0-figura');
  lista.focus();
  await escolherOpcao(app, 'tesouro-item-0-figura', 'arte:estrela');
  v.ok(app.d.activeElement === lista && lista.isConnected, 'trocar a figura pela lista não tira o foco do campo (teclado e leitor de tela)');
  await esperar(async () => (await rascunho()).cfg.tesouro.catalogo[0].figura === 'arte:estrela', 2000, 'figura pela lista');
  await app.tocar('aba-rotina');
  const antes = (await rascunho()).cfg.rotina.modelos[0].itens.map(i => i.texto);
  await app.tocar('rotina-item-0-1-figura-biblioteca');
  await app.digitar('biblioteca-busca', 'agua');
  await app.tocar('biblioteca-simbolo-agua');
  await esperar(async () => (await rascunho()).cfg.rotina.modelos[0].itens[1].figura === 'simbolo:agua', 2000, 'símbolo no item da rotina');
  v.ok(true, 'Minha Rotina: o item recebe o pictograma pela Biblioteca');
  await app.tocar('rotina-item-0-1-subir');
  await esperar(async () => (await rascunho()).cfg.rotina.modelos[0].itens[0].texto === antes[1], 2000, 'subir');
  v.igual((await rascunho()).cfg.rotina.modelos[0].itens.map(i => i.texto), [antes[1], antes[0], ...antes.slice(2)], 'Subir troca o item com o de cima');
  v.ok(app.q('rotina-item-0-0-subir').disabled && app.q('rotina-item-0-' + (antes.length - 1) + '-descer').disabled, 'o primeiro não sobe e o último não desce');
});

caso('rotina-horario-mudou', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ perfis: [{ apelido: 'Teste A', ligadas: ['rotina'], mudar: r => {
    r.cfg.rotina.vista = 'agoraDepois';
    r.cfg.rotina.modelos[0].itens[0].horario = '07:15';
  } }] });
  const A = ids['Teste A'];
  await app.T.telas.trocarPerfil(A);
  await app.tocar('abrir-rotina');
  await app.achar('rotina-agora');
  v.igual(app.q('rotina-agora-horario') && app.q('rotina-agora-horario').textContent, '07:15', 'o horário preenchido no editor aparece no cartão Agora');
  v.ok(!app.existe('rotina-depois-horario'), 'item sem horário não mostra horário');
  const id = (await app.T.api.lerPerfil(A)).publicado.cfg.rotina.modelos[0].itens[0].id;
  await app.T.telas.mudar('rotina', 'substituir', { id, item: { texto: 'Teste B', figura: null } });
  await esperar(() => app.visivel('rotina-agora-mudou'), 2000, 'Mudou no Agora');
  const marca = app.q('rotina-agora-mudou');
  v.ok(/Mudou/.test(marca.textContent) && !!marca.querySelector('s') && marca.querySelector('s').textContent.length > 0, 'vista "agora e depois": o cartão trocado mostra "Mudou" e o antigo riscado');
  v.igual(app.q('rotina-agora-horario').textContent, '07:15', 'o horário continua no item trocado');
});

caso('modelos', async v => {
  const app = await v.abrirApp();
  const ids = await app.semear({ pins: { profissional: '2468' }, perfis: [{ apelido: 'Teste A', ligadas: ['preciso', 'rotina'] }, { apelido: 'Teste B', ligadas: ['preciso', 'rotina'] }] });
  const A = ids['Teste A'], B = ids['Teste B'];
  const rascunhoDe = async id => (await app.T.api.lerPerfil(id)).rascunho;
  await abrirEditorDe(app, A);
  await app.tocar('aba-preciso');
  const cartaoA = (await rascunhoDe(A)).cfg.preciso.cartoes[0];
  const cartoesA = (await rascunhoDe(A)).cfg.preciso.cartoes.length;
  await app.tocar('preciso-0-guardar-modelo');
  await esperar(() => /Guardado/.test(app.q('preciso-0-guardar-modelo').textContent), 2000, 'cartão guardado');
  await app.tocar('aba-rotina');
  await app.tocar('rotina-modelo-0-guardar-modelo');
  await esperar(() => /Guardado/.test(app.q('rotina-modelo-0-guardar-modelo').textContent), 2000, 'rotina guardada');
  // no perfil Teste B
  await app.tocar('editor-voltar');
  await app.tocar('editar-' + B);
  await app.achar('editor');
  await app.tocar('aba-preciso');
  const antesB = (await rascunhoDe(B)).cfg.preciso.cartoes.length;
  await app.tocar('preciso-por-modelo');
  await app.achar('modelos-lista');
  v.ok(naFrente(app, 'modelos-fechar'), 'a lista de modelos fica por cima do cabeçalho do editor (o Fechar dá para tocar)');
  const idCartao = (await app.T.loja.ler('aparelho', 'modelos')).cartao[0].id;
  await app.tocar('modelo-usar-' + idCartao);
  await esperar(async () => (await rascunhoDe(B)).cfg.preciso.cartoes.length === antesB + 1, 2000, 'cartão do modelo em Teste B');
  const novo = (await rascunhoDe(B)).cfg.preciso.cartoes[antesB];
  v.ok(novo.texto === cartaoA.texto && novo.id !== cartaoA.id, 'o cartão guardado em Teste A entra em Teste B como cópia, com id novo');
  await app.tocar('aba-rotina');
  await app.tocar('rotina-modelo-por-modelo');
  const idRotina = (await app.T.loja.ler('aparelho', 'modelos')).rotina[0].id;
  await app.tocar('modelo-usar-' + idRotina);
  await esperar(async () => (await rascunhoDe(B)).cfg.rotina.modelos.length === 2, 2000, 'modelo de rotina em Teste B');
  v.ok(true, 'o modelo da rotina de Teste A entra em Teste B');
  v.igual((await rascunhoDe(A)).cfg.preciso.cartoes.length, cartoesA, 'Teste A não mudou');
  // apagar pede dois toques
  await app.tocar('rotina-modelo-por-modelo');
  await app.tocar('modelo-apagar-' + idRotina);
  v.ok((await app.T.loja.ler('aparelho', 'modelos')).rotina.length === 1, 'um toque em Apagar não apaga');
  await app.tocar('modelo-apagar-mesmo-' + idRotina);
  await esperar(() => app.visivel('modelos-vazio'), 2000, 'lista vazia');
  v.igual((await app.T.loja.ler('aparelho', 'modelos')).rotina.length, 0, '"Apagar mesmo" apaga o modelo');
  await app.tocar('modelos-fechar');
});

/* ---------- Tarefa 15: instalação, sem internet e versão nova ---------- */
async function limparServico() {
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  for (const k of await caches.keys()) if (k.startsWith('ilha-v2-')) await caches.delete(k);
}
window.__aceite.limparServico = limparServico;

async function instalarNoQuadro(v, banco) {
  await limparServico();
  const app = await v.abrirApp({ banco, params: { sw: '1' } });
  await esperar(() => app.w.navigator.serviceWorker.controller, 30000, 'service worker no controle');
  return app;
}

caso('instalacao', async v => {
  const app = await instalarNoQuadro(v, 'teste-instalacao');
  const rec = await (await fetch('/ilha/recursos.json', { cache: 'no-store' })).json();
  v.ok((await caches.keys()).includes('ilha-v2-' + rec.versao), 'cache da versão ' + rec.versao);
  const guardados = await (await caches.open('ilha-v2-' + rec.versao)).keys();
  v.igual(guardados.length, rec.arquivos.length, 'todos os ' + rec.arquivos.length + ' arquivos guardados');
  await esperar(() => app.T.servico.estado.maxProgresso === 100, 5000, 'progresso');
  v.ok(true, 'a página recebeu o progresso até 100%');
  v.ok(app.T.servico.estado.persistente !== undefined, '"guardar para sempre" pedido (resposta: ' + app.T.servico.estado.persistente + ')');
  await v.fecharApps();
  await limparServico();
});

// Sem internet (à mão): 1) __aceite.prepararSemInternet()  2) parar o servidor local  3) __aceite.conferirSemInternet()
window.__aceite.prepararSemInternet = async () => {
  const v = new Verificador('sem-internet');
  const app = await instalarNoQuadro(v, 'teste-sem-internet');
  await app.semear({ modo: 'familia', perfis: [{ apelido: 'Teste A', ligadas: ['tesouro', 'preciso'] }] });
  app.f.remove();
  return 'pronto: pare o servidor e rode __aceite.conferirSemInternet()';
};
window.__aceite.conferirSemInternet = async () => {
  const v = new Verificador('sem-internet');
  const app = await v.abrirApp({ banco: 'teste-sem-internet', limpar: false, params: { sw: '1' } });
  await app.achar('painel', 6000);
  v.ok(app.existe('abrir-tesouro'), 'sem internet: o painel abre');
  await app.tocar('comunicar');
  await app.tocar('comunicar-cartao-ajuda');
  await esperar(() => app.q('legenda').textContent === 'Me ajuda', 3000, 'legenda');
  v.ok(true, 'sem internet: o Comunicar fala');
  v.ok(app.violacoes() === 0, '0 violação de CSP');
  return { falhas: v.falhas, provas: v.provas };
};

// Versão nova (à mão): 1) __aceite.prepararVersaoNova()  2) mudar um arquivo e rodar lista_recursos.mjs
// 3) __aceite.conferirVersaoNova()
let quadroDaVersao = null;
window.__aceite.prepararVersaoNova = async () => {
  const v = new Verificador('atualizar');
  quadroDaVersao = await instalarNoQuadro(v, 'teste-atualizar');
  return { versao: quadroDaVersao.T.versao };
};
window.__aceite.conferirVersaoNova = async () => {
  const app = quadroDaVersao;
  const antes = app.T.versao;
  const provas = [];
  await app.T.servico.procurarVersao();
  await esperar(() => app.T.servico.estado.novaVersao, 30000, 'versão nova guardada');
  provas.push('versão nova guardada em segundo plano; a página continua na ' + app.T.versao);
  const rec = await (await fetch('/ilha/recursos.json', { cache: 'no-store' })).json();
  provas.push('caches: ' + (await caches.keys()).join(', ') + ' (nova: ' + rec.versao + ')');
  const antigo = app.w.__ilhaTeste;
  app.T.servico.trocarAgora();
  await esperar(() => app.w.__ilhaTeste && app.w.__ilhaTeste !== antigo, 15000, 'recarga');
  await app.w.__ilhaTeste.pronto;
  provas.push(`"Atualizar agora": ${antes} para ${app.w.__ilhaTeste.versao}`);
  await dormir(500);
  provas.push('caches depois da troca: ' + (await caches.keys()).join(', '));
  return provas;
};

for (const c of CASOS) linha(c);
document.getElementById('todos').addEventListener('click', () => rodar(CASOS));
const pedido = new URLSearchParams(location.search).get('caso');
if (pedido) rodar(CASOS.filter(c => pedido.split(',').includes(c.nome)));
