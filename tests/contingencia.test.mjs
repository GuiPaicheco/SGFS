import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const code = await readFile(new URL('../assets/sgfs-contingencia.js', import.meta.url), 'utf8');
const training = 'https://sgfsbetim.vercel.app/';

async function scenario(official, marker, trainingUrl = training, hash = '') {
  const calls = [];
  const navigations = [];
  const timers = [];
  const response = (ok, payload) => ({ ok, json: async () => payload, text: async () => payload });
  const notice = { setAttribute() {}, remove() {} };
  runInNewContext(code, {
    SGFS_TRAINING_SITE_URL: trainingUrl,
    document: {
      baseURI: 'https://intranet.invalid/SGF/?token=oficial#sessao',
      createElement: () => notice,
      querySelector: selector => selector === '#app' ? { before: () => { notice.isConnected = true; } } : null,
    },
    fetch: async (url, init) => {
      calls.push({ url: url.href, credentials: init.credentials });
      if (url.origin === 'https://intranet.invalid') return response(official, { status: 'operacional' });
      if (marker === undefined) throw Error('Sem internet');
      return response(true, marker);
    },
    window: { setTimeout: fn => timers.push(fn), location: { hash, replace: url => navigations.push(url) } },
    URL,
    AbortSignal,
  });
  await new Promise(setImmediate);
  await timers.shift()?.();
  return { calls, navigations };
}

test('ambiente oficial funcional permanece na DAPS', async () => {
  const result = await scenario(true, 'SGFS_TREINAMENTO');
  assert.equal(result.calls.length, 2);
  assert.ok(result.calls.every(call => call.url === 'https://intranet.invalid/SGF/saude'));
  assert.deepEqual(result.navigations, []);
});

test('a troca abre a raiz do treinamento sem carregar a sessão da DAPS', async () => {
  const result = await scenario(false, 'SGFS_TREINAMENTO');
  assert.equal(result.calls.length, 3);
  assert.deepEqual(result.calls.at(-1), { url: training + 'treinamento.txt', credentials: 'omit' });
  assert.deepEqual(result.navigations, [training]);
});

test('sem internet ou sem destino de treinamento a página permanece na DAPS', async () => {
  assert.deepEqual((await scenario(false, undefined)).navigations, []);
  assert.deepEqual((await scenario(false, 'outra página')).navigations, []);
  assert.deepEqual(await scenario(false, 'SGFS_TREINAMENTO', ''), { calls: [], navigations: [] });
});

test('escolher Produção ignora a troca automática durante a visita', async () => {
  const result = await scenario(false, 'SGFS_TREINAMENTO', training, '#sgfs-producao');
  assert.equal(result.calls.length, 2);
  assert.deepEqual(result.navigations, []);
});
