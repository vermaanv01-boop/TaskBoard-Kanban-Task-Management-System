import { useEffect, useState } from 'react';
import { api } from '../api';
import Modal from './Modal.jsx';

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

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

function formatTimestamp(value) {
  if (!value) return '';
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function TaskModal({
  mode,
  task,
  columns,
  tags,
  members = [],
  currentUserId,
  defaultColumnId,
  onClose,
  onSaved,
  onDeleted,
}) {
  const [form, setForm] = useState(() => ({
    title: task?.title || '',
    description: task?.description || '',
    priority: task?.priority || 'medium',
    due_date: task?.due_date || '',
    columnId: task?.column_id || defaultColumnId || columns[0]?.id || '',
    assigneeId:
      task?.assignee_id !== undefined && task?.assignee_id !== null
        ? String(task.assignee_id)
        : task?.assignee?.id
          ? String(task.assignee.id)
          : '',
    tagIds: task?.tags?.map((tag) => tag.id) || [],
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(mode === 'edit');
  const [commentsError, setCommentsError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);

  useEffect(() => {
    if (mode !== 'edit' || !task?.id) {
      setCommentsLoading(false);
      return undefined;
    }

    let active = true;
    setCommentsLoading(true);
    setCommentsError('');
    api
      .getTask(task.id)
      .then((data) => {
        if (!active) return;
        setComments(data?.task?.comments || []);
      })
      .catch((err) => {
        if (active) setCommentsError(err.message);
      })
      .finally(() => {
        if (active) setCommentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, task?.id]);

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const toggleTag = (tagId) => {
    setForm((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(tagId)
        ? prev.tagIds.filter((id) => id !== tagId)
        : [...prev.tagIds, tagId],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setError('Task title is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        due_date: form.due_date || null,
        assigneeId: form.assigneeId === '' ? null : Number(form.assigneeId),
        tagIds: form.tagIds,
      };

      if (mode === 'create') {
        const data = await api.createTask({ ...payload, columnId: form.columnId });
        onSaved(data.task, 'create');
      } else {
        const data = await api.updateTask(task.id, payload);
        let savedTask = data.task;
        if (String(form.columnId) !== String(task.column_id)) {
          const moved = await api.moveTask(task.id, {
            columnId: Number(form.columnId),
            position: 999999,
          });
          savedTask = { ...savedTask, ...moved.task };
        }
        onSaved(savedTask, 'edit');
      }
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await api.deleteTask(task.id);
      onDeleted(task.id);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const handleCommentSubmit = async (event) => {
    event.preventDefault();
    const content = commentText.trim();
    if (!content) {
      setCommentsError('Comment cannot be empty');
      return;
    }

    setCommentSubmitting(true);
    setCommentsError('');
    try {
      const data = await api.createComment(task.id, { content });
      setComments((prev) => [...prev, data.comment]);
      setCommentText('');
    } catch (err) {
      setCommentsError(err.message);
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleCommentDelete = async (commentId) => {
    setDeletingCommentId(commentId);
    setCommentsError('');
    try {
      await api.deleteComment(commentId);
      setComments((prev) => prev.filter((comment) => comment.id !== commentId));
    } catch (err) {
      setCommentsError(err.message);
    } finally {
      setDeletingCommentId(null);
    }
  };

  const footer = confirmDelete ? (
    <>
      <span className="confirm-label">Delete this task?</span>
      <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
        Cancel
      </button>
      <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>
        Delete
      </button>
    </>
  ) : (
    <>
      {mode === 'edit' && (
        <button className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      )}
      <div className="footer-spacer" />
      <button className="btn btn-ghost" onClick={onClose}>
        Cancel
      </button>
      <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
        {saving ? 'Saving…' : mode === 'create' ? 'Create task' : 'Save changes'}
      </button>
    </>
  );

  return (
    <Modal
      title={mode === 'create' ? 'New task' : 'Edit task'}
      onClose={onClose}
      footer={footer}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Title</span>
          <input
            autoFocus
            value={form.title}
            onChange={update('title')}
            placeholder="What needs to be done?"
            required
          />
        </label>

        <label className="field">
          <span>Description</span>
          <textarea
            value={form.description}
            onChange={update('description')}
            placeholder="Add more detail…"
            rows={4}
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>Priority</span>
            <select value={form.priority} onChange={update('priority')}>
              {PRIORITIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Due date</span>
            <input type="date" value={form.due_date} onChange={update('due_date')} />
          </label>

          <label className="field">
            <span>Assignee</span>
            <select value={form.assigneeId} onChange={update('assigneeId')}>
              <option value="">Unassigned</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>

          {columns.length > 0 && (
            <label className="field">
              <span>Column</span>
              <select value={form.columnId} onChange={update('columnId')}>
                {columns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="field">
          <span>Labels</span>
          {tags.length === 0 ? (
            <p className="muted small">No labels yet. Create labels from the board toolbar.</p>
          ) : (
            <div className="tag-picker">
              {tags.map((tag) => {
                const selected = form.tagIds.includes(tag.id);
                return (
                  <button
                    type="button"
                    key={tag.id}
                    className={`tag tag-selectable${selected ? ' selected' : ''}`}
                    style={{
                      color: tag.color,
                      borderColor: `${tag.color}${selected ? '' : '55'}`,
                      background: selected ? `${tag.color}2e` : `${tag.color}14`,
                    }}
                    onClick={() => toggleTag(tag.id)}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && <div className="form-error">{error}</div>}
      </form>

      {mode === 'edit' && (
        <section className="comments-section">
          <div className="comments-head">
            <h3>Comments</h3>
            {!commentsLoading && <span className="comments-count">{comments.length}</span>}
          </div>

          {commentsLoading ? (
            <div className="comments-state">
              <div className="spinner small-spinner" />
              <span>Loading comments…</span>
            </div>
          ) : (
            <>
              {comments.length === 0 ? (
                <p className="muted small">No comments yet. Start the conversation.</p>
              ) : (
                <div className="comment-list">
                  {comments.map((comment) => {
                    const authorName = comment.author_name || comment.author?.name || 'Unknown';
                    const isOwn = String(comment.user_id) === String(currentUserId);
                    return (
                      <article className="comment" key={comment.id}>
                        <span className="comment-avatar">{initialsOf(authorName)}</span>
                        <div className="comment-body">
                          <div className="comment-head">
                            <span className="comment-author">{authorName}</span>
                            <time className="comment-time" dateTime={comment.created_at}>
                              {formatTimestamp(comment.created_at)}
                            </time>
                            {isOwn && (
                              <button
                                type="button"
                                className="comment-delete"
                                onClick={() => handleCommentDelete(comment.id)}
                                disabled={deletingCommentId === comment.id}
                              >
                                {deletingCommentId === comment.id ? 'Deleting…' : 'Delete'}
                              </button>
                            )}
                          </div>
                          <p className="comment-content">{comment.content}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {commentsError && <div className="form-error">{commentsError}</div>}

          <form className="comment-form" onSubmit={handleCommentSubmit}>
            <label className="field">
              <span>Add a comment</span>
              <textarea
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder="Write a comment…"
                rows={3}
              />
            </label>
            <div className="comment-form-actions">
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={commentSubmitting || !commentText.trim()}
              >
                {commentSubmitting ? 'Posting…' : 'Post comment'}
              </button>
            </div>
          </form>
        </section>
      )}
    </Modal>
  );
}
