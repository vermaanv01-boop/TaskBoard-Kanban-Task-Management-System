import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let dbPath;
let legacyBoardId;
let legacyUserId;
let owner;
const legacyEmail = 'legacy@test.com';

before(async () => {
  temp = makeTempDb();
  dbPath = temp.dbPath;

  const db = new Database(dbPath);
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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  const userInfo = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Legacy Owner', legacyEmail, bcrypt.hashSync('secret123', 8));
  legacyUserId = Number(userInfo.lastInsertRowid);

  const boardInfo = db
    .prepare('INSERT INTO boards (user_id, title, description) VALUES (?, ?, ?)')
    .run(legacyUserId, 'Legacy Board', 'Created before membership existed');
  legacyBoardId = Number(boardInfo.lastInsertRowid);

  db.close();

  server = await startServer({ dbPath });
  owner = createClient(server.request);
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

test('existing boards are backfilled with an owner membership on startup', async (t) => {
  await t.test('legacy owner can still log in and open their board', async () => {
    const login = await server.request('POST', '/api/auth/login', {
      body: { email: legacyEmail, password: 'secret123' },
    });
    assert.equal(login.status, 200, JSON.stringify(login.data));
    owner.token = login.data.token;
    assert.equal(login.data.user.id, legacyUserId);

    const boards = await owner.call('GET', '/api/boards');
    assert.equal(boards.status, 200);
    assert.ok(boards.data.boards.some((b) => b.id === legacyBoardId));

    const detail = await owner.call('GET', `/api/boards/${legacyBoardId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.board.title, 'Legacy Board');
    assert.equal(detail.data.board.members.length, 1);
    assert.equal(detail.data.board.members[0].id, legacyUserId);
    assert.equal(detail.data.board.members[0].role, 'owner');
  });

  await t.test('backfill writes exactly one owner membership row', async () => {
    const check = new Database(dbPath, { readonly: true });
    try {
      const rows = check
        .prepare('SELECT user_id, role FROM board_members WHERE board_id = ?')
        .all(legacyBoardId);
      assert.deepEqual(rows, [{ user_id: legacyUserId, role: 'owner' }]);
    } finally {
      check.close();
    }
  });

  await t.test('owner can rename the migrated board', async () => {
    const renamed = await owner.call('PATCH', `/api/boards/${legacyBoardId}`, {
      title: 'Legacy Board Renamed',
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.board.title, 'Legacy Board Renamed');
    assert.equal(renamed.data.board.members[0].role, 'owner');
  });

  await t.test('newly created boards record their owner membership', async () => {
    const created = await owner.call('POST', '/api/boards', { title: 'New Board' });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.board.members.length, 1);
    assert.equal(created.data.board.members[0].role, 'owner');

    const check = new Database(dbPath, { readonly: true });
    try {
      const row = check
        .prepare('SELECT role FROM board_members WHERE board_id = ? AND user_id = ?')
        .get(created.data.board.id, legacyUserId);
      assert.equal(row.role, 'owner');
    } finally {
      check.close();
    }
  });
});
