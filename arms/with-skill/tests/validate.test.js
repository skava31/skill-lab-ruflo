import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUSES, PRIORITIES, validateProject, validateTask, validateComment,
} from '../src/validate.js';

function ok(r) { assert.equal(r.ok, true, `expected ok, got error: ${r.error}`); return r.value; }
function bad(r) {
  assert.equal(r.ok, false, 'expected validation failure');
  assert.equal(typeof r.error, 'string');
  assert.ok(r.error.length > 0);
}

describe('constants', () => {
  test('STATUSES and PRIORITIES', () => {
    assert.deepEqual(STATUSES, ['todo', 'in_progress', 'review', 'done']);
    assert.deepEqual(PRIORITIES, ['low', 'medium', 'high', 'urgent']);
  });
});

describe('validateProject', () => {
  test('valid project trims and defaults description', () => {
    const v = ok(validateProject({ name: '  Alpha  ' }));
    assert.equal(v.name, 'Alpha');
    assert.equal(v.description, '');
  });
  test('drops unknown fields', () => {
    const v = ok(validateProject({ name: 'A', description: 'd', id: 'x', evil: 1 }));
    assert.deepEqual(Object.keys(v).sort(), ['description', 'name']);
  });
  test('non-object bodies rejected', () => {
    for (const b of [null, undefined, 'str', 42, [], true]) bad(validateProject(b));
  });
  test('name required, non-empty after trim, <=100', () => {
    bad(validateProject({}));
    bad(validateProject({ name: '   ' }));
    bad(validateProject({ name: 123 }));
    bad(validateProject({ name: 'x'.repeat(101) }));
    ok(validateProject({ name: 'x'.repeat(100) }));
  });
  test('description <=5000 and must be string', () => {
    ok(validateProject({ name: 'a', description: 'x'.repeat(5000) }));
    bad(validateProject({ name: 'a', description: 'x'.repeat(5001) }));
    bad(validateProject({ name: 'a', description: 5 }));
  });
  test('partial: only present fields, no defaults', () => {
    const v = ok(validateProject({ description: 'new' }, { partial: true }));
    assert.deepEqual(v, { description: 'new' });
    bad(validateProject({ name: '' }, { partial: true }));
  });
  test('partial: no valid fields -> error', () => {
    bad(validateProject({}, { partial: true }));
    bad(validateProject({ junk: 1 }, { partial: true }));
  });
});

describe('validateTask', () => {
  test('defaults applied', () => {
    const v = ok(validateTask({ title: ' Do it ' }));
    assert.equal(v.title, 'Do it');
    assert.equal(v.description, '');
    assert.equal(v.status, 'todo');
    assert.equal(v.priority, 'medium');
    assert.equal(v.assignee, null);
    assert.equal(v.dueDate, null);
  });
  test('full valid task', () => {
    const v = ok(validateTask({
      title: 'T', description: 'D', status: 'review', priority: 'urgent',
      assignee: ' bob ', dueDate: '2024-02-29',
    }));
    assert.equal(v.status, 'review');
    assert.equal(v.priority, 'urgent');
    assert.equal(v.assignee, 'bob');
    assert.equal(v.dueDate, '2024-02-29');
  });
  test('drops projectId and unknown fields', () => {
    const v = ok(validateTask({ title: 'T', projectId: 'p1', id: 'z', foo: 'bar' }));
    assert.equal('projectId' in v, false);
    assert.equal('id' in v, false);
    assert.equal('foo' in v, false);
  });
  test('non-object bodies rejected', () => {
    for (const b of [null, 'x', 1, [], undefined]) bad(validateTask(b));
  });
  test('title rules', () => {
    bad(validateTask({}));
    bad(validateTask({ title: '' }));
    bad(validateTask({ title: '  ' }));
    bad(validateTask({ title: 7 }));
    bad(validateTask({ title: 'x'.repeat(201) }));
    ok(validateTask({ title: 'x'.repeat(200) }));
  });
  test('description length', () => {
    bad(validateTask({ title: 't', description: 'x'.repeat(5001) }));
    ok(validateTask({ title: 't', description: 'x'.repeat(5000) }));
  });
  test('status and priority enums', () => {
    for (const s of STATUSES) ok(validateTask({ title: 't', status: s }));
    for (const p of PRIORITIES) ok(validateTask({ title: 't', priority: p }));
    bad(validateTask({ title: 't', status: 'blocked' }));
    bad(validateTask({ title: 't', status: 'TODO' }));
    bad(validateTask({ title: 't', priority: 'critical' }));
    bad(validateTask({ title: 't', priority: 1 }));
  });
  test('assignee: empty -> null, null ok, too long / non-string rejected', () => {
    assert.equal(ok(validateTask({ title: 't', assignee: '' })).assignee, null);
    assert.equal(ok(validateTask({ title: 't', assignee: null })).assignee, null);
    ok(validateTask({ title: 't', assignee: 'x'.repeat(100) }));
    bad(validateTask({ title: 't', assignee: 'x'.repeat(101) }));
    bad(validateTask({ title: 't', assignee: 42 }));
  });
  test('dueDate format and real-date checks', () => {
    ok(validateTask({ title: 't', dueDate: null }));
    ok(validateTask({ title: 't', dueDate: '2025-12-31' }));
    for (const d of ['2025-02-30', '2025-13-01', '2025-00-10', '2023-02-29',
      '2025-1-01', '01/02/2025', 'tomorrow', '2025-01-01T00:00:00Z', 20250101]) {
      bad(validateTask({ title: 't', dueDate: d }));
    }
  });
  test('partial: only present fields, no defaults', () => {
    const v = ok(validateTask({ status: 'done' }, { partial: true }));
    assert.deepEqual(v, { status: 'done' });
  });
  test('partial: invalid present field rejected', () => {
    bad(validateTask({ status: 'nope' }, { partial: true }));
    bad(validateTask({ title: '' }, { partial: true }));
    bad(validateTask({ dueDate: '2025-02-30' }, { partial: true }));
  });
  test('partial: no valid fields -> error (projectId alone is not valid)', () => {
    bad(validateTask({}, { partial: true }));
    bad(validateTask({ projectId: 'p' }, { partial: true }));
  });
  test('partial: can clear assignee and dueDate', () => {
    const v = ok(validateTask({ assignee: '', dueDate: null }, { partial: true }));
    assert.deepEqual(v, { assignee: null, dueDate: null });
  });
});

describe('validateComment', () => {
  test('valid comment trimmed, unknown dropped', () => {
    const v = ok(validateComment({ author: ' ann ', body: ' hi ', taskId: 'x' }));
    assert.deepEqual(v, { author: 'ann', body: 'hi' });
  });
  test('non-object rejected', () => {
    for (const b of [null, 'x', [], 3]) bad(validateComment(b));
  });
  test('author and body required with limits', () => {
    bad(validateComment({ body: 'b' }));
    bad(validateComment({ author: 'a' }));
    bad(validateComment({ author: ' ', body: 'b' }));
    bad(validateComment({ author: 'a', body: '  ' }));
    bad(validateComment({ author: 'x'.repeat(101), body: 'b' }));
    bad(validateComment({ author: 'a', body: 'x'.repeat(2001) }));
    ok(validateComment({ author: 'x'.repeat(100), body: 'x'.repeat(2000) }));
  });
});
