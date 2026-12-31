'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/server');

let server, base;
test.before(async () => {
  server = createApp({ dbPath: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((r) => server.close(r)));

async function req(method, path, body, raw) {
  const res = await fetch(base + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? (res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) : null, headers: res.headers };
}

test('health and meta endpoints', async () => {
  assert.deepEqual((await req('GET', '/api/health')).body, { ok: true });
  const meta = (await req('GET', '/api/meta')).body;
  assert.deepEqual(meta.statuses, ['todo', 'in_progress', 'review', 'done']);
  assert.ok(meta.priorities.includes('urgent'));
});

test('full project/task/comment lifecycle over HTTP', async () => {
  const m = await req('POST', '/api/members', { name: 'Dana', email: 'dana@x.io' });
  assert.equal(m.status, 201);
  const p = await req('POST', '/api/projects', { name: 'Launch', owner_id: m.body.id, due_date: '2027-06-01' });
  assert.equal(p.status, 201);
  assert.equal(p.body.owner_name, 'Dana');
  const pid = p.body.id;

  const t1 = await req('POST', `/api/projects/${pid}/tasks`, { title: 'Plan', priority: 'high', assignee_id: m.body.id });
  const t2 = await req('POST', `/api/projects/${pid}/tasks`, { title: 'Build' });
  assert.equal(t1.status, 201);
  assert.equal(t2.body.position, 1);

  const moved = await req('PATCH', `/api/tasks/${t1.body.id}`, { status: 'done' });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.status, 'done');

  const list = await req('GET', `/api/projects/${pid}/tasks?status=todo`);
  assert.deepEqual(list.body.map((t) => t.title), ['Build']);
  const search = await req('GET', `/api/projects/${pid}/tasks?q=pla`);
  assert.deepEqual(search.body.map((t) => t.title), ['Plan']);
  const byAssignee = await req('GET', `/api/projects/${pid}/tasks?assignee_id=${m.body.id}`);
  assert.equal(byAssignee.body.length, 1);

  const c = await req('POST', `/api/tasks/${t1.body.id}/comments`, { body: 'Shipped!', author_id: m.body.id });
  assert.equal(c.status, 201);
  assert.equal((await req('GET', `/api/tasks/${t1.body.id}/comments`)).body[0].author_name, 'Dana');
  assert.equal((await req('GET', `/api/tasks/${t1.body.id}`)).body.comment_count, 1);

  const stats = (await req('GET', `/api/projects/${pid}/stats`)).body;
  assert.equal(stats.total, 2);
  assert.equal(stats.progress, 50);
  assert.equal((await req('GET', `/api/projects/${pid}`)).body.progress, 50);

  const activity = (await req('GET', `/api/projects/${pid}/activity`)).body;
  assert.ok(activity.some((a) => a.message === 'Task "Plan" moved to done'));

  const upd = await req('PATCH', `/api/projects/${pid}`, { status: 'completed' });
  assert.equal(upd.body.status, 'completed');
  assert.equal((await req('GET', '/api/projects?status=completed')).body.length, 1);

  assert.equal((await req('DELETE', `/api/tasks/${t2.body.id}`)).status, 204);
  assert.equal((await req('GET', `/api/tasks/${t2.body.id}`)).status, 404);
  assert.equal((await req('DELETE', `/api/projects/${pid}`)).status, 204);
  assert.equal((await req('GET', `/api/projects/${pid}`)).status, 404);
  assert.equal((await req('DELETE', `/api/members/${m.body.id}`)).status, 204);
});

test('validation and error responses', async () => {
  const bad = await req('POST', '/api/projects', { name: '' });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /name is required/);
  assert.equal((await req('POST', '/api/projects', undefined, '{not json')).status, 400);
  assert.equal((await req('POST', '/api/projects', [1, 2])).status, 400);
  assert.equal((await req('GET', '/api/projects/9999')).status, 404);
  assert.equal((await req('POST', '/api/projects/9999/tasks', { title: 'x' })).status, 404);
  assert.equal((await req('GET', '/api/nope')).status, 404);
  assert.equal((await req('PUT', '/api/projects')).status, 405);
  assert.equal((await req('GET', '/api/projects/abc')).status, 404);
  await req('POST', '/api/members', { name: 'Eve', email: 'eve@x.io' });
  assert.equal((await req('POST', '/api/members', { name: 'Eve2', email: 'EVE@x.io' })).status, 409);
  const p = await req('POST', '/api/projects', { name: 'V' });
  assert.equal((await req('POST', `/api/projects/${p.body.id}/tasks`, { title: 'x', due_date: 'tomorrow' })).status, 400);
  assert.equal((await req('GET', `/api/projects/${p.body.id}/tasks?priority=bad`)).status, 400);
});

test('rejects oversized request bodies', async () => {
  const huge = JSON.stringify({ name: 'x'.repeat(1.5 * 1024 * 1024) });
  const res = await fetch(base + '/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: huge }).catch((e) => e);
  // Server responds 413 (or resets the connection after responding).
  if (res instanceof Error) assert.ok(res);
  else assert.equal(res.status, 413);
});

test('serves the UI and static assets, blocks path traversal', async () => {
  const index = await req('GET', '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(index.body, /<title>Ledger/);
  const js = await req('GET', '/app.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal((await req('GET', '/styles.css')).status, 200);
  assert.equal((await req('GET', '/missing.css')).status, 404);
  assert.match((await req('GET', '/some/deep/link')).body, /<title>Ledger/, 'SPA fallback');
  const trav = await req('GET', '/%2e%2e/package.json');
  assert.notEqual(trav.status, 200);
  assert.equal((await req('POST', '/')).status, 405);
});
