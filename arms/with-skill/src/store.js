import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const STATUS_KEYS = ['todo', 'in_progress', 'review', 'done'];
const PRIORITY_KEYS = ['low', 'medium', 'high', 'urgent'];

function emptyData() {
  return { projects: [], tasks: [], comments: [] };
}

function byCreatedAsc(a, b) {
  if (a.createdAt < b.createdAt) return -1;
  if (a.createdAt > b.createdAt) return 1;
  return 0;
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

function loadFile(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) return emptyData();
  const raw = fs.readFileSync(file, 'utf8');
  if (!raw.trim()) return emptyData();
  const parsed = JSON.parse(raw);
  return {
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    comments: Array.isArray(parsed.comments) ? parsed.comments : [],
  };
}

export function createStore({ file } = {}) {
  const data = file ? loadFile(file) : emptyData();
  // Monotonic timestamps so createdAt ordering is stable within the same ms.
  let lastTs = 0;
  function now() {
    let t = Date.now();
    if (t <= lastTs) t = lastTs + 1;
    lastTs = t;
    return new Date(t).toISOString();
  }

  function persist() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  }

  function listProjects() {
    return [...data.projects].sort(byCreatedAsc);
  }

  function getProject(id) {
    return data.projects.find((p) => p.id === id) || null;
  }

  function createProject({ name, description = '' } = {}) {
    const ts = now();
    const project = { id: randomUUID(), name, description, createdAt: ts, updatedAt: ts };
    data.projects.push(project);
    persist();
    return project;
  }

  function updateProject(id, patch = {}) {
    const project = getProject(id);
    if (!project) return null;
    for (const key of ['name', 'description']) {
      if (patch[key] !== undefined) project[key] = patch[key];
    }
    project.updatedAt = now();
    persist();
    return project;
  }

  function deleteProject(id) {
    const idx = data.projects.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    data.projects.splice(idx, 1);
    const taskIds = new Set(data.tasks.filter((t) => t.projectId === id).map((t) => t.id));
    data.tasks = data.tasks.filter((t) => t.projectId !== id);
    data.comments = data.comments.filter((c) => !taskIds.has(c.taskId));
    persist();
    return true;
  }

  function listTasks(projectId, { status, priority, assignee, q } = {}) {
    const needle = q ? String(q).toLowerCase() : '';
    return data.tasks
      .filter((t) => t.projectId === projectId)
      .filter((t) => !status || t.status === status)
      .filter((t) => !priority || t.priority === priority)
      .filter((t) => !assignee || t.assignee === assignee)
      .filter((t) => !needle || `${t.title}\n${t.description}`.toLowerCase().includes(needle))
      .sort(byCreatedAsc);
  }

  function getTask(id) {
    return data.tasks.find((t) => t.id === id) || null;
  }

  function createTask(projectId, d = {}) {
    const ts = now();
    const task = {
      id: randomUUID(),
      projectId,
      title: d.title,
      description: d.description ?? '',
      status: d.status ?? 'todo',
      priority: d.priority ?? 'medium',
      assignee: d.assignee ?? null,
      dueDate: d.dueDate ?? null,
      createdAt: ts,
      updatedAt: ts,
    };
    data.tasks.push(task);
    persist();
    return task;
  }

  function updateTask(id, patch = {}) {
    const task = getTask(id);
    if (!task) return null;
    for (const key of ['title', 'description', 'status', 'priority', 'assignee', 'dueDate']) {
      if (patch[key] !== undefined) task[key] = patch[key];
    }
    task.updatedAt = now();
    persist();
    return task;
  }

  function deleteTask(id) {
    const idx = data.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    data.tasks.splice(idx, 1);
    data.comments = data.comments.filter((c) => c.taskId !== id);
    persist();
    return true;
  }

  function listComments(taskId) {
    return data.comments.filter((c) => c.taskId === taskId).sort(byCreatedAsc);
  }

  function createComment(taskId, { author, body } = {}) {
    const comment = { id: randomUUID(), taskId, author, body, createdAt: now() };
    data.comments.push(comment);
    persist();
    return comment;
  }

  function projectStats(projectId) {
    const tasks = data.tasks.filter((t) => t.projectId === projectId);
    const byStatus = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0]));
    const byPriority = Object.fromEntries(PRIORITY_KEYS.map((k) => [k, 0]));
    const today = todayUTC();
    let overdue = 0;
    for (const t of tasks) {
      if (t.status in byStatus) byStatus[t.status]++;
      if (t.priority in byPriority) byPriority[t.priority]++;
      if (t.dueDate && t.dueDate < today && t.status !== 'done') overdue++;
    }
    const total = tasks.length;
    const completionRate = total === 0 ? 0 : Math.round((byStatus.done / total) * 100);
    return { total, byStatus, byPriority, overdue, completionRate };
  }

  return {
    listProjects, getProject, createProject, updateProject, deleteProject,
    listTasks, getTask, createTask, updateTask, deleteTask,
    listComments, createComment, projectStats,
  };
}
