import db from './db.js';

export function getBoardMembership(boardId, userId) {
  return db
    .prepare('SELECT * FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(boardId, userId);
}

export function isBoardMember(boardId, userId) {
  return Boolean(
    db
      .prepare(
        `SELECT 1 FROM boards b
         WHERE b.id = ?
           AND (
             b.user_id = ?
             OR EXISTS (
               SELECT 1 FROM board_members bm
               WHERE bm.board_id = b.id AND bm.user_id = ?
             )
           )`
      )
      .get(boardId, userId, userId)
  );
}

export function getOwnedBoard(boardId, userId) {
  return db
    .prepare('SELECT * FROM boards WHERE id = ? AND user_id = ?')
    .get(boardId, userId);
}

export function getBoardForUser(boardId, userId) {
  return db
    .prepare(
      `SELECT b.* FROM boards b
       WHERE b.id = ?
         AND (
           b.user_id = ?
           OR EXISTS (
             SELECT 1 FROM board_members bm
             WHERE bm.board_id = b.id AND bm.user_id = ?
           )
         )`
    )
    .get(boardId, userId, userId);
}

export function getColumnForUser(columnId, userId) {
  return db
    .prepare(
      `SELECT c.* FROM columns c
       JOIN boards b ON b.id = c.board_id
       WHERE c.id = ?
         AND (
           b.user_id = ?
           OR EXISTS (
             SELECT 1 FROM board_members bm
             WHERE bm.board_id = b.id AND bm.user_id = ?
           )
         )`
    )
    .get(columnId, userId, userId);
}

export function getTaskForUser(taskId, userId) {
  return db
    .prepare(
      `SELECT t.* FROM tasks t
       JOIN columns c ON c.id = t.column_id
       JOIN boards b ON b.id = c.board_id
       WHERE t.id = ?
         AND (
           b.user_id = ?
           OR EXISTS (
             SELECT 1 FROM board_members bm
             WHERE bm.board_id = b.id AND bm.user_id = ?
           )
         )`
    )
    .get(taskId, userId, userId);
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

export function getTaskAssignee(taskId) {
  return (
    db
      .prepare(
        `SELECT u.id, u.name, u.email FROM tasks t
         JOIN users u ON u.id = t.assignee_id
         WHERE t.id = ?`
      )
      .get(taskId) || null
  );
}

const COMMENT_SELECT = `
  SELECT cm.id, cm.task_id, cm.user_id, cm.content, cm.created_at,
         u.name AS author_name
  FROM comments cm
  JOIN users u ON u.id = cm.user_id
`;

function formatComment(row) {
  if (!row) return null;
  const { author_name: authorName, ...comment } = row;
  return {
    ...comment,
    author_name: authorName,
    author: { id: row.user_id, name: authorName },
  };
}

export function getTaskComments(taskId) {
  return db
    .prepare(`${COMMENT_SELECT} WHERE cm.task_id = ? ORDER BY cm.created_at ASC, cm.id ASC`)
    .all(taskId)
    .map(formatComment);
}

export function getComment(commentId) {
  return formatComment(db.prepare(`${COMMENT_SELECT} WHERE cm.id = ?`).get(commentId));
}
