import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');
let tempDir;
let db;

before(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'taskboard-deliverables-'));
  db = new Database(path.join(tempDir, 'schema-seed.db'));
  db.exec(fs.readFileSync(path.join(root, 'schema.sql'), 'utf8'));
  db.exec(fs.readFileSync(path.join(root, 'seed.sql'), 'utf8'));
});

after(() => {
  if (db) db.close();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

test('schema.sql and seed.sql create the required sample data', async (t) => {
  await t.test('schema enables foreign keys and expected tables', () => {
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row.name)
      .filter((name) => !name.startsWith('sqlite_'));
    for (const table of [
      'users',
      'boards',
      'board_members',
      'columns',
      'tasks',
      'tags',
      'task_tags',
      'comments',
    ]) {
      assert.ok(tables.includes(table), `missing table ${table}`);
    }
  });

  await t.test('seed provides two users, one board, three columns and 8+ tasks', () => {
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM boards').get().c, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM board_members').get().c, 2);

    const columns = db
      .prepare('SELECT title FROM columns ORDER BY position')
      .all()
      .map((column) => column.title);
    assert.deepEqual(columns, ['To Do', 'In Progress', 'Done']);

    const taskCount = db.prepare('SELECT COUNT(*) AS c FROM tasks').get().c;
    assert.ok(taskCount >= 8, `expected at least 8 tasks, got ${taskCount}`);

    const owner = db
      .prepare(
        `SELECT u.email FROM board_members bm
         JOIN users u ON u.id = bm.user_id
         WHERE bm.role = 'owner'`
      )
      .get();
    assert.equal(owner.email, 'ada@taskboard.local');
  });

  await t.test('re-applying seed does not duplicate demo data', () => {
    db.exec(fs.readFileSync(path.join(root, 'seed.sql'), 'utf8'));
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM boards').get().c, 1);
    assert.ok(db.prepare('SELECT COUNT(*) AS c FROM tasks').get().c >= 8);
  });
});

test('required documentation and API artifacts are present', () => {
  const required = [
    'README.md',
    'schema.sql',
    'seed.sql',
    'docs/ER-diagram.md',
    'docs/API.md',
    'docs/task-ordering.md',
    'docs/TaskBoard.postman_collection.json',
    'docs/screenshots/login.png',
    'docs/screenshots/dashboard.png',
    'docs/screenshots/board.png',
    'docs/screenshots/task-modal.png',
  ];
  for (const relative of required) {
    const file = path.join(root, relative);
    assert.ok(fs.existsSync(file), `missing deliverable ${relative}`);
    assert.ok(fs.statSync(file).size > 0, `empty deliverable ${relative}`);
  }

  const collection = JSON.parse(
    fs.readFileSync(path.join(root, 'docs/TaskBoard.postman_collection.json'), 'utf8')
  );
  assert.equal(collection.info.schema.includes('v2.1.0'), true);
  assert.ok(collection.item.length >= 5);
});
