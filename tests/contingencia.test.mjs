import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const code = await readFile(new URL('../assets/sgfs-contingencia.js', import.meta.url), 'utf8');
const official = 'http://tecnologia/SGF/';
const cloud = 'https://sgfsbetim.vercel.app/';
const backend = 'https://abcdefghijklmnopqrst.supabase.co';
const training = official + '?ambiente=treinamento';

async function run({ crypto, url = official, publicDeployment = false, status = 200, cloudStatus = 200, click = false, discover = false, gateway = false } = {}) {
  const destinations = [];
  const calls = [];
  const timers = [];
  let clickHandler;
  const toggle = {
    addEventListener: (_, fn) => { clickHandler = fn; },
    setAttribute() {},
  };
  const buttons = {};
  let warning;
  const app = {
    removeAttribute() {},
    querySelector(id) { return buttons[id] ??= {}; },
    before(element) { warning = element; },
  };
  const context = {
    SGFS_PUBLIC_DEPLOYMENT: publicDeployment,
    SGFS_DISCOVER_GATEWAY: discover,
    SGFS_PRODUCTION_SITE_URL: official + '#sgfs-producao',
    SGFS_TRAINING_SUPABASE_URL: backend,
    SGFS_TRAINING_PUBLIC_KEY: 'sb_publishable_ficticio',
    document: {
      baseURI: url,
      createElement: () => ({ setAttribute() {}, remove() {}, append(...children) { this.children = children; } }),
      querySelector: selector => ({
        '#sgfs-environment-switch': toggle, '#app': app,
      })[selector],
    },
    window: { confirm: () => true, setTimeout: fn => timers.push(fn), location: {
      href: url, assign: value => destinations.push(value), replace: value => destinations.push(value),
    } },
    fetch: async (input, init) => {
      const href = String(input);
      calls.push({ href, credentials: init.credentials });
      if (href.endsWith('/configuracao')) return {
        ok: gateway, headers: new Headers({'content-type':'application/json'}),
        json: async () => ({ gateway:'sgfs', publicKey:'chave-publica-municipal' }),
      };
      const result = href.startsWith(official) ? status : cloudStatus;
      if (!result) throw Error('Sem rede');
      return { status: result, ok: result === 200, json: async () => ({ status: result === 200 ? 'operacional' : 'indisponivel' }) };
    },
    URL, AbortSignal, Headers, crypto,
  };
  runInNewContext(code, context);
  await context.SGFS_BOOTSTRAP;
  if (click) clickHandler();
  await new Promise(setImmediate);
  await timers.shift()?.();
  return { destinations, buttons, warning, calls, training: context.SGFS_ACTIVE_TRAINING, publicKey: context.SGFS_PUBLIC_KEY, disabled: toggle.disabled };
}

test('indisponibilidade durante a sessão exige escolha e descarta parâmetros oficiais', async () => {
  const result = await run({ url: official + '?token=ficticio#sessao', status: 503 });
  assert.deepEqual(result.destinations, []);
  assert.equal(result.calls.length, 2);
  result.warning.children[1].onclick();
  assert.deepEqual(result.destinations, [training]);
});

test('Produção saudável, forçada ou sem acesso à nuvem permanece no domínio municipal', async () => {
  for (const options of [{}, { status: 0, cloudStatus: 0 }, { status: 503, cloudStatus: 0 }, { status: 503, url: official + '#sgfs-producao' }]) {
    assert.deepEqual((await run(options)).destinations, []);
  }
});

test('o seletor municipal mantém o domínio nos dois sentidos', async () => {
  assert.deepEqual((await run({ click: true })).destinations, [training]);
  const result = await run({ url: training, click: true });
  assert.equal(result.training, true);
  assert.deepEqual(result.calls, []);
  assert.deepEqual(result.destinations, [official + '#sgfs-producao']);
});

test('a publicação externa inicia em Treinamento e encaminha Produção à Prefeitura', async () => {
  const result = await run({ url: cloud, publicDeployment: true, click: true });
  assert.equal(result.training, true);
  assert.deepEqual(result.calls, []);
  assert.deepEqual(result.destinations, [official + '#sgfs-producao']);
});

test('falha de rede não troca o banco automaticamente', async () => {
  assert.deepEqual((await run({ status: 0 })).destinations, []);
});

test('pasta municipal aguarda escolha e gateway ativo inicia em Produção', async () => {
  const staticSite = await run({ url:official.toLowerCase(), publicDeployment:true, discover:true });
  assert.equal(staticSite.training, undefined);
  assert.deepEqual(staticSite.destinations, []);
  staticSite.buttons['#choose-training'].onclick();
  assert.deepEqual(staticSite.destinations, [training.replace('SGF','sgf')]);
  const manual = await run({url:training, publicDeployment:true, discover:true, click:true});
  assert.equal(manual.training,true);
  assert.deepEqual(manual.destinations,[official]);
  const municipal = await run({ publicDeployment:true, discover:true, gateway:true });
  assert.equal(municipal.training, false);
  assert.equal(municipal.publicKey, 'chave-publica-municipal');
  assert.equal(municipal.disabled, false);
});

test('intranet HTTP gera UUID v4 distintos e preserva a implementação nativa em HTTPS', async () => {
  const rng = { getRandomValues: bytes => globalThis.crypto.getRandomValues(bytes) };
  await run({ crypto: rng, publicDeployment: true });
  const ids = new Set(Array.from({ length: 100 }, () => rng.randomUUID()));
  assert.equal(ids.size, 100);
  for (const id of ids) assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  const native = rng.randomUUID;
  await run({ url: cloud, crypto: rng, publicDeployment: true });
  assert.equal(rng.randomUUID, native);
});
