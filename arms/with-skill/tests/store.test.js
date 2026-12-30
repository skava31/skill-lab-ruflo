import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../src/store.js';

function task(over = {}) {
  return {
    title: 'Task', description: '', status: 'todo', priority: 'medium',
    assignee: null, dueDate: null, ...over,
  };
}
function isoDay(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

describe('projects', () => {
  test('create/get/list', () => {
    const s = createStore();
    assert.deepEqual(s.listProjects(), []);
    const p = s.createProject({ name: 'A', description: 'd' });
    assert.equal(typeof p.id, 'string');
    assert.ok(p.id.length > 0);
    assert.equal(p.name, 'A');
    assert.equal(p.description, 'd');
    assert.ok(p.createdAt && p.updatedAt);
    assert.ok(!Number.isNaN(Date.parse(p.createdAt)));
    assert.deepEqual(s.getProject(p.id), p);
    assert.equal(s.listProjects().length, 1);
  });
  test('ids are unique', () => {
    const s = createStore();
    const ids = new Set(Array.from({ length: 20 }, (_, i) => s.createProject({ name: `p${i}`, description: '' }).id));
    assert.equal(ids.size, 20);
  });
  test('getProject missing -> null', () => {
    assert.equal(createStore().getProject('nope'), null);
  });
  test('updateProject merges patch and bumps updatedAt', async () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: 'd' });
    await new Promise((r) => setTimeout(r, 5));
    const u = s.updateProject(p.id, { name: 'B' });
    assert.equal(u.name, 'B');
    assert.equal(u.description, 'd');
    assert.equal(u.id, p.id);
    assert.equal(u.createdAt, p.createdAt);
    assert.ok(Date.parse(u.updatedAt) >= Date.parse(p.updatedAt));
    assert.equal(s.getProject(p.id).name, 'B');
  });
  test('updateProject missing -> null', () => {
    assert.equal(createStore().updateProject('x', { name: 'y' }), null);
  });
  test('deleteProject returns boolean', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    assert.equal(s.deleteProject(p.id), true);
    assert.equal(s.getProject(p.id), null);
    assert.equal(s.deleteProject(p.id), false);
  });
  test('deleteProject cascades tasks and comments only for that project', () => {
    const s = createStore();
    const p1 = s.createProject({ name: 'A', description: '' });
    const p2 = s.createProject({ name: 'B', description: '' });
    const t1 = s.createTask(p1.id, task());
    const t2 = s.createTask(p2.id, task());
    const c1 = s.createComment(t1.id, { author: 'a', body: 'b' });
    s.createComment(t2.id, { author: 'a', body: 'b' });
    assert.equal(s.deleteProject(p1.id), true);
    assert.equal(s.getTask(t1.id), null);
    assert.deepEqual(s.listComments(t1.id), []);
    assert.ok(c1.id);
    assert.ok(s.getTask(t2.id));
    assert.equal(s.listComments(t2.id).length, 1);
  });
});

describe('tasks', () => {
  test('create/get with projectId and timestamps', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    const t = s.createTask(p.id, task({ title: 'X', priority: 'high' }));
    assert.equal(t.projectId, p.id);
    assert.equal(t.title, 'X');
    assert.equal(t.priority, 'high');
    assert.ok(t.id && t.createdAt && t.updatedAt);
    assert.deepEqual(s.getTask(t.id), t);
    assert.equal(s.getTask('nope'), null);
  });
  test('listTasks scoped to project', () => {
    const s = createStore();
    const p1 = s.createProject({ name: 'A', description: '' });
    const p2 = s.createProject({ name: 'B', description: '' });
    s.createTask(p1.id, task());
    s.createTask(p1.id, task());
    s.createTask(p2.id, task());
    assert.equal(s.listTasks(p1.id).length, 2);
    assert.equal(s.listTasks(p2.id, {}).length, 1);
  });
  test('listTasks filters status/priority/assignee/q and combined', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    s.createTask(p.id, task({ title: 'Write Docs', status: 'todo', priority: 'low', assignee: 'ann' }));
    s.createTask(p.id, task({ title: 'Fix bug', description: 'Login DOCS page', status: 'done', priority: 'high', assignee: 'bob' }));
    s.createTask(p.id, task({ title: 'Deploy', status: 'todo', priority: 'high', assignee: 'bob' }));
    const titles = (f) => s.listTasks(p.id, f).map((t) => t.title).sort();
    assert.deepEqual(titles({ status: 'todo' }), ['Deploy', 'Write Docs']);
    assert.deepEqual(titles({ priority: 'high' }), ['Deploy', 'Fix bug']);
    assert.deepEqual(titles({ assignee: 'bob' }), ['Deploy', 'Fix bug']);
    assert.deepEqual(titles({ q: 'docs' }), ['Fix bug', 'Write Docs']);
    assert.deepEqual(titles({ q: 'DEPLOY' }), ['Deploy']);
    assert.deepEqual(titles({ status: 'todo', priority: 'high', assignee: 'bob' }), ['Deploy']);
    assert.deepEqual(titles({ q: 'zzz' }), []);
  });
  test('updateTask merges, keeps id/projectId', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    const t = s.createTask(p.id, task());
    const u = s.updateTask(t.id, { status: 'done', assignee: 'z' });
    assert.equal(u.status, 'done');
    assert.equal(u.assignee, 'z');
    assert.equal(u.title, 'Task');
    assert.equal(u.id, t.id);
    assert.equal(u.projectId, p.id);
    assert.equal(s.getTask(t.id).status, 'done');
    assert.equal(s.updateTask('nope', { status: 'done' }), null);
  });
  test('deleteTask cascades comments, returns boolean', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    const t = s.createTask(p.id, task());
    const other = s.createTask(p.id, task());
    s.createComment(t.id, { author: 'a', body: '1' });
    s.createComment(other.id, { author: 'a', body: '2' });
    assert.equal(s.deleteTask(t.id), true);
    assert.equal(s.getTask(t.id), null);
    assert.deepEqual(s.listComments(t.id), []);
    assert.equal(s.listComments(other.id).length, 1);
    assert.equal(s.deleteTask(t.id), false);
  });
});

describe('comments', () => {
  test('create and list in order', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    const t = s.createTask(p.id, task());
    const c1 = s.createComment(t.id, { author: 'ann', body: 'first' });
    const c2 = s.createComment(t.id, { author: 'bob', body: 'second' });
    assert.equal(c1.taskId, t.id);
    assert.equal(c1.author, 'ann');
    assert.equal(c1.body, 'first');
    assert.ok(c1.id && c1.createdAt);
    assert.notEqual(c1.id, c2.id);
    assert.deepEqual(s.listComments(t.id).map((c) => c.body), ['first', 'second']);
    assert.deepEqual(s.listComments('none'), []);
  });
});

describe('projectStats', () => {
  test('empty project', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    assert.deepEqual(s.projectStats(p.id), {
      total: 0,
      byStatus: { todo: 0, in_progress: 0, review: 0, done: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0 },
      overdue: 0,
      completionRate: 0,
    });
  });
  test('counts, overdue and completion rate', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    const other = s.createProject({ name: 'B', description: '' });
    s.createTask(p.id, task({ status: 'todo', priority: 'low', dueDate: '2020-01-01' })); // overdue
    s.createTask(p.id, task({ status: 'in_progress', priority: 'urgent', dueDate: isoDay(-2) })); // overdue
    s.createTask(p.id, task({ status: 'done', priority: 'high', dueDate: '2020-01-01' })); // done: not overdue
    s.createTask(p.id, task({ status: 'review', priority: 'medium', dueDate: isoDay(30) })); // future
    s.createTask(p.id, task({ status: 'todo', priority: 'medium', dueDate: isoDay(0) })); // today: not overdue
    s.createTask(p.id, task({ status: 'done', priority: 'medium' }));
    s.createTask(other.id, task({ status: 'todo', dueDate: '2020-01-01' }));
    const st = s.projectStats(p.id);
    assert.equal(st.total, 6);
    assert.deepEqual(st.byStatus, { todo: 2, in_progress: 1, review: 1, done: 2 });
    assert.deepEqual(st.byPriority, { low: 1, medium: 3, high: 1, urgent: 1 });
    assert.equal(st.overdue, 2);
    assert.equal(st.completionRate, 33); // round(2/6*100)
  });
  test('completionRate rounds (2/3 -> 67) and 100 when all done', () => {
    const s = createStore();
    const p = s.createProject({ name: 'A', description: '' });
    s.createTask(p.id, task({ status: 'done' }));
    s.createTask(p.id, task({ status: 'done' }));
    const t = s.createTask(p.id, task());
    assert.equal(s.projectStats(p.id).completionRate, 67);
    s.updateTask(t.id, { status: 'done' });
    assert.equal(s.projectStats(p.id).completionRate, 100);
  });
});

describe('persistence', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-store-test-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('round-trip through JSON file', () => {
    const file = path.join(dir, 'data.json');
    const s1 = createStore({ file });
    const p = s1.createProject({ name: 'Persisted', description: 'x' });
    const t = s1.createTask(p.id, task({ title: 'Saved', status: 'review' }));
    s1.createComment(t.id, { author: 'a', body: 'kept' });
    assert.ok(fs.existsSync(file));
    JSON.parse(fs.readFileSync(file, 'utf8')); // valid JSON

    const s2 = createStore({ file });
    assert.equal(s2.getProject(p.id).name, 'Persisted');
    assert.equal(s2.getTask(t.id).title, 'Saved');
    assert.equal(s2.getTask(t.id).status, 'review');
    assert.equal(s2.listComments(t.id)[0].body, 'kept');
  });
  test('updates and deletes are persisted', () => {
    const file = path.join(dir, 'data2.json');
    const s1 = createStore({ file });
    const p = s1.createProject({ name: 'A', description: '' });
    const keep = s1.createProject({ name: 'Keep', description: '' });
    const t = s1.createTask(keep.id, task());
    s1.updateProject(keep.id, { name: 'Kept' });
    s1.updateTask(t.id, { status: 'done' });
    s1.deleteProject(p.id);
    const s2 = createStore({ file });
    assert.equal(s2.getProject(p.id), null);
    assert.equal(s2.getProject(keep.id).name, 'Kept');
    assert.equal(s2.getTask(t.id).status, 'done');
    assert.equal(s2.listProjects().length, 1);
  });
  test('missing file starts empty', () => {
    const s = createStore({ file: path.join(dir, 'does-not-exist.json') });
    assert.deepEqual(s.listProjects(), []);
  });
  test('in-memory stores are independent', () => {
    const a = createStore();
    const b = createStore();
    a.createProject({ name: 'A', description: '' });
    assert.equal(b.listProjects().length, 0);
  });
});
