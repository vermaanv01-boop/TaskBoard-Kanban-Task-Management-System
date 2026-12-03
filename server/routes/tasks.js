import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../auth.js';
import {
  getColumnForUser,
  getTaskForUser,
  getTaskTags,
  getTaskAssignee,
  getTaskComments,
  getComment,
  isBoardMember,
} from '../ownership.js';

const router = Router();
router.use(requireAuth);

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function parseAssignee(value) {
  if (value === undefined) return { provided: false, id: undefined };
  if (value === null || value === '') return { provided: true, id: null };

  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    return { provided: true, error: 'Invalid assignee' };
  }
  return { provided: true, id };
}

function getAssigneeInput(body) {
  if (!body || typeof body !== 'object') return undefined;
  if (body.assigneeId !== undefined) return body.assigneeId;
  if (body.assignee_id !== undefined) return body.assignee_id;
  return undefined;
}

function validateAssignee(boardId, assigneeId) {
  if (assigneeId === null || assigneeId === undefined) return null;

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(assigneeId);
  if (!user) return { status: 404, error: 'Assignee not found' };

  if (!isBoardMember(boardId, assigneeId)) {
    return { status: 403, error: 'Assignee must be a member of this board' };
  }
  return null;
}

function parseTagIds(value) {
  if (!Array.isArray(value)) return null;
  return [...new Set(value.map((id) => Number(id)).filter((id) => Number.isInteger(id)))];
}

function setTaskTags(taskId, tagIds, boardId) {
  if (tagIds === null) return;
  db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId);
  if (tagIds.length === 0) return;

  const placeholders = tagIds.map(() => '?').join(',');
  const allowed = db
    .prepare(`SELECT id FROM tags WHERE board_id = ? AND id IN (${placeholders})`)
    .all(boardId, ...tagIds);

  const insert = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)');
  allowed.forEach(({ id }) => insert.run(taskId, id));
}

function taskPayload(taskId) {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) return null;
  return { ...task, assignee: getTaskAssignee(taskId), tags: getTaskTags(taskId) };
}

export function createTask(req, res) {
  const columnId = Number(req.params.columnId ?? req.body?.columnId);
  if (!Number.isInteger(columnId)) {
    return res.status(400).json({ error: 'Column is required' });
  }

  const column = getColumnForUser(columnId, req.user.id);
  if (!column) return res.status(404).json({ error: 'Column not found' });

  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Task title is required' });

  const priority = PRIORITIES.includes(req.body?.priority) ? req.body.priority : 'medium';
  const description = String(req.body?.description || '').trim();
  const dueDate = req.body?.due_date ? String(req.body.due_date) : null;
  const tagIds = parseTagIds(req.body?.tagIds);
  const assignee = parseAssignee(getAssigneeInput(req.body));
  if (assignee.error) {
    return res.status(400).json({ error: assignee.error });
  }

  const assigneeError = validateAssignee(column.board_id, assignee.id);
  if (assigneeError) {
    return res.status(assigneeError.status).json({ error: assigneeError.error });
  }

  const { next } = db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM tasks WHERE column_id = ?')
    .get(column.id);

  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO tasks (column_id, title, description, priority, due_date, position, assignee_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(column.id, title, description, priority, dueDate, next, assignee.id ?? null);
    setTaskTags(info.lastInsertRowid, tagIds, column.board_id);
    return info.lastInsertRowid;
  });

  const taskId = create();
  res.status(201).json({ task: taskPayload(taskId) });
}

router.post('/', createTask);

router.get('/:taskId', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  res.json({
    task: { ...taskPayload(task.id), comments: getTaskComments(task.id) },
  });
});

router.post('/:taskId/comments', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const rawContent = req.body?.content;
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return res.status(400).json({ error: 'Comment content is required' });
  }

  const info = db
    .prepare('INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)')
    .run(task.id, req.user.id, rawContent.trim());

  res.status(201).json({ comment: getComment(info.lastInsertRowid) });
});

function updateTask(req, res) {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const sourceColumn = getColumnForUser(task.column_id, req.user.id);
  if (!sourceColumn) return res.status(404).json({ error: 'Task not found' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : task.title;
  if (!title) return res.status(400).json({ error: 'Task title is required' });

  const description =
    req.body?.description !== undefined ? String(req.body.description).trim() : task.description;
  const priority = PRIORITIES.includes(req.body?.priority)
    ? req.body.priority
    : task.priority;
  const dueDate =
    req.body?.due_date !== undefined
      ? req.body.due_date
        ? String(req.body.due_date)
        : null
      : task.due_date;
  const tagIds = parseTagIds(req.body?.tagIds);
  const assignee = parseAssignee(getAssigneeInput(req.body));
  if (assignee.error) {
    return res.status(400).json({ error: assignee.error });
  }

  const assigneeError = assignee.provided
    ? validateAssignee(sourceColumn.board_id, assignee.id)
    : null;
  if (assigneeError) {
    return res.status(assigneeError.status).json({ error: assigneeError.error });
  }

  const assigneeId = assignee.provided ? assignee.id : task.assignee_id;

  const update = db.transaction(() => {
    db.prepare(
      `UPDATE tasks SET title = ?, description = ?, priority = ?, due_date = ?,
       assignee_id = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(title, description, priority, dueDate, assigneeId, task.id);
    setTaskTags(task.id, tagIds, sourceColumn.board_id);
  });

  update();
  res.json({ task: taskPayload(task.id) });
}

router.patch('/:taskId', updateTask);
router.put('/:taskId', updateTask);

router.patch('/:taskId/assignee', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const sourceColumn = getColumnForUser(task.column_id, req.user.id);
  if (!sourceColumn) return res.status(404).json({ error: 'Task not found' });

  const raw = getAssigneeInput(req.body);
  const assignee = parseAssignee(raw);
  if (!assignee.provided || assignee.error) {
    return res.status(400).json({ error: assignee.error || 'Assignee is required' });
  }

  const assigneeError = validateAssignee(sourceColumn.board_id, assignee.id);
  if (assigneeError) {
    return res.status(assigneeError.status).json({ error: assigneeError.error });
  }

  db.prepare(
    "UPDATE tasks SET assignee_id = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(assignee.id, task.id);
  res.json({ task: taskPayload(task.id) });
});

router.delete('/:taskId/assignee', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  db.prepare(
    "UPDATE tasks SET assignee_id = NULL, updated_at = datetime('now') WHERE id = ?"
  ).run(task.id);
  res.json({ task: taskPayload(task.id) });
});

router.patch('/:taskId/move', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const targetColumnId = Number(req.body?.columnId);
  if (!Number.isInteger(targetColumnId)) {
    return res.status(400).json({ error: 'Target column is required' });
  }

  const targetColumn = getColumnForUser(targetColumnId, req.user.id);
  if (!targetColumn) return res.status(404).json({ error: 'Target column not found' });

  const sourceColumn = getColumnForUser(task.column_id, req.user.id);
  if (!sourceColumn || String(sourceColumn.board_id) !== String(targetColumn.board_id)) {
    return res.status(400).json({ error: 'Cannot move a task to another board' });
  }

  const siblings = db
    .prepare('SELECT id FROM tasks WHERE column_id = ? AND id != ? ORDER BY position, id')
    .all(targetColumn.id, task.id);

  let index = Number.isInteger(req.body?.position) ? Number(req.body.position) : siblings.length;
  index = Math.max(0, Math.min(index, siblings.length));
  siblings.splice(index, 0, { id: task.id });

  const reorder = db.transaction(() => {
    db.prepare('UPDATE tasks SET column_id = ? WHERE id = ?').run(targetColumn.id, task.id);
    const updatePos = db.prepare(
      "UPDATE tasks SET position = ?, updated_at = datetime('now') WHERE id = ?"
    );
    siblings.forEach((sibling, idx) => updatePos.run(idx, sibling.id));
  });

  reorder();
  res.json({ task: taskPayload(task.id) });
});

router.delete('/:taskId', (req, res) => {
  const task = getTaskForUser(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
  res.status(204).end();
});

export default router;
