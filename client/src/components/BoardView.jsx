import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import Column from './Column.jsx';
import TaskModal from './TaskModal.jsx';
import ColumnModal from './ColumnModal.jsx';
import TagManager from './TagManager.jsx';
import MembersModal from './MembersModal.jsx';
import Modal from './Modal.jsx';

const byPosition = (a, b) => a.position - b.position || a.id - b.id;

function initialsOf(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  );
}

export default function BoardView({ boardId, onBack }) {
  const { user } = useAuth();
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [myTasks, setMyTasks] = useState(false);

  const [dragTask, setDragTask] = useState(null);
  const [taskModal, setTaskModal] = useState(null);
  const [columnModal, setColumnModal] = useState(null);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [editBoardOpen, setEditBoardOpen] = useState(false);
  const [boardForm, setBoardForm] = useState({ title: '', description: '' });

  const loadBoard = useCallback(async () => {
    try {
      const data = await api.getBoard(boardId);
      setBoard(data.board);
      setColumns(data.columns);
      setTasks(data.tasks);
      setTags(data.tags);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [boardId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getBoard(boardId)
      .then((data) => {
        if (!active) return;
        setBoard(data.board);
        setColumns(data.columns);
        setTasks(data.tasks);
        setTags(data.tags);
        setError('');
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [boardId]);

  const orderedTasks = useMemo(() => [...tasks].sort(byPosition), [tasks]);

  const filteredIds = useMemo(() => {
    const query = search.trim().toLowerCase();
    const ids = new Set();
    orderedTasks.forEach((task) => {
      if (query) {
        const haystack = `${task.title} ${task.description || ''}`.toLowerCase();
        if (!haystack.includes(query)) return;
      }
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return;
      if (tagFilter !== 'all' && !task.tags?.some((tag) => tag.id === Number(tagFilter))) return;
      if (myTasks && String(task.assignee_id) !== String(user?.id)) return;
      if (assigneeFilter === 'unassigned') {
        if (task.assignee_id !== null && task.assignee_id !== undefined) return;
      } else if (
        assigneeFilter !== 'all' &&
        String(task.assignee_id) !== String(assigneeFilter)
      ) {
        return;
      }
      ids.add(task.id);
    });
    return ids;
  }, [orderedTasks, search, priorityFilter, tagFilter, assigneeFilter, myTasks, user?.id]);

  const filtersActive =
    search.trim() !== '' ||
    priorityFilter !== 'all' ||
    tagFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    myTasks;

  const fullColumnTasks = useCallback(
    (columnId) => orderedTasks.filter((task) => task.column_id === columnId),
    [orderedTasks]
  );

  const moveTask = async (taskId, targetColumnId, targetIndex) => {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const sourceColumnId = task.column_id;
    const targetList = tasks
      .filter((item) => item.column_id === targetColumnId && item.id !== taskId)
      .sort(byPosition);

    let index = Number(targetIndex);
    if (sourceColumnId === targetColumnId) {
      const original = tasks
        .filter((item) => item.column_id === targetColumnId)
        .sort(byPosition);
      const originalIndex = original.findIndex((item) => item.id === taskId);
      if (originalIndex !== -1 && originalIndex < targetIndex) index -= 1;
    }
    index = Math.max(0, Math.min(index, targetList.length));

    const targetIds = targetList.map((item) => item.id);
    targetIds.splice(index, 0, taskId);

    setTasks((prev) => {
      const next = prev.map((item) => ({ ...item }));
      const byId = new Map(next.map((item) => [item.id, item]));

      const moved = byId.get(taskId);
      if (moved) moved.column_id = targetColumnId;

      targetIds.forEach((id, idx) => {
        const item = byId.get(id);
        if (item) item.position = idx;
      });

      if (sourceColumnId !== targetColumnId) {
        next
          .filter((item) => item.column_id === sourceColumnId && item.id !== taskId)
          .sort(byPosition)
          .forEach((item, idx) => {
            item.position = idx;
          });
      }

      return next;
    });

    try {
      await api.moveTask(taskId, { columnId: targetColumnId, position: index });
    } catch (err) {
      setError(err.message);
      loadBoard();
    }
  };

  const handleQuickAddTask = async (columnId, title) => {
    const data = await api.createTask({ columnId, title });
    setTasks((prev) => [...prev, data.task]);
  };

  const handleMoveColumn = async (columnId, direction) => {
    const ordered = [...columns].sort(byPosition);
    const index = ordered.findIndex((column) => String(column.id) === String(columnId));
    if (index === -1) return;

    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;

    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);

    const nextColumns = ordered.map((column, position) => ({ ...column, position }));
    setColumns(nextColumns);

    try {
      await Promise.all(
        nextColumns.map((column) =>
          api.updateColumn(boardId, column.id, { position: column.position })
        )
      );
    } catch (err) {
      setError(err.message);
      await loadBoard();
    }
  };

  const handleDragStart = (task) => setDragTask(task);
  const handleDragEnd = () => setDragTask(null);

  const handleDropAt = (targetTask, after) => {
    if (!dragTask) return;
    const columnTasks = fullColumnTasks(targetTask.column_id);
    let index = columnTasks.findIndex((item) => item.id === targetTask.id);
    if (index === -1) return;
    if (after) index += 1;
    const movingId = dragTask.id;
    setDragTask(null);
    if (movingId === targetTask.id) return;
    moveTask(movingId, targetTask.column_id, index);
  };

  const handleDropToEnd = (columnId) => {
    if (!dragTask) return;
    const count = fullColumnTasks(columnId).length;
    const movingId = dragTask.id;
    setDragTask(null);
    moveTask(movingId, columnId, count);
  };

  const handleTaskSaved = () => {
    setTaskModal(null);
    loadBoard();
  };

  const handleTaskDeleted = () => {
    setTaskModal(null);
    loadBoard();
  };

  const handleColumnSaved = async (title, column) => {
    if (column) {
      await api.updateColumn(boardId, column.id, { title });
    } else {
      await api.createColumn(boardId, { title });
    }
    setColumnModal(null);
    await loadBoard();
  };

  const handleColumnDeleted = async (column) => {
    await api.deleteColumn(boardId, column.id);
    setColumnModal(null);
    await loadBoard();
  };

  const openEditBoard = () => {
    setBoardForm({ title: board.title, description: board.description || '' });
    setEditBoardOpen(true);
  };

  const handleBoardSave = async (event) => {
    event?.preventDefault?.();
    if (!boardForm.title.trim()) return;
    try {
      const data = await api.updateBoard(boardId, {
        title: boardForm.title.trim(),
        description: boardForm.description.trim(),
      });
      setBoard(data.board);
      setEditBoardOpen(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setPriorityFilter('all');
    setTagFilter('all');
    setAssigneeFilter('all');
    setMyTasks(false);
  };

  if (loading) {
    return (
      <main className="page">
        <div className="empty-state">
          <div className="spinner" />
          <p>Loading board…</p>
        </div>
      </main>
    );
  }

  if (error && !board) {
    return (
      <main className="page">
        <div className="form-error">{error}</div>
        <button className="btn btn-ghost" onClick={onBack}>
          ← Back to boards
        </button>
      </main>
    );
  }

  const firstColumnId = columns[0]?.id;
  const members = board?.members || [];
  const currentMembership = members.find((member) => String(member.id) === String(user?.id));
  const isOwner = currentMembership
    ? currentMembership.role === 'owner'
    : String(board?.user_id) === String(user?.id);
  const doneColumn =
    columns.find((column) => column.title.trim().toLowerCase() === 'done') ||
    columns[columns.length - 1];
  const doneColumnId = doneColumn?.id;

  return (
    <main className="board-page">
      <div className="board-toolbar">
        <div className="board-heading">
          <button className="back-btn" onClick={onBack}>
            ← Boards
          </button>
          <div>
            <div className="board-title-row">
              <h1>{board?.title}</h1>
              {isOwner && (
                <button className="icon-btn" title="Edit board" onClick={openEditBoard}>
                  ✎
                </button>
              )}
              {members.length > 0 && (
                <button
                  className="member-stack"
                  onClick={() => setMembersOpen(true)}
                  title="View board members"
                  aria-label="View board members"
                >
                  {members.slice(0, 4).map((member) => (
                    <span
                      className="member-avatar"
                      key={member.id}
                      title={`${member.name} (${member.role})`}
                    >
                      {initialsOf(member.name)}
                    </span>
                  ))}
                  {members.length > 4 && (
                    <span className="member-avatar member-avatar-more">
                      +{members.length - 4}
                    </span>
                  )}
                </button>
              )}
            </div>
            {board?.description && <p className="muted small">{board.description}</p>}
          </div>
        </div>

        <div className="toolbar-actions">
          <div className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks…"
            />
            {search && (
              <button className="clear-search" onClick={() => setSearch('')} aria-label="Clear search">
                ✕
              </button>
            )}
          </div>

          <select
            className="filter-select"
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            title="Filter by priority"
          >
            <option value="all">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="filter-select"
            value={tagFilter}
            onChange={(event) => setTagFilter(event.target.value)}
            title="Filter by label"
          >
            <option value="all">All labels</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={assigneeFilter}
            onChange={(event) => {
              setAssigneeFilter(event.target.value);
              setMyTasks(false);
            }}
            title="Filter by assignee"
          >
            <option value="all">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>

          <button
            className={`btn btn-ghost${myTasks ? ' active' : ''}`}
            onClick={() => {
              setMyTasks((prev) => !prev);
              setAssigneeFilter('all');
            }}
            aria-pressed={myTasks}
            title="Show only tasks assigned to me"
          >
            My tasks
          </button>

          <button className="btn btn-ghost" onClick={() => setTagManagerOpen(true)}>
            Labels
          </button>

          <button className="btn btn-ghost" onClick={() => setMembersOpen(true)}>
            Members ({members.length})
          </button>

          <button
            className="btn btn-primary"
            onClick={() => setTaskModal({ mode: 'create', columnId: firstColumnId })}
            disabled={!firstColumnId}
          >
            + Add task
          </button>
        </div>
      </div>

      {error && <div className="form-error board-error">{error}</div>}

      {filtersActive && (
        <div className="filter-summary">
          Showing {filteredIds.size} of {tasks.length} tasks
          <button className="link-btn" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      )}

      <div className="board-scroll">
        <div className="board-columns-track">
          {columns.map((column, index) => {
            const columnTasks = fullColumnTasks(column.id);
            const visibleTasks = columnTasks.filter((task) => filteredIds.has(task.id));
            return (
              <Column
                key={column.id}
                column={column}
                tasks={columnTasks}
                visibleTasks={visibleTasks}
                draggingId={dragTask?.id}
                isDoneColumn={String(column.id) === String(doneColumnId)}
                canMoveLeft={index > 0}
                canMoveRight={index < columns.length - 1}
                onMoveColumn={(direction) => handleMoveColumn(column.id, direction)}
                onQuickAddTask={handleQuickAddTask}
                onAddTask={(columnId) => setTaskModal({ mode: 'create', columnId })}
                onEditTask={(task) => setTaskModal({ mode: 'edit', task })}
                onEditColumn={(col) => setColumnModal({ mode: 'edit', column: col })}
                onDeleteColumn={(col) => setColumnModal({ mode: 'edit', column: col })}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDropAt={handleDropAt}
                onDropToEnd={handleDropToEnd}
              />
            );
          })}

          <button
            className="column add-column"
            onClick={() => setColumnModal({ mode: 'create' })}
          >
            + Add column
          </button>
        </div>
      </div>

      {taskModal && (
        <TaskModal
          mode={taskModal.mode}
          task={taskModal.task}
          columns={columns}
          tags={tags}
          members={members}
          currentUserId={user?.id}
          defaultColumnId={taskModal.columnId}
          onClose={() => setTaskModal(null)}
          onSaved={handleTaskSaved}
          onDeleted={handleTaskDeleted}
        />
      )}

      {columnModal && (
        <ColumnModal
          mode={columnModal.mode}
          column={columnModal.column}
          onClose={() => setColumnModal(null)}
          onSaved={handleColumnSaved}
          onDelete={handleColumnDeleted}
        />
      )}

      {tagManagerOpen && (
        <TagManager
          boardId={boardId}
          tags={tags}
          onChanged={loadBoard}
          onClose={() => setTagManagerOpen(false)}
        />
      )}

      {membersOpen && (
        <MembersModal
          boardId={boardId}
          members={members}
          isOwner={isOwner}
          currentUserId={user?.id}
          onChanged={loadBoard}
          onClose={() => setMembersOpen(false)}
        />
      )}

      {editBoardOpen && (
        <Modal
          title="Edit board"
          onClose={() => setEditBoardOpen(false)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setEditBoardOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleBoardSave}>
                Save
              </button>
            </>
          }
        >
          <form className="form" onSubmit={handleBoardSave}>
            <label className="field">
              <span>Board name</span>
              <input
                autoFocus
                value={boardForm.title}
                onChange={(event) =>
                  setBoardForm((prev) => ({ ...prev, title: event.target.value }))
                }
                required
              />
            </label>
            <label className="field">
              <span>Description</span>
              <textarea
                rows={3}
                value={boardForm.description}
                onChange={(event) =>
                  setBoardForm((prev) => ({ ...prev, description: event.target.value }))
                }
              />
            </label>
          </form>
        </Modal>
      )}
    </main>
  );
}
