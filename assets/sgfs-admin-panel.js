globalThis.SGFSAdminPanel = (() => {
  const zone = 'America/Sao_Paulo';
  const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  const inputDate = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  const dateLabel = value => value ? dateTime.format(new Date(value)) : 'Sem verificação';
  const inputValue = value => value ? inputDate.format(new Date(value)).replace(' ', 'T') : '';
  function renderSite(container, data, esc, compact = false) {
    const notices = data.notices ?? [];
    const content = notices.map(notice =>
      '<section class="card sgfs-admin-notice"><strong>' + esc(notice.title) + '</strong><p>' + esc(notice.message) + '</p></section>'
    ).join('');
    container.hidden = notices.length === 0;
    container.innerHTML = content;
    if (!compact || container.hidden) return;
    container.innerHTML = '<div class="sgfs-home-notice"><span class="sgfs-notice-icon" aria-hidden="true">!</span><strong>' +
      esc(notices[0].title) + '</strong><button type="button" class="text-button">Ver avisos' +
      (notices.length > 1 ? ' (' + notices.length + ')' : '') + '</button></div>' +
      '<dialog aria-label="Avisos do SGFS">' + content +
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

  function noticeGroup(notice, now) {
    if (notice.status === 'draft') return 'drafts';
    if (notice.status === 'withdrawn') return 'past';
    if (notice.audience && notice.audience !== 'all') return 'legacy';
    if (notice.immediate || now >= Date.parse(notice.starts_at) && now < Date.parse(notice.ends_at)) return 'live';
    return now < Date.parse(notice.starts_at) ? 'scheduled' : 'past';
  }

  const actions = {
    sgfs_terms_accepted:'Ciência dos Termos de Uso e do Aviso de Privacidade',
    sgfs_notice_published:'Aviso publicado',
    sgfs_notice_withdrawn:'Aviso retirado',
    sgfs_notice_edited:'Aviso editado',
    sgfs_notice_draft_saved:'Rascunho de aviso salvo',
    sgfs_notice_template_created:'Modelo de aviso criado',
    sgfs_notice_template_updated:'Modelo de aviso editado',
    sgfs_notice_template_archived:'Modelo de aviso arquivado',
    sgfs_guidance_updated:'Orientações da entrada atualizadas',
    employment_bond_units_insert:'Unidade vinculada ao profissional',
    employment_bonds_insert:'Vínculo funcional cadastrado',
    servidores_insert:'Profissional cadastrado',
    servidores_update:'Cadastro do profissional atualizado',
    daps_spreadsheet_import:'Lançamento importado da planilha',
    cnes_api_updated:'Cadastro atualizado pela consulta CNES',
    cnes_units_update:'Cadastro da unidade atualizado',
    vacation_requests_insert:'Solicitação de férias registrada',
    request_periods_insert:'Período da solicitação registrado',
    rh_leave_programmed:'Afastamento, férias ou folga lançado',
    rh_leave_revised:'Lançamento de RH revisado',
    rh_leave_cancelada:'Lançamento de RH cancelado',
    rh_leave_calendar_recalculated:'Calendário do lançamento recalculado',
    rh_operator_selected:'Operador de RH identificado',
    rh_operator_permission:'Permissão de operador de RH alterada',
    rh_employee_birthday_updated:'Aniversário do profissional atualizado',
    rh_provisional_password_reset:'Senha provisória redefinida',
    rh_provisional_password_changed:'Senha provisória trocada',
    calendar_event_created:'Evento do calendário criado',
    calendar_event_deleted:'Evento do calendário removido',
  };
  const entities = {
    profile:'Perfil de acesso', sgfs_notice:'Aviso', sgfs_notice_template:'Modelo de aviso',
    sgfs_site_guidance:'Orientações da entrada', cnes_registry:'Cadastro CNES', cnes_units:'Unidade',
    employment_bond:'Vínculo funcional', employment_bond_unit:'Unidade do vínculo',
    servidor:'Profissional', rh_leave:'Lançamento de RH', rh_operator:'Operador de RH',
    vacation_request:'Solicitação de férias', calendar_event:'Evento do calendário',
  };
  const roles = {administrador:'Administração', rh:'RH', servidor:'Funcionário', diretor:'Direção'};
  function actionLabel(action) {
    if (Object.hasOwn(actions, action)) return actions[action];
    return String(action || 'Evento registrado').replaceAll('_',' ').replace(/^./, letter => letter.toUpperCase());
  }

  function auditCard(event, esc) {
    const context = [event.unit_name, event.location_name, event.registration && 'Matrícula ' + event.registration].filter(Boolean);
    const affected = event.affected_name ? [event.affected_name] : (event.affected_names ?? []);
    const role = Object.hasOwn(roles, event.actor_role) ? roles[event.actor_role] : '';
    const entity = Object.hasOwn(entities, event.entity_type) ? entities[event.entity_type] : '';
    const subject = event.target_label ? [entity,event.target_label].filter(Boolean).join(' · ') : entity;
    const details = [
      ['Evento', event.cursor ?? event.event_id],
      ['Código da ação', event.action],
      ['ID do responsável', event.actor_id],
      ['Tipo técnico do registro', event.entity_type],
      ['ID do registro', event.entity_id],
    ].filter(([,value]) => value != null && value !== '');
    return `<article class="sgfs-audit-entry">
      <header><strong>${esc(actionLabel(event.action))}</strong><time datetime="${esc(event.occurred_at)}">${dateLabel(event.occurred_at)}</time></header>
      <p>Responsável: ${esc(event.full_name || 'Não identificado')}${role ? ' · ' + esc(role) : ''}</p>
      ${subject ? '<p>Registro: ' + esc(subject) + '</p>' : ''}
      ${affected.length ? '<p>Profissional: ' + esc(affected.join(', ')) + '</p>' : ''}
      ${context.length ? '<p>Contexto: ' + esc(context.join(' · ')) + '</p>' : ''}
      ${event.document_version ? '<p>Versão dos documentos: ' + esc(event.document_version) + '</p>' : ''}
      ${details.length ? '<details><summary>Referências de auditoria</summary><dl>' +
        details.map(([label,value]) => '<dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd>').join('') +
        '</dl></details>' : ''}
    </article>`;
  }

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
    let templates = overview.templates ?? [];
    let selectedTemplate;
    const offset = (Date.parse(overview.server_time) || Date.now()) - Date.now();
    app.innerHTML = shell('Painel Admin', environment, `
      <section class="card sgfs-notice-manager"><h2>Avisos</h2>
        <div id="sgfs-admin-notices"></div>
        <section class="sgfs-panel-editor">
          <h3 id="sgfs-admin-editor-title">Escrever novo aviso</h3>
          <p>Todos os usuários veem os avisos publicados, inclusive antes do login.</p>
          <details class="sgfs-template-picker">
            <summary>Preencher com um modelo</summary>
            <div class="actions">
              <label>Modelo<select class="control" id="sgfs-admin-template"></select></label>
              <button type="button" class="button button-secondary" id="sgfs-admin-use-template">Aplicar modelo</button>
            </div>
          </details>
          <form class="form-grid" id="sgfs-admin-notice-form">
            <label class="field-full">Título<input class="control" name="title" maxlength="120" required></label>
            <label class="field-full">Mensagem<textarea class="control" name="message" maxlength="1000" required></textarea></label>
            <label class="field-full"><input type="checkbox" name="immediate"> Exibir imediatamente e manter até retirar</label>
            <label>Início (Brasília)<input class="control" name="starts_at" type="datetime-local" required></label>
            <label>Fim (Brasília)<input class="control" name="ends_at" type="datetime-local" required></label>
            <div class="actions field-full">
              <button type="button" class="button button-secondary" id="sgfs-admin-new">Novo aviso em branco</button>
              <button type="button" class="button button-secondary" id="sgfs-admin-preview">Pré-visualizar</button>
              <button type="submit" class="button button-secondary" value="draft">Salvar rascunho</button>
              <button type="submit" class="button button-primary" value="published">Publicar</button>
            </div>
            <div class="field-full" id="sgfs-admin-preview-content" aria-live="polite"></div>
          </form>
          <p id="sgfs-admin-notice-result" role="status"></p>
        </section>
        <details class="sgfs-panel-editor">
          <summary>Gerenciar meus modelos</summary>
          <p>Salve um título e uma mensagem para reutilizar em outros avisos.</p>
          <div id="sgfs-admin-template-list"></div>
          <form class="form-grid" id="sgfs-admin-template-form">
            <label class="field-full">Nome do modelo<input class="control" name="name" maxlength="80" required></label>
            <label class="field-full">Título do aviso<input class="control" name="title" maxlength="120" required></label>
            <label class="field-full">Mensagem do aviso<textarea class="control" name="message" maxlength="1000" required></textarea></label>
            <div class="actions field-full">
              <button type="submit" class="button button-primary">Salvar modelo</button>
              <button type="button" class="button button-secondary" id="sgfs-admin-template-new">Novo modelo</button>
            </div>
            <p id="sgfs-admin-template-result" class="field-full" role="status"></p>
          </form>
        </details>
      </section>
      <section class="card"><h2>Status do sistema</h2><p>API em uso: ${esc(api)}</p>
        <ul id="sgfs-admin-services" class="sgfs-service-status" aria-label="Serviços">
          ${services.map(name => `<li><span class="sgfs-status-dot" data-state="unknown" aria-hidden="true"></span><strong>${name}</strong><span>Sem verificação</span></li>`).join('')}
        </ul>
        <p id="sgfs-admin-health" role="status">Sem verificação</p>
        <div class="actions">
          <button class="button button-secondary" id="sgfs-admin-verify" type="button">Verificar agora</button>
          <button class="button button-secondary" id="sgfs-admin-download-log" type="button">Baixar diagnóstico</button>
        </div>
        <p class="muted">Se ocorrer uma falha, baixe o arquivo antes de atualizar ou fechar a página. Ele reúne apenas os eventos desta aba.</p>
      </section>
      <section class="card"><h2>Histórico administrativo</h2>
        <form class="form-grid" id="sgfs-admin-history-filter">
          <label>De (Brasília)<input class="control" type="datetime-local" name="from_time"></label>
          <label>Até (Brasília)<input class="control" type="datetime-local" name="until_time"></label>
          <label>Tipo de registro<select class="control" name="scope"><option value="operations">Ações operacionais</option><option value="terms">Ciência dos termos</option><option value="all">Todos os registros</option></select></label>
          <label>Responsável<input class="control" name="author" maxlength="120" type="search"></label>
          <label>Ação<select class="control" name="action"><option value="">Todas</option></select></label>
          <div class="actions"><button class="button button-secondary">Filtrar</button></div>
        </form>
        <div id="sgfs-admin-history" aria-live="polite"></div>
        <button class="button button-secondary" id="sgfs-admin-more" type="button" hidden>Carregar mais</button>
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
    const groups = [
      ['live','Em exibição agora'], ['scheduled','Agendados'], ['drafts','Rascunhos'],
      ['past','Encerrados ou retirados'], ['legacy','Avisos restritos anteriores'],
    ];
    function drawNotices() {
      const now = Date.now() + offset;
      const previous = new Set([...find('notices').querySelectorAll('details[open]')].map(item => item.dataset.group));
      const grouped = {};
      for (const notice of overview.notices) (grouped[noticeGroup(notice, now)] ??= []).push(notice);
      const card = (n, key) => `<article class="sgfs-notice-item">
        <div><strong>${esc(n.title)}</strong><small>${key === 'legacy' ? 'Fora da exibição pública' : noticeStatus(n, now)}
        ${n.immediate ? '' : ' · ' + dateLabel(n.starts_at) + ' até ' + dateLabel(n.ends_at)}</small>
        ${key === 'live' ? '<p class="sgfs-notice-text">' + esc(n.message) + '</p>' : ''}</div>
        <div class="actions">
        ${n.status !== 'withdrawn' ? '<button type="button" class="text-button" data-panel-edit="' + esc(n.id) + '">Editar aviso</button>' : ''}
        ${n.status === 'published' && key !== 'past' ? '<button type="button" class="text-button" data-panel-withdraw="' + esc(n.id) + '">' +
          (key === 'scheduled' ? 'Cancelar agendamento' : 'Retirar aviso') + '</button>' : ''}
        </div></article>`;
      const live = grouped.live ?? [];
      find('notices').innerHTML = '<section class="sgfs-notices-live"><h3>Em exibição agora <small>' + live.length +
        '</small></h3>' + (live.map(n => card(n,'live')).join('') || '<p>Nenhum aviso em exibição.</p>') + '</section>' +
        groups.slice(1).filter(([key]) => grouped[key]?.length).map(([key, label]) =>
          '<details class="sgfs-notice-group" data-group="' + key + '"' + (previous.has(key) ? ' open' : '') +
          '><summary>' + label + ' (' + grouped[key].length + ')</summary>' +
          grouped[key].map(n => card(n,key)).join('') + '</details>').join('');
    }
    function watchNoticeTransitions() {
      if (!current()) return;
      const now = Date.now() + offset;
      const next = Math.min(...overview.notices.filter(n => n.status === 'published' && !n.immediate)
        .flatMap(n => [Date.parse(n.starts_at), Date.parse(n.ends_at)]).filter(time => time > now));
      if (!Number.isFinite(next)) return;
      noticeTimer = setTimeout(() => {
        if (!current()) return;
        drawNotices();
        watchNoticeTransitions();
      }, Math.min(2147483647,next - now + 100));
    }
    let noticeTimer;
    function redrawNotices() {
      clearTimeout(noticeTimer);
      drawNotices();
      watchNoticeTransitions();
    }
    const choose = (notice, focus = true) => {
      selected = notice;
      form.reset();
      find('template').value = '';
      find('editor-title').textContent = notice ? 'Editar aviso' : 'Escrever novo aviso';
      find('preview-content').replaceChildren();
      const now = Date.now() + offset;
      immediate.checked = Boolean(notice?.immediate);
      dateFields[0].value = inputValue(notice?.starts_at ?? now);
      dateFields[1].value = inputValue(notice?.ends_at ?? now + 3600000);
      toggleSchedule();
      if (notice) {
        for (const property of ['title', 'message']) fields.namedItem(property).value = notice[property];
      }
      form.querySelector('[value="draft"]').disabled = notice?.status === 'published';
      if (focus) fields.namedItem('title').focus();
    };
    redrawNotices();
    choose(null,false);
    find('new').onclick = () => choose(null);
    const modelPicker = find('template');
    function drawTemplates() {
      const sorted = [...templates].sort((left,right) => left.name.localeCompare(right.name,'pt-BR'));
      modelPicker.innerHTML = '<option value="">Selecione um modelo</option><optgroup label="Modelos prontos">' +
        noticeTemplates.map((template,index) => '<option value="preset-' + index + '">' + esc(template.title) + '</option>').join('') + '</optgroup>' +
        (sorted.length ? '<optgroup label="Meus modelos">' + sorted.map(template =>
          '<option value="' + esc(template.id) + '">' + esc(template.name) + '</option>').join('') + '</optgroup>' : '');
      find('template-list').innerHTML = sorted.map(template => `<p class="sgfs-template-row"><strong>${esc(template.name)}</strong>
        <button type="button" class="text-button" data-template-edit="${esc(template.id)}">Editar modelo</button>
        <button type="button" class="text-button" data-template-archive="${esc(template.id)}">Arquivar modelo</button></p>`
      ).join('') || '<p>Nenhum modelo próprio salvo.</p>';
    }
    drawTemplates();
    find('use-template').onclick = () => {
      const key = modelPicker.value;
      const model = key.startsWith('preset-') ? noticeTemplates[Number(key.slice(7))] : templates.find(t => t.id === key);
      if (!model) { noticeResult.textContent = 'Selecione um modelo para aplicar.'; return; }
      fields.namedItem('title').value = model.title;
      fields.namedItem('message').value = model.message;
      find('preview-content').replaceChildren();
      noticeResult.textContent = 'Modelo aplicado. Ajuste o texto e confira a exibição antes de publicar.';
      fields.namedItem('title').focus();
    };
    const templateForm = find('template-form');
    function chooseTemplate(template) {
      selectedTemplate = template;
      templateForm.reset();
      if (template) for (const key of ['name','title','message']) templateForm.elements.namedItem(key).value = template[key];
      templateForm.elements.namedItem('name').focus();
    }
    async function changeTemplate(operation, payload, button) {
      button.disabled = true;
      const feedback = find('template-result');
      try {
        const saved = await request(operation,payload);
        if (!current()) return;
        templates = templates.filter(item => item.id !== saved.id);
        if (operation === 'save_template') templates.push(saved);
        drawTemplates();
        if (operation === 'save_template' || selectedTemplate?.id === saved.id) chooseTemplate(null);
        feedback.textContent = operation === 'save_template' ? 'Modelo salvo.' : 'Modelo arquivado.';
        void loadHistory();
      } catch (error) {
        if (current()) feedback.textContent = error.code === '23505'
          ? 'Já existe um modelo com esse nome.' : 'Não foi possível atualizar o modelo.';
      } finally { button.disabled = false; }
    }
    find('template-new').onclick = () => chooseTemplate(null);
    find('template-list').onclick = event => {
      const edit = event.target.closest('[data-template-edit]');
      const archive = event.target.closest('[data-template-archive]');
      if (edit) chooseTemplate(templates.find(t => t.id === edit.dataset.templateEdit));
      if (archive) void changeTemplate('archive_template',{id:archive.dataset.templateArchive},archive);
    };
    templateForm.onsubmit = event => {
      event.preventDefault();
      if (!event.submitter) return;
      const data = Object.fromEntries(new FormData(templateForm));
      void changeTemplate('save_template',{...data,id:selectedTemplate?.id},event.submitter);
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
        redrawNotices();
        choose(null,false);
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
        const scope = filter.scope ?? 'operations';
        const available = result.actions.filter(action => scope === 'all' || (action === 'sgfs_terms_accepted') === (scope === 'terms'));
        actions.replaceChildren(new Option('Todas', ''), ...available.map(action => new Option(actionLabel(action), action)));
        actions.value = chosen;
        const rows = result.events.slice(0, 20);
        const markup = rows.map(event => auditCard(event, esc)).join('');
        if (append) history.insertAdjacentHTML('beforeend', markup);
        else history.innerHTML = markup || '<p>Nenhum evento registrado para os filtros escolhidos.</p>';
        cursor = rows.at(-1)?.cursor;
        more.hidden = result.events.length <= 20;
      } catch {
        if (current() && generation === historyGeneration) history.textContent = 'Não foi possível consultar o histórico.';
      } finally { if (generation === historyGeneration) more.disabled = false; }
    }
    historyForm.elements.namedItem('scope').onchange = () => {
      historyForm.elements.namedItem('action').value = '';
      historyForm.requestSubmit();
    };
    historyForm.onsubmit = event => {
      event.preventDefault();
      filter = Object.fromEntries([...new FormData(historyForm)].filter(([, value]) => value));
      void loadHistory();
    };
    more.onclick = () => { if (cursor) void loadHistory(true); };
    void loadHistory();

    find('download-log').onclick = () => globalThis.SGFSDiagnostics.download();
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

  return {mount, renderSite, noticeStatus, noticeGroup, auditCard};
})();
