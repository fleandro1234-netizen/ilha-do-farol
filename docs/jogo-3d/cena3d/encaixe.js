// O encaixe: acha as figuras 2D da tela da criança e diz onde cada personagem 3D fica. A figura continua no lugar, invisível, e serve
// de gabarito (tamanho, posição, leitor de tela). Se o 3D sair, ela reaparece no mesmo quadro.
import { noChao, semMovimento } from './contas.js';
import { PLACA, larguraDaPlaca } from './mundo.js';

/** Cartões e símbolos ficam sempre em 2D. */
const FORA = '.carta,.agenda,.agenda-grande,.agenda-mini,.pote,.museu,.museu-grande,.proxima,.lugar-botao';
export const CAIXOTE = 'caixote';
const registro = new Map(), guardados = new Map(), ativos = new Map();

/**
 * @param {string} peca nome do arquivo da figura, sem `.webp`
 * @param {() => {objeto, altura, frente, posar(dt, sinais)}} criar
 * @param {{onde?: string, recorte?: [number, number], apoio?: string}} op `onde`: só dentro deste seletor; `recorte`: vazio em cima e embaixo na
 *   figura; `apoio`: na cena, a figura fica acima do chão deste seletor; o objeto sobe até lá, em cima de um caixote
 */
export function registrar(peca, criar, { onde = null, recorte = [0, 0], apoio = null } = {}) { registro.set(peca, { criar, onde, recorte, apoio }); }
const pecaDe = el => (/([^/]+)\.webp$/.exec(el.getAttribute('src') || '') || [])[1] || '';
function figurasDaTela(palco) {
  const lista = [...palco.querySelectorAll('img.foto')].map(el => ({ el, peca: pecaDe(el) }))
    .filter(({ el, peca }) => { const r = registro.get(peca); return r && !el.closest(FORA) && (!r.onde || el.closest(r.onde)); });
  // um caixote só para tudo o que está no mesmo lugar (as três conchas dividem o deles)
  const apoiados = registro.has(CAIXOTE) ? new Set(lista.filter(({ el, peca }) => { const { apoio } = registro.get(peca); return apoio && el.closest(apoio) && el.closest('.objeto'); }).map(({ el }) => el.closest('.objeto'))) : [];
  return [...lista, ...[...apoiados].map(el => ({ el, peca: CAIXOTE }))];
}
/** Um personagem de cada peça é feito uma vez e reaproveitado entre as telas. */
export const pronta = peca => !!(guardados.get(peca) || []).length || [...ativos.values()].some(a => a.peca === peca);
export function preparar(peca) { if (!pronta(peca)) guardar(peca, registro.get(peca).criar()); }
function guardar(peca, modelo) { if (!guardados.has(peca)) guardados.set(peca, []); guardados.get(peca).push(modelo); }
function soltar(el) { const a = ativos.get(el); ativos.delete(el); el.classList.remove('em3d'); a.modelo.objeto.removeFromParent(); guardar(a.peca, a.modelo); }

/** Põe em cena os personagens das figuras do palco e tira os que saíram. Devolve true se o elenco mudou. */
export function trocarElenco(palco, cena) {
  const lista = palco ? figurasDaTela(palco) : [], fica = new Set(lista.map(f => f.el));
  let mudou = false;
  for (const el of [...ativos.keys()]) if (!fica.has(el) || ativos.get(el).cena !== cena) { soltar(el); mudou = true; }
  for (const { el, peca } of lista) {
    if (ativos.has(el)) continue;
    const modelo = (guardados.get(peca) || []).pop() || registro.get(peca).criar();
    if (modelo.zerar) modelo.zerar();
    apagar(modelo, 1); modelo.objeto.visible = false; cena.add(modelo.objeto); if (peca !== CAIXOTE) el.classList.add('em3d');
    modelo.posto = null; ativos.set(el, { peca, modelo, cena }); mudou = true;
  }
  return mudou;
}
export const emCena = () => [...ativos].map(([el, a]) => ({ el, ...a }));

/** O que some no 2D por transparência some junto no 3D. */
function apagar(modelo, v) {
  if ((modelo.apagado ?? 1) === v) return;
  modelo.apagado = v;
  modelo.objeto.traverse(o => { const m = o.material; if (!m) return; const d = m.userData; if (!('cheio' in d)) { d.cheio = m.opacity; d.vidro = m.transparent; } m.opacity = d.cheio * v; if (m.transparent !== (d.vidro || v < 1)) { m.transparent = d.vidro || v < 1; m.needsUpdate = true; } });
}
const caixaDe = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, a: r.height }; };
/** O caixote: do chão da cena até a base das figuras, no lugar em que elas estão antes de serem entregues. */
function porCaixote(el, modelo, canto, tela) {
  const m = getComputedStyle(el).transform, g = m && m !== 'none' ? new DOMMatrix(m) : { e: 0, f: 0, a: 1 }, pai = caixaDe(el), o = modelo.objeto;
  const figuras = [...ativos].filter(([i, a]) => i !== el && el.contains(i) && registro.get(a.peca).apoio).map(([i, a]) => { const r = registro.get(a.peca), c = semMovimento(caixaDe(i), pai, g), [cima, baixo] = r.recorte;
    return { caixa: { x: c.x, y: c.y + c.a * cima, l: c.l, a: c.a * (1 - cima - baixo) }, chao: chaoDe(i, r), coisa: a.modelo }; });
  const f = figuras[figuras.length >> 1], cabe = !!f && f.chao !== null && f.caixa.l > 4 && f.caixa.a > 4;
  if (cabe) modelo.posto = el; o.visible = modelo.posto === el; if (!cabe) return; // a coisa trocou e a figura nova ainda não chegou: o caixote fica onde estava
  const p = noChao(canto.camera, f.caixa, tela, f.coisa.altura, f.coisa.frente, f.chao), c = canto.camera.position, porPixel = p.escala * f.coisa.altura / f.caixa.a;
  const larg = (Math.max(...figuras.map(q => q.caixa.x + q.caixa.l)) - Math.min(...figuras.map(q => q.caixa.x))) * porPixel * modelo.folga;
  o.scale.set(larg, Math.max(0.001, p.y), larg); o.position.set(p.x, 0, p.z); o.rotation.y = Math.atan2(c.x - p.x, c.z - p.z) * 0.8;
}
/** Onde pisa o caixote de uma figura com apoio: um pouco acima da beira da areia, para o pé dele não sair da cena. */
const chaoDe = (el, r) => { const a = r && r.apoio && el.closest(r.apoio), o = a && el.closest('.objeto'); return a ? a.getBoundingClientRect().bottom - (o ? o.offsetWidth * 0.08 : 0) : null; };

/** Põe cada personagem sobre a sua figura. */
export function posicionar(canto, tela) {
  for (const [el, { peca, modelo }] of ativos) {
    if (peca === CAIXOTE) { porCaixote(el, modelo, canto, tela); continue; }
    const o = modelo.objeto, lugar = canto.fixo && canto.fixo[peca.split('-')[0]];
    if (lugar) { o.position.set(lugar.x, lugar.y, lugar.z); o.rotation.y = 0; o.scale.setScalar(lugar.escala); o.visible = true; continue; }
    const r = el.getBoundingClientRect();
    o.visible = r.width > 4 && r.height > 4;
    if (!o.visible) continue;
    const reg = registro.get(peca), [cima, baixo] = reg.recorte, solto = el.closest('.objeto');
    if (solto) apagar(modelo, +getComputedStyle(solto).opacity);
    const p = noChao(canto.camera, { x: r.left, y: r.top + r.height * cima, l: r.width, a: r.height * (1 - cima - baixo) }, tela, modelo.altura, modelo.frente, chaoDe(el, reg));
    // o que voa até o Lume passa na frente dele: mesmo lugar na tela, mais perto de quem olha
    const c = canto.camera.position, k = modelo.porCima && el.closest('.entregue') ? 0.7 : 1;
    o.position.set(c.x + (p.x - c.x) * k, c.y + (p.y - c.y) * k, c.z + (p.z - c.z) * k); o.scale.setScalar(p.escala * k);
    o.rotation.y = Math.atan2(c.x - p.x, c.z - p.z) * 0.8; // o rosto olha para quem joga
  }
}
/** Passo de tempo de todos. Devolve true se algum anda depressa. */
export function posar(dt, parado) {
  let anda = false;
  for (const [el, { modelo }] of ativos) {
    const c = el.classList;
    if (modelo.posar(dt, { parado, acena: c.contains('acena'), danca: c.contains('danca') ? el : null, pula: !!el.closest('.pulando') })) anda = true;
  }
  return anda;
}

/* ---------- placas do mapa ---------- */
const MENOR_ALVO = 72, MENOR_LARGURA = 96; // pixels: o dedo e a placa com o nome em duas linhas
/** O mapa volta aos cartões de sempre: sai a classe e saem as medidas que o 3D pôs em cada botão. */
export function soltarPlacas(mapa) {
  mapa.classList.remove('na-ilha');
  for (const b of mapa.querySelectorAll('.lugar-botao')) for (const m of ['left', 'top', 'width', 'height']) b.style.removeProperty(m);
}
/** Prende cada botão do mapa ao seu lugar na ilha. Se não couber com folga, não mexe em nada e devolve false. */
export function porPlacas(mapa, canto, tela, palco, livre) {
  const botoes = [...mapa.querySelectorAll('.lugar-botao')], onde = canto.naTela(tela), postos = botoes.map(b => onde[b.dataset.l]);
  if (postos.some(p => !p)) return false;
  const alto = p => Math.round(p.alto - 4), pe = p => Math.max(alto(p) + MENOR_ALVO, Math.round(p.pe + PLACA));
  // lado a lado, o botão é no máximo tão largo quanto a distância até o vizinho
  let larg = larguraDaPlaca(tela.l);
  postos.forEach((p, i) => postos.slice(i + 1).forEach(q => { if (alto(p) < pe(q) && alto(q) < pe(p)) larg = Math.min(larg, Math.floor(Math.abs(p.x - q.x)) - 2); }));
  const caixas = postos.map((p, i) => ({ b: botoes[i], x: Math.round(p.x - larg / 2), y: alto(p), l: larg, a: pe(p) - alto(p) }));
  const bate = (p, q) => p.x < q.x + q.l && q.x < p.x + p.l && p.y < q.y + q.a && q.y < p.y + p.a;
  const cabe = larg >= MENOR_LARGURA && caixas.every((c, i) => c.x >= 2 && c.x + c.l <= tela.l - 2 && c.y >= livre && c.y + c.a <= tela.a - tela.beira - 2 && caixas.every((d, j) => j <= i || !bate(c, d)));
  if (!cabe) return false;
  mapa.classList.add('na-ilha');
  const r = palco.getBoundingClientRect();
  caixas.forEach(c => { const s = c.b.style; s.left = c.x - r.left + 'px'; s.top = c.y - r.top + 'px'; s.width = c.l + 'px'; s.height = c.a + 'px'; });
  return true;
}
