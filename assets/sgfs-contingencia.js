(() => {
  // A intranet HTTP oferece getRandomValues, mas pode omitir randomUUID.
  const rng = globalThis.crypto;
  if (rng?.getRandomValues && !rng.randomUUID) {
    rng.randomUUID = () => {
      const bytes = rng.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
    };
  }

  async function discoverGateway() {
    try {
      const answer = await fetch(new URL('configuracao', document.baseURI), {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(1800),
      });
      if (!answer.ok || !answer.headers.get('content-type')?.includes('application/json')) return;
      const configuration = await answer.json();
      if (configuration.gateway !== 'sgfs' || typeof configuration.publicKey !== 'string' || !configuration.publicKey) return;
      globalThis.SGFS_PUBLIC_DEPLOYMENT = false;
      globalThis.SGFS_PUBLIC_KEY = configuration.publicKey;
    } catch {
      // Em hospedagem estática, a configuração de Treinamento atende a publicação.
    }
  }

  function setup() {
    const publicDeployment = globalThis.SGFS_PUBLIC_DEPLOYMENT === true;
    const trainingUrl = globalThis.SGFS_TRAINING_SUPABASE_URL;
    const trainingKey = globalThis.SGFS_TRAINING_PUBLIC_KEY;
    const canTrain = Boolean(trainingUrl && trainingKey);
    const page = new URL(window.location.href);
    const training = publicDeployment || (canTrain && page.searchParams.get('ambiente') === 'treinamento');
    globalThis.SGFS_ACTIVE_TRAINING = training;

    const environmentSwitch = document.querySelector('#sgfs-environment-switch');
    const trainingNote = document.querySelector('#sgfs-training-note');
    if (trainingNote) trainingNote.hidden = !training;

    const localDestination = new URL(page.pathname, page.origin);
    const localTraining = new URL(localDestination);
    localTraining.searchParams.set('ambiente', 'treinamento');

    console.info('[SGFS] Ambiente ativo', training ? 'Treinamento' : 'Produção (Prefeitura)');
    let switching = false;
    if (environmentSwitch) {
      environmentSwitch.setAttribute('aria-checked', String(training));
      const productionSite = globalThis.SGFS_PRODUCTION_SITE_URL;
      const official = productionSite && new URL(productionSite);
      const sameSite = official && official.host === page.host && official.pathname === page.pathname;
      environmentSwitch.disabled = publicDeployment ? !productionSite || Boolean(sameSite) : !canTrain;
      if (environmentSwitch.disabled) environmentSwitch.title = publicDeployment
        ? 'Produção indisponível neste endereço' : 'Treinamento ainda não configurado';
      environmentSwitch.addEventListener('click', () => {
        if (switching) return;
        switching = true;
        const target = publicDeployment
          ? globalThis.SGFS_PRODUCTION_SITE_URL
          : training ? localDestination.href + '#sgfs-producao' : localTraining.href;
        window.location.assign(target);
      });
    }

    if (training || !canTrain) return;

    const healthUrl = new URL('saude', localDestination);
    const trainingHealth = trainingUrl + '/rest/v1/calendar_events?select=id&limit=0';
    const forceProduction = page.hash === '#sgfs-producao';
    let failures = 0;
    const notice = document.createElement('p');
    notice.className = 'environment-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = 'Ambiente oficial temporariamente indisponível. Aguardando conexão.';

    async function check() {
      let healthy = false;
      try {
        const response = await fetch(healthUrl, {
          cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000),
        });
        const { status } = await response.json();
        healthy = response.ok && status === 'operacional';
      } catch {
        // A nuvem será testada após duas falhas, inclusive se o gateway não responder.
      }

      failures = healthy ? 0 : failures + 1;
      if (healthy) notice.remove();
      else if (!notice.isConnected) document.querySelector('#app').before(notice);

      if (!forceProduction && !switching && failures >= 2) {
        try {
          const response = await fetch(trainingHealth, {
            headers: { apikey: trainingKey },
            cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(3500),
          });
          if (response.ok && !switching) {
            window.location.replace(localTraining.href);
            return;
          }
        } catch {
          // Sem internet, mantém o endereço atual.
        }
      }
      window.setTimeout(check, 10000);
    }

    void check();
  }

  if (globalThis.SGFS_DISCOVER_GATEWAY) globalThis.SGFS_BOOTSTRAP = discoverGateway().then(setup);
  else setup();
})();
