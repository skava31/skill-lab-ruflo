'use strict';
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const LABEL = { todo: 'To do', in_progress: 'In progress', review: 'Review', done: 'Done',
    active: 'Active', on_hold: 'On hold', completed: 'Completed', archived: 'Archived',
    low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };
  const label = (v) => LABEL[v] || v;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => (n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const today = () => new Date().toISOString().slice(0, 10);
  const ago = (iso) => {
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return new Date(iso).toLocaleDateString();
  };

  const state = { meta: null, members: [], projects: [], currentId: null, tasks: [], editingTask: null, editingProject: null };

  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  let toastTimer;
  function toast(msg, isError) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (isError ? ' error' : ''); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
  }

  const options = (values, selected, blank) =>
    (blank ? `<option value="">${esc(blank)}</option>` : '') +
    values.map((v) => `<option value="${esc(v.value ?? v)}" ${String(v.value ?? v) === String(selected ?? '') ? 'selected' : ''}>${esc(v.label ?? label(v))}</option>`).join('');
  const memberOpts = () => state.members.map((m) => ({ value: m.id, label: m.name }));

  // ---------- views ----------
  function show(view) {
    $('#empty-view').hidden = view !== 'empty';
    $('#project-view').hidden = view !== 'project';
    $('#members-view').hidden = view !== 'members';
    $('#nav-members').classList.toggle('active', view === 'members');
  }

  async function loadProjects() {
    const status = $('#project-status-filter').value;
    state.projects = await api('GET', '/api/projects' + (status ? `?status=${status}` : ''));
    $('#project-list').innerHTML = state.projects.map((p) => `
      <li><button data-id="${p.id}" class="${p.id === state.currentId ? 'active' : ''}">
        <span class="p-name">${esc(p.name)}</span>
        <span class="p-sub"><span class="mini-bar"><i style="width:${p.progress}%"></i></span>${p.progress}% · ${label(p.status)}</span>
      </button></li>`).join('') || '<li class="muted" style="padding:.5rem">No projects yet</li>';
  }

  async function openProject(id) {
    state.currentId = id;
    location.hash = `#/projects/${id}`;
    show('project');
    await Promise.all([loadProjects(), renderProject()]);
  }

  async function renderProject() {
    const id = state.currentId;
    let p, stats, activity;
    try {
      [p, stats, activity] = await Promise.all([
        api('GET', `/api/projects/${id}`), api('GET', `/api/projects/${id}/stats`), api('GET', `/api/projects/${id}/activity`),
      ]);
    } catch (e) { state.currentId = null; location.hash = ''; show('empty'); return toast(e.message, true); }
    $('#project-name').textContent = p.name;
    $('#project-desc').textContent = p.description || '';
    $('#project-meta').textContent = [label(p.status), p.owner_name && `Owner: ${p.owner_name}`, p.due_date && `Due ${p.due_date}`].filter(Boolean).join(' · ');
    $('#stats').innerHTML = `
      <div class="stat"><div class="label">Progress</div><div class="value">${stats.progress}%</div><div class="bar"><i style="width:${stats.progress}%"></i></div></div>
      <div class="stat"><div class="label">Tasks</div><div class="value">${stats.total}</div></div>
      <div class="stat"><div class="label">In progress</div><div class="value">${stats.by_status.in_progress + stats.by_status.review}</div></div>
      <div class="stat ${stats.overdue ? 'warn' : ''}"><div class="label">Overdue</div><div class="value">${stats.overdue}</div></div>
      <div class="stat"><div class="label">Hours (done / est.)</div><div class="value">${stats.estimate_hours.done} / ${stats.estimate_hours.total}</div></div>`;
    $('#activity-list').innerHTML = activity.map((a) => `<li>${esc(a.message)}<time>${ago(a.created_at)}</time></li>`).join('') || '<li class="muted">No activity yet</li>';
    await renderBoard();
  }

  async function renderBoard() {
    const params = new URLSearchParams();
    const q = $('#filter-q').value.trim(); if (q) params.set('q', q);
    const a = $('#filter-assignee').value; if (a) params.set('assignee_id', a);
    const pr = $('#filter-priority').value; if (pr) params.set('priority', pr);
    if ($('#filter-overdue').checked) params.set('overdue', 'true');
    state.tasks = await api('GET', `/api/projects/${state.currentId}/tasks?${params}`);
    const t0 = today();
    $('#board').innerHTML = state.meta.statuses.map((s) => {
      const items = state.tasks.filter((t) => t.status === s);
      return `<div class="column" data-status="${s}">
        <div class="column-head"><span><span class="dot" style="background:var(--${s})"></span>${label(s)}</span><span class="count">${items.length}</span></div>
        <div class="cards">${items.map((t) => `
          <div class="card" draggable="true" data-id="${t.id}" data-priority="${t.priority}">
            <div class="card-title">${esc(t.title)}</div>
            <div class="card-meta">
              <span class="tag">${label(t.priority)}</span>
              ${t.due_date ? `<span class="tag ${t.due_date < t0 && t.status !== 'done' ? 'overdue' : ''}">Due ${t.due_date}</span>` : ''}
              ${t.estimate_hours != null ? `<span class="tag">${t.estimate_hours}h</span>` : ''}
              ${t.comment_count ? `<span class="tag">💬 ${t.comment_count}</span>` : ''}
              ${t.assignee_name ? `<span class="avatar" title="${esc(t.assignee_name)}">${esc(initials(t.assignee_name))}</span>` : ''}
            </div>
          </div>`).join('')}</div>
      </div>`;
    }).join('');
  }

  // ---------- drag and drop ----------
  let dragId = null;
  function dropIndex(cardsEl, y) {
    const cards = [...cardsEl.querySelectorAll('.card:not(.dragging)')];
    const i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return i === -1 ? cards.length : i;
  }
  const board = $('#board');
  board.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.card'); if (!card) return;
    dragId = Number(card.dataset.id); card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragId));
  });
  board.addEventListener('dragend', (e) => { e.target.closest('.card')?.classList.remove('dragging'); document.querySelectorAll('.drag-over').forEach((c) => c.classList.remove('drag-over')); });
  board.addEventListener('dragover', (e) => {
    const col = e.target.closest('.column'); if (!col || dragId == null) return;
    e.preventDefault();
    document.querySelectorAll('.drag-over').forEach((c) => c !== col && c.classList.remove('drag-over'));
    col.classList.add('drag-over');
  });
  board.addEventListener('drop', async (e) => {
    const col = e.target.closest('.column'); if (!col || dragId == null) return;
    e.preventDefault();
    const id = dragId; dragId = null;
    // Filters may hide tasks; translate the visual index to a real column position.
    const visible = [...col.querySelectorAll('.card:not(.dragging)')].map((c) => Number(c.dataset.id));
    const idx = dropIndex($('.cards', col), e.clientY);
    let position;
    if (idx < visible.length) {
      const before = state.tasks.find((t) => t.id === visible[idx]);
      const src = state.tasks.find((t) => t.id === id);
      position = before.position - (src && src.status === col.dataset.status && src.position < before.position ? 1 : 0);
    }
    try {
      await api('PATCH', `/api/tasks/${id}`, { status: col.dataset.status, ...(position !== undefined ? { position } : {}) });
      await Promise.all([renderProject(), loadProjects()]);
    } catch (err) { toast(err.message, true); renderBoard(); }
  });
  board.addEventListener('click', (e) => {
    const card = e.target.closest('.card'); if (card) openTaskDialog(state.tasks.find((t) => t.id === Number(card.dataset.id)));
  });

  // ---------- project dialog ----------
  function formError(form, msg) { const el = $('.form-error', form); el.textContent = msg || ''; el.hidden = !msg; }
  function openProjectDialog(project) {
    state.editingProject = project || null;
    const f = $('#project-form');
    f.reset(); formError(f);
    $('#project-dialog-title').textContent = project ? 'Edit project' : 'New project';
    f.name.value = project?.name || '';
    f.description.value = project?.description || '';
    f.status.innerHTML = options(state.meta.project_statuses, project?.status || 'active');
    f.owner_id.innerHTML = options(memberOpts(), project?.owner_id, 'No owner');
    f.due_date.value = project?.due_date || '';
    $('#project-dialog').showModal();
  }
  $('#project-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.name.value, description: f.description.value, status: f.status.value, owner_id: f.owner_id.value || null, due_date: f.due_date.value || null };
    try {
      const p = state.editingProject ? await api('PATCH', `/api/projects/${state.editingProject.id}`, body) : await api('POST', '/api/projects', body);
      $('#project-dialog').close();
      toast(state.editingProject ? 'Project updated' : 'Project created');
      await openProject(p.id);
    } catch (err) { formError(f, err.message); }
  });

  // ---------- task dialog ----------
  async function openTaskDialog(task) {
    state.editingTask = task || null;
    const f = $('#task-form');
    f.reset(); formError(f);
    $('#task-dialog-title').textContent = task ? 'Edit task' : 'New task';
    f.title.value = task?.title || '';
    f.description.value = task?.description || '';
    f.status.innerHTML = options(state.meta.statuses, task?.status || 'todo');
    f.priority.innerHTML = options(state.meta.priorities, task?.priority || 'medium');
    f.assignee_id.innerHTML = options(memberOpts(), task?.assignee_id, 'Unassigned');
    f.due_date.value = task?.due_date || '';
    f.estimate_hours.value = task?.estimate_hours ?? '';
    $('#delete-task-btn').hidden = !task;
    $('#comments-section').hidden = !task;
    if (task) await renderComments(task.id);
    $('#task-dialog').showModal();
  }
  async function renderComments(taskId) {
    const comments = await api('GET', `/api/tasks/${taskId}/comments`);
    $('#comment-list').innerHTML = comments.map((c) => `<li><div class="who">${esc(c.author_name || 'Anonymous')} · ${ago(c.created_at)}</div>${esc(c.body)}</li>`).join('') || '<li class="muted">No comments yet</li>';
    $('#comment-form').author_id.innerHTML = options(memberOpts(), state.members[0]?.id, 'Anonymous');
  }
  $('#task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { title: f.title.value, description: f.description.value, status: f.status.value, priority: f.priority.value,
      assignee_id: f.assignee_id.value || null, due_date: f.due_date.value || null, estimate_hours: f.estimate_hours.value === '' ? null : Number(f.estimate_hours.value) };
    try {
      if (state.editingTask) await api('PATCH', `/api/tasks/${state.editingTask.id}`, body);
      else await api('POST', `/api/projects/${state.currentId}/tasks`, body);
      $('#task-dialog').close();
      toast(state.editingTask ? 'Task updated' : 'Task created');
      await Promise.all([renderProject(), loadProjects()]);
    } catch (err) { formError(f, err.message); }
  });
  $('#delete-task-btn').addEventListener('click', async () => {
    if (!state.editingTask || !confirm(`Delete task "${state.editingTask.title}"?`)) return;
    try {
      await api('DELETE', `/api/tasks/${state.editingTask.id}`);
      $('#task-dialog').close(); toast('Task deleted');
      await Promise.all([renderProject(), loadProjects()]);
    } catch (err) { toast(err.message, true); }
  });
  $('#comment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('POST', `/api/tasks/${state.editingTask.id}/comments`, { body: f.body.value, author_id: f.author_id.value || null });
      f.body.value = '';
      await renderComments(state.editingTask.id);
      renderBoard();
    } catch (err) { toast(err.message, true); }
  });

  // ---------- members ----------
  async function loadMembers() {
    state.members = await api('GET', '/api/members');
    $('#filter-assignee').innerHTML = options([{ value: 'none', label: 'Unassigned' }, ...memberOpts()], $('#filter-assignee').value, 'All assignees');
    $('#member-list').innerHTML = state.members.map((m) => `
      <li><span class="avatar">${esc(initials(m.name))}</span><div style="flex:1"><div>${esc(m.name)}</div><div class="email">${esc(m.email)}</div></div>
      <button class="btn ghost danger" data-remove="${m.id}">Remove</button></li>`).join('') || '<li class="muted">No members yet</li>';
  }
  $('#member-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try { await api('POST', '/api/members', { name: f.name.value, email: f.email.value }); f.reset(); toast('Member added'); await loadMembers(); }
    catch (err) { toast(err.message, true); }
  });
  $('#member-list').addEventListener('click', async (e) => {
    const id = e.target.dataset.remove; if (!id) return;
    if (!confirm('Remove this member? Their tasks will become unassigned.')) return;
    try { await api('DELETE', `/api/members/${id}`); toast('Member removed'); await loadMembers(); } catch (err) { toast(err.message, true); }
  });

  // ---------- wiring ----------
  $('#project-list').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) openProject(Number(b.dataset.id)); });
  $('#new-project-btn').addEventListener('click', () => openProjectDialog());
  $('#edit-project-btn').addEventListener('click', async () => openProjectDialog(await api('GET', `/api/projects/${state.currentId}`)));
  $('#delete-project-btn').addEventListener('click', async () => {
    const p = state.projects.find((x) => x.id === state.currentId);
    if (!confirm(`Delete project "${p?.name}" and all its tasks?`)) return;
    try { await api('DELETE', `/api/projects/${state.currentId}`); state.currentId = null; location.hash = ''; show('empty'); toast('Project deleted'); loadProjects(); }
    catch (err) { toast(err.message, true); }
  });
  $('#new-task-btn').addEventListener('click', () => openTaskDialog());
  $('#nav-members').addEventListener('click', () => { state.currentId = null; location.hash = '#/members'; show('members'); loadProjects(); loadMembers(); });
  $('#project-status-filter').addEventListener('change', loadProjects);
  let searchTimer;
  $('#filter-q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderBoard, 200); });
  ['#filter-assignee', '#filter-priority', '#filter-overdue'].forEach((s) => $(s).addEventListener('change', renderBoard));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  async function init() {
    state.meta = await api('GET', '/api/meta');
    $('#project-status-filter').innerHTML = options(state.meta.project_statuses, '', 'All statuses');
    $('#filter-priority').innerHTML = options(state.meta.priorities, '', 'All priorities');
    await Promise.all([loadMembers(), loadProjects()]);
    const m = location.hash.match(/^#\/projects\/(\d+)/);
    if (m) return openProject(Number(m[1]));
    if (location.hash === '#/members') { show('members'); return; }
    if (state.projects[0]) return openProject(state.projects[0].id);
    show('empty');
  }
  init().catch((e) => toast(e.message, true));
})();
