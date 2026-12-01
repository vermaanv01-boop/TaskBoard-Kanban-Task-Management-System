import { useState } from 'react';
import Modal from './Modal.jsx';

export default function ColumnModal({ mode, column, onClose, onSaved, onDelete }) {
  const [title, setTitle] = useState(column?.title || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Column title is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSaved(title.trim(), column);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await onDelete(column);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const footer = confirmDelete ? (
    <>
      <span className="confirm-label">Delete column and its tasks?</span>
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
          Delete column
        </button>
      )}
      <div className="footer-spacer" />
      <button className="btn btn-ghost" onClick={onClose}>
        Cancel
      </button>
      <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
        {saving ? 'Saving…' : mode === 'create' ? 'Add column' : 'Save'}
      </button>
    </>
  );

  return (
    <Modal
      title={mode === 'create' ? 'New column' : 'Rename column'}
      onClose={onClose}
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Column name</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. In Review"
            required
          />
        </label>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Modal>
  );
}
