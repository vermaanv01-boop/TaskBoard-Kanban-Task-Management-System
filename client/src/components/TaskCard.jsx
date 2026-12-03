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

function isOverdue(value) {
  if (!value) return false;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date < today;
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

export default function TaskCard({ task, onEdit, onDragStart, onDragEnd, onDropAt, isDragging }) {
  const handleDragStart = (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(task.id));
    onDragStart(task);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    onDropAt(task, after);
  };

  return (
    <article
      className={`task-card${isDragging ? ' is-dragging' : ''}`}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={onDragEnd}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={() => onEdit(task)}
    >
      <div className="task-card-head">
        <span className={`priority priority-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
        <div className="task-card-meta">
          {task.due_date && (
            <span className={`due-date${isOverdue(task.due_date) ? ' overdue' : ''}`}>
              {isOverdue(task.due_date) ? '⚠ ' : ''}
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
