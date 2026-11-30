(() => {
  const environmentSwitch = document.querySelector('#sgfs-environment-switch');
  let switching = false;
  environmentSwitch?.addEventListener('click', () => {
    switching = true;
    window.location.assign(environmentSwitch.dataset.target);
  });

  const trainingUrl = globalThis.SGFS_TRAINING_SITE_URL;
  if (!trainingUrl) return;

  const healthUrl = new URL('saude', document.baseURI);
  const markerUrl = new URL('treinamento.txt', trainingUrl);

  const forceProduction = window.location.hash === '#sgfs-producao';

  let consecutiveFailures = 0;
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
      healthy = response.ok && (await response.json()).status === 'operacional';
    } catch {
      // A rede municipal ou o gateway pode estar indisponível.
    }

    if (healthy) {
      consecutiveFailures = 0;
      notice.remove();
    } else {
      consecutiveFailures += 1;
      if (!notice.isConnected) document.querySelector('#app').before(notice);
    }

    if (!forceProduction && !switching && consecutiveFailures >= 2) {
      try {
        const response = await fetch(markerUrl, {
          cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(3500),
        });
        if (response.ok && (await response.text()) === 'SGFS_TREINAMENTO' && !forceProduction && !switching) {
          // Descarta o caminho, parâmetros de recuperação e estado da página oficial.
          window.location.replace(trainingUrl);
          return;
        }
      } catch {
        // Sem acesso à nuvem, permanece na página atual e aguarda a rede.
      }
    }
    window.setTimeout(check, 10000);
  }

  void check();
})();
