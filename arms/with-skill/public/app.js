// PM System front-end. All user data is rendered via textContent / DOM APIs (no innerHTML).
const COLUMNS = [
  ['todo', 'To do'],
  ['in_progress', 'In progress'],
  ['review', 'Review'],
  ['done', 'Done'],
];
const LS_KEY = 'pm.selectedProject';

const state = {
  projects: [],
  projectId: null,
  tasks: [],
  allAssignees: [],
  editingTaskId: null,
};

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'class') node.className = val;
    else if (key === 'text') node.textContent = val;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), val);
    else if (key === 'dataset') Object.assign(node.dataset, val);
    else node.setAttribute(key, val === true ? '' : String(val));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

let toastTimer;
function toast(message, isError = false) {
  const t = $('#toast');
  t.textContent = message;
  t.className = 'toast' + (isError ? ' error' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
}

async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

function isOverdue(task) {
  return Boolean(task.dueDate) && task.dueDate < todayUTC() && task.status !== 'done';
}

/* ---------- Projects ---------- */

async function loadProjects() {
  state.projects = await api('GET', '/api/projects');
  if (!state.projects.some((p) => p.id === state.projectId)) {
    const saved = localStorage.getItem(LS_KEY);
    const pick = state.projects.find((p) => p.id === saved) || state.projects[0];
    state.projectId = pick ? pick.id : null;
  }
  renderProjectList();
  await renderProject();
}

function renderProjectList() {
  const list = $('#project-list');
  list.replaceChildren();
  if (state.projects.length === 0) {
    list.append(el('li', { class: 'muted', text: 'No projects yet.' }));
    return;
  }
  for (const p of state.projects) {
    const item = el('li', {
      class: 'project-item' + (p.id === state.projectId ? ' active' : ''),
      title: p.name,
      onclick: () => selectProject(p.id),
    },
    el('span', { class: 'name', text: p.name }),
    el('button', {
      class: 'delete',
      type: 'button',
      title: 'Delete project',
      'aria-label': `Delete project ${p.name}`,
      text: '\u2715',
      onclick: (e) => { e.stopPropagation(); deleteProject(p); },
    }));
    list.append(item);
  }
}

async function selectProject(id) {
  state.projectId = id;
  localStorage.setItem(LS_KEY, id);
  resetFilters();
  renderProjectList();
  await renderProject();
}

async function deleteProject(p) {
  if (!confirm(`Delete project "${p.name}" and all its tasks?`)) return;
  try {
    await api('DELETE', `/api/projects/${encodeURIComponent(p.id)}`);
    if (state.projectId === p.id) {
      state.projectId = null;
      localStorage.removeItem(LS_KEY);
    }
    toast('Project deleted');
    await loadProjects();
  } catch (err) {
    toast(err.message, true);
  }
}

function currentProject() {
  return state.projects.find((p) => p.id === state.projectId) || null;
}

async function renderProject() {
  const project = currentProject();
  $('#empty-state').hidden = Boolean(project);
  $('#project-view').hidden = !project;
  if (!project) return;
  localStorage.setItem(LS_KEY, project.id);
  $('#project-name').value = project.name;
  $('#project-desc').value = project.description || '';
  await refreshBoard();
}

async function saveProjectField(field, value) {
  const project = currentProject();
  if (!project || project[field] === value) return;
  try {
    const updated = await api('PATCH', `/api/projects/${encodeURIComponent(project.id)}`, { [field]: value });
    Object.assign(project, updated);
    renderProjectList();
    toast('Project saved');
  } catch (err) {
    toast(err.message, true);
    $('#project-name').value = project.name;
    $('#project-desc').value = project.description || '';
  }
}

/* ---------- Tasks & board ---------- */

function currentFilters() {
  const params = new URLSearchParams();
  const q = $('#filter-q').value.trim();
  const priority = $('#filter-priority').value;
  const assignee = $('#filter-assignee').value;
  if (q) params.set('q', q);
  if (priority) params.set('priority', priority);
  if (assignee) params.set('assignee', assignee);
  return params;
}

function resetFilters() {
  $('#filter-q').value = '';
  $('#filter-priority').value = '';
  $('#filter-assignee').value = '';
}

async function refreshBoard() {
  const id = state.projectId;
  if (!id) return;
  const base = `/api/projects/${encodeURIComponent(id)}`;
  const params = currentFilters().toString();
  try {
    const [tasks, all, stats] = await Promise.all([
      api('GET', `${base}/tasks${params ? '?' + params : ''}`),
      api('GET', `${base}/tasks`),
      api('GET', `${base}/stats`),
    ]);
    if (id !== state.projectId) return; // project switched mid-flight
    state.tasks = tasks;
    state.allAssignees = [...new Set(all.map((t) => t.assignee).filter(Boolean))].sort();
    renderAssigneeFilter();
    renderStats(stats);
    renderBoard();
  } catch (err) {
    toast(err.message, true);
  }
}

function renderAssigneeFilter() {
  const select = $('#filter-assignee');
  const current = select.value;
  select.replaceChildren(el('option', { value: '', text: 'All assignees' }));
  for (const name of state.allAssignees) select.append(el('option', { value: name, text: name }));
  select.value = state.allAssignees.includes(current) ? current : '';
}

function stat(label, value, extra = {}) {
  return el('div', { class: 'stat' + (extra.warn ? ' warn' : '') },
    el('div', { class: 'label', text: label }),
    el('div', { class: 'value', text: String(value) }),
    extra.progress !== undefined
      ? el('div', { class: 'progress' }, el('span', { style: `width:${Number(extra.progress)}%` }))
      : null);
}

function renderStats(s) {
  $('#stats').replaceChildren(
    stat('Total tasks', s.total),
    stat('Completion', `${s.completionRate}%`, { progress: s.completionRate }),
    stat('Overdue', s.overdue, { warn: s.overdue > 0 }),
    ...COLUMNS.map(([key, label]) => stat(label, s.byStatus[key] ?? 0)),
  );
}

function renderCard(task) {
  const overdue = isOverdue(task);
  const card = el('div', {
    class: 'card',
    draggable: 'true',
    tabindex: '0',
    dataset: { id: task.id },
    onclick: () => openTask(task.id),
    onkeydown: (e) => { if (e.key === 'Enter') openTask(task.id); },
    ondragstart: (e) => {
      e.dataTransfer.setData('text/plain', task.id);
      e.dataTransfer.effectAllowed = 'move';
      card.classList.add('dragging');
    },
    ondragend: () => card.classList.remove('dragging'),
  },
  el('div', { class: 'title', text: task.title }),
  el('div', { class: 'meta' },
    el('span', { class: `badge ${task.priority}`, text: task.priority }),
    task.assignee ? el('span', { class: 'assignee', text: `@${task.assignee}` }) : null,
    task.dueDate
      ? el('span', { class: 'due' + (overdue ? ' overdue' : ''), text: `${overdue ? 'Overdue: ' : 'Due '}${task.dueDate}` })
      : null));
  return card;
}

function renderBoard() {
  const board = $('#board');
  board.replaceChildren();
  for (const [status, label] of COLUMNS) {
    const tasks = state.tasks.filter((t) => t.status === status);
    const cards = el('div', { class: 'cards' }, tasks.map(renderCard));
    const column = el('section', {
      class: 'column',
      dataset: { status },
      ondragover: (e) => { e.preventDefault(); column.classList.add('drag-over'); },
      ondragleave: (e) => { if (!column.contains(e.relatedTarget)) column.classList.remove('drag-over'); },
      ondrop: (e) => {
        e.preventDefault();
        column.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain');
        if (id) moveTask(id, status);
      },
    },
    el('div', { class: 'column-head' },
      el('span', { text: label }),
      el('span', { class: 'count', text: String(tasks.length) })),
    cards);
    board.append(column);
  }
}

async function moveTask(id, status) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task || task.status === status) return;
  try {
    await api('PATCH', `/api/tasks/${encodeURIComponent(id)}`, { status });
    await refreshBoard();
  } catch (err) {
    toast(err.message, true);
  }
}

/* ---------- Task modal ---------- */

async function openTask(id) {
  try {
    const [task, comments] = await Promise.all([
      api('GET', `/api/tasks/${encodeURIComponent(id)}`),
      api('GET', `/api/tasks/${encodeURIComponent(id)}/comments`),
    ]);
    state.editingTaskId = id;
    const form = $('#task-form');
    form.title.value = task.title;
    form.description.value = task.description || '';
    form.status.value = task.status;
    form.priority.value = task.priority;
    form.assignee.value = task.assignee || '';
    form.dueDate.value = task.dueDate || '';
    renderComments(comments);
    $('#modal').hidden = false;
    form.title.focus();
  } catch (err) {
    toast(err.message, true);
  }
}

function closeModal() {
  $('#modal').hidden = true;
  state.editingTaskId = null;
}

function renderComments(comments) {
  const list = $('#comment-list');
  list.replaceChildren();
  if (comments.length === 0) {
    list.append(el('li', { class: 'muted', text: 'No comments yet.' }));
    return;
  }
  for (const c of comments) {
    list.append(el('li', { class: 'comment' },
      el('div', { class: 'head' },
        el('strong', { text: c.author }),
        ` \u00b7 ${new Date(c.createdAt).toLocaleString()}`),
      el('div', { class: 'body', text: c.body })));
  }
}

/* ---------- Wiring ---------- */

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function bindEvents() {
  $('#new-project-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#new-project-name').value.trim();
    const description = $('#new-project-desc').value.trim();
    if (!name) return;
    try {
      const project = await api('POST', '/api/projects', { name, description });
      e.target.reset();
      state.projectId = project.id;
      localStorage.setItem(LS_KEY, project.id);
      resetFilters();
      await loadProjects();
      toast('Project created');
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#project-name').addEventListener('change', (e) => {
    const value = e.target.value.trim();
    if (!value) { e.target.value = currentProject()?.name || ''; toast('Name is required', true); return; }
    saveProjectField('name', value);
  });
  $('#project-desc').addEventListener('change', (e) => saveProjectField('description', e.target.value.trim()));

  $('#filter-q').addEventListener('input', debounce(refreshBoard, 200));
  $('#filter-priority').addEventListener('change', refreshBoard);
  $('#filter-assignee').addEventListener('change', refreshBoard);

  $('#new-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = {
      title: f.title.value.trim(),
      priority: f.priority.value,
      assignee: f.assignee.value.trim() || null,
      dueDate: f.dueDate.value || null,
    };
    if (!body.title) return;
    try {
      await api('POST', `/api/projects/${encodeURIComponent(state.projectId)}/tasks`, body);
      f.reset();
      f.priority.value = 'medium';
      await refreshBoard();
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = {
      title: f.title.value.trim(),
      description: f.description.value.trim(),
      status: f.status.value,
      priority: f.priority.value,
      assignee: f.assignee.value.trim() || null,
      dueDate: f.dueDate.value || null,
    };
    try {
      await api('PATCH', `/api/tasks/${encodeURIComponent(state.editingTaskId)}`, body);
      closeModal();
      toast('Task saved');
      await refreshBoard();
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#task-delete').addEventListener('click', async () => {
    if (!state.editingTaskId || !confirm('Delete this task?')) return;
    try {
      await api('DELETE', `/api/tasks/${encodeURIComponent(state.editingTaskId)}`);
      closeModal();
      toast('Task deleted');
      await refreshBoard();
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#comment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const id = state.editingTaskId;
    try {
      await api('POST', `/api/tasks/${encodeURIComponent(id)}/comments`, {
        author: f.author.value.trim(),
        body: f.body.value.trim(),
      });
      f.body.value = '';
      renderComments(await api('GET', `/api/tasks/${encodeURIComponent(id)}/comments`));
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#modal-close').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
}

bindEvents();
loadProjects().catch((err) => toast(err.message, true));
