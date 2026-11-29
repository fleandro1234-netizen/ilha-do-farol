// Tarefa 5: PIN com PBKDF2 e trava de tentativas guardada na loja. Testes com 1.000 voltas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { criarPin, conferirPin, temPin, trocarPinPorArquivo } from '../ilha/js/nucleo/pin.js';

const ITER = { iter: 1000 };

test('PIN 12a4 e 123 recusados; 4 a 6 números aceitos', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await assert.rejects(criarPin(loja, 'profissional', '12a4', ITER), /pin-invalido/);
  await assert.rejects(criarPin(loja, 'profissional', '123', ITER), /pin-invalido/);
  await assert.rejects(criarPin(loja, 'profissional', '1234567', ITER), /pin-invalido/);
  await assert.rejects(criarPin(loja, 'admin', '1234', ITER), /papel-invalido/);
  await criarPin(loja, 'profissional', '123456', ITER);
  assert.equal(await temPin(loja, 'profissional'), true);
  assert.equal(await temPin(loja, 'responsavel'), false);
  const gravado = await loja.ler('aparelho', 'pin:profissional');
  assert.equal(gravado.iter, 1000);
  assert.match(gravado.resumo, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(gravado).includes('123456'), 'o PIN não fica em claro');
});

test('PIN da família igual ao da profissional é recusado', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'profissional', '2468', ITER);
  await assert.rejects(criarPin(loja, 'responsavel', '2468', ITER), /pin-repetido/);
  await criarPin(loja, 'responsavel', '1357', ITER);
  assert.deepEqual(await conferirPin(loja, '1357'), { papel: 'responsavel' });
  assert.deepEqual(await conferirPin(loja, '2468'), { papel: 'profissional' });
});

test('sem crypto.subtle, criarPin lança sem-cripto', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await assert.rejects(criarPin(loja, 'profissional', '1234', { iter: 1000, subtle: null }), /sem-cripto/);
  assert.equal(await temPin(loja, 'profissional'), false);
});

test('5 erros dão 60 s, dobrando até 900 s; acertar zera; a contagem sobrevive a reabrir', async () => {
  const ad = adaptadorMemoria();
  let loja = criarLoja(ad);
  await criarPin(loja, 'profissional', '1234', ITER);
  for (let i = 1; i <= 4; i++) assert.deepEqual(await conferirPin(loja, '0000', { agora: 0 }), { erro: 'pin-errado', esperaMs: 0 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 0 }), { erro: 'pin-errado', esperaMs: 60000 });
  assert.deepEqual(await conferirPin(loja, '1234', { agora: 0 }), { erro: 'travado', esperaMs: 60000 }, 'o certo também espera');
  loja = criarLoja(ad); // reabrir o app
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 30000 }), { erro: 'travado', esperaMs: 30000 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 60000 }), { erro: 'pin-errado', esperaMs: 120000 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 180000 }), { erro: 'pin-errado', esperaMs: 240000 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 420000 }), { erro: 'pin-errado', esperaMs: 480000 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 900000 }), { erro: 'pin-errado', esperaMs: 900000 });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 1800000 }), { erro: 'pin-errado', esperaMs: 900000 }, 'teto');
  assert.deepEqual(await conferirPin(loja, '1234', { agora: 2700000 }), { papel: 'profissional' });
  assert.deepEqual(await conferirPin(loja, '0000', { agora: 2700001 }), { erro: 'pin-errado', esperaMs: 0 }, 'acertar zerou');
});

test('uma conta de PBKDF2 por tentativa, comparada com os dois resumos', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'profissional', '1111', ITER);
  await criarPin(loja, 'responsavel', '2222', ITER);
  let contas = 0;
  const espiao = {
    importKey: (...a) => webcrypto.subtle.importKey(...a),
    deriveBits: (...a) => { contas++; return webcrypto.subtle.deriveBits(...a); },
  };
  assert.deepEqual(await conferirPin(loja, '2222', { subtle: espiao }), { papel: 'responsavel' });
  assert.equal(contas, 1);
  await conferirPin(loja, '9999', { subtle: espiao });
  assert.equal(contas, 2);
  await conferirPin(loja, '12', { subtle: espiao });
  assert.equal(contas, 2, 'PIN fora do formato não chega a derivar');
});

test('trocarPinPorArquivo troca o PIN e tira a espera', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'responsavel', '1234', ITER);
  for (let i = 0; i < 5; i++) await conferirPin(loja, '0000', { agora: 0 });
  await trocarPinPorArquivo(loja, 'responsavel', '5678', ITER);
  assert.deepEqual(await conferirPin(loja, '5678', { agora: 1 }), { papel: 'responsavel' });
  assert.deepEqual(await conferirPin(loja, '1234', { agora: 2 }), { erro: 'pin-errado', esperaMs: 0 });
});

test('5 tentativas erradas ao mesmo tempo contam 5 (uma conferência por vez) e travam', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'profissional', '2468', ITER);
  const rs = await Promise.all(['0001', '0002', '0003', '0004', '0005'].map(p => conferirPin(loja, p, { agora: 1000 })));
  assert.equal((await loja.ler('aparelho', 'tentativas')).erros, 5);
  assert.equal(rs[4].esperaMs, 60000, 'a quinta tentativa já dá a espera');
  assert.equal((await conferirPin(loja, '2468', { agora: 2000 })).erro, 'travado', 'nem o PIN certo entra durante a espera');
});

test('o erro é contado antes da conta lenta: a tentativa interrompida no meio já conta', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'profissional', '2468', ITER);
  let contadoAntes = null;
  const subtle = {
    importKey: (...a) => webcrypto.subtle.importKey(...a),
    deriveBits: async (...a) => { contadoAntes = (await loja.ler('aparelho', 'tentativas')).erros; return webcrypto.subtle.deriveBits(...a); },
  };
  await conferirPin(loja, '1111', { agora: 1000, subtle });
  assert.equal(contadoAntes, 1, 'o erro já estava gravado quando a conta começou');
  assert.deepEqual(await conferirPin(loja, '2468', { agora: 2000 }), { papel: 'profissional' });
  assert.equal((await loja.ler('aparelho', 'tentativas')).erros, 0, 'acertar zera');
});

test('com a gravação falhando, a trava continua valendo nesta abertura (nada de tentativa sem limite)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await criarPin(loja, 'profissional', '2468', ITER);
  const gravarDeVerdade = loja.gravar;
  loja.gravar = async (colecao, ...resto) => { if (colecao === 'aparelho') throw new Error('sem-espaco'); return gravarDeVerdade(colecao, ...resto); };
  for (let i = 0; i < 5; i++) await conferirPin(loja, '0000', { agora: 1000 });
  assert.equal((await conferirPin(loja, '2468', { agora: 2000 })).erro, 'travado');
  assert.deepEqual(await conferirPin(loja, '2468', { agora: 1000 + 60000 }), { papel: 'profissional' }, 'depois da espera, o PIN certo entra mesmo sem gravar');
});
