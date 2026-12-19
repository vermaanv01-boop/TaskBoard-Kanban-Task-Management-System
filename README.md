# TaskBoard â€“ Kanban Task Management System

A full-stack Kanban board built with React, Node.js/Express and SQLite. Users can
create boards, invite members, organise work in columns and task cards, assign
tasks, set priorities and due dates, comment, search/filter, and drag cards
between columns with persistence.

## Features

- Email/password registration and login with bcrypt hashing and JWT auth
- Boards with `To Do`, `In Progress` and `Done` default columns
- Board owner/member roles; owner-only rename, delete and member management
- Add, rename, delete and reorder columns (left/right controls)
- Task create/edit/delete with title, description, priority, due date and
  board-member assignee
- Inline quick-add at the bottom of every column
- HTML5 drag and drop between/within columns with saved positions
- Priority badges, assignee initials, labels/tags and due-date overdue styling
- Task comments with author name/time; authors can delete their own comments
- Keyword search plus priority, label, assignee and "My tasks" filters
- Member initials in the board header and Owned/Shared cards on the dashboard
- Responsive Trello-like UI with light/dark theme and empty states

## Tech stack

| Layer | Technology |
| ----- | ---------- |
| Frontend | React 18, Vite 6, plain CSS, Fetch API, HTML5 Drag & Drop |
| Backend | Node.js, Express 4, JWT, bcryptjs |
| Database | SQLite via better-sqlite3 (WAL, foreign keys enabled) |

## Project structure

```text
.
â”œâ”€â”€ client/                 React app (Vite)
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ components/     Auth, boards, columns, task modal, members, tags
â”‚       â”œâ”€â”€ context/        Auth and theme providers
â”‚       â”œâ”€â”€ utils/          Overdue-date helper
â”‚       â””â”€â”€ api.js          Fetch API helper
â”œâ”€â”€ server/
â”‚   â”œâ”€â”€ routes/             auth, boards, tasks, comments
â”‚   â”œâ”€â”€ test/               Node test suites
â”‚   â”œâ”€â”€ test-utils/         Test server/database harness
â”‚   â”œâ”€â”€ db.js               Schema bootstrap and migrations
â”‚   â”œâ”€â”€ ownership.js        Membership/authorization helpers
â”‚   â””â”€â”€ auth.js             JWT middleware
â”œâ”€â”€ docs/                   API, ER diagram, ordering, Postman, screenshots
â”œâ”€â”€ schema.sql              Full database schema
â”œâ”€â”€ seed.sql                Demo users, board, columns, 10 tasks, labels, comment
â””â”€â”€ README.md
```

## Setup

### Requirements

- Node.js 18+ (tested with Node 22)
- npm
- Optional: SQLite command-line tool for applying `schema.sql` / `seed.sql`
  manually. The server also creates the schema automatically on first start.

### 1. Install dependencies

From the project root:

```bash
npm run install:all
```

If PowerShell blocks `npm.ps1` on Windows, use `npm.cmd run install:all`.

### 2. Configure environment

```bash
cp server/.env.example server/.env
```

On Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

Edit `server/.env`:

```ini
PORT=4000
JWT_SECRET=replace-with-a-long-random-string
CLIENT_ORIGIN=http://localhost:5173
DB_PATH=./data/taskboard.db
```

`DB_PATH` is optional; omit it to use `server/data/taskboard.db`. The database is
created automatically with the full schema.

### 3. (Optional) load sample data

The app works without seed data: register a user and a starter board is created
automatically. To load the demo board instead, apply the schema and seed to a
fresh database:

```bash
sqlite3 server/data/taskboard.db < schema.sql
sqlite3 server/data/taskboard.db < seed.sql
```

On Windows, run the same commands from a terminal where `sqlite3` is installed.
`seed.sql` is idempotent for the two demo users: it removes and recreates only
`ada@taskboard.local` and `alan@taskboard.local` and their demo board.

### 4. Run in development

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000/api
- Health check: http://localhost:4000/api/health

Or run the two halves separately:

```bash
npm run server
npm run client
```

### 5. Production build

```bash
npm run build
npm start
```

`npm run build` builds the React app into `client/dist`. The Express server
serves that folder when it exists, so `npm start` serves the whole app on
`http://localhost:4000`.

## Sample credentials (from `seed.sql`)

| User | Email | Password | Role |
| ---- | ----- | -------- | ---- |
| Ada Lovelace | `ada@taskboard.local` | `password123` | Board owner |
| Alan Turing | `alan@taskboard.local` | `password123` | Board member |

## Testing

```bash
npm test
```

This runs the backend Node test suite, covering authentication/authorization,
membership, migrations, assignments, comments, default columns, quick-add,
column ordering, overdue logic, the spec-compatible REST API routes, the
`schema.sql`/`seed.sql` deliverables and a 100-task board load under 2 seconds.

Frontend production build:

```bash
npm run build
```

## API summary

Full details are in [docs/API.md](docs/API.md). A ready-to-import collection is
at [docs/TaskBoard.postman_collection.json](docs/TaskBoard.postman_collection.json).

All board/column/task/tag/comment routes require
`Authorization: Bearer <JWT>`. Key routes:

| Area | Endpoints |
| ---- | --------- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Boards | `GET/POST /api/boards`, `GET/PATCH/PUT/DELETE /api/boards/:id` |
| Members | `POST /api/boards/:id/members`, `DELETE /api/boards/:id/members/:userId` |
| Columns | `POST /api/boards/:id/columns`, `PATCH/PUT/DELETE /api/boards/:id/columns/:columnId`, plus `PUT/DELETE /api/columns/:id` aliases |
| Tasks | `POST /api/tasks`, `POST /api/columns/:id/tasks`, `GET/PATCH/PUT/DELETE /api/tasks/:id`, `PATCH /api/tasks/:id/move` |
| Task assignment | `PATCH/DELETE /api/tasks/:id/assignee` |
| Search/filter | `GET /api/boards/:id/tasks?q=&priority=&assignee=` |
| Comments | `POST /api/tasks/:id/comments`, `DELETE /api/comments/:id` |
| Tags | `POST/PATCH/DELETE /api/boards/:id/tags/...` |

Status codes: `200/201/204`, `400`, `401`, `403`, `404`, `409`, `500`.
Non-members receive `404`; members attempting owner-only actions receive `403`.

## Database and ordering

- Schema: [schema.sql](schema.sql)
- Sample data: [seed.sql](seed.sql)
- ER diagram: [docs/ER-diagram.md](docs/ER-diagram.md)
- Ordering explanation: [docs/task-ordering.md](docs/task-ordering.md)

The app uses integer positions `0..n-1` with transactional re-numbering. Task
moves re-number both affected columns; column moves re-number the board's
columns. Foreign keys and cascading deletes are enabled. Deleting a column is
confirmed in the UI and deletes its tasks (chosen behaviour, documented here and
in the ordering document).

## Screenshots

| Landing page | Login | Register |
| ------------ | ----- | -------- |
| ![Landing page](docs/screenshots/landing-page.png) | ![Login](docs/screenshots/login.png) | ![Register](docs/screenshots/register.png) |

| Dashboard | Create board | Board view |
| --------- | ------------ | ---------- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Create board](docs/screenshots/create-board.png) | ![Board](docs/screenshots/board.png) |

| Task modal | Create task | Board settings | Search & filter |
| ---------- | ----------- | -------------- | --------------- |
| ![Task modal](docs/screenshots/task-modal.png) | ![Create task](docs/screenshots/create-task.png) | ![Board settings / members](docs/screenshots/board-settings.png) | ![Search and filter](docs/screenshots/search-filter.png) |

## Manual verification checklist

1. Register a new user, log out and log back in with the same credentials.
2. Create a board, confirm the three default columns, rename/delete/reorder them.
3. Quick-add a task at the bottom of a column and edit it in the modal.
4. Invite the second seeded user by email, assign a task to them, and check the
   board-header initials and dashboard Owned/Shared badge.
5. Drag a task within and between columns, refresh, and confirm order persists.
6. Add a comment as one user, try deleting it as the other, then delete as the
   author.
7. Search by keyword and filter by priority, assignee and My tasks.
8. Add a past due date to a task outside the Done column and confirm the red
   overdue state; move it to Done and confirm the red state disappears immediately.
9. As a non-member, verify direct board API requests return `404`; as a member,
   verify owner-only actions return `403`.

