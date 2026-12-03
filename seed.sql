-- Sample data for the TaskBoard application.
-- Intended for a fresh database. Re-running the script replaces only the two
-- demo users (and, via cascading deletes, the demo board they own).
--
-- Demo credentials:
--   ada@taskboard.local  / password123  (board owner)
--   alan@taskboard.local / password123  (board member)

PRAGMA foreign_keys = ON;

BEGIN;

DELETE FROM users
WHERE email IN ('ada@taskboard.local', 'alan@taskboard.local');

INSERT INTO users (name, email, password_hash) VALUES
  ('Ada Lovelace', 'ada@taskboard.local',
   '$2a$10$wIkVIZPR.QjUyulbwLUs9ezCWqwDfpDJg7F/hASs.QzxuKGhmBFL2'),
  ('Alan Turing', 'alan@taskboard.local',
   '$2a$10$wIkVIZPR.QjUyulbwLUs9ezCWqwDfpDJg7F/hASs.QzxuKGhmBFL2');

INSERT INTO boards (user_id, title, description)
SELECT id, 'TaskBoard Demo', 'A sample project board with tasks, labels and comments.'
FROM users
WHERE email = 'ada@taskboard.local';

INSERT INTO board_members (board_id, user_id, role)
SELECT b.id, u.id, 'owner'
FROM boards b
JOIN users u ON u.email = 'ada@taskboard.local'
WHERE b.title = 'TaskBoard Demo';

INSERT INTO board_members (board_id, user_id, role)
SELECT b.id, u.id, 'member'
FROM boards b
JOIN users u ON u.email = 'alan@taskboard.local'
WHERE b.title = 'TaskBoard Demo';

INSERT INTO columns (board_id, title, position)
SELECT b.id, seed.title, seed.position
FROM boards b
JOIN (
  SELECT 'To Do' AS title, 0 AS position
  UNION ALL SELECT 'In Progress', 1
  UNION ALL SELECT 'Done', 2
) seed
WHERE b.title = 'TaskBoard Demo';

INSERT INTO tags (board_id, name, color)
SELECT b.id, seed.name, seed.color
FROM boards b
JOIN (
  SELECT 'Feature' AS name, '#6366f1' AS color
  UNION ALL SELECT 'Bug', '#ef4444'
  UNION ALL SELECT 'Design', '#ec4899'
  UNION ALL SELECT 'Docs', '#22c55e'
) seed
WHERE b.title = 'TaskBoard Demo';

CREATE TEMP TABLE seed_tasks (
  column_title TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL,
  due_date TEXT,
  position INTEGER NOT NULL,
  assignee_email TEXT
);

INSERT INTO seed_tasks
  (column_title, title, description, priority, due_date, position, assignee_email)
VALUES
  ('To Do', 'Write project brief',
   'Summarize goals, scope and success criteria for the internship project.',
   'high', date('now', '-2 days'), 0, 'ada@taskboard.local'),
  ('To Do', 'Collect sample task data',
   'Prepare enough tasks to test search, filters and ordering behaviour.',
   'medium', date('now', '+3 days'), 1, 'alan@taskboard.local'),
  ('To Do', 'Add keyboard accessibility notes',
   'Document the fallback move option for mobile and keyboard users.',
   'low', NULL, 2, NULL),
  ('To Do', 'Draft README outline',
   'List setup steps, sample credentials, API summary and screenshots.',
   'medium', date('now', '+1 day'), 3, 'ada@taskboard.local'),
  ('In Progress', 'Build task detail modal',
   'Edit title, description, priority, due date and assignee in one dialog.',
   'high', date('now', '-1 day'), 0, 'ada@taskboard.local'),
  ('In Progress', 'Implement drag and drop',
   'Persist the new column and position after every card move.',
   'high', date('now', '+2 days'), 1, 'alan@taskboard.local'),
  ('In Progress', 'Polish empty states',
   'Show clear messages when a board, column or filter has no tasks.',
   'low', NULL, 2, NULL),
  ('In Progress', 'Verify column reordering',
   'Check that left/right moves renumber positions without gaps.',
   'medium', date('now', '+4 days'), 3, 'alan@taskboard.local'),
  ('Done', 'Create database schema',
   'Users, boards, members, columns, tasks, tags and comments.',
   'high', date('now', '-10 days'), 0, 'ada@taskboard.local'),
  ('Done', 'Implement authentication',
   'Register, login, bcrypt password hashing and JWT-protected APIs.',
   'high', date('now', '-6 days'), 1, 'alan@taskboard.local');

INSERT INTO tasks
  (column_id, title, description, priority, due_date, position, assignee_id)
SELECT c.id, st.title, st.description, st.priority, st.due_date, st.position,
       (SELECT id FROM users WHERE email = st.assignee_email)
FROM seed_tasks st
JOIN boards b ON b.title = 'TaskBoard Demo'
JOIN columns c ON c.board_id = b.id AND c.title = st.column_title;

DROP TABLE seed_tasks;

INSERT INTO task_tags (task_id, tag_id)
SELECT t.id, tg.id
FROM tasks t
JOIN columns c ON c.id = t.column_id
JOIN boards b ON b.id = c.board_id
JOIN tags tg ON tg.board_id = b.id
WHERE b.title = 'TaskBoard Demo'
  AND (
    (t.title = 'Write project brief' AND tg.name = 'Docs')
    OR (t.title = 'Build task detail modal' AND tg.name = 'Feature')
    OR (t.title = 'Implement drag and drop' AND tg.name = 'Feature')
    OR (t.title = 'Polish empty states' AND tg.name = 'Design')
    OR (t.title = 'Implement authentication' AND tg.name = 'Bug')
  );

INSERT INTO comments (task_id, user_id, content)
SELECT t.id, u.id, 'The first draft is ready for review.'
FROM tasks t
JOIN columns c ON c.id = t.column_id
JOIN boards b ON b.id = c.board_id
JOIN users u ON u.email = 'alan@taskboard.local'
WHERE b.title = 'TaskBoard Demo'
  AND t.title = 'Write project brief';

COMMIT;
