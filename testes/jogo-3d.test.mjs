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

/* ---------- etapa 2: as criaturas ---------- */
const area = (g, dentro = () => true) => { const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; let s = 0;
  for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(k => { const j = ix ? ix.getX(i + k) : i + k; return [p.getX(j), p.getY(j)]; });
    if (dentro([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3])) s += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; } return s; };

test('rosto: serve aro branco ou sem aro, e a pálpebra em 0,5 cobre metade do olho', async () => {
  const rosto = await import('../docs/jogo-3d/cena3d/rosto.js'), T = await import('../docs/jogo-3d/cena3d/lib/three-0.186.1.min.js');
  const op = { onde: new T.Vector3(), olha: new T.Vector3(0, 0, 1), branco: 1, iris: 0.7, luz: { x: 0.2, y: 0.2, r: 0.2 }, luzinha: { x: -0.2, y: -0.3, r: 0.08 }, salta: 0.2 };
  const comAro = rosto.olho(op), semAro = rosto.olho({ ...op, aro: false }), largo = g => { g.computeBoundingBox(); return g.boundingBox.max.x; };
  assert.equal(comAro.length, 4); assert.equal(semAro.length, 3);
  assert.ok(Math.abs(largo(comAro[0]) - 1) < 0.01, 'com aro, o branco tem o raio pedido');
  assert.ok(Math.abs(largo(semAro[0]) - 0.7) < 0.01, 'sem aro, o olho é só a íris');
  for (const inclina of [0, 0.4, -0.4]) { const [tampa] = rosto.palpebra({ ...op, cobre: 0.5, inclina, pele: '#C0D899' }); assert.ok(Math.abs(area(tampa) / Math.PI - 0.5) < 0.06, inclina + ': ' + area(tampa) / Math.PI); }
  assert.ok(area(rosto.palpebra({ ...op, cobre: 0.2, inclina: 0, pele: '#C0D899' })[0]) / Math.PI < 0.2);
});

test('rosto: pisca fechando e abrindo em meio segundo, e volta aberto', async () => {
  const { fazerPiscador } = await import('../docs/jogo-3d/cena3d/rosto.js'), p = fazerPiscador(1);
  let menor = 1; for (let t = 0; t < 0.95; t += 0.05) assert.equal(p.passo(0.05), 1, 'aberto antes da hora');
  let fechado = 0; for (let t = 0; t < 0.8; t += 0.05) { const a = p.passo(0.05); menor = Math.min(menor, a); if (p.piscando()) fechado += 0.05; }
  assert.ok(menor < 0.1); assert.ok(fechado > 0.4 && fechado < 0.6, 'durou ' + fechado); assert.equal(p.passo(0.05), 1);
  p.zerar(); assert.equal(p.piscando(), false);
});

// caixas medidas no jogo em 22/12/2026: palco, amigo, barraca e objetos da Vila, no tablet deitado e no celular em pé
const VILA = [
  { tela: [1280, 553], amigo: [619, 380, 210, 172], barraca: [622, 281, 300, 272], objetos: { peixe: [829, 428, 96, 77], bau: [829, 437, 96, 88], alga: [829, 418, 96, 125], 'concha-rosa': [829, 402, 96, 93], 'concha-azul': [829, 451, 32, 31] } },
  { tela: [390, 517], amigo: [176, 418, 120, 99], barraca: [179, 363, 170, 154], objetos: { peixe: [296, 445, 56, 45], bau: [296, 450, 56, 51], alga: [296, 439, 56, 73], 'concha-rosa': [296, 430, 56, 54], 'concha-azul': [296, 459, 18, 18] } },
];
const naPraia = ([l, a]) => { const praia = mundo.fazerCantoDaPraia(), tela = { l, a, horizonte: contas.horizonteDoFundo(l, a) }; praia.enquadrar(tela); return { praia, tela }; };
const caixa = ([x, y, l, a]) => ({ x, y, l, a });
/** Projeta de volta o pé e o alto de um modelo de altura 2 posto em `p`. */
const projeta = (praia, tela, p) => ({ pe: contas.naTela(praia.camera, { x: p.x, y: p.y, z: p.z }, tela), alto: contas.naTela(praia.camera, { x: p.x, y: p.y + 2 * p.escala, z: p.z }, tela) });
const longe = (praia, p) => Math.hypot(p.x - praia.camera.position.x, p.z - praia.camera.position.z);

test('encaixe: a barraca fica de pé na areia, atrás do amigo, com o alto no alto da figura', async () => {
  const { frente } = (await import('../docs/jogo-3d/cena3d/vila.js')).fazerBarraca();
  for (const { tela: t, amigo, barraca } of VILA) {
    const { praia, tela } = naPraia(t), a = contas.noChao(praia.camera, caixa(amigo), tela, 2), b = contas.noChao(praia.camera, caixa(barraca), tela, 2, frente), q = projeta(praia, tela, b), sobe = (barraca[1] + barraca[3] - q.pe.y) / barraca[3];
    assert.equal(b.y, 0); assert.ok(sobe > 0.02 && sobe < 0.17, 'o pé sobe só o que a distância pede: ' + sobe); assert.ok(Math.abs(q.alto.y - barraca[1]) < barraca[3] * 0.03, 'alto ' + q.alto.y);
    assert.ok(Math.abs(q.pe.x - (barraca[0] + barraca[2] / 2)) < barraca[2] * 0.03);
    assert.ok(longe(praia, b) > longe(praia, a) + 0.8 * a.escala, 'a barraca fica atrás do amigo');
  }
});

test('encaixe com apoio: a base do objeto fica onde a figura está, e o caixote sobe do chão até ela', () => {
  for (const { tela: t, amigo, objetos } of VILA) for (const [nome, o] of Object.entries(objetos)) {
    const { praia, tela } = naPraia(t), chao = amigo[1] + amigo[3], p = contas.noChao(praia.camera, caixa(o), tela, 2, 0, chao), q = projeta(praia, tela, p);
    assert.ok(Math.abs(q.pe.y - (o[1] + o[3])) < 3, `${nome}: base ${q.pe.y} em ${o[1] + o[3]}`); assert.ok(Math.abs(q.alto.y - o[1]) < 3, `${nome}: alto ${q.alto.y} em ${o[1]}`);
    assert.ok(Math.abs(q.pe.x - (o[0] + o[2] / 2)) < 3); assert.ok(p.y > 0, 'acima da areia');
    const pe = contas.naTela(praia.camera, { x: p.x, y: 0, z: p.z }, tela); assert.ok(Math.abs(pe.y - chao) < 3, `${nome}: o caixote pisa em ${pe.y}, o amigo em ${chao}`);
  }
});

test('encaixe: o lugar da figura sem o movimento é o mesmo antes, no meio e no fim da entrega', async () => {
  const { semMovimento } = contas, antes = { x: 829, y: 428, l: 96, a: 77 }, pai = { x: 829, y: 420, l: 96, a: 100 };
  for (const [e, f, s] of [[0, 0, 1], [-60, -4, 0.93], [-153.6, -10, 0.8]]) { // translateX(-160%) translateY(-10%) scale(.8), no começo, no meio e no fim
    const mexe = q => { const cx = pai.x + pai.l / 2, cy = pai.y + pai.a / 2; return { x: cx + e + (q.x - cx) * s, y: cy + f + (q.y - cy) * s, l: q.l * s, a: q.a * s }; };
    const v = semMovimento(mexe(antes), mexe(pai), { e, f, a: s });
    for (const k of ['x', 'y', 'l', 'a']) assert.ok(Math.abs(v[k] - antes[k]) < 1e-6, k + ' ' + v[k]);
  }
});

const AS_12 = ['fifi', 'gigi', 'gigi-alto', 'gigi-feliz', 'gigi-triste', 'caco', 'caco-bravo', 'caco-medo', 'tuca', 'tuca-triste', 'bolota', 'bolota-inchado'];
/** Largura por altura de cada figura do jogo, sem o vazio em volta (medida em 22/12/2026). */
const PROPORCAO = { fifi: 1.16, gigi: 0.855, 'gigi-alto': 1.007, 'gigi-feliz': 0.842, 'gigi-triste': 0.836, caco: 1.23, 'caco-bravo': 1.206, 'caco-medo': 1.208, tuca: 1.496, 'tuca-triste': 1.498, bolota: 1.427, 'bolota-inchado': 1.087,
  peixe: 1.325, bola: 1.002, estrela: 1.033, alga: 0.757, bau: 1.148, 'bau-aberto': 0.967, barraca: 1.11, 'lugar-oficina': 1.071 };
const T3 = await import('../docs/jogo-3d/cena3d/lib/three-0.186.1.min.js');
/** Caixa de tudo o que é opaco e visível, sem a sombra. */
const caixaDoModelo = m => { const c = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }, v = new T3.Vector3(); m.objeto.updateMatrixWorld(true);
  m.objeto.traverse(o => { if (!o.geometry || o.material.transparent || !o.visible) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); c.x0 = Math.min(c.x0, v.x); c.x1 = Math.max(c.x1, v.x); c.y0 = Math.min(c.y0, v.y); c.y1 = Math.max(c.y1, v.y); } });
  return c; };
const semNumeroQuebrado = m => m.objeto.traverse(o => { if (o.geometry) for (const a of Object.values(o.geometry.attributes)) for (const n of a.array) if (!Number.isFinite(n)) throw new Error('número quebrado'); });

test('amigos: as 12 caras do jogo, leves, com a altura e a proporção da figura', async () => {
  const { AMIGOS, fazerAmigo } = await import('../docs/jogo-3d/cena3d/amigos.js');
  assert.deepEqual(Object.keys(AMIGOS).sort(), [...AS_12].sort());
  const caras = new Set();
  for (const peca of AS_12) {
    const m = fazerAmigo(peca), n = triangulos(m.objeto), c = caixaDoModelo(m), r = (c.x1 - c.x0) / (c.y1 - c.y0) / PROPORCAO[peca]; semNumeroQuebrado(m);
    assert.ok(n <= 9000, peca + ': ' + n + ' triângulos'); assert.ok(r > 0.92 && r < 1.08, peca + ': proporção ' + r.toFixed(3) + ' da figura');
    assert.ok(Math.abs(c.y1 - m.altura) < 0.04 * m.altura && c.y0 > -0.02 * m.altura && c.y0 < 0.03 * m.altura, peca + ': vai de ' + c.y0.toFixed(2) + ' a ' + c.y1.toFixed(2));
    assert.ok(Math.abs(c.x0 + c.x1) < 0.08 * (c.x1 - c.x0), peca + ': o meio do modelo é o meio da figura');
    const h = createHash('sha1'); m.objeto.traverse(o => { if (o.geometry) h.update(new Uint8Array(o.geometry.attributes.position.array.buffer)); }); caras.add(h.digest('hex'));
  }
  assert.equal(caras.size, 12, 'nenhuma cara igual a outra');
});

test('amigos: cada cara mostra a pista que a voz ensina', async () => {
  const { fazerAmigo } = await import('../docs/jogo-3d/cena3d/amigos.js'), rosto = p => fazerAmigo(p).rosto;
  const sobe = p => { const { boca } = rosto(p); return boca[boca.length - 1].y - boca[boca.length >> 1].y; }; // canto da boca acima (+) ou abaixo (-) do meio
  for (const p of ['tuca', 'gigi-feliz', 'gigi', 'caco', 'bolota']) assert.ok(sobe(p) > 0.02, p + ' sorri: ' + sobe(p));
  for (const p of ['tuca-triste', 'gigi-triste', 'caco-bravo']) assert.ok(sobe(p) < -0.02, p + ' com a boca para baixo: ' + sobe(p));
  assert.ok(sobe('gigi-feliz') > 1.6 * sobe('gigi'), 'feliz sorri mais que a cara de sempre');
  for (const o of rosto('caco-bravo').olhos) assert.ok(o.palpebra.dentro < o.palpebra.fora - 0.03, 'brava: a pálpebra desce para o meio');
  for (const p of ['tuca-triste', 'gigi-triste']) for (const o of rosto(p).olhos) assert.ok(o.palpebra.dentro > o.palpebra.fora + 0.03, p + ': a pálpebra cai para fora');
  const aro = p => rosto(p).olhos.map(o => o.branco - o.iris);
  aro('caco-medo').forEach((a, i) => assert.ok(a >= 2 * aro('caco')[i], 'com medo, o branco aparece em volta'));
  for (const p of ['caco-medo', 'fifi', 'gigi', 'tuca', 'caco', 'bolota']) assert.ok(rosto(p).olhos.every(o => !o.palpebra), p + ' de olho bem aberto');
});

test('amigos: respiram, piscam e ficam imóveis com o movimento parado', async () => {
  const { fazerAmigo } = await import('../docs/jogo-3d/cena3d/amigos.js');
  for (const peca of AS_12) {
    const m = fazerAmigo(peca), corpo = m.objeto.children[0]; let alto = 0, piscou = false;
    for (let t = 0; t < 9; t += 0.05) { if (m.posar(0.05, {})) piscou = true; alto = Math.max(alto, corpo.scale.y); }
    assert.ok(Math.abs(alto - 1.012) < 0.001, peca + ' respira 1,2%'); assert.ok(piscou, peca + ' pisca');
    assert.equal(m.posar(0.3, { parado: true }), false); assert.deepEqual(corpo.scale.toArray(), [1, 1, 1]); m.zerar();
  }
});

test('vila: coisas, barraca e bancada leves, de pé no chão e com a proporção da figura', async () => {
  const v = await import('../docs/jogo-3d/cena3d/vila.js');
  assert.deepEqual([...v.COISAS].sort(), ['alga', 'bau', 'bau-aberto', 'bola', 'estrela', 'peixe']);
  const pecas = { ...Object.fromEntries(v.COISAS.map(n => [n, () => v.fazerCoisa(n)])), barraca: v.fazerBarraca, 'lugar-oficina': v.fazerBancada };
  for (const [nome, fazer] of Object.entries(pecas)) {
    const m = fazer(), deCima = nome.startsWith('bau'); if (deCima) m.objeto.rotation.x = 0.21; // o baú da figura mostra o tampo
    const n = triangulos(m.objeto), c = caixaDoModelo(m), r = (c.x1 - c.x0) / (c.y1 - c.y0) / PROPORCAO[nome], teto = v.COISAS.includes(nome) && nome !== 'peixe' ? 2000 : 3000; semNumeroQuebrado(m);
    assert.ok(n <= teto, `${nome}: ${n} triângulos`); assert.ok(r > 0.92 && r < 1.08, `${nome}: proporção ${r.toFixed(3)} da figura`);
    assert.ok(Math.abs(c.y1 - m.altura) < (deCima ? 0.09 : 0.04) * m.altura && Math.abs(c.y0) < (deCima ? 0.09 : 0.03) * m.altura, `${nome}: vai de ${c.y0.toFixed(2)} a ${c.y1.toFixed(2)}, altura ${m.altura}`);
    assert.ok(Math.abs(c.x0 + c.x1) < 0.08 * (c.x1 - c.x0), nome + ': o meio do modelo é o meio da figura'); assert.equal(typeof m.posar(0.1, {}), 'boolean');
    if (v.COISAS.includes(nome)) assert.ok(m.porCima, nome + ' passa na frente do Lume quando é entregue');
  }
  assert.ok(v.fazerBarraca().frente > 1.5, 'a barraca fica um passo atrás do amigo');
  const cx = v.fazerCaixote(), c = caixaDoModelo(cx); assert.ok(triangulos(cx.objeto) <= 300, 'caixote: ' + triangulos(cx.objeto)); assert.ok(cx.folga > 1);
  assert.ok(Math.abs(c.y0) < 0.01 && Math.abs(c.y1 - 1) < 0.01 && Math.abs(c.x1 - c.x0 - 1) < 0.06, 'o caixote tem tamanho 1, para o encaixe esticar'); assert.ok(cx.objeto.children.length >= 1);
});

test('peças: toda figura de bicho e de coisa em cena tem 3D, e cartão, museu e história seguem em 2D', async () => {
  const codigo = readFileSync(new URL('../docs/jogo-3d/cena3d/motor.js', import.meta.url), 'utf8');
  const { PECAS, EM_2D } = await import('../docs/jogo-3d/cena3d/elenco.js');
  for (const p of [...AS_12, 'peixe', 'bola', 'estrela', 'alga', 'bau', 'bau-aberto', 'concha-azul', 'concha-rosa', 'concha-amarela', 'barraca', 'lugar-oficina', 'caixote', 'farol', 'lume-feliz']) assert.ok(PECAS[p], p + ' tem peça em 3D');
  for (const p of ['peixe', 'bola', 'estrela', 'alga', 'bau', 'bau-aberto', 'concha-azul', 'concha-rosa', 'concha-amarela']) { assert.match(PECAS[p].onde, /\.vila/, p + ' só vira 3D na cena, nunca no cartão'); assert.equal(PECAS[p].apoio, p === 'alga' ? undefined : '.lado-morador', p); }
  assert.match(PECAS['lugar-oficina'].onde, /barraca-fundo/); assert.match(PECAS.barraca.onde, /barraca-fundo/);
  assert.ok(Array.isArray(EM_2D)); assert.match(codigo, /if \(!EM_2D\.includes\(nome\)\) registrar\(/, 'peça em EM_2D não é registrada'); assert.match(codigo, /filter\(p => !EM_2D\.includes\(p\)/, 'nem preparada');
  const fora = /const FORA = '([^']+)'/.exec(readFileSync(new URL('../docs/jogo-3d/cena3d/encaixe.js', import.meta.url), 'utf8'))[1].split(',');
  for (const s of ['.carta', '.agenda', '.agenda-grande', '.agenda-mini', '.museu', '.museu-grande', '.lugar-botao']) assert.ok(fora.includes(s), s + ' segue em 2D');
  for (const [p, { recorte: [cima, baixo] = [0, 0] }] of Object.entries(PECAS)) assert.ok(cima >= 0 && baixo >= 0 && cima + baixo < 0.08, p);
});

test('preparo: a fila dos amigos começa por um de cada lugar aberto, sem repetir', async () => {
  const { PECAS, DO_LUGAR, aPreparar } = await import('../docs/jogo-3d/cena3d/elenco.js');
  const lugares = readFileSync(new URL('../docs/jogo/lugares.js', import.meta.url), 'utf8'), rostos = [...lugares.matchAll(/\{ img: '([\w-]+)', m:/g)].map(m => m[1]);
  assert.equal(rostos.length, 6);
  for (const r of rostos) assert.ok(DO_LUGAR.praia.includes(r), r + ' é uma cara da praia');
  for (const [l, lista] of Object.entries(DO_LUGAR)) { assert.match(lugares, new RegExp(`^  ${l}: \\{ nome:`, 'm'), l + ' é lugar do jogo'); for (const p of lista) assert.ok(PECAS[p], p); }
  assert.deepEqual(aPreparar(['farol', 'vila', 'clareira']).slice(0, 4), ['fifi', 'caco', 'tuca', 'gigi-alto'], 'primeiro o que cada lugar mostra logo');
  assert.deepEqual(aPreparar(['enseada']), ['bolota-inchado', 'bolota']);
  const tudo = aPreparar(Object.keys(DO_LUGAR)); assert.equal(new Set(tudo).size, tudo.length, 'nada repetido'); assert.equal(aPreparar(['mirante', 'mercado']).length, 0);
});
