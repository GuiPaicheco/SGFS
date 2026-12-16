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
    const official = globalThis.SGFS_PRODUCTION_SITE_URL && new URL(globalThis.SGFS_PRODUCTION_SITE_URL);
    const municipal = official && official.origin === page.origin &&
      official.pathname.toLowerCase() === page.pathname.toLowerCase();
    const localDestination = new URL(page.pathname, page.origin);
    const localTraining = new URL(localDestination);
    localTraining.searchParams.set('ambiente', 'treinamento');
    const explicit = canTrain && page.searchParams.get('ambiente') === 'treinamento';
    const environmentSwitch = document.querySelector('#sgfs-environment-switch');
    if (publicDeployment && municipal && !explicit) {
      const app = document.querySelector('#app');
      app.innerHTML = '<section class="card"><h1>Produção indisponível</h1>' +
        '<p>Não foi possível conectar ao sistema da Prefeitura. Tente novamente para fazer lançamentos oficiais.</p>' +
        (canTrain ? '<p>No Treinamento, os lançamentos não têm validade oficial e não passam para a Produção.</p>' : '') +
        '<div class="actions"><button class="button button-primary" id="retry-production">Tentar novamente</button>' +
        (canTrain ? '<button class="button button-secondary" id="choose-training">Continuar em Treinamento</button>' : '') +
        '</div></section>';
      app.removeAttribute('aria-busy');
      app.querySelector('#retry-production').onclick = () => window.location.reload();
      if (canTrain) app.querySelector('#choose-training').onclick = () => window.location.assign(localTraining.href);
      return false;
    }
    const training = publicDeployment || explicit;
    globalThis.SGFS_ACTIVE_TRAINING = training;
    const trainingNote = document.querySelector('#sgfs-training-note');
    if (trainingNote) trainingNote.hidden = !training;
    console.info('[SGFS] Ambiente ativo', training ? 'Treinamento' : 'Produção (Prefeitura)');
    let switching = false;
    if (environmentSwitch) {
      environmentSwitch.setAttribute('aria-checked', String(training));
      const productionSite = globalThis.SGFS_PRODUCTION_SITE_URL;
      environmentSwitch.disabled = publicDeployment ? !productionSite : !canTrain;
      if (environmentSwitch.disabled) environmentSwitch.title = publicDeployment
        ? 'Produção indisponível neste endereço' : 'Treinamento ainda não configurado';
      environmentSwitch.addEventListener('click', () => {
        if (switching) return;
        switching = true;
        const target = publicDeployment
          ? (municipal ? localDestination.href : globalThis.SGFS_PRODUCTION_SITE_URL)
          : training ? localDestination.href + '#sgfs-producao' : localTraining.href;
        window.location.assign(target);
      });
    }

    if (training || !canTrain) return;

    const healthUrl = new URL('saude', localDestination);
    let failures = 0;
    const notice = document.createElement('p');
    notice.className = 'environment-notice';
    notice.setAttribute('role', 'status');
    const message = document.createElement('span');
    message.textContent = 'Produção indisponível. Aguardando conexão. ';
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'button button-secondary';
    choose.textContent = 'Continuar em Treinamento';
    choose.onclick = () => {
      if (window.confirm('Sair da Produção? Alterações não salvas serão perdidas. Os lançamentos no Treinamento não têm validade oficial.')) {
        window.location.assign(localTraining.href);
      }
    };
    notice.append(message, choose);

    async function check() {
      let healthy = false;
      try {
        const response = await fetch(healthUrl, {
          cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000),
        });
        const { status } = await response.json();
        healthy = response.ok && status === 'operacional';
      } catch {
        // A indisponibilidade nunca deve trocar o banco durante uma sessão.
      }
      failures = healthy ? 0 : failures + 1;
      if (healthy) notice.remove();
      else if (failures >= 2 && !notice.isConnected) document.querySelector('#app').before(notice);
      window.setTimeout(check, 10000);
    }

    void check();
  }

  if (globalThis.SGFS_DISCOVER_GATEWAY) globalThis.SGFS_BOOTSTRAP = discoverGateway().then(setup);
  else if (setup() === false) globalThis.SGFS_BOOTSTRAP = Promise.resolve(false);
})();
