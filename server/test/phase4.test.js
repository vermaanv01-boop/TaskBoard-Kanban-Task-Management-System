import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';
import { isTaskOverdue } from '../../client/src/utils/task.js';

let server;
let temp;
let owner;
let ownerId;

before(async () => {
  temp = makeTempDb();
  server = await startServer({ dbPath: temp.dbPath });
  owner = createClient(server.request);

  const stamp = Date.now();
  const account = await server.request('POST', '/api/auth/register', {
    body: { name: 'Phase Four', email: `phase4_${stamp}@test.com`, password: 'secret123' },
  });
  assert.equal(account.status, 201, JSON.stringify(account.data));
  owner.token = account.data.token;
  ownerId = account.data.user.id;
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

const createBoard = async (title) => {
  const res = await owner.call('POST', '/api/boards', { title });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const detail = await owner.call('GET', `/api/boards/${res.data.board.id}`);
  assert.equal(detail.status, 200);
  return detail.data;
};

test('phase 4 board behaviour', async (t) => {
  await t.test('new boards start with exactly To Do, In Progress and Done', async () => {
    const data = await createBoard('Default Columns');
    assert.deepEqual(
      data.columns.map((column) => column.title),
      ['To Do', 'In Progress', 'Done']
    );
    assert.deepEqual(
      data.columns.map((column) => column.position),
      [0, 1, 2]
    );
    assert.equal(data.board.members.length, 1);
    assert.equal(data.board.members[0].id, ownerId);
    assert.equal(data.board.members[0].role, 'owner');
  });

  await t.test('quick-add creates a task in the chosen column and rejects blank titles', async () => {
    const data = await createBoard('Quick Add');
    const columnId = data.columns[0].id;

    const created = await owner.call('POST', '/api/tasks', {
      columnId,
      title: '  Inline task  ',
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.task.title, 'Inline task');
    assert.equal(created.data.task.column_id, columnId);

    const blank = await owner.call('POST', '/api/tasks', { columnId, title: '   ' });
    assert.equal(blank.status, 400);

    const detail = await owner.call('GET', `/api/boards/${data.board.id}`);
    assert.equal(detail.data.tasks.length, 1);
    assert.equal(detail.data.tasks[0].title, 'Inline task');
  });

  await t.test('column moves persist and renumber positions without losing tasks', async () => {
    const data = await createBoard('Column Order');
    const [todo, inProgress, done] = data.columns;

    const task = await owner.call('POST', '/api/tasks', {
      columnId: done.id,
      title: 'Keep me in Done',
    });
    assert.equal(task.status, 201);

    const reordered = [done, todo, inProgress];
    for (const [position, column] of reordered.entries()) {
      const res = await owner.call(
        'PATCH',
        `/api/boards/${data.board.id}/columns/${column.id}`,
        { position }
      );
      assert.equal(res.status, 200, JSON.stringify(res.data));
    }

    const afterMove = await owner.call('GET', `/api/boards/${data.board.id}`);
    assert.deepEqual(
      afterMove.data.columns.map((column) => column.title),
      ['Done', 'To Do', 'In Progress']
    );
    assert.deepEqual(
      afterMove.data.columns.map((column) => column.position),
      [0, 1, 2]
    );
    assert.equal(afterMove.data.tasks.length, 1);
    assert.equal(afterMove.data.tasks[0].title, 'Keep me in Done');
    assert.equal(afterMove.data.tasks[0].column_id, done.id);
  });

  await t.test('custom columns survive a restart and are not replaced by defaults', async () => {
    const data = await createBoard('Custom Columns');
    const extra = await owner.call('POST', `/api/boards/${data.board.id}/columns`, {
      title: 'Review',
    });
    assert.equal(extra.status, 201, JSON.stringify(extra.data));

    const token = owner.token;
    await server.close();
    server = await startServer({ dbPath: temp.dbPath });
    owner = createClient(server.request);
    owner.token = token;

    const detail = await owner.call('GET', `/api/boards/${data.board.id}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(
      detail.data.columns.map((column) => column.title),
      ['To Do', 'In Progress', 'Done', 'Review']
    );

    const fresh = await owner.call('POST', '/api/boards', { title: 'Fresh Board' });
    assert.equal(fresh.status, 201);
    const freshDetail = await owner.call('GET', `/api/boards/${fresh.data.board.id}`);
    assert.deepEqual(
      freshDetail.data.columns.map((column) => column.title),
      ['To Do', 'In Progress', 'Done']
    );
  });
});

test('overdue highlighting excludes the Done column', () => {
  const now = new Date(2026, 0, 15, 12, 0, 0);

  assert.equal(isTaskOverdue('2026-01-14', { now }), true);
  assert.equal(isTaskOverdue('2026-01-14', { isDone: true, now }), false);
  assert.equal(isTaskOverdue('2026-01-15', { now }), false);
  assert.equal(isTaskOverdue('2026-01-16', { now }), false);
  assert.equal(isTaskOverdue(null, { now }), false);
  assert.equal(isTaskOverdue('not-a-date', { now }), false);
});
