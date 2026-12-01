import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../assets/sgfs-admin-panel.js', import.meta.url), 'utf8');
const runtime = { URL, Intl };
runInNewContext(source, runtime);
const esc = text => String(text).replaceAll('<', '&lt;').replaceAll('>', '&gt;');

test('avisos são mostrados como texto e orientações aparecem só na entrada', () => {
  const container = {};
  const data = {
    notices: [{title:'<script>', message:'Aviso de manutenção'}],
    guidance: {guidance:'Procure o suporte', support:'Ramal 123', manual_url:'https://example.test/manual'},
  };
  runtime.SGFSAdminPanel.renderSite(container, data, esc, false);
  assert.match(container.innerHTML, /&lt;script&gt;/);
  assert.doesNotMatch(container.innerHTML, /Ramal 123/);
  runtime.SGFSAdminPanel.renderSite(container, data, esc, true);
  assert.match(container.innerHTML, /Ramal 123/);
  assert.match(container.innerHTML, /href="https:\/\/example.test\/manual"/);
});

test('orientações nunca dão um link que não seja HTTPS válido', () => {
  const withCredentials = new URL('https://example.test');
  withCredentials.username = 'fixture';
  for (const manual_url of ['javascript:alert(1)', 'http://example.test', withCredentials.href]) {
    const container = {};
    runtime.SGFSAdminPanel.renderSite(container, {guidance:{manual_url}}, esc, true);
    assert.equal(container.hidden, true);
    assert.equal(container.innerHTML, '');
  }
});
