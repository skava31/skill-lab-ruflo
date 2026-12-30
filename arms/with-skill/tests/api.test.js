import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from '../src/app.js';
import { createStore } from '../src/store.js';

let server;
let base;

before(async () => {
  server = createServer({ store: createStore() });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
});

async function api(method, path, body, { raw } = {}) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = raw ? body : JSON.stringify(body);
  }
  const res = await fetch(base + path, opts);
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : undefined; } catch { json = undefined; }
  return { status: res.status, headers: res.headers, text, json };
}

// Raw request so the path is not normalised by the WHATWG URL parser.
function rawGet(path) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, text: data }));
    });
    req.on('error', reject);
    req.end();
  });
}

function assertError(r, status) {
  assert.equal(r.status, status, `expected ${status}, got ${r.status}: ${r.text}`);
  assert.equal(typeof r.json?.error, 'string', `expected JSON {error}, got: ${r.text}`);
  assert.ok(r.json.error.length > 0);
}

async function mkProject(name = 'Proj') {
  const r = await api('POST', '/api/projects', { name });
  assert.equal(r.status, 201);
  return r.json;
}
async function mkTask(pid, body) {
  const r = await api('POST', `/api/projects/${pid}/tasks`, body);
  assert.equal(r.status, 201, r.text);
  return r.json;
}

describe('health and headers', () => {
  test('GET /api/health', async () => {
    const r = await api('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { status: 'ok' });
    assert.match(r.headers.get('content-type'), /application\/json/);
  });
  test('responses include X-Content-Type-Options: nosniff', async () => {
    for (const p of ['/api/health', '/api/nope', '/']) {
      const r = await api('GET', p);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff', p);
    }
  });
});

describe('full flow', () => {
  test('project -> tasks -> filter -> patch -> stats -> comments -> delete cascade', async () => {
    // create project
    const created = await api('POST', '/api/projects', { name: '  Launch  ', description: 'Q1', id: 'hack' });
    assert.equal(created.status, 201);
    const p = created.json;
    assert.equal(p.name, 'Launch');
    assert.notEqual(p.id, 'hack');

    const list = await api('GET', '/api/projects');
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.json));
    assert.ok(list.json.some((x) => x.id === p.id));

    const got = await api('GET', `/api/projects/${p.id}`);
    assert.equal(got.status, 200);
    assert.equal(got.json.description, 'Q1');

    // tasks
    const t1 = await mkTask(p.id, { title: 'Design', priority: 'high', assignee: 'ann', projectId: 'other' });
    assert.equal(t1.projectId, p.id);
    assert.equal(t1.status, 'todo');
    assert.equal(t1.dueDate, null);
    const t2 = await mkTask(p.id, { title: 'Build API', description: 'REST design', assignee: 'bob', dueDate: '2020-01-01' });
    const t3 = await mkTask(p.id, { title: 'Ship', status: 'review', priority: 'urgent' });

    // filters
    const all = await api('GET', `/api/projects/${p.id}/tasks`);
    assert.equal(all.status, 200);
    assert.equal(all.json.length, 3);
    const byPri = await api('GET', `/api/projects/${p.id}/tasks?priority=high`);
    assert.deepEqual(byPri.json.map((t) => t.id), [t1.id]);
    const byStatus = await api('GET', `/api/projects/${p.id}/tasks?status=review`);
    assert.deepEqual(byStatus.json.map((t) => t.id), [t3.id]);
    const byAssignee = await api('GET', `/api/projects/${p.id}/tasks?assignee=bob`);
    assert.deepEqual(byAssignee.json.map((t) => t.id), [t2.id]);
    const byQ = await api('GET', `/api/projects/${p.id}/tasks?q=DESIGN`);
    assert.deepEqual(byQ.json.map((t) => t.id).sort(), [t1.id, t2.id].sort());

    // patch status
    const patched = await api('PATCH', `/api/tasks/${t1.id}`, { status: 'done' });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.status, 'done');
    assert.equal(patched.json.title, 'Design');
    assert.equal((await api('GET', `/api/tasks/${t1.id}`)).json.status, 'done');

    // stats
    const st = await api('GET', `/api/projects/${p.id}/stats`);
    assert.equal(st.status, 200);
    assert.equal(st.json.total, 3);
    assert.deepEqual(st.json.byStatus, { todo: 1, in_progress: 0, review: 1, done: 1 });
    assert.deepEqual(st.json.byPriority, { low: 0, medium: 1, high: 1, urgent: 1 });
    assert.equal(st.json.overdue, 1);
    assert.equal(st.json.completionRate, 33);

    // comments
    const c = await api('POST', `/api/tasks/${t2.id}/comments`, { author: 'ann', body: ' LGTM ' });
    assert.equal(c.status, 201);
    assert.equal(c.json.taskId, t2.id);
    assert.equal(c.json.body, 'LGTM');
    const cl = await api('GET', `/api/tasks/${t2.id}/comments`);
    assert.equal(cl.status, 200);
    assert.equal(cl.json.length, 1);

    // update project
    const up = await api('PATCH', `/api/projects/${p.id}`, { name: 'Launch v2' });
    assert.equal(up.status, 200);
    assert.equal(up.json.name, 'Launch v2');
    assert.equal(up.json.description, 'Q1');

    // delete cascade
    const del = await api('DELETE', `/api/projects/${p.id}`);
    assert.equal(del.status, 204);
    assert.equal(del.text, '');
    assertError(await api('GET', `/api/projects/${p.id}`), 404);
    assertError(await api('GET', `/api/tasks/${t2.id}`), 404);
    assertError(await api('GET', `/api/tasks/${t2.id}/comments`), 404);
  });

  test('DELETE task returns 204 and removes it', async () => {
    const p = await mkProject();
    const t = await mkTask(p.id, { title: 'gone' });
    const r = await api('DELETE', `/api/tasks/${t.id}`);
    assert.equal(r.status, 204);
    assert.equal(r.text, '');
    assertError(await api('GET', `/api/tasks/${t.id}`), 404);
    assertError(await api('DELETE', `/api/tasks/${t.id}`), 404);
  });
});

describe('project errors', () => {
  test('POST invalid project -> 400', async () => {
    assertError(await api('POST', '/api/projects', {}), 400);
    assertError(await api('POST', '/api/projects', { name: '' }), 400);
    assertError(await api('POST', '/api/projects', { name: 'x'.repeat(101) }), 400);
    assertError(await api('POST', '/api/projects', [1, 2]), 400);
    assertError(await api('POST', '/api/projects', 'just a string'), 400);
  });
  test('missing project -> 404 on GET/PATCH/DELETE/tasks/stats', async () => {
    assertError(await api('GET', '/api/projects/missing'), 404);
    assertError(await api('PATCH', '/api/projects/missing', { name: 'x' }), 404);
    assertError(await api('DELETE', '/api/projects/missing'), 404);
    assertError(await api('GET', '/api/projects/missing/tasks'), 404);
    assertError(await api('POST', '/api/projects/missing/tasks', { title: 't' }), 404);
    assertError(await api('GET', '/api/projects/missing/stats'), 404);
  });
  test('PATCH project invalid / empty -> 400', async () => {
    const p = await mkProject();
    assertError(await api('PATCH', `/api/projects/${p.id}`, { name: '' }), 400);
    assertError(await api('PATCH', `/api/projects/${p.id}`, {}), 400);
    assertError(await api('PATCH', `/api/projects/${p.id}`, { bogus: 1 }), 400);
  });
});

describe('task errors', () => {
  test('POST invalid task -> 400', async () => {
    const p = await mkProject();
    assertError(await api('POST', `/api/projects/${p.id}/tasks`, {}), 400);
    assertError(await api('POST', `/api/projects/${p.id}/tasks`, { title: 't', status: 'bad' }), 400);
    assertError(await api('POST', `/api/projects/${p.id}/tasks`, { title: 't', priority: 'bad' }), 400);
    assertError(await api('POST', `/api/projects/${p.id}/tasks`, { title: 't', dueDate: '2025-02-30' }), 400);
  });
  test('invalid filter values -> 400', async () => {
    const p = await mkProject();
    assertError(await api('GET', `/api/projects/${p.id}/tasks?status=bogus`), 400);
    assertError(await api('GET', `/api/projects/${p.id}/tasks?priority=bogus`), 400);
  });
  test('missing task -> 404 on GET/PATCH/DELETE/comments', async () => {
    assertError(await api('GET', '/api/tasks/missing'), 404);
    assertError(await api('PATCH', '/api/tasks/missing', { status: 'done' }), 404);
    assertError(await api('DELETE', '/api/tasks/missing'), 404);
    assertError(await api('GET', '/api/tasks/missing/comments'), 404);
    assertError(await api('POST', '/api/tasks/missing/comments', { author: 'a', body: 'b' }), 404);
  });
  test('PATCH task invalid -> 400', async () => {
    const p = await mkProject();
    const t = await mkTask(p.id, { title: 't' });
    assertError(await api('PATCH', `/api/tasks/${t.id}`, { status: 'nope' }), 400);
    assertError(await api('PATCH', `/api/tasks/${t.id}`, { title: '' }), 400);
    assertError(await api('PATCH', `/api/tasks/${t.id}`, {}), 400);
  });
  test('PATCH task cannot move projectId', async () => {
    const p = await mkProject();
    const other = await mkProject('other');
    const t = await mkTask(p.id, { title: 't' });
    const r = await api('PATCH', `/api/tasks/${t.id}`, { title: 'renamed', projectId: other.id });
    assert.equal(r.status, 200);
    assert.equal(r.json.projectId, p.id);
  });
  test('POST invalid comment -> 400', async () => {
    const p = await mkProject();
    const t = await mkTask(p.id, { title: 't' });
    assertError(await api('POST', `/api/tasks/${t.id}/comments`, { author: 'a' }), 400);
    assertError(await api('POST', `/api/tasks/${t.id}/comments`, { body: 'b' }), 400);
    assertError(await api('POST', `/api/tasks/${t.id}/comments`, { author: 'a', body: 'x'.repeat(2001) }), 400);
  });
});

describe('protocol errors', () => {
  test('invalid JSON -> 400 {error:"Invalid JSON"}', async () => {
    const r = await api('POST', '/api/projects', '{bad json', { raw: true });
    assert.equal(r.status, 400);
    assert.deepEqual(r.json, { error: 'Invalid JSON' });
    const p = await mkProject();
    const r2 = await api('PATCH', `/api/projects/${p.id}`, '{"name":', { raw: true });
    assert.equal(r2.status, 400);
    assert.deepEqual(r2.json, { error: 'Invalid JSON' });
  });
  test('body over 1MB -> 413', async () => {
    const big = JSON.stringify({ name: 'x', description: 'y'.repeat(1024 * 1024 + 10) });
    let r;
    try {
      r = await api('POST', '/api/projects', big, { raw: true });
    } catch (err) {
      // Server may close the socket early; that still rejects the payload.
      assert.ok(err, 'request failed as connection closed');
      return;
    }
    assertError(r, 413);
  });
  test('unknown /api path -> 404', async () => {
    assertError(await api('GET', '/api/nope'), 404);
    assertError(await api('GET', '/api/projects/a/b/c/d'), 404);
    assertError(await api('POST', '/api/unknown', { a: 1 }), 404);
  });
  test('known path wrong method -> 405', async () => {
    assertError(await api('PUT', '/api/projects', { name: 'x' }), 405);
    assertError(await api('DELETE', '/api/projects'), 405);
    assertError(await api('POST', '/api/health', {}), 405);
    const p = await mkProject();
    assertError(await api('PUT', `/api/projects/${p.id}`, { name: 'x' }), 405);
    assertError(await api('DELETE', `/api/projects/${p.id}/stats`), 405);
    const t = await mkTask(p.id, { title: 't' });
    assertError(await api('PUT', `/api/tasks/${t.id}`, { title: 'x' }), 405);
    assertError(await api('DELETE', `/api/tasks/${t.id}/comments`), 405);
  });
});

describe('static files', () => {
  test('GET / serves index.html', async () => {
    const r = await api('GET', '/');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.match(r.text, /<html|<!doctype/i);
  });
  test('path traversal is blocked', async () => {
    for (const p of ['/../package.json', '/..%2f..%2fpackage.json', '/..%2fpackage.json',
      '/%2e%2e/package.json', '/..\\package.json', '/../src/app.js']) {
      const r = await rawGet(p);
      assert.ok([400, 403, 404].includes(r.status), `${p} -> ${r.status}`);
      assert.doesNotMatch(r.text, /"name"\s*:|"scripts"|createServer/, `${p} leaked file content`);
    }
  });
});
