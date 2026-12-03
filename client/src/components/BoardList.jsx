import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from './Modal.jsx';

const BOARD_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

function BoardCard({ board, index, isOwner, onOpen, onRequestDelete }) {
  const color = BOARD_COLORS[index % BOARD_COLORS.length];
  return (
    <article className="board-card" onClick={() => onOpen(board.id)}>
      <div className="board-card-top">
        <span className="board-dot" style={{ background: color }} />
        <h3>{board.title}</h3>
        {isOwner && (
          <button
            className="icon-btn board-delete"
            title="Delete board"
            aria-label="Delete board"
            onClick={(event) => {
              event.stopPropagation();
              onRequestDelete(board);
            }}
          >
            🗑
          </button>
        )}
      </div>
      <p className="board-desc">{board.description || 'No description'}</p>
      <div className="board-columns">
        {board.columns.map((column) => (
          <span className="column-pill" key={column.column_id}>
            {column.title}
            <b>{column.task_count}</b>
          </span>
        ))}
      </div>
      <div className="board-card-foot">
        <div className="board-foot-left">
          <span className={`board-role board-role-${isOwner ? 'owner' : 'shared'}`}>
            {isOwner ? 'Owned' : 'Shared'}
          </span>
          <span className="muted">{board.taskCount} tasks</span>
        </div>
        <span className="board-open">Open →</span>
      </div>
    </article>
  );
}

export default function BoardList({ onOpen }) {
  const { user } = useAuth();
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', description: '' });
  const [deleting, setDeleting] = useState(null);

  const loadBoards = async () => {
    setLoading(true);
    try {
      const data = await api.listBoards();
      setBoards(data.boards);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBoards();
  }, []);

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    try {
      const data = await api.createBoard({
        title: form.title.trim(),
        description: form.description.trim(),
      });
      setShowCreate(false);
      setForm({ title: '', description: '' });
      onOpen(data.board.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await api.deleteBoard(deleting.id);
      setDeleting(null);
      setBoards((prev) => prev.filter((board) => board.id !== deleting.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Your boards</h1>
          <p className="muted">Pick a board to start planning, or create a new one.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          + New board
        </button>
      </div>

      {error && <div className="form-error">{error}</div>}

      {loading ? (
        <div className="empty-state">
          <div className="spinner" />
          <p>Loading boards…</p>
        </div>
      ) : boards.length === 0 ? (
        <div className="empty-state">
          <div className="empty-illustration" aria-hidden="true">
            ▦
          </div>
          <h2>No boards yet</h2>
          <p className="muted">Create your first board to start organizing tasks.</p>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + New board
          </button>
        </div>
      ) : (
        <div className="board-grid">
          {boards.map((board, index) => (
            <BoardCard
              key={board.id}
              board={board}
              index={index}
              isOwner={String(board.user_id) === String(user?.id)}
              onOpen={onOpen}
              onRequestDelete={setDeleting}
            />
          ))}
          <button className="board-card board-add" onClick={() => setShowCreate(true)}>
            <span>+</span>
            <span>Create board</span>
          </button>
        </div>
      )}

      {showCreate && (
        <Modal
          title="New board"
          onClose={() => setShowCreate(false)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleCreate}>
                Create board
              </button>
            </>
          }
        >
          <form onSubmit={handleCreate} className="form">
            <label className="field">
              <span>Board name</span>
              <input
                autoFocus
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="e.g. Product Launch"
                required
              />
            </label>
            <label className="field">
              <span>Description (optional)</span>
              <textarea
                value={form.description}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, description: event.target.value }))
                }
                placeholder="What is this board for?"
                rows={3}
              />
            </label>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal
          title="Delete board?"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button className="btn btn-danger" onClick={handleDelete}>
                Delete board
              </button>
            </>
          }
        >
          <p>
            <b>{deleting.title}</b> and all of its columns, tasks and labels will be permanently
            deleted.
          </p>
        </Modal>
      )}
    </main>
  );
}
