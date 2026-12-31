'use strict';
const { DatabaseSync } = require('node:sqlite');

const STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const PROJECT_STATUSES = ['active', 'on_hold', 'completed', 'archived'];

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  owner_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  due_date TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo',
  priority TEXT NOT NULL DEFAULT 'medium',
  assignee_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  due_date TEXT,
  estimate_hours REAL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  task_id INTEGER,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, status, position);
CREATE INDEX IF NOT EXISTS idx_comments_task ON comments(task_id);
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity(project_id, id);
`;

class ValidationError extends Error {
  constructor(message) { super(message); this.status = 400; }
}
class NotFoundError extends Error {
  constructor(message) { super(message); this.status = 404; }
}
class ConflictError extends Error {
  constructor(message) { super(message); this.status = 409; }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(v, field, { required = false, max = 2000 } = {}) {
  if (v === undefined || v === null) {
    if (required) throw new ValidationError(`${field} is required`);
    return undefined;
  }
  if (typeof v !== 'string') throw new ValidationError(`${field} must be a string`);
  const t = v.trim();
  if (required && !t) throw new ValidationError(`${field} is required`);
  if (t.length > max) throw new ValidationError(`${field} must be at most ${max} characters`);
  return t;
}
function oneOf(v, field, allowed) {
  if (v === undefined) return undefined;
  if (!allowed.includes(v)) throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}`);
  return v;
}
function date(v, field) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || !DATE_RE.test(v) || isNaN(Date.parse(v + 'T00:00:00Z'))) {
    throw new ValidationError(`${field} must be a date in YYYY-MM-DD format`);
  }
  return v;
}
function idOrNull(v, field) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError(`${field} must be a positive integer or null`);
  return n;
}
function numOrNull(v, field) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new ValidationError(`${field} must be a non-negative number or null`);
  return n;
}
function obj(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('Request body must be a JSON object');
  return body;
}
const now = () => new Date().toISOString();

function createStore(dbPath = ':memory:') {
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);

  const memberExists = (id) => !!db.prepare('SELECT 1 FROM members WHERE id = ?').get(id);
  function checkMember(id, field) {
    if (id != null && !memberExists(id)) throw new ValidationError(`${field} refers to an unknown member`);
  }
  function log(projectId, taskId, message) {
    db.prepare('INSERT INTO activity (project_id, task_id, message) VALUES (?, ?, ?)').run(projectId, taskId ?? null, message);
  }
  function tx(fn) {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const plain = (row) => (row ? { ...row } : row);

  // ---------- members ----------
  function listMembers() {
    return db.prepare('SELECT * FROM members ORDER BY name COLLATE NOCASE').all().map(plain);
  }
  function getMember(id) {
    const m = db.prepare('SELECT * FROM members WHERE id = ?').get(id);
    if (!m) throw new NotFoundError('Member not found');
    return plain(m);
  }
  function createMember(body) {
    obj(body);
    const name = str(body.name, 'name', { required: true, max: 100 });
    const email = str(body.email, 'email', { required: true, max: 200 }).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new ValidationError('email is invalid');
    if (db.prepare('SELECT 1 FROM members WHERE email = ?').get(email)) throw new ConflictError('A member with that email already exists');
    const r = db.prepare('INSERT INTO members (name, email) VALUES (?, ?)').run(name, email);
    return getMember(Number(r.lastInsertRowid));
  }
  function deleteMember(id) {
    getMember(id);
    db.prepare('DELETE FROM members WHERE id = ?').run(id);
  }

  // ---------- projects ----------
  const PROJECT_SELECT = `
    SELECT p.*, m.name AS owner_name,
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_count
    FROM projects p LEFT JOIN members m ON m.id = p.owner_id`;
  function withProgress(p) {
    p = plain(p);
    p.progress = p.task_count ? Math.round((p.done_count / p.task_count) * 100) : 0;
    return p;
  }
  function listProjects({ status } = {}) {
    if (status) oneOf(status, 'status', PROJECT_STATUSES);
    const rows = status
      ? db.prepare(`${PROJECT_SELECT} WHERE p.status = ? ORDER BY p.created_at DESC, p.id DESC`).all(status)
      : db.prepare(`${PROJECT_SELECT} ORDER BY p.created_at DESC, p.id DESC`).all();
    return rows.map(withProgress);
  }
  function getProject(id) {
    const p = db.prepare(`${PROJECT_SELECT} WHERE p.id = ?`).get(id);
    if (!p) throw new NotFoundError('Project not found');
    return withProgress(p);
  }
  function createProject(body) {
    obj(body);
    const name = str(body.name, 'name', { required: true, max: 200 });
    const description = str(body.description, 'description', { max: 5000 }) ?? '';
    const status = oneOf(body.status, 'status', PROJECT_STATUSES) ?? 'active';
    const owner_id = idOrNull(body.owner_id, 'owner_id') ?? null;
    const due_date = date(body.due_date, 'due_date') ?? null;
    checkMember(owner_id, 'owner_id');
    return tx(() => {
      const r = db.prepare('INSERT INTO projects (name, description, status, owner_id, due_date) VALUES (?, ?, ?, ?, ?)')
        .run(name, description, status, owner_id, due_date);
      const id = Number(r.lastInsertRowid);
      log(id, null, `Project "${name}" created`);
      return getProject(id);
    });
  }
  function updateProject(id, body) {
    obj(body);
    const existing = getProject(id);
    const fields = {
      name: str(body.name, 'name', { required: body.name !== undefined, max: 200 }),
      description: str(body.description, 'description', { max: 5000 }),
      status: oneOf(body.status, 'status', PROJECT_STATUSES),
      owner_id: idOrNull(body.owner_id, 'owner_id'),
      due_date: date(body.due_date, 'due_date'),
    };
    if (fields.owner_id !== undefined) checkMember(fields.owner_id, 'owner_id');
    const keys = Object.keys(fields).filter((k) => fields[k] !== undefined);
    if (!keys.length) return existing;
    return tx(() => {
      db.prepare(`UPDATE projects SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
        .run(...keys.map((k) => fields[k]), now(), id);
      if (fields.status && fields.status !== existing.status) log(id, null, `Project status changed to ${fields.status}`);
      return getProject(id);
    });
  }
  function deleteProject(id) {
    getProject(id);
    db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  }

  // ---------- tasks ----------
  const TASK_SELECT = `
    SELECT t.*, m.name AS assignee_name,
      (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
    FROM tasks t LEFT JOIN members m ON m.id = t.assignee_id`;
  function listTasks(projectId, filters = {}) {
    getProject(projectId);
    const where = ['t.project_id = ?'];
    const args = [projectId];
    if (filters.status) { where.push('t.status = ?'); args.push(oneOf(filters.status, 'status', STATUSES)); }
    if (filters.priority) { where.push('t.priority = ?'); args.push(oneOf(filters.priority, 'priority', PRIORITIES)); }
    if (filters.assignee_id) {
      if (filters.assignee_id === 'none') where.push('t.assignee_id IS NULL');
      else { where.push('t.assignee_id = ?'); args.push(idOrNull(filters.assignee_id, 'assignee_id')); }
    }
    if (filters.q) {
      where.push("(t.title LIKE ? ESCAPE '\\' OR t.description LIKE ? ESCAPE '\\')");
      const like = `%${String(filters.q).replace(/[\\%_]/g, (c) => '\\' + c)}%`;
      args.push(like, like);
    }
    if (filters.overdue === 'true' || filters.overdue === true) {
      where.push("t.due_date IS NOT NULL AND t.due_date < ? AND t.status != 'done'");
      args.push(now().slice(0, 10));
    }
    return db.prepare(`${TASK_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.position, t.id`).all(...args).map(plain);
  }
  function getTask(id) {
    const t = db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id);
    if (!t) throw new NotFoundError('Task not found');
    return plain(t);
  }
  function nextPosition(projectId, status) {
    return db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM tasks WHERE project_id = ? AND status = ?').get(projectId, status).p;
  }
  function createTask(projectId, body) {
    obj(body);
    getProject(projectId);
    const title = str(body.title, 'title', { required: true, max: 300 });
    const description = str(body.description, 'description', { max: 10000 }) ?? '';
    const status = oneOf(body.status, 'status', STATUSES) ?? 'todo';
    const priority = oneOf(body.priority, 'priority', PRIORITIES) ?? 'medium';
    const assignee_id = idOrNull(body.assignee_id, 'assignee_id') ?? null;
    const due_date = date(body.due_date, 'due_date') ?? null;
    const estimate_hours = numOrNull(body.estimate_hours, 'estimate_hours') ?? null;
    checkMember(assignee_id, 'assignee_id');
    return tx(() => {
      const r = db.prepare(`INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, due_date, estimate_hours, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(projectId, title, description, status, priority, assignee_id, due_date, estimate_hours, nextPosition(projectId, status));
      const id = Number(r.lastInsertRowid);
      log(projectId, id, `Task "${title}" created`);
      return getTask(id);
    });
  }
  function updateTask(id, body) {
    obj(body);
    const existing = getTask(id);
    const fields = {
      title: str(body.title, 'title', { required: body.title !== undefined, max: 300 }),
      description: str(body.description, 'description', { max: 10000 }),
      status: oneOf(body.status, 'status', STATUSES),
      priority: oneOf(body.priority, 'priority', PRIORITIES),
      assignee_id: idOrNull(body.assignee_id, 'assignee_id'),
      due_date: date(body.due_date, 'due_date'),
      estimate_hours: numOrNull(body.estimate_hours, 'estimate_hours'),
    };
    if (fields.assignee_id !== undefined) checkMember(fields.assignee_id, 'assignee_id');
    let position;
    if (body.position !== undefined) {
      position = Number(body.position);
      if (!Number.isInteger(position) || position < 0) throw new ValidationError('position must be a non-negative integer');
    }
    return tx(() => {
      const targetStatus = fields.status ?? existing.status;
      const moved = targetStatus !== existing.status || position !== undefined;
      const keys = Object.keys(fields).filter((k) => fields[k] !== undefined && k !== 'status');
      if (keys.length) {
        db.prepare(`UPDATE tasks SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
          .run(...keys.map((k) => fields[k]), now(), id);
      }
      if (moved) reorder(existing, targetStatus, position);
      if (targetStatus !== existing.status) log(existing.project_id, id, `Task "${existing.title}" moved to ${targetStatus}`);
      if (fields.assignee_id !== undefined && fields.assignee_id !== existing.assignee_id) {
        const who = fields.assignee_id ? getMember(fields.assignee_id).name : 'nobody';
        log(existing.project_id, id, `Task "${existing.title}" assigned to ${who}`);
      }
      return getTask(id);
    });
  }
  // Move a task into (status, position) and renumber both affected columns densely.
  function reorder(task, status, position) {
    const column = db.prepare('SELECT id FROM tasks WHERE project_id = ? AND status = ? AND id != ? ORDER BY position, id')
      .all(task.project_id, status, task.id).map((r) => r.id);
    const at = position === undefined ? column.length : Math.min(position, column.length);
    column.splice(at, 0, task.id);
    const upd = db.prepare('UPDATE tasks SET status = ?, position = ?, updated_at = ? WHERE id = ?');
    const ts = now();
    column.forEach((tid, i) => upd.run(status, i, ts, tid));
    if (status !== task.status) {
      db.prepare('SELECT id FROM tasks WHERE project_id = ? AND status = ? ORDER BY position, id')
        .all(task.project_id, task.status)
        .forEach((r, i) => db.prepare('UPDATE tasks SET position = ? WHERE id = ?').run(i, r.id));
    }
  }
  function deleteTask(id) {
    const t = getTask(id);
    tx(() => {
      db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      log(t.project_id, null, `Task "${t.title}" deleted`);
    });
  }

  // ---------- comments ----------
  function listComments(taskId) {
    getTask(taskId);
    return db.prepare(`SELECT c.*, m.name AS author_name FROM comments c LEFT JOIN members m ON m.id = c.author_id
      WHERE c.task_id = ? ORDER BY c.id`).all(taskId).map(plain);
  }
  function addComment(taskId, body) {
    obj(body);
    const task = getTask(taskId);
    const text = str(body.body, 'body', { required: true, max: 5000 });
    const author_id = idOrNull(body.author_id, 'author_id') ?? null;
    checkMember(author_id, 'author_id');
    return tx(() => {
      const r = db.prepare('INSERT INTO comments (task_id, author_id, body) VALUES (?, ?, ?)').run(taskId, author_id, text);
      log(task.project_id, taskId, `Comment added to "${task.title}"`);
      return plain(db.prepare(`SELECT c.*, m.name AS author_name FROM comments c LEFT JOIN members m ON m.id = c.author_id WHERE c.id = ?`)
        .get(Number(r.lastInsertRowid)));
    });
  }

  // ---------- stats / activity ----------
  function projectStats(projectId) {
    getProject(projectId);
    const by = (col, values) => {
      const out = Object.fromEntries(values.map((v) => [v, 0]));
      db.prepare(`SELECT ${col} AS k, COUNT(*) AS n FROM tasks WHERE project_id = ? GROUP BY ${col}`).all(projectId)
        .forEach((r) => { out[r.k] = r.n; });
      return out;
    };
    const total = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(projectId).n;
    const overdue = db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE project_id = ? AND due_date < ? AND status != 'done'")
      .get(projectId, now().slice(0, 10)).n;
    const hours = db.prepare(`SELECT COALESCE(SUM(estimate_hours),0) AS total,
      COALESCE(SUM(CASE WHEN status='done' THEN estimate_hours END),0) AS done FROM tasks WHERE project_id = ?`).get(projectId);
    const byStatus = by('status', STATUSES);
    return {
      total,
      by_status: byStatus,
      by_priority: by('priority', PRIORITIES),
      overdue,
      progress: total ? Math.round((byStatus.done / total) * 100) : 0,
      estimate_hours: { total: hours.total, done: hours.done },
    };
  }
  function listActivity(projectId, limit = 30) {
    getProject(projectId);
    return db.prepare('SELECT * FROM activity WHERE project_id = ? ORDER BY id DESC LIMIT ?').all(projectId, limit).map(plain);
  }

  return {
    db,
    close: () => db.close(),
    listMembers, getMember, createMember, deleteMember,
    listProjects, getProject, createProject, updateProject, deleteProject,
    listTasks, getTask, createTask, updateTask, deleteTask,
    listComments, addComment,
    projectStats, listActivity,
  };
}

module.exports = { createStore, STATUSES, PRIORITIES, PROJECT_STATUSES, ValidationError, NotFoundError, ConflictError };
