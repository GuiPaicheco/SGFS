import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../assets/sgfs-service-status.js', import.meta.url), 'utf8');
const municipal = 'http://tecnologia/SGF/';
const cloud = 'https://sgfsbetim.vercel.app/';
const trainingUrl = 'https://projeto.supabase.co';
const trainingKey = 'sb_publishable_teste';
const widget = await readFile(new URL('../assets/sgfs-admin-panel.js', import.meta.url), 'utf8');

function arrange(fetch) {
  const context = {fetch, URL, AbortSignal};
  runInNewContext(source, context);
  return context.SGFSServiceStatus;
}

test('hospedagem estática confirma a página municipal sem inferir o estado do DAPS', async () => {
  const status = arrange(async (url, options) => {
    const request = new URL(url);
    if (request.pathname.endsWith('/saude')) return new Response('', {status:404});
    if (request.pathname === '/SGF/') return new Response('Página estática');
    if (request.pathname === '/logo.png') return new Response('imagem', {headers:{'content-type':'image/png'}});
    if (request.pathname.endsWith('/calendar_events')) {
      assert.equal(options.headers.apikey, trainingKey);
      return Response.json([]);
    }
    return Response.json({detail:'Sessão obrigatória.'}, {status:401});
  });
  const result = await status.verify({base:municipal,cnes:new URL('api/cnes',cloud),trainingUrl,trainingKey});
  assert.equal(result['Servidor PMB'],'up');
  assert.equal(result['Banco PostgreSQL'],'unknown');
  assert.equal(result['Banco Supabase'],'up');
  assert.equal(result['Servidor Vercel'],'up');
  assert.equal(result['API-CNES'],'up');
});

test('gateway acessível pode apontar falha no DAPS sem deixar o servidor vermelho', async () => {
  const status = arrange(async url => {
    const request = new URL(url);
    if (request.pathname.endsWith('/saude')) {
      return Response.json({status:'indisponivel',postgresql:false}, {status:503});
    }
    throw Error('Sem resposta');
  });
  const result = await status.verify({base:municipal,cnes:new URL('api/cnes',municipal)});
  assert.equal(result['Servidor PMB'],'up');
  assert.equal(result['Banco PostgreSQL'],'down');
  assert.equal(result['Banco Supabase'],'unknown');
  assert.equal(result['API-CNES'],'down');
});

test('Vercel em HTTPS evita verificar a intranet municipal em HTTP', async () => {
  const requests = [];
  const status = arrange(async url => {
    requests.push(String(url));
    throw Error('Sem resposta');
  });
  const result = await status.verify({base:cloud,cnes:new URL('api/cnes',cloud),trainingUrl,trainingKey});
  assert.equal(result['Servidor PMB'],'unknown');
  assert.equal(result['Banco PostgreSQL'],'unknown');
  assert.ok(!requests.some(url => url.startsWith(municipal)));
});

test('avisos imediatos continuam ativos e os programados indicam a fase correta', () => {
  const context = {Intl, URL};
  runInNewContext(widget,context);
  const {noticeStatus} = context.SGFSAdminPanel;
  const notice = {status:'published',starts_at:'2026-12-01T12:00Z',ends_at:'2026-12-02T12:00Z'};
  assert.equal(noticeStatus(notice,Date.parse('2026-12-01T11:59Z')),'Agendado');
  assert.equal(noticeStatus(notice,Date.parse(notice.starts_at)),'Em exibição');
  assert.equal(noticeStatus(notice,Date.parse(notice.ends_at)),'Encerrado');
  assert.equal(noticeStatus({...notice,immediate:true},Date.parse('2028-12-01T12:00Z')),'Em exibição até retirada');
  assert.equal(noticeStatus({...notice,immediate:true,status:'withdrawn'},0),'Retirado');
});
