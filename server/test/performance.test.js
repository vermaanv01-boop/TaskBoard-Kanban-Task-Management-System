import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let owner;
let board;
let columns;

before(async () => {
  temp = makeTempDb();
  server = await startServer({ dbPath: temp.dbPath });
  owner = createClient(server.request);

  const stamp = Date.now();
  const account = await server.request('POST', '/api/auth/register', {
    body: {
      name: 'Performance Audit',
      email: `performance_audit_${stamp}@test.com`,
      password: 'secret123',
    },
  });
  assert.equal(account.status, 201, JSON.stringify(account.data));
  owner.token = account.data.token;

  const created = await owner.call('POST', '/api/boards', { title: '100 Task Board' });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  board = created.data.board;

  const detail = await owner.call('GET', `/api/boards/${board.id}`);
  assert.equal(detail.status, 200, JSON.stringify(detail.data));
  columns = detail.data.columns;

  for (let index = 0; index < 100; index += 1) {
    const task = await owner.call('POST', '/api/tasks', {
      columnId: columns[index % columns.length].id,
      title: `Performance task ${index + 1}`,
      description: 'Seeded for the board load benchmark.',
      priority: ['low', 'medium', 'high'][index % 3],
      due_date: '2026-12-31',
    });
    assert.equal(task.status, 201, JSON.stringify(task.data));
  }
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

test('a board with 100 tasks loads locally within two seconds', async () => {
  const started = performance.now();
  const res = await owner.call('GET', `/api/boards/${board.id}`);
  const elapsed = performance.now() - started;

  assert.equal(res.status, 200, JSON.stringify(res.data));
  const taskCount = res.data.columns.reduce((total, column) => total + column.tasks.length, 0);
  assert.equal(taskCount, 100);
  assert.ok(elapsed < 2000, `board load took ${elapsed.toFixed(1)}ms`);
});
