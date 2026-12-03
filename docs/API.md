# TaskBoard API Documentation

Base URL: `http://localhost:4000/api`

All board, column, task, tag and comment endpoints require:

```http
Authorization: Bearer <JWT>
```

Errors use JSON: `{ "error": "message" }`.

## Status codes

| Code | Meaning |
| ---- | ------- |
| 200 | OK |
| 201 | Created |
| 204 | No content (successful delete) |
| 400 | Validation error |
| 401 | Missing / invalid token, or bad login |
| 403 | Authenticated but not allowed (for example, not the board owner) |
| 404 | Resource not found or not visible to the current user |
| 409 | Duplicate email / member already on the board |
| 500 | Unexpected server error |

Non-members receive `404` so board existence is not leaked. A board member who
tries an owner-only action receives `403`.

## Authentication

### `POST /auth/register`

Body:

```json
{ "name": "Ada Lovelace", "email": "ada@example.com", "password": "secret123" }
```

- Name, email and password required; email must be valid and unique; password
  must be at least 6 characters.
- Passwords are hashed with bcrypt.
- A first board with `To Do`, `In Progress` and `Done` is created automatically.

Response `201`:

```json
{ "token": "<jwt>", "user": { "id": 1, "name": "Ada Lovelace", "email": "ada@example.com" } }
```

### `POST /auth/login`

Body: `{ "email": "...", "password": "..." }`

Response `200`: same shape as register. Invalid credentials return `401`.

### `GET /auth/me`

Returns the current user. Requires a token.

## Boards

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| GET | `/boards` | Logged in | Boards the user owns or is a member of, with task counts and members |
| POST | `/boards` | Logged in | `{ title, description? }`; creates 3 default columns and starter labels |
| GET | `/boards/:boardId` | Member | Board, columns, tasks, tags and members |
| PATCH / PUT | `/boards/:boardId` | Owner | Rename/update `{ title, description }` |
| DELETE | `/boards/:boardId` | Owner | Cascades columns, tasks, tags and comments |
| POST | `/boards/:boardId/members` | Owner | `{ email }`; invites an existing registered user |
| DELETE | `/boards/:boardId/members/:userId` | Owner | Removes a member and clears their assignments on that board |

`GET /boards/:boardId` also accepts optional filters:

- `q` / `search` / `keyword` – case-insensitive title/description search
- `priority` – `low`, `medium`, `high`, `urgent`
- `assignee` – user id, `me`, or `unassigned`
- `mine=true` – shortcut for the current user

## Columns

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| POST | `/boards/:boardId/columns` | Member | `{ title }`; appends at the end |
| PATCH / PUT | `/boards/:boardId/columns/:columnId` | Member | `{ title?, position? }` |
| DELETE | `/boards/:boardId/columns/:columnId` | Member | Deletes the column and its tasks (confirmation in UI) |
| PUT | `/columns/:columnId` | Member | Spec-compatible alias for rename/reorder |
| DELETE | `/columns/:columnId` | Member | Spec-compatible alias for delete |

Column reordering re-numbers all columns of the board from `0` inside one
transaction. See [task-ordering.md](task-ordering.md).

## Tasks

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| POST | `/tasks` | Member | `{ columnId, title, description?, priority?, due_date?, assigneeId?, tagIds? }` |
| POST | `/columns/:columnId/tasks` | Member | Spec-compatible alias; column comes from the URL |
| GET | `/tasks/:taskId` | Member | Task detail with comments |
| PATCH / PUT | `/tasks/:taskId` | Member | Update title, description, priority, due date, assignee, tags |
| PATCH | `/tasks/:taskId/assignee` | Member | `{ assigneeId }`; assignee must be a board member |
| DELETE | `/tasks/:taskId/assignee` | Member | Unassign |
| PATCH | `/tasks/:taskId/move` | Member | `{ columnId, position }`; both columns must be on the same board |
| DELETE | `/tasks/:taskId` | Member | Delete task and its comments via cascade |

Task priority is one of `low`, `medium`, `high`, `urgent`. A blank title is
rejected with `400`. Unknown or non-member assignees are rejected.

### `GET /boards/:boardId/tasks?q=&priority=&assignee=`

Search/filter endpoint required by the assignment. Returns `{ "tasks": [...] }`.
It accepts the same filters as the board-detail endpoint. Invalid priority or
assignee values return `400`.

## Tags (bonus)

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| POST | `/boards/:boardId/tags` | Member | `{ name, color }` |
| PATCH | `/boards/:boardId/tags/:tagId` | Member | `{ name?, color? }` |
| DELETE | `/boards/:boardId/tags/:tagId` | Member | Deletes tag and its links |

## Comments

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| POST | `/tasks/:taskId/comments` | Member | `{ content }`; blank content returns `400` |
| DELETE | `/comments/:commentId` | Author only | Other board members receive `403`; non-members receive `404` |

Comments are returned by `GET /tasks/:taskId` as `task.comments`, ordered oldest
first, with `author_name` and `author`.

## Health check

`GET /health` on the API base URL (that is, `http://localhost:4000/api/health`)
returns `{ "status": "ok", "time": "..." }` without authentication.
