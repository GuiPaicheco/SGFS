globalThis.SGFSAdminPanel = (() => {
  const zone = 'America/Sao_Paulo';
  const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  const inputDate = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  const dateLabel = value => value ? dateTime.format(new Date(value)) : 'Sem verificação';
  const inputValue = value => value ? inputDate.format(new Date(value)).replace(' ', 'T') : '';
  const httpsUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  };

  function renderSite(container, data, esc, entry, compact = false) {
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
    if (!compact || container.hidden) return;
    const content = container.innerHTML;
    const title = (data.notices ?? [])[0]?.title || 'Orientações do SGFS';
    container.innerHTML = '<div class="sgfs-home-notice"><span class="sgfs-notice-icon" aria-hidden="true">!</span><strong>' + esc(title) +
      '</strong><button type="button" class="text-button">Ver avisos e orientações</button></div>' +
      '<dialog aria-label="Avisos e orientações">' + content +
      '<button type="button" class="button button-secondary" data-close-notice>Fechar</button></dialog>';
    const dialog = container.querySelector('dialog');
    container.querySelector('.sgfs-home-notice button').onclick = () => dialog.showModal();
    dialog.querySelector('[data-close-notice]').onclick = () => dialog.close();
  }

  const noticeTemplates = [
    {title:'Aviso! Sistema em manutenção', message:'O sistema está em manutenção. Por favor, tente acessar novamente mais tarde.'},
    {title:'Sistema com instabilidade', message:'O sistema está apresentando instabilidade. Favor acessar mais tarde.'},
    {title:'Manutenção programada', message:'Haverá uma manutenção no período informado neste aviso.'},
    {title:'Sistema normalizado', message:'O acesso ao sistema foi restabelecido. Você já pode retomar suas atividades.'},
  ];

  const services = ['API-CNES','Servidor PMB','Servidor Vercel','Banco Supabase','Banco PostgreSQL'];
  const statusLabels = { up:'Operacional', down:'Indisponível', unknown:'Sem verificação' };
  const noticeStatus = (notice, now) => {
    if (notice.status !== 'published') return notice.status === 'draft' ? 'Rascunho' : 'Retirado';
    if (notice.immediate) return 'Em exibição até retirada';
    if (now < Date.parse(notice.starts_at)) return 'Agendado';
    return now < Date.parse(notice.ends_at) ? 'Em exibição' : 'Encerrado';
  };

  async function mount({app, esc, shell, request, verify, environment, api, current, refreshSite}) {
    app.innerHTML = shell('Painel Admin', environment, '<p role="status">Carregando o painel…</p>');
    let overview;
    try { overview = await request('overview'); }
    catch { if (current()) app.innerHTML = shell('Painel Admin', environment, '<p role="alert">Não foi possível carregar o painel.</p>'); return; }
    if (!current()) return;
    let selected;
    let cursor;
    let historyGeneration = 0;
    let filter = {};
    let guidance = overview.guidance ?? {};
    const offset = (Date.parse(overview.server_time) || Date.now()) - Date.now();
    app.innerHTML = shell('Painel Admin', environment, `
      <section class="card"><h2>Avisos programados</h2>
        <div id="sgfs-admin-notices"></div>
        <form class="form-grid" id="sgfs-admin-notice-form">
          <label class="field-full">Modelo de aviso<select class="control" id="sgfs-admin-template">
            <option value="">Escolha para preencher título e mensagem</option>
            ${noticeTemplates.map((template, index) => `<option value="${index}">${esc(template.title)}</option>`).join('')}
          </select></label>
          <label>Título<input class="control" name="title" maxlength="120" required></label>
          <label>Público<select class="control" name="audience"><option value="all">Todos</option><option value="authenticated">Usuários autenticados</option></select></label>
          <label class="field-full"><input type="checkbox" name="immediate"> Exibir Imediatamente</label>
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
        <ul id="sgfs-admin-services" class="sgfs-service-status" aria-label="Serviços">
          ${services.map(name => `<li><span class="sgfs-status-dot" data-state="unknown" aria-hidden="true"></span><strong>${name}</strong><span>Sem verificação</span></li>`).join('')}
        </ul>
        <p id="sgfs-admin-health" role="status">Sem verificação</p>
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
          <div class="actions field-full">
            <button class="button button-primary">Salvar orientações</button>
            <button type="button" class="button button-secondary" id="sgfs-admin-remove-guidance">Retirar mensagem</button>
          </div>
          <p class="field-full" id="sgfs-admin-guidance-result" role="status"></p>
        </form>
      </section>`);
    const find = id => app.querySelector('#sgfs-admin-' + id);
    const form = find('notice-form');
    const noticeResult = find('notice-result');
    const fields = form.elements;
    const immediate = fields.namedItem('immediate');
    const dateFields = ['starts_at','ends_at'].map(name => fields.namedItem(name));
    function toggleSchedule() {
      for (const field of dateFields) {
        field.disabled = immediate.checked;
        field.required = !immediate.checked;
      }
    }
    immediate.onchange = toggleSchedule;
    const drawNotices = () => {
      find('notices').innerHTML = overview.notices.map(n => `
        <p><strong>${esc(n.title)}</strong> · ${noticeStatus(n, Date.now() + offset)}
        ${n.immediate ? '' : ' · ' + dateLabel(n.starts_at) + ' até ' + dateLabel(n.ends_at)}
        ${n.status !== 'withdrawn' ? '<button type="button" class="text-button" data-panel-edit="' + esc(n.id) + '">Editar</button>' : ''}
        ${n.status === 'published' ? '<button type="button" class="text-button" data-panel-withdraw="' + esc(n.id) + '">Retirar</button>' : ''}</p>`
      ).join('') || '<p>Nenhum aviso cadastrado.</p>';
    };
    const choose = notice => {
      selected = notice;
      form.reset();
      find('preview-content').replaceChildren();
      const now = Date.now() + offset;
      immediate.checked = Boolean(notice?.immediate);
      dateFields[0].value = inputValue(notice?.starts_at ?? now);
      dateFields[1].value = inputValue(notice?.ends_at ?? now + 3600000);
      toggleSchedule();
      if (notice) {
        for (const property of ['title', 'message', 'audience']) fields.namedItem(property).value = notice[property];
      }
      form.querySelector('[value="draft"]').disabled = notice?.status === 'published';
      fields.namedItem('title').focus();
    };
    drawNotices();
    choose(null);
    find('new').onclick = () => choose(null);
    find('template').onchange = event => {
      const model = noticeTemplates[event.target.value];
      if (!model) return;
      fields.namedItem('title').value = model.title;
      fields.namedItem('message').value = model.message;
      find('preview-content').replaceChildren();
    };
    find('preview').onclick = () => {
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      find('preview-content').innerHTML = '<p>Prévia</p><section class="card sgfs-admin-notice"><strong>' +
        esc(data.title) + '</strong><p>' + esc(data.message) + '</p><small>' +
        (immediate.checked ? 'Imediatamente, até retirada' :
          esc(data.starts_at.replace('T',' ') + ' até ' + data.ends_at.replace('T',' ') + ' (Brasília)')) +
        '</small></section>';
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
        noticeResult.textContent = 'Aviso atualizado. ' + noticeStatus(result, Date.now() + offset) + '.';
        refreshSite();
        void loadHistory();
      } catch (error) {
        if (current()) noticeResult.textContent = error.message === 'SGFS_NOTICE_PERIOD_EXPIRED'
          ? 'O horário final já passou. Troque o período ou marque Exibir Imediatamente.'
          : 'Não foi possível salvar a alteração. Confira os campos e o período.';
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
      if (!immediate.checked && data.starts_at >= data.ends_at) { noticeResult.textContent = 'O fim deve ser posterior ao início.'; return; }
      if (!event.submitter) return;
      void changeNotice('save_notice', {...data, immediate: immediate.checked, id: selected?.id, status: event.submitter.value}, event.submitter);
    };
    const guidanceForm = find('guidance');
    const guidanceSave = guidanceForm.querySelector('button[type="submit"],button:not([type])');
    const guidanceRemove = find('remove-guidance');
    guidanceRemove.disabled = !guidance.guidance;
    async function saveGuidance(update, remove = false) {
      const result = find('guidance-result');
      if (update.manual_url && !httpsUrl(update.manual_url)) { result.textContent = 'Use um endereço HTTPS válido.'; return; }
      guidanceSave.disabled = guidanceRemove.disabled = true;
      try {
        guidance = await request('save_guidance', update);
        if (!current()) return;
        if (remove) guidanceForm.elements.namedItem('guidance').value = '';
        result.textContent = remove ? 'Mensagem retirada.' : 'Orientações atualizadas.';
        refreshSite();
        void loadHistory();
      } catch { if (current()) result.textContent = 'Não foi possível atualizar as orientações.'; }
      finally {
        guidanceSave.disabled = false;
        guidanceRemove.disabled = !guidance.guidance;
      }
    }
    guidanceForm.onsubmit = event => {
      event.preventDefault();
      void saveGuidance(Object.fromEntries(new FormData(guidanceForm)));
    };
    guidanceRemove.onclick = () => void saveGuidance({...guidance, guidance: ''}, true);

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
    const rows = [...find('services').children];
    button.onclick = async () => {
      button.disabled = true;
      status.textContent = 'Verificando…';
      try {
        const states = await verify();
        if (!current()) return;
        rows.forEach((row,index) => {
          const state = states[services[index]] ?? 'unknown';
          row.firstElementChild.dataset.state = state;
          row.lastElementChild.textContent = statusLabels[state];
        });
        status.textContent = 'Última verificação: ' + dateLabel(Date.now());
      } catch {
        if (current()) status.textContent = 'Não foi possível verificar os serviços.';
      } finally { if (current()) button.disabled = false; }
    };
    button.click();
  }

  return {mount, renderSite, noticeStatus};
})();
