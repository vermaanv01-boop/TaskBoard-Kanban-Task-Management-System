import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let owner;
let member;
let outsider;
let boardId;
let columnId;
let ownerId;
let memberId;
let outsiderId;
let memberTaskId;
let ownerTaskId;
let unassignedTaskId;
let ownerToken;
let memberToken;
let outsiderToken;

const findTask = (data, id) => data.tasks.find((task) => task.id === id);

before(async () => {
  temp = makeTempDb();
  server = await startServer({ dbPath: temp.dbPath });

  owner = createClient(server.request);
  member = createClient(server.request);
  outsider = createClient(server.request);

  const stamp = Date.now();
  const register = async (name, email) => {
    const res = await server.request('POST', '/api/auth/register', {
      body: { name, email, password: 'secret123' },
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    return res.data;
  };

  const ownerAccount = await register('Owner One', `owner_${stamp}@test.com`);
  owner.token = ownerAccount.token;
  ownerToken = ownerAccount.token;
  ownerId = ownerAccount.user.id;

  const memberEmail = `member_${stamp}@test.com`;
  const memberAccount = await register('Member Two', memberEmail);
  member.token = memberAccount.token;
  memberToken = memberAccount.token;
  memberId = memberAccount.user.id;

  const outsiderAccount = await register('Outsider Three', `outsider_${stamp}@test.com`);
  outsider.token = outsiderAccount.token;
  outsiderToken = outsiderAccount.token;
  outsiderId = outsiderAccount.user.id;

  const created = await owner.call('POST', '/api/boards', { title: 'Assignment Board' });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  boardId = created.data.board.id;

  const added = await owner.call('POST', `/api/boards/${boardId}/members`, {
    email: memberEmail,
  });
  assert.equal(added.status, 201, JSON.stringify(added.data));

  const detail = await owner.call('GET', `/api/boards/${boardId}`);
  assert.equal(detail.status, 200);
  columnId = detail.data.columns[0].id;
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

test('task assignment system', async (t) => {
  await t.test('new tasks are unassigned by default', async () => {
    const res = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Unassigned task',
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.task.assignee_id, null);
    assert.equal(res.data.task.assignee, null);
    unassignedTaskId = res.data.task.id;
  });

  await t.test('tasks can be assigned to a board member on creation', async () => {
    const res = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Member task',
      assigneeId: memberId,
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.task.assignee_id, memberId);
    assert.equal(res.data.task.assignee.id, memberId);
    assert.equal(res.data.task.assignee.name, 'Member Two');
    assert.ok(res.data.task.assignee.email);
    memberTaskId = res.data.task.id;

    const ownerTask = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Owner task',
      assigneeId: ownerId,
    });
    assert.equal(ownerTask.status, 201, JSON.stringify(ownerTask.data));
    assert.equal(ownerTask.data.task.assignee.id, ownerId);
    ownerTaskId = ownerTask.data.task.id;
  });

  await t.test('assignment can be changed and removed through task update', async () => {
    const changed = await owner.call('PATCH', `/api/tasks/${memberTaskId}`, {
      assigneeId: ownerId,
    });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    assert.equal(changed.data.task.assignee.id, ownerId);

    const removed = await owner.call('PATCH', `/api/tasks/${memberTaskId}`, {
      assigneeId: null,
    });
    assert.equal(removed.status, 200, JSON.stringify(removed.data));
    assert.equal(removed.data.task.assignee_id, null);
    assert.equal(removed.data.task.assignee, null);

    const check = new Database(temp.dbPath, { readonly: true });
    try {
      const row = check.prepare('SELECT assignee_id FROM tasks WHERE id = ?').get(memberTaskId);
      assert.equal(row.assignee_id, null);
    } finally {
      check.close();
    }

    const restored = await owner.call('PATCH', `/api/tasks/${memberTaskId}`, {
      assigneeId: memberId,
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.task.assignee.id, memberId);
  });

  await t.test('dedicated assignee endpoints assign and unassign', async () => {
    const assigned = await owner.call('PATCH', `/api/tasks/${memberTaskId}/assignee`, {
      assigneeId: ownerId,
    });
    assert.equal(assigned.status, 200, JSON.stringify(assigned.data));
    assert.equal(assigned.data.task.assignee.id, ownerId);

    const cleared = await owner.call('DELETE', `/api/tasks/${memberTaskId}/assignee`);
    assert.equal(cleared.status, 200, JSON.stringify(cleared.data));
    assert.equal(cleared.data.task.assignee, null);

    const restored = await owner.call('PATCH', `/api/tasks/${memberTaskId}/assignee`, {
      assigneeId: memberId,
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.task.assignee.id, memberId);
  });

  await t.test('non-member and unknown assignees are rejected', async () => {
    const nonMember = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Invalid non-member task',
      assigneeId: outsiderId,
    });
    assert.equal(nonMember.status, 403, JSON.stringify(nonMember.data));

    const unknown = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Invalid unknown assignee task',
      assigneeId: 999999,
    });
    assert.equal(unknown.status, 404, JSON.stringify(unknown.data));

    const invalid = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Invalid assignee id',
      assigneeId: 'not-a-number',
    });
    assert.equal(invalid.status, 400, JSON.stringify(invalid.data));

    const patchNonMember = await owner.call('PATCH', `/api/tasks/${memberTaskId}`, {
      assigneeId: outsiderId,
    });
    assert.equal(patchNonMember.status, 403, JSON.stringify(patchNonMember.data));

    const unchanged = await owner.call('GET', `/api/boards/${boardId}`);
    assert.equal(findTask(unchanged.data, memberTaskId).assignee.id, memberId);

    const outsiderAssign = await outsider.call('PATCH', `/api/tasks/${memberTaskId}/assignee`, {
      assigneeId: outsiderId,
    });
    assert.equal(outsiderAssign.status, 404, JSON.stringify(outsiderAssign.data));
  });

  await t.test('board tasks filter by assignee, unassigned and My Tasks', async () => {
    const byMember = await owner.call('GET', `/api/boards/${boardId}?assignee=${memberId}`);
    assert.equal(byMember.status, 200, JSON.stringify(byMember.data));
    assert.ok(findTask(byMember.data, memberTaskId));
    assert.ok(!findTask(byMember.data, ownerTaskId));
    assert.ok(!findTask(byMember.data, unassignedTaskId));
    assert.ok(byMember.data.tasks.every((task) => task.assignee_id === memberId));

    const byMe = await member.call('GET', `/api/boards/${boardId}?assignee=me`);
    assert.equal(byMe.status, 200, JSON.stringify(byMe.data));
    assert.ok(findTask(byMe.data, memberTaskId));
    assert.ok(!findTask(byMe.data, ownerTaskId));

    const mine = await owner.call('GET', `/api/boards/${boardId}?mine=true`);
    assert.equal(mine.status, 200, JSON.stringify(mine.data));
    assert.ok(findTask(mine.data, ownerTaskId));
    assert.ok(!findTask(mine.data, memberTaskId));

    const unassigned = await owner.call(
      'GET',
      `/api/boards/${boardId}?assignee=unassigned`
    );
    assert.equal(unassigned.status, 200, JSON.stringify(unassigned.data));
    assert.ok(findTask(unassigned.data, unassignedTaskId));
    assert.ok(!findTask(unassigned.data, memberTaskId));
    assert.ok(unassigned.data.tasks.every((task) => task.assignee_id === null));

    const invalid = await owner.call('GET', `/api/boards/${boardId}?assignee=abc`);
    assert.equal(invalid.status, 400, JSON.stringify(invalid.data));
  });

  await t.test('removing a member clears their assignments on the board', async () => {
    const stamp = Date.now();
    const extra = await server.request('POST', '/api/auth/register', {
      body: {
        name: 'Temporary Member',
        email: `temp_${stamp}@test.com`,
        password: 'secret123',
      },
    });
    assert.equal(extra.status, 201, JSON.stringify(extra.data));

    const added = await owner.call('POST', `/api/boards/${boardId}/members`, {
      email: extra.data.user.email,
    });
    assert.equal(added.status, 201, JSON.stringify(added.data));

    const task = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Temporary assignee task',
      assigneeId: extra.data.user.id,
    });
    assert.equal(task.status, 201, JSON.stringify(task.data));

    const removed = await owner.call(
      'DELETE',
      `/api/boards/${boardId}/members/${extra.data.user.id}`
    );
    assert.equal(removed.status, 204);

    const detail = await owner.call('GET', `/api/boards/${boardId}`);
    assert.equal(detail.status, 200);
    assert.equal(findTask(detail.data, task.data.task.id).assignee, null);
  });

  await t.test('assignments persist in the database and survive a restart', async () => {
    const check = new Database(temp.dbPath, { readonly: true });
    try {
      const row = check.prepare('SELECT assignee_id FROM tasks WHERE id = ?').get(memberTaskId);
      assert.equal(row.assignee_id, memberId);
    } finally {
      check.close();
    }

    await server.close();
    server = await startServer({ dbPath: temp.dbPath });

    owner = createClient(server.request);
    owner.token = ownerToken;
    member = createClient(server.request);
    member.token = memberToken;
    outsider = createClient(server.request);
    outsider.token = outsiderToken;

    const detail = await owner.call('GET', `/api/boards/${boardId}`);
    assert.equal(detail.status, 200, JSON.stringify(detail.data));
    const task = findTask(detail.data, memberTaskId);
    assert.equal(task.assignee_id, memberId);
    assert.equal(task.assignee.id, memberId);
    assert.equal(task.assignee.name, 'Member Two');
  });
});

test('legacy databases gain a nullable assignee column without losing tasks', async () => {
  const legacyTemp = makeTempDb();
  let legacyServer;

  try {
    const db = new Database(legacyTemp.dbPath);
    db.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE boards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE columns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        board_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        column_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        due_date TEXT,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const user = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run('Legacy User', 'legacy-assignment@test.com', bcrypt.hashSync('secret123', 8));
    const userId = Number(user.lastInsertRowid);

    const board = db
      .prepare('INSERT INTO boards (user_id, title) VALUES (?, ?)')
      .run(userId, 'Legacy Assignment Board');
    const boardId = Number(board.lastInsertRowid);

    const column = db
      .prepare('INSERT INTO columns (board_id, title) VALUES (?, ?)')
      .run(boardId, 'Backlog');
    const columnId = Number(column.lastInsertRowid);

    db.prepare('INSERT INTO tasks (column_id, title) VALUES (?, ?)').run(
      columnId,
      'Legacy task'
    );
    db.close();

    legacyServer = await startServer({ dbPath: legacyTemp.dbPath });
    assert.ok(legacyServer.base);

    const check = new Database(legacyTemp.dbPath, { readonly: true });
    try {
      const columnsInfo = check.prepare('PRAGMA table_info(tasks)').all();
      const assigneeColumn = columnsInfo.find((columnInfo) => columnInfo.name === 'assignee_id');
      assert.ok(assigneeColumn, 'assignee_id column should exist after migration');
      assert.equal(assigneeColumn.notnull, 0);

      const tasks = check.prepare('SELECT title, assignee_id FROM tasks').all();
      assert.deepEqual(tasks, [{ title: 'Legacy task', assignee_id: null }]);
    } finally {
      check.close();
    }
  } finally {
    if (legacyServer) await legacyServer.close();
    cleanupTemp(legacyTemp);
  }
});
