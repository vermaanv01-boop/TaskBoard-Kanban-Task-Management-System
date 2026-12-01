import { useEffect, useRef, useState } from 'react';
import TaskCard from './TaskCard.jsx';

export default function Column({
  column,
  tasks,
  visibleTasks,
  draggingId,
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
  };

  const handleDrop = (event) => {
    event.preventDefault();
    onDropToEnd(column.id);
  };

  return (
    <section className="column" onDragOver={handleDragOver} onDrop={handleDrop}>
      <header className="column-head">
        <span className="column-title">
          {column.title}
          <span className="column-count">{tasks.length}</span>
        </span>
        <div className="column-actions" ref={menuRef}>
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
              onEdit={onEditTask}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDropAt={onDropAt}
            />
          ))
        )}
      </div>

      <button className="column-add" onClick={() => onAddTask(column.id)}>
        + Add task
      </button>
    </section>
  );
}
