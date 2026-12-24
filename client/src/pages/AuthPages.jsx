import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

function AuthForm({ mode }) {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const isRegister = mode === 'register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [show, setShow] = useState(false);

  if (user) return <Navigate to="/account" replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await (isRegister ? register : login)(email, password); nav('/account'); }
    catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="page narrow">
      <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
      <form className="panel" onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">Password</label>
          <div className="pw">
            <input id="pw" type={show ? 'text' : 'password'} required minLength={isRegister ? 10 : 1} maxLength={128}
                   autoComplete={isRegister ? 'new-password' : 'current-password'} value={password}
                   onChange={(e) => setPassword(e.target.value)} aria-describedby="pw-hint" />
            <button type="button" className="link" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
          </div>
          {isRegister && <p id="pw-hint" className="hint">At least 10 characters, with a letter and a number.</p>}
        </div>
        {error && (
          <div className="alert" role="alert">
            {error.message}
            {error.details?.map((d) => <div key={d.field} className="small">• {d.field}: {d.message}</div>)}
          </div>
        )}
        <button className="btn block" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
        <p className="muted center small">
          {isRegister ? <>Already registered? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
        </p>
      </form>
    </div>
  );
}
export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
