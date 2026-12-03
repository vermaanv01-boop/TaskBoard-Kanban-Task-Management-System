import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let owner;
let member;
let outsider;
let boardId;
let columnId;
let taskId;
let ownerId;
let memberId;
let outsiderId;
let ownerToken;
let memberToken;
let outsiderToken;
let ownerCommentId;
let memberCommentId;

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

  const created = await owner.call('POST', '/api/boards', { title: 'Comments Board' });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  boardId = created.data.board.id;

  const added = await owner.call('POST', `/api/boards/${boardId}/members`, {
    email: memberEmail,
  });
  assert.equal(added.status, 201, JSON.stringify(added.data));

  const detail = await owner.call('GET', `/api/boards/${boardId}`);
  assert.equal(detail.status, 200);
  columnId = detail.data.columns[0].id;

  const task = await owner.call('POST', '/api/tasks', {
    columnId,
    title: 'Commented task',
  });
  assert.equal(task.status, 201, JSON.stringify(task.data));
  taskId = task.data.task.id;
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

test('task comments system', async (t) => {
  await t.test('task detail requires board membership and starts with no comments', async () => {
    const ownerView = await owner.call('GET', `/api/tasks/${taskId}`);
    assert.equal(ownerView.status, 200, JSON.stringify(ownerView.data));
    assert.deepEqual(ownerView.data.task.comments, []);

    const memberView = await member.call('GET', `/api/tasks/${taskId}`);
    assert.equal(memberView.status, 200, JSON.stringify(memberView.data));

    const outsiderView = await outsider.call('GET', `/api/tasks/${taskId}`);
    assert.equal(outsiderView.status, 404, JSON.stringify(outsiderView.data));

    const anonymous = await server.request('GET', `/api/tasks/${taskId}`);
    assert.equal(anonymous.status, 401, JSON.stringify(anonymous.data));
  });

  await t.test('members can add comments and retrieve them chronologically', async () => {
    const first = await owner.call('POST', `/api/tasks/${taskId}/comments`, {
      content: '   First comment   ',
    });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    assert.equal(first.data.comment.content, 'First comment');
    assert.equal(first.data.comment.task_id, taskId);
    assert.equal(first.data.comment.user_id, ownerId);
    assert.equal(first.data.comment.author_name, 'Owner One');
    assert.equal(first.data.comment.author.id, ownerId);
    assert.ok(first.data.comment.created_at);
    ownerCommentId = first.data.comment.id;

    const second = await member.call('POST', `/api/tasks/${taskId}/comments`, {
      content: 'Second comment',
    });
    assert.equal(second.status, 201, JSON.stringify(second.data));
    assert.equal(second.data.comment.author_name, 'Member Two');
    assert.equal(second.data.comment.user_id, memberId);
    memberCommentId = second.data.comment.id;

    const outsiderComment = await outsider.call('POST', `/api/tasks/${taskId}/comments`, {
      content: 'Intruder comment',
    });
    assert.equal(outsiderComment.status, 404, JSON.stringify(outsiderComment.data));

    const detail = await member.call('GET', `/api/tasks/${taskId}`);
    assert.equal(detail.status, 200, JSON.stringify(detail.data));
    assert.equal(detail.data.task.comments.length, 2);
    assert.deepEqual(
      detail.data.task.comments.map((comment) => comment.content),
      ['First comment', 'Second comment']
    );
    assert.deepEqual(
      detail.data.task.comments.map((comment) => comment.author_name),
      ['Owner One', 'Member Two']
    );
  });

  await t.test('empty comment content is rejected', async () => {
    const blank = await owner.call('POST', `/api/tasks/${taskId}/comments`, {
      content: '   ',
    });
    assert.equal(blank.status, 400, JSON.stringify(blank.data));

    const empty = await owner.call('POST', `/api/tasks/${taskId}/comments`, {
      content: '',
    });
    assert.equal(empty.status, 400, JSON.stringify(empty.data));

    const missing = await owner.call('POST', `/api/tasks/${taskId}/comments`, {});
    assert.equal(missing.status, 400, JSON.stringify(missing.data));

    const nonString = await owner.call('POST', `/api/tasks/${taskId}/comments`, {
      content: 42,
    });
    assert.equal(nonString.status, 400, JSON.stringify(nonString.data));

    const detail = await owner.call('GET', `/api/tasks/${taskId}`);
    assert.equal(detail.data.task.comments.length, 2);
  });

  await t.test('only the comment author can delete it', async () => {
    const memberDelete = await member.call('DELETE', `/api/comments/${ownerCommentId}`);
    assert.equal(memberDelete.status, 403, JSON.stringify(memberDelete.data));

    const outsiderDelete = await outsider.call('DELETE', `/api/comments/${memberCommentId}`);
    assert.equal(outsiderDelete.status, 404, JSON.stringify(outsiderDelete.data));

    const ownerDelete = await owner.call('DELETE', `/api/comments/${ownerCommentId}`);
    assert.equal(ownerDelete.status, 204, JSON.stringify(ownerDelete.data));

    const repeatDelete = await owner.call('DELETE', `/api/comments/${ownerCommentId}`);
    assert.equal(repeatDelete.status, 404, JSON.stringify(repeatDelete.data));

    const third = await member.call('POST', `/api/tasks/${taskId}/comments`, {
      content: 'Third comment',
    });
    assert.equal(third.status, 201, JSON.stringify(third.data));
    const ownDelete = await member.call('DELETE', `/api/comments/${third.data.comment.id}`);
    assert.equal(ownDelete.status, 204);

    const detail = await owner.call('GET', `/api/tasks/${taskId}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(
      detail.data.task.comments.map((comment) => comment.content),
      ['Second comment']
    );
  });

  await t.test('comments are deleted when their task is deleted', async () => {
    const task = await owner.call('POST', '/api/tasks', {
      columnId,
      title: 'Temporary commented task',
    });
    assert.equal(task.status, 201, JSON.stringify(task.data));
    const tempTaskId = task.data.task.id;

    const comment = await owner.call('POST', `/api/tasks/${tempTaskId}/comments`, {
      content: 'Will be cascaded',
    });
    assert.equal(comment.status, 201, JSON.stringify(comment.data));
    const tempCommentId = comment.data.comment.id;

    const removed = await owner.call('DELETE', `/api/tasks/${tempTaskId}`);
    assert.equal(removed.status, 204);

    const check = new Database(temp.dbPath, { readonly: true });
    try {
      const row = check
        .prepare('SELECT COUNT(*) AS count FROM comments WHERE id = ?')
        .get(tempCommentId);
      assert.equal(row.count, 0);
    } finally {
      check.close();
    }

    assert.equal((await owner.call('GET', `/api/tasks/${tempTaskId}`)).status, 404);
    assert.equal((await owner.call('DELETE', `/api/comments/${tempCommentId}`)).status, 404);
  });

  await t.test('comments persist across a server restart', async () => {
    const persistent = await owner.call('POST', `/api/tasks/${taskId}/comments`, {
      content: 'Persistent comment',
    });
    assert.equal(persistent.status, 201, JSON.stringify(persistent.data));

    const check = new Database(temp.dbPath, { readonly: true });
    try {
      const row = check
        .prepare('SELECT content FROM comments WHERE id = ?')
        .get(persistent.data.comment.id);
      assert.equal(row.content, 'Persistent comment');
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

    const detail = await member.call('GET', `/api/tasks/${taskId}`);
    assert.equal(detail.status, 200, JSON.stringify(detail.data));
    assert.deepEqual(
      detail.data.task.comments.map((comment) => comment.content),
      ['Second comment', 'Persistent comment']
    );
    assert.deepEqual(
      detail.data.task.comments.map((comment) => comment.author_name),
      ['Member Two', 'Owner One']
    );
  });
});

test('comments schema initializes safely on databases without a comments table', async () => {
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
      .run('Legacy User', 'legacy-comment@test.com', 'hash');
    const board = db
      .prepare('INSERT INTO boards (user_id, title) VALUES (?, ?)')
      .run(user.lastInsertRowid, 'Legacy Comments Board');
    const column = db
      .prepare('INSERT INTO columns (board_id, title) VALUES (?, ?)')
      .run(board.lastInsertRowid, 'Backlog');
    db.prepare('INSERT INTO tasks (column_id, title) VALUES (?, ?)').run(
      column.lastInsertRowid,
      'Legacy task'
    );
    db.close();

    legacyServer = await startServer({ dbPath: legacyTemp.dbPath });
    assert.ok(legacyServer.base);

    const check = new Database(legacyTemp.dbPath, { readonly: true });
    try {
      const table = check
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'comments'")
        .get();
      assert.ok(table, 'comments table should be created on startup');

      const indexes = check
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'comments'"
        )
        .all()
        .map((index) => index.name);
      assert.ok(indexes.includes('idx_comments_task'));
      assert.ok(indexes.includes('idx_comments_user'));

      const tasks = check.prepare('SELECT title FROM tasks').all();
      assert.deepEqual(tasks, [{ title: 'Legacy task' }]);
    } finally {
      check.close();
    }
  } finally {
    if (legacyServer) await legacyServer.close();
    cleanupTemp(legacyTemp);
  }
});
