import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let owner;

before(async () => {
  temp = makeTempDb();
  server = await startServer({ dbPath: temp.dbPath });
  owner = createClient(server.request);

  const stamp = Date.now();
  const account = await server.request('POST', '/api/auth/register', {
    body: { name: 'API Audit', email: `api_audit_${stamp}@test.com`, password: 'secret123' },
  });
  assert.equal(account.status, 201, JSON.stringify(account.data));
  owner.token = account.data.token;
  owner.userId = account.data.user.id;
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

const setupBoard = async (title = 'API Board') => {
  const created = await owner.call('POST', '/api/boards', { title });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const detail = await owner.call('GET', `/api/boards/${created.data.board.id}`);
  assert.equal(detail.status, 200);
  return { board: created.data.board, columns: detail.data.columns };
};

test('specification REST API compatibility', async (t) => {
  await t.test('PUT /api/boards/:id updates a board', async () => {
    const { board } = await setupBoard('Old name');
    const res = await owner.call('PUT', `/api/boards/${board.id}`, {
      title: 'New name',
      description: 'Updated',
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.board.title, 'New name');
    assert.equal(res.data.board.description, 'Updated');
  });

  await t.test('standalone column PUT/POST/DELETE endpoints work', async () => {
    const { board, columns } = await setupBoard('Column API');
    const [todo, inProgress] = columns;

    const renamed = await owner.call('PUT', `/api/columns/${todo.id}`, {
      title: 'Backlog',
    });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
    assert.equal(renamed.data.column.title, 'Backlog');

    const moved = await owner.call('PUT', `/api/columns/${inProgress.id}`, {
      position: 0,
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.data));
    assert.equal(moved.data.column.position, 0);

    const detail = await owner.call('GET', `/api/boards/${board.id}`);
    assert.deepEqual(
      detail.data.columns.map((column) => column.title),
      ['In Progress', 'Backlog', 'Done']
    );

    const createdTask = await owner.call('POST', `/api/columns/${todo.id}/tasks`, {
      title: 'Created through the spec URL',
    });
    assert.equal(createdTask.status, 201, JSON.stringify(createdTask.data));
    assert.equal(createdTask.data.task.column_id, todo.id);

    const deleted = await owner.call('DELETE', `/api/columns/${todo.id}`);
    assert.equal(deleted.status, 204);
    const afterDelete = await owner.call('GET', `/api/boards/${board.id}`);
    assert.ok(!afterDelete.data.columns.some((column) => column.id === todo.id));
  });

  await t.test('PUT /api/tasks/:id updates task fields', async () => {
    const { board, columns } = await setupBoard('Task API');
    const created = await owner.call('POST', '/api/tasks', {
      columnId: columns[0].id,
      title: 'Before',
    });
    assert.equal(created.status, 201);

    const updated = await owner.call('PUT', `/api/tasks/${created.data.task.id}`, {
      title: 'After',
      description: 'Changed',
      priority: 'high',
      due_date: '2026-12-31',
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.data));
    assert.equal(updated.data.task.title, 'After');
    assert.equal(updated.data.task.description, 'Changed');
    assert.equal(updated.data.task.priority, 'high');
    assert.equal(updated.data.task.due_date, '2026-12-31');

    const detail = await owner.call('GET', `/api/boards/${board.id}`);
    assert.equal(detail.data.tasks[0].title, 'After');
  });

  await t.test('GET /api/boards/:id/tasks searches and filters', async () => {
    const { board, columns } = await setupBoard('Search API');
    const [todo, , done] = columns;

    const first = await owner.call('POST', '/api/tasks', {
      columnId: todo.id,
      title: 'Fix login bug',
      description: 'Authentication redirect is broken',
      priority: 'high',
      assigneeId: owner.userId,
    });
    const second = await owner.call('POST', '/api/tasks', {
      columnId: todo.id,
      title: 'Design empty state',
      description: 'No boards yet',
      priority: 'low',
    });
    const third = await owner.call('POST', '/api/tasks', {
      columnId: done.id,
      title: 'Ship release',
      priority: 'high',
      assigneeId: owner.userId,
    });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(third.status, 201);

    const byKeyword = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?q=login`
    );
    assert.equal(byKeyword.status, 200);
    assert.deepEqual(
      byKeyword.data.tasks.map((task) => task.title),
      ['Fix login bug']
    );

    const byDescription = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?q=boards%20yet`
    );
    assert.deepEqual(
      byDescription.data.tasks.map((task) => task.title),
      ['Design empty state']
    );

    const byPriority = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?priority=high`
    );
    assert.deepEqual(
      byPriority.data.tasks.map((task) => task.title).sort(),
      ['Fix login bug', 'Ship release']
    );

    const byAssignee = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?assignee=me`
    );
    assert.deepEqual(
      byAssignee.data.tasks.map((task) => task.title).sort(),
      ['Fix login bug', 'Ship release']
    );

    const unassigned = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?assignee=unassigned`
    );
    assert.deepEqual(
      unassigned.data.tasks.map((task) => task.title),
      ['Design empty state']
    );

    const combined = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?q=release&priority=high&assignee=me`
    );
    assert.deepEqual(
      combined.data.tasks.map((task) => task.title),
      ['Ship release']
    );

    const badPriority = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?priority=critical`
    );
    assert.equal(badPriority.status, 400);

    const badAssignee = await owner.call(
      'GET',
      `/api/boards/${board.id}/tasks?assignee=abc`
    );
    assert.equal(badAssignee.status, 400);
  });

  await t.test('column reorder rejects invalid positions', async () => {
    const { board, columns } = await setupBoard('Reorder validation');
    const res = await owner.call(
      'PUT',
      `/api/columns/${columns[0].id}`,
      { position: -1 }
    );
    assert.equal(res.status, 400);

    const detail = await owner.call('GET', `/api/boards/${board.id}`);
    assert.deepEqual(
      detail.data.columns.map((column) => column.title),
      ['To Do', 'In Progress', 'Done']
    );
  });
});
