import { Router } from 'express';
import db, { createBoardWithDefaults } from '../db.js';
import { requireAuth } from '../auth.js';
import { getBoardForUser, getOwnedBoard, getColumnForUser } from '../ownership.js';

const router = Router();
router.use(requireAuth);

function boardMembers(boardId) {
  return db
    .prepare(
      `SELECT u.id, u.name, u.email, bm.role
       FROM board_members bm
       JOIN users u ON u.id = bm.user_id
       WHERE bm.board_id = ?
       ORDER BY CASE bm.role WHEN 'owner' THEN 0 ELSE 1 END, u.name COLLATE NOCASE, u.id`
    )
    .all(boardId);
}

function withMembers(board) {
  return board ? { ...board, members: boardMembers(board.id) } : board;
}

function requireOwner(req, res) {
  const board = getOwnedBoard(req.params.boardId, req.user.id);
  if (board) return board;

  const accessible = getBoardForUser(req.params.boardId, req.user.id);
  if (accessible) {
    res.status(403).json({ error: 'Only the board owner can perform this action' });
  } else {
    res.status(404).json({ error: 'Board not found' });
  }
  return null;
}

function boardSummary(board) {
  const counts = db
    .prepare(
      `SELECT c.id AS column_id, c.title, COUNT(t.id) AS task_count
       FROM columns c LEFT JOIN tasks t ON t.column_id = c.id
       WHERE c.board_id = ? GROUP BY c.id ORDER BY c.position`
    )
    .all(board.id);
  const total = counts.reduce((sum, c) => sum + c.task_count, 0);
  return { ...board, columns: counts, taskCount: total, members: boardMembers(board.id) };
}

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function boardTasks(board, req) {
  const assigneeRaw =
    req.query.assignee ?? req.query.assigneeId ?? req.query.assignee_id;
  const mineRaw = req.query.mine ?? req.query.myTasks ?? req.query.assignedToMe;
  let assigneeFilter;

  if (
    mineRaw !== undefined &&
    ['true', '1', 'yes'].includes(String(mineRaw).trim().toLowerCase())
  ) {
    assigneeFilter = req.user.id;
  } else if (assigneeRaw !== undefined && String(assigneeRaw).trim() !== '') {
    const value = String(assigneeRaw).trim().toLowerCase();
    if (value === 'me') {
      assigneeFilter = req.user.id;
    } else if (value === 'unassigned' || value === 'none' || value === 'null') {
      assigneeFilter = null;
    } else {
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0) {
        return { error: 'Invalid assignee filter' };
      }
      assigneeFilter = id;
    }
  }

  const query = String(req.query.q ?? req.query.search ?? req.query.keyword ?? '').trim();
  const priorityRaw = String(req.query.priority ?? '').trim().toLowerCase();
  let priority;
  if (priorityRaw && priorityRaw !== 'all') {
    if (!TASK_PRIORITIES.includes(priorityRaw)) {
      return { error: 'Invalid priority filter' };
    }
    priority = priorityRaw;
  }

  const taskFilters = ['c.board_id = ?'];
  const taskParams = [board.id];
  if (assigneeFilter === null) {
    taskFilters.push('t.assignee_id IS NULL');
  } else if (assigneeFilter !== undefined) {
    taskFilters.push('t.assignee_id = ?');
    taskParams.push(assigneeFilter);
  }
  if (priority) {
    taskFilters.push('t.priority = ?');
    taskParams.push(priority);
  }
  if (query) {
    taskFilters.push("(t.title LIKE ? OR COALESCE(t.description, '') LIKE ?)");
    taskParams.push(`%${query}%`, `%${query}%`);
  }

  const tasks = db
    .prepare(
      `SELECT t.*, u.id AS assignee_user_id, u.name AS assignee_name, u.email AS assignee_email
       FROM tasks t
       JOIN columns c ON c.id = t.column_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE ${taskFilters.join(' AND ')}
       ORDER BY t.position, t.id`
    )
    .all(...taskParams);

  const tagStmt = db.prepare(
    `SELECT tg.id, tg.name, tg.color FROM tags tg
     JOIN task_tags tt ON tt.tag_id = tg.id
     WHERE tt.task_id = ? ORDER BY tg.name`
  );

  return {
    tasks: tasks.map(
      ({ assignee_user_id, assignee_name, assignee_email, ...task }) => ({
        ...task,
        assignee:
          assignee_user_id === null || assignee_user_id === undefined
            ? null
            : { id: assignee_user_id, name: assignee_name, email: assignee_email },
        tags: tagStmt.all(task.id),
      })
    ),
  };
}

router.get('/', (req, res) => {
  const boards = db
    .prepare(
      `SELECT b.* FROM boards b
       WHERE b.user_id = ?
          OR EXISTS (
            SELECT 1 FROM board_members bm
            WHERE bm.board_id = b.id AND bm.user_id = ?
          )
       ORDER BY b.created_at DESC, b.id DESC`
    )
    .all(req.user.id, req.user.id);
  res.json({ boards: boards.map(boardSummary) });
});

router.post('/', (req, res) => {
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  if (!title) return res.status(400).json({ error: 'Board title is required' });

  const boardId = createBoardWithDefaults(req.user.id, title, description);
  const board = db.prepare('SELECT * FROM boards WHERE id = ?').get(boardId);
  res.status(201).json({ board: boardSummary(board) });
});

router.get('/:boardId', (req, res) => {
  const board = getBoardForUser(req.params.boardId, req.user.id);
  if (!board) return res.status(404).json({ error: 'Board not found' });

  const columns = db
    .prepare('SELECT * FROM columns WHERE board_id = ? ORDER BY position, id')
    .all(board.id);

  const assigneeRaw =
    req.query.assignee ?? req.query.assigneeId ?? req.query.assignee_id;
  const mineRaw = req.query.mine ?? req.query.myTasks ?? req.query.assignedToMe;
  let assigneeFilter;

  if (
    mineRaw !== undefined &&
    ['true', '1', 'yes'].includes(String(mineRaw).trim().toLowerCase())
  ) {
    assigneeFilter = req.user.id;
  } else if (assigneeRaw !== undefined && String(assigneeRaw).trim() !== '') {
    const value = String(assigneeRaw).trim().toLowerCase();
    if (value === 'me') {
      assigneeFilter = req.user.id;
    } else if (value === 'unassigned' || value === 'none' || value === 'null') {
      assigneeFilter = null;
    } else {
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid assignee filter' });
      }
      assigneeFilter = id;
    }
  }

  const taskFilters = ['c.board_id = ?'];
  const taskParams = [board.id];
  if (assigneeFilter === null) {
    taskFilters.push('t.assignee_id IS NULL');
  } else if (assigneeFilter !== undefined) {
    taskFilters.push('t.assignee_id = ?');
    taskParams.push(assigneeFilter);
  }

  const tasks = db
    .prepare(
      `SELECT t.*, u.id AS assignee_user_id, u.name AS assignee_name, u.email AS assignee_email
       FROM tasks t
       JOIN columns c ON c.id = t.column_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE ${taskFilters.join(' AND ')}
       ORDER BY t.position, t.id`
    )
    .all(...taskParams);

  const tagStmt = db.prepare(
    `SELECT tg.id, tg.name, tg.color FROM tags tg
     JOIN task_tags tt ON tt.tag_id = tg.id
     WHERE tt.task_id = ? ORDER BY tg.name`
  );
  const tags = db
    .prepare('SELECT * FROM tags WHERE board_id = ? ORDER BY name')
    .all(board.id);

  const tasksWithDetails = tasks.map(
    ({ assignee_user_id, assignee_name, assignee_email, ...task }) => ({
      ...task,
      assignee:
        assignee_user_id === null || assignee_user_id === undefined
          ? null
          : { id: assignee_user_id, name: assignee_name, email: assignee_email },
      tags: tagStmt.all(task.id),
    })
  );

  res.json({ board: withMembers(board), columns, tasks: tasksWithDetails, tags });
});

router.patch('/:boardId', (req, res) => {
  const board = requireOwner(req, res);
  if (!board) return;

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : board.title;
  const description =
    req.body?.description !== undefined
      ? String(req.body.description).trim()
      : board.description;
  if (!title) return res.status(400).json({ error: 'Board title is required' });

  db.prepare('UPDATE boards SET title = ?, description = ? WHERE id = ?').run(
    title,
    description,
    board.id
  );
  const updated = db.prepare('SELECT * FROM boards WHERE id = ?').get(board.id);
  res.json({ board: withMembers(updated) });
});

router.delete('/:boardId', (req, res) => {
  const board = requireOwner(req, res);
  if (!board) return;

  db.prepare('DELETE FROM boards WHERE id = ?').run(board.id);
  res.status(204).end();
});

router.post('/:boardId/columns', (req, res) => {
  const board = getBoardForUser(req.params.boardId, req.user.id);
  if (!board) return res.status(404).json({ error: 'Board not found' });

  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Column title is required' });

  const { next } = db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM columns WHERE board_id = ?')
    .get(board.id);

  const info = db
    .prepare('INSERT INTO columns (board_id, title, position) VALUES (?, ?, ?)')
    .run(board.id, title, next);
  const column = db.prepare('SELECT * FROM columns WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ column });
});

router.patch('/:boardId/columns/:columnId', (req, res) => {
  const column = getColumnForUser(req.params.columnId, req.user.id);
  if (!column || String(column.board_id) !== String(req.params.boardId)) {
    return res.status(404).json({ error: 'Column not found' });
  }

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : column.title;
  const position =
    req.body?.position !== undefined ? Number(req.body.position) : column.position;
  if (!title) return res.status(400).json({ error: 'Column title is required' });

  db.prepare('UPDATE columns SET title = ?, position = ? WHERE id = ?').run(
    title,
    position,
    column.id
  );
  res.json({ column: db.prepare('SELECT * FROM columns WHERE id = ?').get(column.id) });
});

router.delete('/:boardId/columns/:columnId', (req, res) => {
  const column = getColumnForUser(req.params.columnId, req.user.id);
  if (!column || String(column.board_id) !== String(req.params.boardId)) {
    return res.status(404).json({ error: 'Column not found' });
  }
  db.prepare('DELETE FROM columns WHERE id = ?').run(column.id);
  res.status(204).end();
});

router.post('/:boardId/tags', (req, res) => {
  const board = getBoardForUser(req.params.boardId, req.user.id);
  if (!board) return res.status(404).json({ error: 'Board not found' });

  const name = String(req.body?.name || '').trim();
  const color = String(req.body?.color || '#6366f1').trim();
  if (!name) return res.status(400).json({ error: 'Tag name is required' });

  const info = db
    .prepare('INSERT INTO tags (board_id, name, color) VALUES (?, ?, ?)')
    .run(board.id, name, color);
  const tag = db.prepare('SELECT * FROM tags WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ tag });
});

router.patch('/:boardId/tags/:tagId', (req, res) => {
  const tag = db
    .prepare('SELECT * FROM tags WHERE id = ? AND board_id = ?')
    .get(req.params.tagId, req.params.boardId);
  if (!tag || !getBoardForUser(req.params.boardId, req.user.id)) {
    return res.status(404).json({ error: 'Tag not found' });
  }

  const name = req.body?.name !== undefined ? String(req.body.name).trim() : tag.name;
  const color = req.body?.color !== undefined ? String(req.body.color).trim() : tag.color;
  if (!name) return res.status(400).json({ error: 'Tag name is required' });

  db.prepare('UPDATE tags SET name = ?, color = ? WHERE id = ?').run(name, color, tag.id);
  res.json({ tag: db.prepare('SELECT * FROM tags WHERE id = ?').get(tag.id) });
});

router.delete('/:boardId/tags/:tagId', (req, res) => {
  const tag = db
    .prepare('SELECT * FROM tags WHERE id = ? AND board_id = ?')
    .get(req.params.tagId, req.params.boardId);
  if (!tag || !getBoardForUser(req.params.boardId, req.user.id)) {
    return res.status(404).json({ error: 'Tag not found' });
  }
  db.prepare('DELETE FROM tags WHERE id = ?').run(tag.id);
  res.status(204).end();
});

router.post('/:boardId/members', (req, res) => {
  const board = requireOwner(req, res);
  if (!board) return;

  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'Email is required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }

  const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'No user found with that email' });

  const existing = db
    .prepare('SELECT id FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(board.id, user.id);
  if (existing) {
    return res.status(409).json({ error: 'User is already a member of this board' });
  }

  const add = db.transaction(() => {
    db.prepare(
      "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, 'member')"
    ).run(board.id, user.id);
    return boardMembers(board.id);
  });

  res.status(201).json({ member: { ...user, role: 'member' }, members: add() });
});

router.delete('/:boardId/members/:userId', (req, res) => {
  const board = requireOwner(req, res);
  if (!board) return;

  const targetId = Number(req.params.userId);
  if (!Number.isInteger(targetId)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  if (String(targetId) === String(board.user_id)) {
    return res.status(400).json({ error: 'Cannot remove the board owner' });
  }

  const membership = db
    .prepare('SELECT id FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(board.id, targetId);
  if (!membership) return res.status(404).json({ error: 'Member not found' });

  const remove = db.transaction(() => {
    db.prepare(
      `UPDATE tasks SET assignee_id = NULL
       WHERE assignee_id = ?
         AND column_id IN (SELECT id FROM columns WHERE board_id = ?)`
    ).run(targetId, board.id);
    db.prepare('DELETE FROM board_members WHERE board_id = ? AND user_id = ?').run(
      board.id,
      targetId
    );
  });

  remove();
  res.status(204).end();
});

export default router;
