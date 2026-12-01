globalThis.SGFSServiceStatus = (() => {
  const vercel = 'https://sgfsbetim.vercel.app/';
  const municipal = 'http://tecnologia/SGF/';

  async function verify({base, cnes, trainingUrl, trainingKey, productionSite}) {
    const currentPage = new URL(base);
    const official = new URL(productionSite || municipal);
    const sameOrigin = currentPage.origin === official.origin;
    const mixedContent = currentPage.protocol === 'https:' && official.protocol === 'http:';
    const remoteOfficial = official.protocol === 'https:' && !mixedContent;
    const fetchFresh = (url, headers) => fetch(url, {
      headers, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(4500),
    });
    const probe = async (url, isHealthy, headers) => {
      try { return await isHealthy(await fetchFresh(url, headers)) ? 'up' : 'down'; }
      catch { return 'down'; }
    };

    async function checkMunicipality() {
      const unknown = {server:'unknown', postgres:'unknown'};
      if (!sameOrigin && !remoteOfficial) return unknown;
      try {
        const health = await fetchFresh(new URL('saude', official));
        if (health.headers.get('content-type')?.includes('application/json')) {
          const data = await health.json();
          if (['operacional','indisponivel'].includes(data.status)) {
            return {
              server:'up',
              postgres:data.postgresql === true ? 'up' : data.postgresql === false ? 'down' : 'unknown',
            };
          }
        }
      } catch { /* A página ainda pode estar disponível mesmo sem o gateway. */ }
      if (!sameOrigin) return unknown;
      return {server:await probe(new URL(official.pathname, official), response => response.ok), postgres:'unknown'};
    }

    const cnesProbe = new URL(cnes);
    cnesProbe.searchParams.set('cnes','6305245');
    const [municipality, cnesStatus, vercelStatus, supabase] = await Promise.all([
      checkMunicipality(),
      probe(cnesProbe, async response => {
        if (response.status !== 401) return false;
        return (await response.json()).detail === 'Sessão obrigatória.';
      }),
      probe(new URL('logo.png', vercel), response => response.ok && response.headers.get('content-type')?.startsWith('image/')),
      trainingUrl && trainingKey
        ? probe(trainingUrl + '/rest/v1/calendar_events?select=id&limit=0', response => response.ok, {apikey:trainingKey})
        : 'unknown',
    ]);

    return {
      'API-CNES':cnesStatus,
      'Servidor PMB':municipality.server,
      'Servidor Vercel':vercelStatus,
      'Banco Supabase':supabase,
      'Banco PostgreSQL':municipality.postgres,
    };
  }

  return {verify};
})();
