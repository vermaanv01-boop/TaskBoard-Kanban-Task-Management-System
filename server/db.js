import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const dbFile = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dataDir, 'taskboard.db');

if (!fs.existsSync(path.dirname(dbFile))) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
}

const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS columns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366f1',
    FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    column_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
    due_date TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    assignee_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (column_id) REFERENCES columns(id) ON DELETE CASCADE,
    FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS task_tags (
    task_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (task_id, tag_id),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS board_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
    UNIQUE (board_id, user_id),
    FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_boards_user ON boards(user_id);
  CREATE INDEX IF NOT EXISTS idx_columns_board ON columns(board_id);
  CREATE INDEX IF NOT EXISTS idx_tasks_column ON tasks(column_id);
  CREATE INDEX IF NOT EXISTS idx_tags_board ON tags(board_id);
  CREATE INDEX IF NOT EXISTS idx_comments_task ON comments(task_id);
  CREATE INDEX IF NOT EXISTS idx_comments_user ON comments(user_id);
  CREATE INDEX IF NOT EXISTS idx_board_members_board ON board_members(board_id);
  CREATE INDEX IF NOT EXISTS idx_board_members_user ON board_members(user_id);
`);

// Backward-compatible migration: databases created before Phase 2 already have
// a tasks table, so add the nullable assignee column without touching rows.
function ensureTaskAssigneeColumn() {
  const columns = db.prepare('PRAGMA table_info(tasks)').all();
  if (columns.some((column) => column.name === 'assignee_id')) return;

  db.exec(
    'ALTER TABLE tasks ADD COLUMN assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL'
  );
}

ensureTaskAssigneeColumn();

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);
`);

db.exec(`
  INSERT OR IGNORE INTO board_members (board_id, user_id, role)
  SELECT id, user_id, 'owner' FROM boards;

  UPDATE board_members
  SET role = 'owner'
  WHERE EXISTS (
    SELECT 1 FROM boards b
    WHERE b.id = board_members.board_id AND b.user_id = board_members.user_id
  );
`);

export const DEFAULT_COLUMNS = ['Backlog', 'To Do', 'In Progress', 'Done'];

export function createBoardWithDefaults(userId, title, description = '') {
  const txn = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO boards (user_id, title, description) VALUES (?, ?, ?)')
      .run(userId, title, description);
    const boardId = info.lastInsertRowid;

    db.prepare(
      "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, 'owner')"
    ).run(boardId, userId);

    const insertColumn = db.prepare(
      'INSERT INTO columns (board_id, title, position) VALUES (?, ?, ?)'
    );
    DEFAULT_COLUMNS.forEach((name, index) => insertColumn.run(boardId, name, index));

    const insertTag = db.prepare(
      'INSERT INTO tags (board_id, name, color) VALUES (?, ?, ?)'
    );
    [
      ['Feature', '#6366f1'],
      ['Bug', '#ef4444'],
      ['Design', '#ec4899'],
      ['Docs', '#22c55e'],
    ].forEach(([name, color]) => insertTag.run(boardId, name, color));

    return boardId;
  });

  return txn();
}

export default db;
