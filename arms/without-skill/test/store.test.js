'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/db');

function fresh() {
  const s = createStore(':memory:');
  const alice = s.createMember({ name: 'Alice', email: 'alice@x.io' });
  const project = s.createProject({ name: 'P1', owner_id: alice.id });
  return { s, alice, project };
}
const order = (s, pid, status) => s.listTasks(pid, { status }).map((t) => t.title);

test('members: create, normalise email, reject duplicates and bad input', () => {
  const s = createStore();
  const m = s.createMember({ name: '  Bob  ', email: 'BOB@Example.com' });
  assert.equal(m.name, 'Bob');
  assert.equal(m.email, 'bob@example.com');
  assert.throws(() => s.createMember({ name: 'B2', email: 'bob@example.com' }), { status: 409 });
  assert.throws(() => s.createMember({ name: 'X', email: 'not-an-email' }), { status: 400 });
  assert.throws(() => s.createMember({ email: 'a@b.co' }), /name is required/);
});

test('projects: defaults, progress and validation', () => {
  const { s, alice, project } = fresh();
  assert.equal(project.status, 'active');
  assert.equal(project.owner_name, 'Alice');
  assert.equal(project.progress, 0);
  s.createTask(project.id, { title: 'a', status: 'done' });
  s.createTask(project.id, { title: 'b' });
  s.createTask(project.id, { title: 'c' });
  s.createTask(project.id, { title: 'd', status: 'done' });
  assert.equal(s.getProject(project.id).progress, 50);
  assert.throws(() => s.createProject({ name: '' }), { status: 400 });
  assert.throws(() => s.createProject({ name: 'x', status: 'bogus' }), /status must be one of/);
  assert.throws(() => s.createProject({ name: 'x', due_date: '2026-13-45' }), /YYYY-MM-DD/);
  assert.throws(() => s.createProject({ name: 'x', owner_id: 999 }), /unknown member/);
  assert.throws(() => s.createProject([]), /JSON object/);
  assert.equal(s.createProject({ name: 'y', owner_id: alice.id, due_date: '2027-01-01' }).due_date, '2027-01-01');
});

test('projects: update partial fields, filter by status, delete cascades', () => {
  const { s, project } = fresh();
  const updated = s.updateProject(project.id, { status: 'on_hold', description: 'new' });
  assert.equal(updated.status, 'on_hold');
  assert.equal(updated.name, 'P1');
  assert.equal(updated.description, 'new');
  assert.equal(s.updateProject(project.id, { owner_id: null }).owner_id, null);
  assert.throws(() => s.updateProject(project.id, { name: '   ' }), /name is required/);
  s.createProject({ name: 'P2' });
  assert.deepEqual(s.listProjects({ status: 'on_hold' }).map((p) => p.name), ['P1']);
  assert.equal(s.listProjects().length, 2);
  const t = s.createTask(project.id, { title: 't' });
  s.addComment(t.id, { body: 'hi' });
  s.deleteProject(project.id);
  assert.throws(() => s.getProject(project.id), { status: 404 });
  assert.throws(() => s.getTask(t.id), { status: 404 });
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 0);
});

test('tasks: create with defaults and validation', () => {
  const { s, alice, project } = fresh();
  const t = s.createTask(project.id, { title: 'Write spec', assignee_id: alice.id, estimate_hours: 3.5 });
  assert.equal(t.status, 'todo');
  assert.equal(t.priority, 'medium');
  assert.equal(t.assignee_name, 'Alice');
  assert.equal(t.estimate_hours, 3.5);
  assert.equal(t.position, 0);
  assert.equal(s.createTask(project.id, { title: 'second' }).position, 1);
  assert.throws(() => s.createTask(project.id, {}), /title is required/);
  assert.throws(() => s.createTask(project.id, { title: 'x', priority: 'meh' }), /priority/);
  assert.throws(() => s.createTask(project.id, { title: 'x', estimate_hours: -1 }), /estimate_hours/);
  assert.throws(() => s.createTask(project.id, { title: 'x', assignee_id: 'abc' }), /assignee_id/);
  assert.throws(() => s.createTask(9999, { title: 'x' }), { status: 404 });
});

test('tasks: filtering by status, priority, assignee, search and overdue', () => {
  const { s, alice, project } = fresh();
  s.createTask(project.id, { title: 'Fix login bug', priority: 'urgent', assignee_id: alice.id, due_date: '2000-01-01' });
  s.createTask(project.id, { title: 'Write docs', description: 'about login', priority: 'low' });
  s.createTask(project.id, { title: 'Old done', status: 'done', due_date: '2000-01-01' });
  s.createTask(project.id, { title: '100% coverage' });
  assert.equal(s.listTasks(project.id, { status: 'done' }).length, 1);
  assert.equal(s.listTasks(project.id, { priority: 'urgent' })[0].title, 'Fix login bug');
  assert.equal(s.listTasks(project.id, { assignee_id: String(alice.id) }).length, 1);
  assert.equal(s.listTasks(project.id, { assignee_id: 'none' }).length, 3);
  assert.deepEqual(s.listTasks(project.id, { q: 'login' }).map((t) => t.title).sort(), ['Fix login bug', 'Write docs']);
  assert.deepEqual(s.listTasks(project.id, { q: '%' }).map((t) => t.title), ['100% coverage'], 'LIKE wildcards are escaped');
  assert.deepEqual(s.listTasks(project.id, { overdue: 'true' }).map((t) => t.title), ['Fix login bug'], 'done tasks are never overdue');
  assert.throws(() => s.listTasks(project.id, { status: 'nope' }), { status: 400 });
});

test('tasks: moving between columns renumbers both columns', () => {
  const { s, project } = fresh();
  const [a, b, c] = ['A', 'B', 'C'].map((title) => s.createTask(project.id, { title }));
  const d = s.createTask(project.id, { title: 'D', status: 'done' });
  s.updateTask(b.id, { status: 'done', position: 0 });
  assert.deepEqual(order(s, project.id, 'todo'), ['A', 'C']);
  assert.deepEqual(order(s, project.id, 'done'), ['B', 'D']);
  assert.deepEqual(s.listTasks(project.id, { status: 'todo' }).map((t) => t.position), [0, 1]);
  assert.deepEqual(s.listTasks(project.id, { status: 'done' }).map((t) => t.position), [0, 1]);
  // move to end of a column when no position given
  s.updateTask(a.id, { status: 'done' });
  assert.deepEqual(order(s, project.id, 'done'), ['B', 'D', 'A']);
  assert.equal(s.getTask(c.id).position, 0);
  assert.equal(s.getTask(d.id).status, 'done');
});

test('tasks: reordering within a column and clamping out-of-range positions', () => {
  const { s, project } = fresh();
  const [a, , c] = ['A', 'B', 'C'].map((title) => s.createTask(project.id, { title }));
  s.updateTask(c.id, { position: 0 });
  assert.deepEqual(order(s, project.id, 'todo'), ['C', 'A', 'B']);
  s.updateTask(a.id, { position: 99 });
  assert.deepEqual(order(s, project.id, 'todo'), ['C', 'B', 'A']);
  assert.throws(() => s.updateTask(a.id, { position: -1 }), /position/);
});

test('tasks: update fields, unassign, delete; activity is logged', () => {
  const { s, alice, project } = fresh();
  const t = s.createTask(project.id, { title: 'T', assignee_id: alice.id });
  const u = s.updateTask(t.id, { title: 'T2', priority: 'high', assignee_id: null, due_date: '2027-02-02', estimate_hours: null });
  assert.equal(u.title, 'T2');
  assert.equal(u.priority, 'high');
  assert.equal(u.assignee_id, null);
  assert.equal(u.due_date, '2027-02-02');
  s.updateTask(t.id, { status: 'in_progress' });
  s.deleteTask(t.id);
  assert.throws(() => s.getTask(t.id), { status: 404 });
  const msgs = s.listActivity(project.id).map((a) => a.message);
  assert.ok(msgs.includes('Task "T" created'));
  assert.ok(msgs.includes('Task "T" assigned to nobody'));
  assert.ok(msgs.includes('Task "T2" moved to in_progress'));
  assert.ok(msgs.includes('Task "T2" deleted'));
  assert.equal(msgs[0], 'Task "T2" deleted', 'newest first');
});

test('comments: add, list, comment_count, validation', () => {
  const { s, alice, project } = fresh();
  const t = s.createTask(project.id, { title: 'T' });
  const c = s.addComment(t.id, { body: ' Looks good ', author_id: alice.id });
  assert.equal(c.body, 'Looks good');
  assert.equal(c.author_name, 'Alice');
  s.addComment(t.id, { body: 'anon' });
  assert.equal(s.listComments(t.id).length, 2);
  assert.equal(s.getTask(t.id).comment_count, 2);
  assert.throws(() => s.addComment(t.id, { body: '' }), /body is required/);
  assert.throws(() => s.addComment(t.id, { body: 'x', author_id: 42 }), /unknown member/);
  assert.throws(() => s.listComments(424242), { status: 404 });
});

test('members: deleting a member unassigns their tasks and keeps comments', () => {
  const { s, alice, project } = fresh();
  const t = s.createTask(project.id, { title: 'T', assignee_id: alice.id });
  s.addComment(t.id, { body: 'hi', author_id: alice.id });
  s.deleteMember(alice.id);
  assert.equal(s.getTask(t.id).assignee_id, null);
  assert.equal(s.getProject(project.id).owner_id, null);
  assert.equal(s.listComments(t.id)[0].author_id, null);
  assert.throws(() => s.deleteMember(alice.id), { status: 404 });
});

test('stats: counts by status/priority, overdue and hours', () => {
  const { s, project } = fresh();
  s.createTask(project.id, { title: 'a', status: 'done', estimate_hours: 2 });
  s.createTask(project.id, { title: 'b', status: 'in_progress', priority: 'urgent', estimate_hours: 5, due_date: '2000-01-01' });
  s.createTask(project.id, { title: 'c', priority: 'low' });
  const st = s.projectStats(project.id);
  assert.equal(st.total, 3);
  assert.deepEqual(st.by_status, { todo: 1, in_progress: 1, review: 0, done: 1 });
  assert.deepEqual(st.by_priority, { low: 1, medium: 1, high: 0, urgent: 1 });
  assert.equal(st.overdue, 1);
  assert.equal(st.progress, 33);
  assert.deepEqual(st.estimate_hours, { total: 7, done: 2 });
});

test('seed populates demo data', () => {
  const s = createStore();
  require('../src/seed')(s);
  assert.equal(s.listMembers().length, 3);
  assert.equal(s.listProjects().length, 2);
  assert.ok(s.listTasks(s.listProjects().find((p) => p.name === 'Website Redesign').id).length >= 5);
});

test('data persists to a file database across store instances', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'pm.db');
  const s1 = createStore(file);
  s1.createProject({ name: 'Persisted' });
  s1.close();
  const s2 = createStore(file);
  assert.deepEqual(s2.listProjects().map((p) => p.name), ['Persisted']);
  s2.close();
});
