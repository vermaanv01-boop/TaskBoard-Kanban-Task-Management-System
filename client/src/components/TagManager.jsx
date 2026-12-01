import { useState } from 'react';
import { api } from '../api';
import Modal from './Modal.jsx';

const PRESET_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#64748b',
];

function TagRow({ tag, boardId, onChanged, onError }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      onError('Tag name is required');
      return;
    }
    setBusy(true);
    try {
      await api.updateTag(boardId, tag.id, { name: name.trim(), color });
      setEditing(false);
      onChanged();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteTag(boardId, tag.id);
      onChanged();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="tag-row editing">
        <input
          className="color-input"
          type="color"
          value={color}
          onChange={(event) => setColor(event.target.value)}
          title="Tag color"
        />
        <input
          className="tag-name-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && save()}
          autoFocus
        />
        <button className="btn btn-primary btn-sm" onClick={save} disabled={busy}>
          Save
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="tag-row">
      <span className="tag-swatch" style={{ background: tag.color }} />
      <span className="tag-row-name">{tag.name}</span>
      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
        Edit
      </button>
      <button className="btn btn-danger-ghost btn-sm" onClick={remove} disabled={busy}>
        Delete
      </button>
    </div>
  );
}

export default function TagManager({ boardId, tags, onChanged, onClose }) {
  const [form, setForm] = useState({ name: '', color: PRESET_COLORS[0] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Tag name is required');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.createTag(boardId, { name: form.name.trim(), color: form.color });
      setForm({ name: '', color: PRESET_COLORS[0] });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Manage labels" onClose={onClose}>
      <div className="tag-list">
        {tags.length === 0 ? (
          <p className="muted">No labels yet. Add one below.</p>
        ) : (
          tags.map((tag) => (
            <TagRow
              key={tag.id}
              tag={tag}
              boardId={boardId}
              onChanged={onChanged}
              onError={setError}
            />
          ))
        )}
      </div>

      <form className="tag-add-form" onSubmit={handleAdd}>
        <span className="tag-add-label">New label</span>
        <div className="tag-add-controls">
          <input
            className="color-input"
            type="color"
            value={form.color}
            onChange={(event) => setForm((prev) => ({ ...prev, color: event.target.value }))}
            title="Tag color"
          />
          <input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Label name"
          />
          <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
            Add
          </button>
        </div>
      </form>

      {error && <div className="form-error">{error}</div>}
    </Modal>
  );
}
