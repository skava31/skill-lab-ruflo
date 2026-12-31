'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createStore, STATUSES, PRIORITIES, PROJECT_STATUSES } = require('./db');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const MAX_BODY = 1024 * 1024;

function send(res, status, data) {
  if (status === 204) { res.writeHead(204); return res.end(); }
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { const e = new Error('Request body too large'); e.status = 413; reject(e); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { const e = new Error('Invalid JSON body'); e.status = 400; reject(e); }
    });
    req.on('error', reject);
  });
}

function buildRoutes(store) {
  const routes = [];
  const add = (method, pattern, handler) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '(\\d+)'; }) + '/?$');
    routes.push({ method, re, keys, handler });
  };

  add('GET', '/api/meta', () => [200, { statuses: STATUSES, priorities: PRIORITIES, project_statuses: PROJECT_STATUSES }]);
  add('GET', '/api/health', () => [200, { ok: true }]);

  add('GET', '/api/members', () => [200, store.listMembers()]);
  add('POST', '/api/members', ({ body }) => [201, store.createMember(body)]);
  add('DELETE', '/api/members/:id', ({ p }) => { store.deleteMember(p.id); return [204]; });

  add('GET', '/api/projects', ({ q }) => [200, store.listProjects({ status: q.get('status') || undefined })]);
  add('POST', '/api/projects', ({ body }) => [201, store.createProject(body)]);
  add('GET', '/api/projects/:id', ({ p }) => [200, store.getProject(p.id)]);
  add('PATCH', '/api/projects/:id', ({ p, body }) => [200, store.updateProject(p.id, body)]);
  add('DELETE', '/api/projects/:id', ({ p }) => { store.deleteProject(p.id); return [204]; });
  add('GET', '/api/projects/:id/stats', ({ p }) => [200, store.projectStats(p.id)]);
  add('GET', '/api/projects/:id/activity', ({ p }) => [200, store.listActivity(p.id)]);

  add('GET', '/api/projects/:id/tasks', ({ p, q }) => [200, store.listTasks(p.id, {
    status: q.get('status') || undefined,
    priority: q.get('priority') || undefined,
    assignee_id: q.get('assignee_id') || undefined,
    q: q.get('q') || undefined,
    overdue: q.get('overdue') || undefined,
  })]);
  add('POST', '/api/projects/:id/tasks', ({ p, body }) => [201, store.createTask(p.id, body)]);
  add('GET', '/api/tasks/:id', ({ p }) => [200, store.getTask(p.id)]);
  add('PATCH', '/api/tasks/:id', ({ p, body }) => [200, store.updateTask(p.id, body)]);
  add('DELETE', '/api/tasks/:id', ({ p }) => { store.deleteTask(p.id); return [204]; });
  add('GET', '/api/tasks/:id/comments', ({ p }) => [200, store.listComments(p.id)]);
  add('POST', '/api/tasks/:id/comments', ({ p, body }) => [201, store.addComment(p.id, body)]);

  return routes;
}

function badRequest(res) {
  res.writeHead(400, { 'Content-Type': 'text/plain' });
  return res.end('Bad request');
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  } catch {
    return badRequest(res); // malformed percent-encoding
  }
  if (rel.includes('\0')) return badRequest(res); // fs throws synchronously on NUL bytes
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA fallback for unknown non-asset paths
      if (!path.extname(rel)) return serveStatic(req, res, '/');
      res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

function createApp({ dbPath = ':memory:', store } = {}) {
  store = store || createStore(dbPath);
  const routes = buildRoutes(store);

  const server = http.createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return send(res, 400, { error: 'Invalid request URL' }); }
    const { pathname } = url;
    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
      try { return serveStatic(req, res, pathname); } catch (e) {
        console.error(e);
        if (!res.headersSent) return send(res, 500, { error: 'Internal server error' });
        return res.destroy();
      }
    }
    let pathMatched = false;
    for (const r of routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== req.method) continue;
      try {
        const p = Object.fromEntries(r.keys.map((k, i) => [k, Number(m[i + 1])]));
        const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readJson(req) : undefined;
        const [status, data] = await r.handler({ p, q: url.searchParams, body });
        return send(res, status, data);
      } catch (e) {
        if (e.status) return send(res, e.status, { error: e.message });
        console.error(e);
        return send(res, 500, { error: 'Internal server error' });
      }
    }
    return send(res, pathMatched ? 405 : 404, { error: pathMatched ? 'Method not allowed' : 'Not found' });
  });
  server.store = store;
  server.on('close', () => { try { store.close(); } catch {} });
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3002;
  const dataDir = path.join(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.DB_PATH || path.join(dataDir, 'pm.db');
  const app = createApp({ dbPath });
  if (process.env.SEED !== '0' && app.store.listProjects().length === 0) require('./seed')(app.store);
  app.listen(port, () => console.log(`Project management system running at http://localhost:${port}`));
}

module.exports = { createApp };
