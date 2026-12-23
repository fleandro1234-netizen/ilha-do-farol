// A versão de teste do jogo em 3D (docs/jogo-3d): gerada a partir de docs/jogo, com guarda de dados e cópia sem internet
// de nomes próprios. O que protege o jogo de sempre está nos três testes de nome e de limpeza.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { gerar, lerDoJogo, arquivosDo3d, DESTINO } from '../ferramentas/gera_jogo_3d.mjs';

const lf = s => s.replace(/\r\n/g, '\n');
const pronto = arq => lf(readFileSync(new URL(arq, DESTINO), 'utf8'));

/** Roda arte.js, app.js e lugares.js da versão de teste sem navegador, e devolve o valor da expressão. */
function noJogo(expressao, { navegador = {} } = {}) {
  const vazio = () => {};
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance, URL, Blob, navigator: {}, location: { protocol: 'http:', hostname: 'teste' },
    localStorage: { getItem: () => null, setItem: vazio, removeItem: vazio }, document: { addEventListener: vazio, getElementById: () => null }, addEventListener: vazio, ...navegador });
  ctx.window = ctx;
  for (const arq of ['arte.js', 'app.js', 'lugares.js']) vm.runInContext(pronto(arq), ctx, { filename: arq });
  return vm.runInContext(expressao, ctx);
}

test('docs/jogo-3d é igual ao que o gerador faz com o jogo de hoje', () => {
  const feitos = gerar(lerDoJogo, arquivosDo3d());
  assert.deepEqual([...feitos.keys()].sort(), ['app.js', 'arte.js', 'estilo.css', 'index.html', 'lugares.js', 'manifest.webmanifest', 'sw.js']);
  for (const [arq, texto] of feitos) assert.equal(pronto(arq), texto, arq + ': rode node ferramentas/gera_jogo_3d.mjs');
});

test('trecho que sumiu do jogo derruba o gerador, dizendo qual', () => {
  const semChave = arq => (arq === 'app.js' ? lerDoJogo(arq).replace("const CHAVE = 'ilhaFarol.v1';", '') : lerDoJogo(arq));
  assert.throws(() => gerar(semChave, []), /app\.js.*const CHAVE = 'ilhaFarol\.v1';/s);
});

test('a versão de teste não usa nenhum nome de guarda do jogo de sempre', () => {
  for (const arq of ['app.js', 'lugares.js', 'arte.js', 'sw.js']) {
    const t = pronto(arq);
    assert.deepEqual(t.match(/ilhaFarol(?!3d\b)[^\s]*|ilha-farol[^\s]*/g) || [], [], arq + ' cita guarda do jogo de sempre');
  }
  assert.match(pronto('app.js'), /const CHAVE = 'ilhaFarol3d\.v1';/);
  assert.match(pronto('app.js'), /deleteDatabase\('ilhaFarol3d'\)/);
  assert.match(pronto('lugares.js'), /indexedDB\.open\('ilhaFarol3d', 1\)/);
});

test('a limpeza da cópia sem internet só apaga cópia velha da versão de teste', async () => {
  const ouvintes = {}, apagadas = [];
  const atual = /const CACHE = '([^']+)'/.exec(pronto('sw.js'))[1];
  assert.match(atual, /^jogo3d-/);
  const caches = { keys: async () => ['ilha-farol-0.4.6', 'jogo3d-velha', atual, 'outra-coisa'], delete: async k => { apagadas.push(k); return true; }, open: async () => ({}) };
  const self = { addEventListener: (ev, fn) => { ouvintes[ev] = fn; }, clients: { claim: async () => {} }, registration: {}, location: { origin: 'http://teste' } };
  vm.runInContext(pronto('sw.js'), vm.createContext({ self, caches, fetch: async () => ({}), Request: class {}, URL, setTimeout }));
  let espera; ouvintes.activate({ waitUntil: p => { espera = p; } }); await espera;
  assert.deepEqual(apagadas, ['jogo3d-velha']);
});

test('a cópia sem internet leva todos os arquivos do 3D e busca figura e voz no jogo', () => {
  const sw = pronto('sw.js');
  for (const arq of arquivosDo3d()) assert.ok(sw.includes(`'./${arq}'`), arq + ' na lista do sw.js');
  assert.equal(/'\.\/(img|audio)\//.test(sw), false, 'figura e voz vêm de ../jogo/');
});

test('a cópia sem internet troca de nome quando muda o jogo, a voz, uma figura ou o 3D', () => {
  const nome = (muda3d, muda) => /const CACHE = '([^']+)'/.exec(gerar(arq => lerDoJogo(arq) + (arq === muda ? '\n ' : ''), ['cena3d/motor.js'], arq => arq + muda3d).get('sw.js'))[1];
  const base = nome(''), outros = [nome('x'), ...['app.js', 'arte.js', 'estilo.css', 'sw.js', 'audio/falas.json', 'img/arte.json'].map(a => nome('', a))];
  assert.equal(nome(''), base, 'sem mudança, o mesmo nome'); assert.match(base, /^jogo3d-/);
  for (const n of outros) assert.notEqual(n, base);
});

test('o atalho e a página da versão de teste não se passam pelo jogo de sempre', () => {
  assert.match(pronto('index.html'), /apple-mobile-web-app-title" content="Ilha 3D teste"/);
  assert.match(pronto('index.html'), /<title>Ilha do Farol em 3D \(teste\)<\/title>/);
  assert.equal(JSON.parse(pronto('manifest.webmanifest')).short_name, 'Ilha 3D teste');
});

test('Cenário: nasce em 3D; valor inválido ou configuração antiga sem o campo viram 3D; 2D fica 2D', () => {
  assert.equal(noJogo('configPadrao().sensorial.cenario'), '3d');
  assert.equal(noJogo("(() => { const c = configPadrao(); c.sensorial.cenario = 'holograma'; return sanearConfig(c).sensorial.cenario; })()"), '3d');
  assert.equal(noJogo("(() => { const c = configPadrao(); c.sensorial.cenario = '2d'; return sanearConfig(c).sensorial.cenario; })()"), '2d');
  assert.equal(noJogo("(() => { const v = JSON.parse(JSON.stringify(estadoPadrao())); delete v.config.sensorial.cenario; return mesclar(estadoPadrao(), v).config.sensorial.cenario; })()"), '3d');
});

test('nenhuma fala nova: a lista de gravação é a mesma do jogo', () => {
  const chaves = noJogo('JSON.stringify(todasAsFalas().map(f => f.chave))');
  const gravadas = JSON.parse(readFileSync(new URL('../docs/jogo/audio/falas.json', import.meta.url), 'utf8'));
  const sem = JSON.parse(chaves).filter(k => !gravadas[k]);
  assert.deepEqual(sem, []);
});

/* ---------- o 3D, sem tela ---------- */
const PASTA_3D = new URL('../docs/jogo-3d/cena3d/', import.meta.url);
const [contas, mundo, lume, coisas, lugares3d] = await Promise.all(['contas', 'mundo', 'lume', 'coisas', 'lugares3d'].map(n => import(new URL(n + '.js', PASTA_3D))));
const triangulos = objeto => { let n = 0; objeto.traverse(o => { if (o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); return n; };

test('o pacote do three.js é o que foi conferido e cabe em 600 KB', () => {
  const b = readFileSync(new URL('lib/three-0.186.1.min.js', PASTA_3D));
  assert.equal(createHash('sha256').update(b).digest('hex'), 'd6d1615cb0eefe4feb96a667b4197fc696936270700bd9bdf82fe453dfc0fcfe');
  assert.ok(b.length <= 600 * 1024, b.length + ' bytes');
});

test('ritmo: parado nunca desenha; onda e dança 30; fala 15; cena calma 20', () => {
  const r = (andando, falando, parado) => contas.ritmo({ andando, falando, parado });
  assert.deepEqual([r(true, true, true), r(false, false, true)], [0, 0]);
  assert.deepEqual([r(true, true, false), r(true, false, false)], [30, 30]);
  assert.equal(r(false, true, false), 15);
  assert.equal(r(false, false, false), 20);
});

test('aparelho lento: 5 desenhos pesados seguidos contam; engasgo solto não; devagar só baixa um degrau', () => {
  const julga = lista => { const j = contas.fazerJuiz(); return lista.map(j); }, vezes = (n, ms) => Array(n).fill(ms);
  assert.equal(julga(vezes(4, 5000)).includes('pesado'), false);
  assert.equal(julga(vezes(5, 450)).at(-1), 'pesado');
  assert.equal(julga(vezes(5, 121)).at(-1), 'pesado');
  assert.equal(julga(vezes(15, 200)).filter(v => v === 'pesado').length, 3, 'uma vez a cada 5');
  assert.equal(julga(Array.from({ length: 900 }, (_, i) => (i % 5 === 4 ? 16 : 500))).includes('pesado'), false, 'nunca 5 seguidos');
  assert.deepEqual([...new Set(julga(vezes(44, 100)))], ['segue']);
  assert.equal(julga(vezes(45, 100)).at(-1), 'menos');
  assert.deepEqual([...new Set(julga([...vezes(200, 17), ...vezes(4, 900), ...vezes(200, 33)]))], ['segue']);
});

test('horizonte: o mesmo do fundo 2D, encostado embaixo e cobrindo o palco', () => {
  assert.ok(Math.abs(contas.horizonteDoFundo(1920, 1072) - 1072 * 0.6134) < 1e-9);
  assert.ok(Math.abs(contas.horizonteDoFundo(960, 536) - 536 * 0.6134) < 1e-9);
  // palco em pé: a figura cresce pela altura; palco deitado e baixo: pela largura
  assert.ok(Math.abs(contas.horizonteDoFundo(800, 999) - 999 * 0.6134) < 1e-9);
  assert.ok(Math.abs(contas.horizonteDoFundo(1280, 519) - (519 - 0.3866 * 1072 * 1280 / 1920)) < 1e-9);
});

test('encaixe: o personagem cobre a caixa da figura, pé no pé e altura na altura', () => {
  const praia = mundo.fazerCantoDaPraia();
  // tela (largura, pé do palco) e caixa da figura, medidas no jogo em 22/12/2026; a última é inventada, no canto da praia
  for (const [l, a, x, y, cl, ca] of [[1280, 519, 635, 335, 200, 182], [1024, 391, 492, 224, 200, 182], [800, 999, 395, 816, 200, 182], [390, 521, 230, 411, 120, 109], [1280, 519, 4, 300, 90, 84]]) {
    const tela = { l, a, horizonte: contas.horizonteDoFundo(l, a) }, caixa = { x, y, l: cl, a: ca };
    praia.enquadrar(tela);
    const p = contas.noChao(praia.camera, caixa, tela, 2, 0), pe = contas.naTela(praia.camera, { x: p.x, y: 0, z: p.z }, tela), topo = contas.naTela(praia.camera, { x: p.x, y: 2 * p.escala, z: p.z }, tela);
    assert.ok(Math.abs(pe.y - (y + ca)) < ca * 0.03, `pé ${pe.y} em ${y + ca}`);
    assert.ok(Math.abs(topo.y - y) < ca * 0.03, `alto ${topo.y} em ${y}`);
    assert.ok(Math.abs(pe.x - (x + cl / 2)) < cl * 0.03, `meio ${pe.x} em ${x + cl / 2}`);
  }
});

test('encaixe: figura com o pé acima do horizonte fica no fim da praia, sem número quebrado', () => {
  const praia = mundo.fazerCantoDaPraia(), tela = { l: 1280, a: 519, horizonte: contas.horizonteDoFundo(1280, 519) };
  praia.enquadrar(tela);
  const p = contas.noChao(praia.camera, { x: 600, y: 10, l: 80, a: 60 }, tela, 2, 1);
  for (const n of [p.x, p.z, p.escala]) assert.ok(Number.isFinite(n));
  assert.ok(p.escala > 0);
  assert.ok(Math.hypot(p.x - praia.camera.position.x, p.z - praia.camera.position.z) <= contas.LONGE + p.escala + 1e-6);
});

test('Lume: as 6 caras do jogo, cada uma com o seu rosto, da mesma altura e leves', () => {
  const caras = ['feliz', 'calmo', 'triste', 'bravo', 'medo', 'dormindo'];
  assert.deepEqual(Object.keys(lume.CARAS), caras);
  const rostos = new Set(), alturas = [];
  for (const c of caras) {
    const m = lume.fazerLume(c), n = triangulos(m.objeto), corpo = m.objeto.children[0].children[0].geometry;
    assert.ok(n >= 6000 && n <= 16000, c + ': ' + n + ' triângulos');
    corpo.computeBoundingBox(); alturas.push(corpo.boundingBox.max.y);
    rostos.add(createHash('sha1').update(new Uint8Array(corpo.attributes.position.array.buffer)).update(new Uint8Array(corpo.attributes.color.array.buffer)).digest('hex'));
  }
  assert.equal(rostos.size, 6, 'nenhuma cara igual a outra');
  assert.ok((Math.max(...alturas) - Math.min(...alturas)) / Math.min(...alturas) < 0.02);
  assert.ok(Math.abs(alturas[0] - lume.ALTURA_DO_LUME) < 0.03 * alturas[0], 'a altura declarada é a do corpo');
});

test('Lume: o brilho fica dentro da íris, a íris dentro do branco, e a borda do olho sai inteira da cabeça', () => {
  const { branco, iris, luz, luzinha, nariz } = lume.OLHO;
  assert.ok(nariz + iris < branco * 0.85, 'sobra aro branco em toda a volta');
  for (const b of [luz, luzinha]) assert.ok(Math.hypot(b.x, b.y) + b.r < iris * 0.85, 'o brilho não encosta no aro branco');
  // a borda do branco são os pontos mais longe do meio dele: tem de estar para fora da cabeça em toda a volta, senão a pele corta o aro
  const m = lume.fazerLume('feliz'), olhos = m.objeto.children[0].children[0].children[0], p = olhos.geometry.attributes.position, cor = olhos.geometry.attributes.color;
  const CY = 0.86 * 1.27, longe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), brancos = [];
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0 && cor.getX(i) > 0.99 && cor.getZ(i) > 0.99) brancos.push([p.getX(i), p.getY(i) + olhos.position.y, p.getZ(i)]);
  let a = brancos[0], b = a; for (const q of brancos) for (const r of brancos) if (longe(q, r) > longe(a, b)) { a = q; b = r; }
  const meio = a.map((v, k) => (v + b[k]) / 2);
  assert.ok(Math.abs(longe(a, b) / 2 - branco) < 0.002, 'achou o branco do olho: ' + longe(a, b) / 2);
  const borda = brancos.filter(q => longe(q, meio) > branco * 0.998);
  assert.ok(borda.length >= 64, 'achou a borda do olho: ' + borda.length);
  for (const [x, y, z] of borda) assert.ok(Math.hypot(x, (y - CY) / (y < CY ? 0.96 : 1.02), z) > 0.86, 'a pele não corta a borda do olho');
});

test('Lume: respira, pisca, dança uma vez por pedido e fica imóvel com o movimento parado', () => {
  const m = lume.fazerLume('feliz'), corpo = m.objeto.children[0].children[0], vira = m.objeto.children[0], pedido = {};
  let alto = 0, piscou = false;
  for (let t = 0; t < 9; t += 0.05) { if (m.posar(0.05, {})) piscou = true; alto = Math.max(alto, corpo.scale.y); }
  assert.ok(Math.abs(alto - 1.012) < 0.001, 'respira 1,2%'); assert.ok(piscou);
  let torto = 0; for (let t = 0; t < 2; t += 0.05) { m.posar(0.05, { danca: pedido }); torto = Math.max(torto, Math.abs(vira.rotation.z)); }
  assert.ok(torto > 4 * Math.PI / 180 && torto <= 5.01 * Math.PI / 180);
  m.posar(0.05, { danca: pedido }); m.posar(0.3, { danca: pedido }); assert.equal(Math.abs(vira.rotation.z) < 1e-9, true, 'o mesmo pedido não dança de novo');
  assert.equal(m.posar(0.3, { parado: true, danca: {}, pula: true }), false);
  assert.deepEqual([corpo.scale.y, vira.rotation.z, vira.position.y], [1, 0, 0]);
});

test('farol: os anéis acesos são os do jogo, e a lanterna clareia a cada anel', () => {
  const f = coisas.fazerFarol(), clarao = [], visiveis = () => { let n = 0; f.objeto.traverse(o => { if (o.geometry && o.visible && o.geometry.type === 'TorusGeometry' && o.material.opacity >= 0.5 && o.material.opacity !== 0.7) n++; }); return n; };
  assert.equal(coisas.ANEIS, noJogo('ANEIS'));
  for (let n = 0; n <= coisas.ANEIS; n++) {
    f.aneis(n); assert.equal(f.acesos(), n); assert.equal(visiveis(), n);
    f.objeto.traverse(o => { if (o.material && o.material.transparent && o.renderOrder === 4 && o.geometry.type !== 'TorusGeometry') clarao.push(o.material.opacity); });
  }
  for (let i = 1; i < clarao.length; i++) assert.ok(clarao[i] > clarao[i - 1], 'cresce no anel ' + i);
  assert.equal(clarao.length, coisas.ANEIS + 1);
});

test('mapa: os 8 lugares do jogo, com folga entre eles e leves', () => {
  const L = lugares3d.LUGARES_3D, ids = Object.keys(L);
  assert.deepEqual([...ids].sort(), JSON.parse(noJogo('JSON.stringify(Object.keys(LUGARES).sort())')));
  for (const a of ids) for (const b of ids) if (a < b) assert.ok(Math.hypot(L[a].x - L[b].x, L[a].z - L[b].z) >= 1.6, a + ' e ' + b);
  let total = 0; for (const id of ids) total += triangulos(L[id].fazer());
  assert.ok(total <= 40000, total + ' triângulos nos 8 lugares');
});

test('o jogo não espera o 3D: o motor carrega solto da página', () => {
  assert.match(pronto('index.html'), /<script type="module" async src="cena3d\/motor\.js"><\/script>/);
});
