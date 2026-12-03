# Task and Column Ordering

TaskBoard uses **option (a) from the assignment: zero-based integer positions
`0..n-1` with re-numbering inside a transaction**.

## Task ordering

- Every task has `tasks.position`, scoped to its column.
- A new task receives `MAX(position) + 1` for the target column, so it is added
  at the bottom.
- `PATCH /api/tasks/:id/move` receives `{ columnId, position }`.
  1. The task and both columns are checked against the logged-in user's board
     membership.
  2. The target column must belong to the same board as the task.
  3. Sibling tasks in the target column are loaded in `(position, id)` order,
     the moved task is inserted at the requested index, and every sibling is
     re-numbered from `0` inside a single SQLite transaction.
  4. Out-of-range indexes are clamped to `0..siblingCount`.
- Dragging within the same column and dragging between columns use the same
  endpoint. The frontend updates local state optimistically, then calls the API;
  if the request fails, the board is reloaded from the server.
- If a column is deleted, its tasks are deleted by the foreign-key cascade.
  The remaining columns keep their positions; new tasks in a remaining column
  are still appended with `MAX(position) + 1`.

## Column ordering

- Every column has `columns.position`, scoped to its board.
- Board responses order columns by `(position, id)`.
- The left/right controls call `PATCH /api/boards/:boardId/columns/:columnId`
  (also available as `PUT /api/columns/:columnId`) with `{ position }`.
- The server clamps the requested index and re-numbers all columns of that board
  from `0` inside one transaction. This keeps positions unique and gap-free even
  if the client sends only the moved column.
- The same endpoint also renames a column by sending `{ title }`. Sending both
  fields renames and moves it atomically.
- New columns are appended with `MAX(position) + 1`.

## Why integer re-numbering

The board sizes in this project are small, so rewriting at most a few dozen
position values per move is cheap and keeps the database easy to inspect. It
also avoids gaps accumulating over time. Move/reorder operations are wrapped in
transactions so a failure cannot leave duplicate or missing positions.

## Frontend behaviour

`BoardView` keeps tasks and columns in React state and sorts by
`(position, id)`. After a task drop or a column move it updates state
immediately, sends the API request, and calls `loadBoard()` on error. The page is
never fully reloaded.
