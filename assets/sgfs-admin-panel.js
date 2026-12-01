globalThis.SGFSAdminPanel = (() => {
  const zone = 'America/Sao_Paulo';
  const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  const inputDate = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  const dateLabel = value => value ? dateTime.format(new Date(value)) : 'Sem verificação';
  const inputValue = value => value ? inputDate.format(new Date(value)).replace(' ', 'T') : '';
  const httpsUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  };

  function renderSite(container, data, esc, entry) {
    const guidance = data.guidance ?? {};
    const manual = httpsUrl(guidance.manual_url);
    container.innerHTML = (data.notices ?? []).map(notice =>
      '<section class="card sgfs-admin-notice"><strong>' + esc(notice.title) + '</strong><p>' + esc(notice.message) + '</p></section>'
    ).join('') + (entry && (guidance.guidance || guidance.support || manual)
      ? '<section class="card sgfs-admin-notice">' +
        (guidance.guidance ? '<p>' + esc(guidance.guidance) + '</p>' : '') +
        (guidance.support ? '<p>Suporte: ' + esc(guidance.support) + '</p>' : '') +
        (manual ? '<a href="' + esc(manual) + '">Manual do SGFS</a>' : '') + '</section>' : '');
    container.hidden = !container.innerHTML;
  }

  async function mount({app, esc, shell, request, verify, cnesStatus, environment, api, current, refreshSite}) {
    app.innerHTML = shell('Painel Admin', environment, '<p role="status">Carregando o painel…</p>');
    let overview;
    try { overview = await request('overview'); }
    catch { if (current()) app.innerHTML = shell('Painel Admin', environment, '<p role="alert">Não foi possível carregar o painel.</p>'); return; }
    if (!current()) return;
    let selected;
    let cursor;
    let historyGeneration = 0;
    let filter = {};
    const guidance = overview.guidance ?? {};
    app.innerHTML = shell('Painel Admin', environment, `
      <section class="card"><h2>Avisos programados</h2>
        <div id="sgfs-admin-notices"></div>
        <form class="form-grid" id="sgfs-admin-notice-form">
          <label>Título<input class="control" name="title" maxlength="120" required></label>
          <label>Público<select class="control" name="audience"><option value="all">Todos</option><option value="authenticated">Usuários autenticados</option></select></label>
          <label>Início (Brasília)<input class="control" name="starts_at" type="datetime-local" required></label>
          <label>Fim (Brasília)<input class="control" name="ends_at" type="datetime-local" required></label>
          <label class="field-full">Mensagem<textarea class="control" name="message" maxlength="1000" required></textarea></label>
          <div class="actions field-full">
            <button type="button" class="button button-secondary" id="sgfs-admin-new">Novo aviso</button>
            <button type="button" class="button button-secondary" id="sgfs-admin-preview">Pré-visualizar</button>
            <button type="submit" class="button button-secondary" value="draft">Salvar rascunho</button>
            <button type="submit" class="button button-primary" value="published">Publicar</button>
          </div>
          <div class="field-full" id="sgfs-admin-preview-content" aria-live="polite"></div>
        </form>
        <p id="sgfs-admin-notice-result" role="status"></p>
      </section>
      <section class="card"><h2>Status do sistema</h2><p>API em uso: ${esc(api)}</p>
        <p id="sgfs-admin-health" role="status">Sem verificação</p>
        <p id="sgfs-admin-cnes"></p>
        <button class="button button-secondary" id="sgfs-admin-verify" type="button">Verificar agora</button>
      </section>
      <section class="card"><h2>Histórico administrativo</h2>
        <form class="form-grid" id="sgfs-admin-history-filter">
          <label>De (Brasília)<input class="control" type="datetime-local" name="from_time"></label>
          <label>Até (Brasília)<input class="control" type="datetime-local" name="until_time"></label>
          <label>Ação<select class="control" name="action"><option value="">Todas</option></select></label>
          <div class="actions"><button class="button button-secondary">Filtrar</button></div>
        </form>
        <div id="sgfs-admin-history" aria-live="polite"></div>
        <button class="button button-secondary" id="sgfs-admin-more" type="button" hidden>Carregar mais</button>
      </section>
      <section class="card"><h2>Links e orientações</h2>
        <form class="form-grid" id="sgfs-admin-guidance">
          <label>Manual (HTTPS)<input class="control" type="url" name="manual_url" maxlength="600" value="${esc(guidance.manual_url)}"></label>
          <label>Contato de suporte<input class="control" name="support" maxlength="200" value="${esc(guidance.support)}"></label>
          <label class="field-full">Orientação na entrada<textarea class="control" name="guidance" maxlength="500">${esc(guidance.guidance)}</textarea></label>
          <div class="actions"><button class="button button-primary">Salvar orientações</button></div>
          <p class="field-full" id="sgfs-admin-guidance-result" role="status"></p>
        </form>
      </section>`);
    const find = id => app.querySelector('#sgfs-admin-' + id);
    const form = find('notice-form');
    const noticeResult = find('notice-result');
    const names = { draft: 'Rascunho', published: 'Publicado', withdrawn: 'Retirado' };
    const fields = form.elements;
    const drawNotices = () => {
      find('notices').innerHTML = overview.notices.map(n => `
        <p><strong>${esc(n.title)}</strong> · ${names[n.status]} · ${dateLabel(n.starts_at)} até ${dateLabel(n.ends_at)}
        ${n.status !== 'withdrawn' ? '<button type="button" class="text-button" data-panel-edit="' + esc(n.id) + '">Editar</button>' : ''}
        ${n.status === 'published' ? '<button type="button" class="text-button" data-panel-withdraw="' + esc(n.id) + '">Retirar</button>' : ''}</p>`
      ).join('') || '<p>Nenhum aviso cadastrado.</p>';
    };
    const choose = notice => {
      selected = notice;
      form.reset();
      find('preview-content').replaceChildren();
      if (notice) {
        for (const property of ['title', 'message', 'audience']) fields.namedItem(property).value = notice[property];
        for (const property of ['starts_at', 'ends_at']) fields.namedItem(property).value = inputValue(notice[property]);
      }
      form.querySelector('[value="draft"]').disabled = notice?.status === 'published';
      fields.namedItem('title').focus();
    };
    drawNotices();
    find('new').onclick = () => choose(null);
    find('preview').onclick = () => {
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      find('preview-content').innerHTML = '<p>Prévia</p><section class="card sgfs-admin-notice"><strong>' +
        esc(data.title) + '</strong><p>' + esc(data.message) + '</p></section>';
    };
    async function changeNotice(operation, payload, control) {
      control.disabled = true;
      try {
        const result = await request(operation, payload);
        if (!current()) return;
        if (overview.notices.some(item => item.id === result.id)) {
          overview.notices = overview.notices.map(item => item.id === result.id ? result : item);
        } else overview.notices.unshift(result);
        drawNotices();
        choose(null);
        noticeResult.textContent = 'Aviso atualizado.';
        refreshSite();
        void loadHistory();
      } catch {
        if (current()) noticeResult.textContent = 'Não foi possível salvar a alteração. Confira os campos e o período.';
      } finally { control.disabled = false; }
    }
    find('notices').onclick = event => {
      const edit = event.target.closest('[data-panel-edit]');
      const withdraw = event.target.closest('[data-panel-withdraw]');
      if (edit) choose(overview.notices.find(n => n.id === edit.dataset.panelEdit));
      if (withdraw) void changeNotice('withdraw', {id: withdraw.dataset.panelWithdraw}, withdraw);
    };
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (data.starts_at >= data.ends_at) { noticeResult.textContent = 'O fim deve ser posterior ao início.'; return; }
      if (!event.submitter) return;
      void changeNotice('save_notice', {...data, id: selected?.id, status: event.submitter.value}, event.submitter);
    };
    const guidanceForm = find('guidance');
    guidanceForm.onsubmit = async event => {
      event.preventDefault();
      const update = Object.fromEntries(new FormData(guidanceForm));
      const result = find('guidance-result');
      if (update.manual_url && !httpsUrl(update.manual_url)) { result.textContent = 'Use um endereço HTTPS válido.'; return; }
      const button = guidanceForm.querySelector('button');
      button.disabled = true;
      try {
        await request('save_guidance', update);
        if (current()) { result.textContent = 'Orientações atualizadas.'; refreshSite(); void loadHistory(); }
      } catch { if (current()) result.textContent = 'Não foi possível salvar as orientações.'; }
      finally { button.disabled = false; }
    };

    const history = find('history');
    const more = find('more');
    const historyForm = find('history-filter');
    async function loadHistory(append = false) {
      const generation = ++historyGeneration;
      more.disabled = true;
      try {
        const result = await request('history', {...filter, before_id: append ? cursor : null});
        if (!current() || generation !== historyGeneration) return;
        const actions = historyForm.elements.namedItem('action');
        const chosen = actions.value;
        actions.replaceChildren(new Option('Todas', ''), ...result.actions.map(action => new Option(action, action)));
        actions.value = chosen;
        const rows = result.events.slice(0, 20);
        const markup = rows.map(e => '<p><time>' + dateLabel(e.occurred_at) + '</time> · <strong>' + esc(e.action) +
          '</strong> · ' + esc(e.full_name || e.actor_id || 'Responsável não registrado') +
          (e.entity_type ? ' · ' + esc([e.entity_type, e.entity_id].filter(Boolean).join(' ')) : '') + '</p>').join('');
        if (append) history.insertAdjacentHTML('beforeend', markup);
        else history.innerHTML = markup || '<p>Nenhum evento registrado para os filtros escolhidos.</p>';
        cursor = rows.at(-1)?.cursor;
        more.hidden = result.events.length <= 20;
      } catch {
        if (current() && generation === historyGeneration) history.textContent = 'Não foi possível consultar o histórico.';
      } finally { if (generation === historyGeneration) more.disabled = false; }
    }
    historyForm.onsubmit = event => {
      event.preventDefault();
      filter = Object.fromEntries([...new FormData(historyForm)].filter(([, value]) => value));
      void loadHistory();
    };
    more.onclick = () => { if (cursor) void loadHistory(true); };
    void loadHistory();

    const button = find('verify');
    const status = find('health');
    const drawCnes = () => {
      const cnes = cnesStatus();
      find('cnes').textContent = 'CNES: ' + (cnes ? cnes.label + ' · ' + dateLabel(cnes.time) : 'Sem verificação');
    };
    drawCnes();
    button.onclick = async () => {
      button.disabled = true;
      status.textContent = 'Verificando…';
      try {
        const healthy = await verify();
        if (current()) status.textContent = (healthy ? 'Operacional' : 'Indisponível') + ' · ' + dateLabel(Date.now());
      } finally { if (current()) { button.disabled = false; drawCnes(); } }
    };
    button.click();
  }

  return {mount, renderSite};
})();
