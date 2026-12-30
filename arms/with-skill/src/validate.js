export const STATUSES = ['todo', 'in_progress', 'review', 'done'];
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function isPlainObject(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined;
}

function str(value, field, { min = 0, max }) {
  if (typeof value !== 'string') return { error: `${field} must be a string` };
  const v = value.trim();
  if (v.length < min) return { error: min === 1 ? `${field} is required` : `${field} is too short` };
  if (v.length > max) return { error: `${field} must be at most ${max} characters` };
  return { value: v };
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Each field validator: (rawValue) -> { value } | { error }
const projectFields = {
  name: (v) => str(v, 'name', { min: 1, max: 100 }),
  description: (v) => str(v, 'description', { max: 5000 }),
};
const projectDefaults = { description: '' };
const projectRequired = ['name'];

const taskFields = {
  title: (v) => str(v, 'title', { min: 1, max: 200 }),
  description: (v) => str(v, 'description', { max: 5000 }),
  status: (v) => (STATUSES.includes(v) ? { value: v } : { error: `status must be one of ${STATUSES.join(', ')}` }),
  priority: (v) => (PRIORITIES.includes(v) ? { value: v } : { error: `priority must be one of ${PRIORITIES.join(', ')}` }),
  assignee: (v) => {
    if (v === null) return { value: null };
    const r = str(v, 'assignee', { max: 100 });
    if (r.error) return r;
    return { value: r.value === '' ? null : r.value };
  },
  dueDate: (v) => {
    if (v === null) return { value: null };
    if (typeof v === 'string' && v.trim() === '') return { value: null };
    if (typeof v === 'string' && isValidDate(v.trim())) return { value: v.trim() };
    return { error: 'dueDate must be null or a valid YYYY-MM-DD date' };
  },
};
const taskDefaults = { description: '', status: 'todo', priority: 'medium', assignee: null, dueDate: null };
const taskRequired = ['title'];

const commentFields = {
  author: (v) => str(v, 'author', { min: 1, max: 100 }),
  body: (v) => str(v, 'body', { min: 1, max: 2000 }),
};

function run(body, fields, required, defaults, partial) {
  if (!isPlainObject(body)) return { ok: false, error: 'Request body must be a JSON object' };
  const value = {};
  for (const [key, check] of Object.entries(fields)) {
    if (!has(body, key)) {
      if (!partial && required.includes(key)) return { ok: false, error: `${key} is required` };
      continue;
    }
    const r = check(body[key]);
    if (r.error) return { ok: false, error: r.error };
    value[key] = r.value;
  }
  if (partial) {
    if (Object.keys(value).length === 0) return { ok: false, error: 'No valid fields to update' };
    return { ok: true, value };
  }
  return { ok: true, value: { ...defaults, ...value } };
}

export function validateProject(body, { partial = false } = {}) {
  return run(body, projectFields, projectRequired, projectDefaults, partial);
}

export function validateTask(body, { partial = false } = {}) {
  return run(body, taskFields, taskRequired, taskDefaults, partial);
}

export function validateComment(body) {
  return run(body, commentFields, ['author', 'body'], {}, false);
}
