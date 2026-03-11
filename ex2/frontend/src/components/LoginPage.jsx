import { useState } from 'react';

export default function LoginPage({ onLogin }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      await onLogin(user, pass);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-overlay">
      <div className="login-card">
        <div className="login-logo">
          <span className="shield">🛡️</span>
          <h1>Salutary Data Portal</h1>
          <p>Internal Use Only — Authorised Personnel Only</p>
        </div>
        <div className="login-notice">
          ⚠️ This system contains confidential contact data. Unauthorised access is prohibited.
        </div>
        <label>Domain Username</label>
        <input
          type="text"
          placeholder="e.g. john.doe"
          autoComplete="username"
          value={user}
          onChange={e => setUser(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSubmit()}
        />
        <label>Password</label>
        <input
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          value={pass}
          onChange={e => setPass(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSubmit()}
        />
        <button className="btn-login" onClick={handleSubmit} disabled={loading}>
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
        <div className="login-error">{error}</div>
      </div>
    </div>
  );
}
