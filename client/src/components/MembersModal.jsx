import { useState } from 'react';
import { api } from '../api';
import Modal from './Modal.jsx';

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

export default function MembersModal({
  boardId,
  members,
  isOwner,
  currentUserId,
  onChanged,
  onClose,
}) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [inviting, setInviting] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const handleInvite = async (event) => {
    event.preventDefault();
    const value = email.trim();
    if (!value) return;

    setInviting(true);
    setError('');
    try {
      await api.addMember(boardId, { email: value });
      setEmail('');
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (member) => {
    setRemovingId(member.id);
    setError('');
    try {
      await api.removeMember(boardId, member.id);
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Modal title="Board members" onClose={onClose}>
      <div className="member-list">
        {members.map((member) => (
          <div className="member-row" key={member.id}>
            <span className="member-avatar" aria-hidden="true">
              {initialsOf(member.name)}
            </span>
            <div className="member-info">
              <span className="member-name">
                {member.name}
                {String(member.id) === String(currentUserId) && (
                  <span className="member-you"> (you)</span>
                )}
              </span>
              <span className="muted small">{member.email}</span>
            </div>
            <span className={`role-badge role-${member.role}`}>{member.role}</span>
            {isOwner && member.role !== 'owner' && (
              <button
                className="btn btn-danger-ghost btn-sm"
                onClick={() => handleRemove(member)}
                disabled={removingId !== null}
              >
                {removingId === member.id ? 'Removing…' : 'Remove'}
              </button>
            )}
          </div>
        ))}
      </div>

      {isOwner ? (
        <form className="member-add-form" onSubmit={handleInvite}>
          <label className="field">
            <span>Invite by email</span>
            <div className="member-add-controls">
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="teammate@example.com"
                required
              />
              <button className="btn btn-primary" type="submit" disabled={inviting}>
                {inviting ? 'Adding…' : 'Add member'}
              </button>
            </div>
          </label>
        </form>
      ) : (
        <p className="muted small member-note">
          Only the board owner can invite or remove members.
        </p>
      )}

      {error && <div className="form-error">{error}</div>}
    </Modal>
  );
}
