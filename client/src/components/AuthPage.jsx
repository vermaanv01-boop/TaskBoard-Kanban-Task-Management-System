import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage({ initialMode = 'login', onBack }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register');
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(form.name.trim(), form.email.trim(), form.password);
      } else {
        await login(form.email.trim(), form.password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        {onBack && (
          <button className="auth-back" type="button" onClick={onBack}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-5-5 5 5 5" /></svg>
            Back to home
          </button>
        )}
        <div className="auth-brand">
          <span className="brand-mark large" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>TaskBoard</span>
        </div>
        <p className="auth-hero-eyebrow">Your work, beautifully organized</p>
        <h1>Organize work.<br />Achieve more.</h1>
        <p className="auth-hero-lead">
          A calm Kanban workspace for planning projects, tracking progress, and helping your team
          move from idea to done.
        </p>
        <ul className="auth-points">
          <li>Boards and columns for every project</li>
          <li>Priorities, due dates, labels, and search</li>
          <li>Assignments and comments for teamwork</li>
          <li>Clean, responsive light and dark themes</li>
        </ul>
        <div className="auth-hero-note">
          <div className="auth-hero-avatars" aria-hidden="true">
            <span>AL</span><span>MR</span><span>SK</span>
          </div>
          <span>Trusted by teams who like clarity.</span>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          {onBack && (
            <button className="auth-back auth-back-mobile" type="button" onClick={onBack}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-5-5 5 5 5" /></svg>
              Home
            </button>
          )}
          <p className="auth-card-kicker">{isRegister ? 'Get started' : 'Welcome back'}</p>
          <h2>{isRegister ? 'Create your account' : 'Log in to TaskBoard'}</h2>
          <p className="muted">
            {isRegister
              ? 'Start planning your work in less than a minute.'
              : 'Pick up right where you left off.'}
          </p>

          <form onSubmit={handleSubmit} className="form">
            {isRegister && (
              <label className="field">
                <span>Name</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={update('name')}
                  placeholder="Ada Lovelace"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={update('email')}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={update('password')}
                placeholder={isRegister ? 'At least 6 characters' : 'Your password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                minLength={isRegister ? 6 : undefined}
              />
            </label>

            {error && <div className="form-error">{error}</div>}

            <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button className="link-btn" onClick={switchMode} type="button">
              {isRegister ? 'Log in' : 'Sign up'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
