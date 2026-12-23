// Contas de posição e de ritmo, sem tela e sem estado: onde fica o horizonte, onde no chão cada figura pisa, e quantas vezes por
// segundo desenhar.
import * as T from './lib/three-0.186.1.min.js';

/** O fundo 2D do jogo (img/fundo.webp): tamanho e altura do horizonte, medida de cima. */
export const FUNDO = { largura: 1920, altura: 1072, horizonte: 0.6134 };
/** Onde o horizonte do fundo 2D cai dentro do palco, em pixels a partir do alto (o CSS é `center bottom / cover`). */
export function horizonteDoFundo(largura, altura) {
  return altura - (1 - FUNDO.horizonte) * FUNDO.altura * Math.max(largura / FUNDO.largura, altura / FUNDO.altura);
}

/** Câmera de frente para o mar, sem inclinar: o horizonte vai para a altura pedida deslocando a lente. `foco` em pixels. */
export function porLente(camera, { l, a, horizonte, foco }) {
  const n = camera.near / foco;
  camera.projectionMatrix.makePerspective(-l / 2 * n, l / 2 * n, horizonte * n, -(a - horizonte) * n, camera.near, camera.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

const v = new T.Vector3(), d = new T.Vector3(), vp = new T.Matrix4();
/** Ponto do mundo em pixels da tela. */
export function naTela(camera, ponto, tela) {
  v.copy(ponto).project(camera);
  return { x: (v.x + 1) / 2 * tela.l, y: (1 - v.y) / 2 * tela.a };
}

/** Distância máxima em que um personagem pisa: figura com o pé acima do horizonte fica no fim da praia, e não no céu. */
export const LONGE = 27;
/**
 * Onde pôr um modelo para ele cobrir a caixa da figura: pé no pé, altura na altura, meio no meio.
 * @param caixa {x, y, l, a} em pixels da tela · @param tela {l, a} · @param altura do modelo em tamanho 1
 * @param frente quanto o pé do modelo avança para quem olha, em tamanho 1; maior que isso, ele fica um passo atrás
 * @param chao para o que está em cima de um caixote: a altura da tela em que o caixote pisa; o modelo sobe até a base da figura
 */
export function noChao(camera, caixa, tela, altura, frente = 0, chao = null) {
  const olho = v.setFromMatrixPosition(camera.matrixWorld).clone();
  d.set((caixa.x + caixa.l / 2) / tela.l * 2 - 1, 1 - (chao === null ? caixa.y + caixa.a : chao) / tela.a * 2, 0.5).unproject(camera).sub(olho);
  const plano = Math.hypot(d.x, d.z) || 1e-6, desce = -d.y / plano;
  const longe = desce > 1e-4 ? Math.min(LONGE, olho.y / desce) : LONGE;
  const ux = d.x / plano, uz = d.z / plano, naLente = y => 1 - y / tela.a * 2, m = vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  let escala = 0, x = 0, y = 0, z = 0;
  for (let i = 0; i < 4; i++) {
    const dist = longe + frente * escala;
    x = olho.x + ux * dist; z = olho.z + uz * dist;
    // altura com que um poste neste ponto encosta numa linha da tela
    const ay = m[1] * x + m[9] * z + m[13], aw = m[3] * x + m[11] * z + m[15], poste = alvo => (alvo * aw - ay) / (m[5] - alvo * m[7]);
    if (chao !== null) y = poste(naLente(caixa.y + caixa.a));
    escala = Math.max(0.01, poste(naLente(caixa.y)) - y) / altura;
  }
  return { x, y, z, escala };
}
/** Onde a figura estaria sem o movimento do pai (`transform` com translação e, f e tamanho a, em volta do meio): é ali que o caixote fica. */
export function semMovimento(caixa, pai, { e, f, a }) {
  const mx = pai.x + pai.l / 2, my = pai.y + pai.a / 2;
  return { x: mx - e + (caixa.x - mx) / a, y: my - f + (caixa.y - my) / a, l: caixa.l / a, a: caixa.a / a };
}

const LENTO = 34, LENTO_DEMAIS = 120, AMOSTRA = 45, SEGUIDOS = 5; // milissegundos por desenho, e quantos desenhos contam
/**
 * Julga se o aparelho acompanha. Cada chamada recebe quanto um desenho custou, em milissegundos, e devolve 'segue', 'menos' (metade dos
 * últimos 45 passou de 34 ms) ou 'pesado' (5 seguidos acima de 120 ms). Um engasgo solto não conta.
 */
export function fazerJuiz() {
  let amostra = [], pesados = 0;
  return ms => {
    pesados = ms > LENTO_DEMAIS ? pesados + 1 : 0;
    if (pesados >= SEGUIDOS) { pesados = 0; amostra = []; return 'pesado'; }
    amostra.push(ms); if (amostra.length < AMOSTRA) return 'segue';
    const meio = amostra.sort((a, b) => a - b)[AMOSTRA >> 1]; amostra = [];
    return meio > LENTO ? 'menos' : 'segue';
  };
}

/** Desenhos por segundo: parado, nenhum; onda ou dança, 30; fala tocando, 15; cena calma, 20. */
export const ritmo = ({ andando, falando, parado }) => (parado ? 0 : andando ? 30 : falando ? 15 : 20);
