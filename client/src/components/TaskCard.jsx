import { useState } from 'react';
import { isTaskOverdue } from '../utils/task.js';

const PRIORITY_LABEL = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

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

export default function TaskCard({
  task,
  onEdit,
  onDragStart,
  onDragEnd,
  onDropAt,
  isDragging,
  isDoneColumn = false,
}) {
  const [dragOver, setDragOver] = useState(false);
  const overdue = isTaskOverdue(task.due_date, { isDone: isDoneColumn });
  const handleDragStart = (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(task.id));
    onDragStart(task);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setDragOver(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    onDropAt(task, after);
  };

  return (
    <article
      className={`task-card${isDragging ? ' is-dragging' : ''}${overdue ? ' overdue' : ''}${
        dragOver ? ' drop-target' : ''
      }`}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={() => {
        setDragOver(false);
        onDragEnd();
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => onEdit(task)}
    >
      <div className="task-card-head">
        <span className={`priority priority-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
        <div className="task-card-meta">
          {task.due_date && (
            <span className={`due-date${overdue ? ' overdue' : ''}`}>
              {overdue ? '⚠ ' : ''}
              {formatDate(task.due_date)}
            </span>
          )}
          {task.assignee && (
            <span
              className="task-assignee"
              title={`Assigned to ${task.assignee.name}`}
              aria-label={`Assigned to ${task.assignee.name}`}
            >
              {initialsOf(task.assignee.name)}
            </span>
          )}
        </div>
      </div>

      <h4 className="task-title">{task.title}</h4>

      {task.description && <p className="task-desc">{task.description}</p>}

      {task.tags?.length > 0 && (
        <div className="task-tags">
          {task.tags.map((tag) => (
            <span
              key={tag.id}
              className="tag"
              style={{
                color: tag.color,
                borderColor: `${tag.color}55`,
                background: `${tag.color}1f`,
              }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
