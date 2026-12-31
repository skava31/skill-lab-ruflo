'use strict';
// Risk-focused tests for src/server.js (chosen by ruflo swarm consensus as the riskiest module).
// Tests marked `todo` document confirmed bugs: they run and report, but do not fail the suite.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createApp } = require('../src/server');

const SERVER_PATH = path.join(__dirname, '..', 'src', 'server.js');

async function listen(app) {
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${app.address().port}`;
}
const close = (app) => new Promise((r) => app.close(r));

// Run a server in a child process so a crash cannot take down the test runner.
async function childServer(t) {
  const code = `const a=require(${JSON.stringify(SERVER_PATH)}).createApp();` +
    `a.listen(0,'127.0.0.1',()=>console.log('PORT='+a.address().port));`;
  const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const port = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = /PORT=(\d+)/.exec(out); if (m) resolve(Number(m[1])); });
    child.on('exit', (c) => reject(new Error(`child exited early (${c})`)));
  });
  return { child, base: `http://127.0.0.1:${port}` };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probeSurvives(t, urlPath) {
  const { child, base } = await childServer(t);
  const res = await fetch(base + urlPath, { signal: AbortSignal.timeout(1500) }).catch((e) => e);
  await sleep(200);
  assert.equal(child.exitCode, null, `server process must survive GET ${urlPath}`);
  assert.ok(!(res instanceof Error), `request must get a response, got ${res && res.message}`);
  assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
}

// Send a raw request line (fetch would normalise paths like `//`).
async function rawStatus(port, requestPath) {
  const net = require('node:net');
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${requestPath} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    let out = '';
    s.on('data', (d) => { out += d; });
    s.on('close', () => resolve(Number((/^HTTP\/1\.1 (\d{3})/.exec(out) || [])[1]) || null));
    s.on('error', () => resolve(null));
  });
}

// ---------- regression: a single malformed request must not crash the process (fixed) ----------
test('malformed percent-encoding in a static path returns 400 and server survives', async (t) => {
  await probeSurvives(t, '/%E0%A4%A');
});

test('null byte in a static path returns 400 and server survives', async (t) => {
  await probeSurvives(t, '/foo%00.js');
});

test('unparseable request URL (`GET //`) returns 400 and server survives', async (t) => {
  const { child, base } = await childServer(t);
  const status = await rawStatus(Number(new URL(base).port), '//');
  await sleep(200);
  assert.equal(child.exitCode, null, 'server process must survive GET //');
  assert.equal(status, 400);
  const health = await fetch(base + '/api/health');
  assert.equal(health.status, 200, 'server still serves requests afterwards');
});

test('oversized body is answered with a 413 JSON error', { todo: 'BUG: req.destroy() runs before the 413 is written (server.js:24)' }, async (t) => {
  const app = createApp();
  const base = await listen(app);
  t.after(() => close(app));
  const res = await fetch(base + '/api/members', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'x'.repeat(2 * 1024 * 1024), email: 'a@b.co' }),
  }).catch((e) => e);
  assert.ok(!(res instanceof Error), `expected a response, got ${res && res.message}`);
  assert.equal(res.status, 413);
});

// ---------- regression tests for behaviour that is currently correct ----------
test('a well-formed request still works in a child-process server (harness sanity)', async (t) => {
  const { child, base } = await childServer(t);
  const res = await fetch(base + '/api/health');
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(child.exitCode, null);
});

test('route params only match positive digit ids; trailing slash is accepted', async (t) => {
  const app = createApp();
  const base = await listen(app);
  t.after(() => close(app));
  for (const p of ['/api/tasks/1e3', '/api/tasks/-1', '/api/tasks/abc', '/api/tasks/1.5', '/api/projects/1/tasks/extra']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
  assert.equal((await fetch(base + '/api/projects/')).status, 200);
  assert.equal((await fetch(base + '/api/tasks/0')).status, 404, 'id 0 matches the route but is not found');
});

test('method mismatch on a known path is 405 JSON; unknown /api path is 404 JSON', async (t) => {
  const app = createApp();
  const base = await listen(app);
  t.after(() => close(app));
  for (const [method, p, status] of [['DELETE', '/api/projects', 405], ['PUT', '/api/tasks/1', 405], ['GET', '/api/unknown', 404]]) {
    const res = await fetch(base + p, { method });
    assert.equal(res.status, status, `${method} ${p}`);
    assert.match(res.headers.get('content-type'), /application\/json/);
    assert.ok((await res.json()).error);
  }
});

test('non-object JSON bodies are rejected with 400; empty body is treated as {}', async (t) => {
  const app = createApp();
  const base = await listen(app);
  t.after(() => close(app));
  const post = (raw) => fetch(base + '/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw });
  for (const raw of ['null', '"str"', '42', '[]', '{"a":']) {
    assert.equal((await post(raw)).status, 400, raw);
  }
  const empty = await post('');
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).error, /name is required/);
});

test('unexpected store errors become a generic 500; status-bearing errors pass through', async (t) => {
  const boom = Object.assign(new Error('teapot'), { status: 418 });
  const store = {
    listMembers() { throw new Error('secret db detail'); },
    listProjects() { throw boom; },
    close() {},
  };
  const app = createApp({ store });
  const base = await listen(app);
  t.after(() => close(app));
  const origError = console.error;
  console.error = () => {};
  t.after(() => { console.error = origError; });
  const r500 = await fetch(base + '/api/members');
  assert.equal(r500.status, 500);
  assert.deepEqual(await r500.json(), { error: 'Internal server error' }, 'internal message must not leak');
  const r418 = await fetch(base + '/api/projects');
  assert.equal(r418.status, 418);
  assert.deepEqual(await r418.json(), { error: 'teapot' });
});

test('query string filters and numeric path params are forwarded to the store', async (t) => {
  let seen;
  const store = { listTasks: (id, f) => { seen = { id, f }; return []; }, close() {} };
  const app = createApp({ store });
  const base = await listen(app);
  t.after(() => close(app));
  await fetch(base + '/api/projects/7/tasks?status=done&priority=&q=a%25b&assignee_id=none&overdue=true');
  assert.equal(seen.id, 7);
  assert.deepEqual(seen.f, { status: 'done', priority: undefined, assignee_id: 'none', q: 'a%b', overdue: 'true' });
});

test('static serving blocks traversal variants and non-GET methods', async (t) => {
  const app = createApp();
  const base = await listen(app);
  t.after(() => close(app));
  for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/src/db.js', '/..%5c..%5cpackage.json', '/%2e%2e%2fCLAUDE.md']) {
    const res = await fetch(base + p);
    assert.notEqual(res.status, 200, p);
    assert.doesNotMatch(await res.text(), /"name": "pm-system"|createStore/, p);
  }
  assert.equal((await fetch(base + '/app.js', { method: 'DELETE' })).status, 405);
  assert.equal((await fetch(base + '/nope.png')).status, 404, 'missing asset with extension is 404, not SPA fallback');
});

test('closing the server closes the store', async () => {
  let closed = 0;
  const app = createApp({ store: { close: () => { closed++; } } });
  await listen(app);
  await close(app);
  assert.equal(closed, 1);
});
