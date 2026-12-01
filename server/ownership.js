import db from './db.js';

export function getBoardForUser(boardId, userId) {
  return db
    .prepare('SELECT * FROM boards WHERE id = ? AND user_id = ?')
    .get(boardId, userId);
}

export function getColumnForUser(columnId, userId) {
  return db
    .prepare(
      `SELECT c.* FROM columns c
       JOIN boards b ON b.id = c.board_id
       WHERE c.id = ? AND b.user_id = ?`
    )
    .get(columnId, userId);
}

export function getTaskForUser(taskId, userId) {
  return db
    .prepare(
      `SELECT t.* FROM tasks t
       JOIN columns c ON c.id = t.column_id
       JOIN boards b ON b.id = c.board_id
       WHERE t.id = ? AND b.user_id = ?`
    )
    .get(taskId, userId);
}

export function nextPosition(table, columnId) {
  const row = db
    .prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS next FROM ${table} WHERE column_id = ?`)
    .get(columnId);
  return row.next;
}

export function getTaskTags(taskId) {
  return db
    .prepare(
      `SELECT t.id, t.name, t.color FROM tags t
       JOIN task_tags tt ON tt.tag_id = t.id
       WHERE tt.task_id = ?`
    )
    .all(taskId);
}
