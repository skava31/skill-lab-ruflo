import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATUSES, PRIORITIES, validateProject, validateTask, validateComment,
} from './validate.js';

const DEFAULT_PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const MAX_BODY = 1024 * 1024;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, payload) {
  if (status === 204) {
    res.writeHead(204);
    res.end();
    return;
  }
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > MAX_BODY) {
      req.resume();
      reject(new HttpError(413, 'Payload too large'));
      return;
    }
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > MAX_BODY) {
        failed = true;
        reject(new HttpError(413, 'Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function validOrThrow(result) {
  if (!result.ok) throw new HttpError(400, result.error);
  return result.value;
}

// Route table: pattern -> { METHOD: handler(ctx) }
function buildRoutes(store) {
  const needProject = (id) => {
    const p = store.getProject(id);
    if (!p) throw new HttpError(404, 'Project not found');
    return p;
  };
  const needTask = (id) => {
    const t = store.getTask(id);
    if (!t) throw new HttpError(404, 'Task not found');
    return t;
  };

  return [
    [/^\/api\/health$/, {
      GET: () => [200, { status: 'ok' }],
    }],
    [/^\/api\/projects$/, {
      GET: () => [200, store.listProjects()],
      POST: async ({ req }) => {
        const value = validOrThrow(validateProject(await readJson(req)));
        return [201, store.createProject(value)];
      },
    }],
    [/^\/api\/projects\/([^/]+)$/, {
      GET: ({ params }) => [200, needProject(params[0])],
      PATCH: async ({ req, params }) => {
        needProject(params[0]);
        const value = validOrThrow(validateProject(await readJson(req), { partial: true }));
        return [200, store.updateProject(params[0], value)];
      },
      DELETE: ({ params }) => {
        if (!store.deleteProject(params[0])) throw new HttpError(404, 'Project not found');
        return [204];
      },
    }],
    [/^\/api\/projects\/([^/]+)\/tasks$/, {
      GET: ({ params, query }) => {
        needProject(params[0]);
        const filters = {};
        for (const key of ['status', 'priority', 'assignee', 'q']) {
          const v = query.get(key);
          if (v !== null && v !== '') filters[key] = v;
        }
        if (filters.status && !STATUSES.includes(filters.status)) {
          throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
        }
        if (filters.priority && !PRIORITIES.includes(filters.priority)) {
          throw new HttpError(400, `priority must be one of ${PRIORITIES.join(', ')}`);
        }
        return [200, store.listTasks(params[0], filters)];
      },
      POST: async ({ req, params }) => {
        needProject(params[0]);
        const value = validOrThrow(validateTask(await readJson(req)));
        return [201, store.createTask(params[0], value)];
      },
    }],
    [/^\/api\/projects\/([^/]+)\/stats$/, {
      GET: ({ params }) => {
        needProject(params[0]);
        return [200, store.projectStats(params[0])];
      },
    }],
    [/^\/api\/tasks\/([^/]+)$/, {
      GET: ({ params }) => [200, needTask(params[0])],
      PATCH: async ({ req, params }) => {
        needTask(params[0]);
        const value = validOrThrow(validateTask(await readJson(req), { partial: true }));
        return [200, store.updateTask(params[0], value)];
      },
      DELETE: ({ params }) => {
        if (!store.deleteTask(params[0])) throw new HttpError(404, 'Task not found');
        return [204];
      },
    }],
    [/^\/api\/tasks\/([^/]+)\/comments$/, {
      GET: ({ params }) => {
        needTask(params[0]);
        return [200, store.listComments(params[0])];
      },
      POST: async ({ req, params }) => {
        needTask(params[0]);
        const value = validOrThrow(validateComment(await readJson(req)));
        return [201, store.createComment(params[0], value)];
      },
    }],
  ];
}

function serveStatic(req, res, publicDir, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, { error: 'Method not allowed' });
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return send(res, 404, { error: 'Not found' });
  }
  if (rel.includes('\0')) return send(res, 404, { error: 'Not found' });
  if (rel === '/' || rel === '') rel = '/index.html';
  const root = path.resolve(publicDir);
  const filePath = path.resolve(root, '.' + rel);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    return send(res, 404, { error: 'Not found' });
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return send(res, 404, { error: 'Not found' });
  }
  if (!stat.isFile()) return send(res, 404, { error: 'Not found' });
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

export function createApp({ store, publicDir = DEFAULT_PUBLIC } = {}) {
  if (!store) throw new Error('createApp requires a store');
  const routes = buildRoutes(store);

  return async function handler(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname } = url;
      if (pathname !== '/api' && !pathname.startsWith('/api/')) {
        return serveStatic(req, res, publicDir, pathname);
      }
      for (const [pattern, methods] of routes) {
        const match = pathname.match(pattern);
        if (!match) continue;
        const fn = methods[req.method];
        if (!fn) return send(res, 405, { error: 'Method not allowed' });
        const params = match.slice(1).map((p) => {
          try { return decodeURIComponent(p); } catch { return p; }
        });
        const [status, payload] = await fn({ req, params, query: url.searchParams });
        return send(res, status, payload);
      }
      return send(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      if (!res.headersSent) return send(res, 500, { error: 'Internal server error' });
      res.end();
    }
  };
}

export function createServer(opts) {
  return http.createServer(createApp(opts));
}
