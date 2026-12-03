import { useEffect, useRef, useState } from 'react';
import TaskCard from './TaskCard.jsx';

export default function Column({
  column,
  tasks,
  visibleTasks,
  draggingId,
  isDoneColumn,
  canMoveLeft,
  canMoveRight,
  onMoveColumn,
  onQuickAddTask,
  onAddTask,
  onEditTask,
  onEditColumn,
  onDeleteColumn,
  onDragStart,
  onDragEnd,
  onDropAt,
  onDropToEnd,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const handleDragOver = (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setDragOver(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragOver(false);
    onDropToEnd(column.id);
  };

  const handleQuickSubmit = async (event) => {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) {
      setQuickError('Task title is required');
      return;
    }

    setQuickSaving(true);
    setQuickError('');
    try {
      await onQuickAddTask(column.id, title);
      setQuickTitle('');
    } catch (err) {
      setQuickError(err.message);
    } finally {
      setQuickSaving(false);
    }
  };

  return (
    <section
      className={`column${dragOver ? ' drop-target' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="column-head">
        <span className="column-title">
          {column.title}
          <span className="column-count">{tasks.length}</span>
        </span>
        <div className="column-actions" ref={menuRef}>
          <button
            className="icon-btn"
            title="Move column left"
            aria-label="Move column left"
            onClick={() => onMoveColumn(-1)}
            disabled={!canMoveLeft}
          >
            ←
          </button>
          <button
            className="icon-btn"
            title="Move column right"
            aria-label="Move column right"
            onClick={() => onMoveColumn(1)}
            disabled={!canMoveRight}
          >
            →
          </button>
          <button
            className="icon-btn"
            title="Add task"
            aria-label="Add task"
            onClick={() => onAddTask(column.id)}
          >
            +
          </button>
          <button
            className="icon-btn"
            title="Column options"
            aria-label="Column options"
            onClick={() => setMenuOpen((open) => !open)}
          >
            ⋯
          </button>
          {menuOpen && (
            <div className="menu">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  onEditColumn(column);
                }}
              >
                Rename column
              </button>
              <button
                className="danger-text"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteColumn(column);
                }}
              >
                Delete column
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="column-body">
        {visibleTasks.length === 0 ? (
          <div className="column-empty">
            {tasks.length === 0 ? 'Drop tasks here' : 'No matching tasks'}
          </div>
        ) : (
          visibleTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              isDragging={draggingId === task.id}
              isDoneColumn={isDoneColumn}
              onEdit={onEditTask}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDropAt={onDropAt}
            />
          ))
        )}
      </div>

      <form className="column-quick-add" onSubmit={handleQuickSubmit}>
        <input
          value={quickTitle}
          onChange={(event) => setQuickTitle(event.target.value)}
          placeholder="Add a task…"
          aria-label={`Add a task to ${column.title}`}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={quickSaving}>
          {quickSaving ? 'Adding…' : 'Add'}
        </button>
        {quickError && <p className="quick-add-error">{quickError}</p>}
      </form>
    </section>
  );
}
