import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../assets/sgfs-admin-panel.js', import.meta.url), 'utf8');
const runtime = { URL, Intl };
runInNewContext(source, runtime);
const esc = text => String(text).replaceAll('<', '&lt;').replaceAll('>', '&gt;');

test('avisos são texto, sem exibir orientações antigas na entrada', () => {
  const container = {};
  const data = {
    notices: [{title:'<script>', message:'Aviso de manutenção'}],
    guidance: {guidance:'Procure o suporte', support:'Ramal 123'},
  };
  runtime.SGFSAdminPanel.renderSite(container, data, esc);
  assert.match(container.innerHTML, /&lt;script&gt;/);
  assert.doesNotMatch(container.innerHTML, /Ramal 123|Procure o suporte/);
  runtime.SGFSAdminPanel.renderSite(container, {guidance:data.guidance}, esc);
  assert.equal(container.hidden, true);
});

test('aviso ativo, agendado, rascunho e aviso restrito anterior recebem grupos distintos', () => {
  const now = Date.parse('2026-12-01T18:00Z');
  const group = runtime.SGFSAdminPanel.noticeGroup;
  const publicNotice = {status:'published',audience:'all',starts_at:'2026-12-01T17:00Z',ends_at:'2026-12-01T19:00Z'};
  assert.equal(group(publicNotice,now),'live');
  assert.equal(group(publicNotice,Date.parse('2026-12-01T16:00Z')),'scheduled');
  assert.equal(group(publicNotice,Date.parse('2026-12-01T19:00Z')),'past');
  assert.equal(group({...publicNotice,status:'draft'},now),'drafts');
  assert.equal(group({...publicNotice,audience:'authenticated'},now),'legacy');
  assert.equal(group({...publicNotice,immediate:true},now),'live');
});

test('auditoria traduz ação e papel e guarda identificadores apenas nas referências', () => {
  const record = {
    action:'sgfs_terms_accepted', occurred_at:'2026-12-01T18:59Z', event_id:25, actor_role:'rh',
    full_name:'Gestão provisória do SGF', entity_type:'profile', entity_id:'perfil-1', document_version:'2026-11-24',
  };
  const markup = runtime.SGFSAdminPanel.auditCard(record,esc);
  const [summary,references] = markup.split('<details>');
  assert.match(summary,/Ciência dos Termos de Uso e do Aviso de Privacidade/);
  assert.match(summary,/Gestão provisória do SGF · RH/);
  assert.match(summary,/Perfil de acesso/);
  assert.match(summary,/2026-11-24/);
  assert.doesNotMatch(summary,/sgfs_terms_accepted|perfil-1/);
  assert.match(references,/sgfs_terms_accepted/);
  assert.match(references,/perfil-1/);
});

test('diagnóstico fica no status do administrador e sai do rodapé', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /Baixar diagnóstico|sgfs-download-log/);
  assert.match(source, /Status do sistema<\/h2>(?:(?!<\/section>)[\s\S])*Baixar diagnóstico/);
  const app = {};
  await runtime.SGFSAdminPanel.mount({ app, shell: (_,__,body) => body, current: () => true,
    request: async () => { throw Error('Acesso negado'); } });
  assert.doesNotMatch(app.innerHTML, /Baixar diagnóstico/);
});
