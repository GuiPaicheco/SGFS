(() => {
  'use strict';
  const events = [];
  const original = window.fetch.bind(window);
  const operations = new Map([
    ['api-preview','Prévia CNES'], ['api-apply','Aplicar CNES'],
    ['leave-resources','Abrir férias'], ['preview-leave','Simular férias'],
    ['create-leave','Salvar férias'], ['close-leave','Encerrar registro'],
  ]);

  function record(service, result, details = {}) {
    const environment = globalThis.SGFS_ACTIVE_TRAINING;
    const event = {
      dataUTC: new Date().toISOString(),
      ambiente: environment == null ? 'Inicialização' : environment ? 'Treinamento' : 'Produção',
      servico: service, resultado: result, ...details,
    };
    events.push(event);
    if (events.length > 150) events.shift();
    console[result === 'OK' || result === 'Esperado' ? 'info' : 'warn']('[SGFS] Diagnóstico', event);
  }

  function classify(input, init) {
    const url = new URL(input?.url ?? input, document.baseURI);
    const path = url.pathname;
    const local = url.origin === location.origin;
    const target = local ? 'Site atual' : url.hostname === 'sgfsbetim.vercel.app' ? 'Vercel'
      : url.hostname.endsWith('.supabase.co') ? 'Supabase' : 'Externo';
    if (/\/api\/cnes(-treinamento)?$/.test(path)) {
      const probe = !new Headers(init?.headers ?? input?.headers).has('authorization');
      return { target, service: probe ? 'Sonda CNES' : 'Consulta CNES', probe };
    }
    if (/\/configuracao$/.test(path)) return { target, service:'Configuração municipal' };
    if (/\/saude$/.test(path)) return { target, service:'Saúde municipal' };
    if (path.includes('/auth/v1/')) return { target, service:'Autenticação' };
    if (path.includes('/rest/v1/')) return { target, service:'API de dados' };
    if (path.includes('/functions/v1/')) {
      let service = path.endsWith('/manage-cnes') ? 'Cadastro CNES' : path.endsWith('/manage-rh') ? 'RH' : 'Operação';
      if (typeof init?.body === 'string' && init.body.length < 4000000) {
        try { service = operations.get(JSON.parse(init.body)?.action) || service; } catch { /* Sem etapa conhecida. */ }
      }
      return { target, service };
    }
    return { target, service:'Recurso' };
  }

  window.fetch = async (input, init) => {
    let info;
    try { info = classify(input, init); } catch { return original(input, init); }
    const start = performance.now();
    const log = (result, status) => record(info.service, result, {
      destino: info.target, http: status, duracaoMs: Math.round(performance.now() - start),
    });
    try {
      const response = await original(input, init);
      const expected = info.probe && response.status === 401;
      log(expected ? 'Esperado' : response.ok ? 'OK' : 'Erro HTTP', response.status);
      return response;
    } catch (error) {
      log(error?.name === 'TimeoutError' ? 'Tempo esgotado' : error?.name === 'AbortError' ? 'Cancelado' : 'Falha de comunicação');
      throw error;
    }
  };
  window.addEventListener('error', e => record('Interface', e.target === window ? 'Erro de execução' : 'Recurso indisponível'), true);
  window.addEventListener('unhandledrejection', () => record('Interface', 'Operação interrompida'));
  globalThis.SGFSDiagnostics = { invalidCnes: () => record('Consulta CNES', 'Resposta inválida') };
  document.querySelector('#sgfs-download-log')?.addEventListener('click', () => {
    const report = { versao: globalThis.SGFSReleases?.[0]?.version, eventos: events };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type:'application/json'}));
    link.download = 'SGFS-diagnostico-' + Date.now() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  });
})();
