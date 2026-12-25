import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../controllers/AuthContext.jsx';
import { validateLogin } from '../../utils/validate.js';
import AuthShell from '../components/AuthShell.jsx';
import TextField from '../components/ui/TextField.jsx';
import Button from '../components/ui/Button.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const form = useRef(null);
  const [f, setF] = useState({ email: '', password: '' });
  const [seen, setSeen] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const errors = validateLogin(f);
  const show = (k) => (seen[k] ? errors[k] : undefined);
  const bind = (k) => ({
    name: k, value: f[k], error: show(k),
    onChange: (e) => { setF({ ...f, [k]: e.target.value }); setErr(''); },
    onBlur: () => setSeen({ ...seen, [k]: true }),
  });

  const submit = async (e) => {
    e.preventDefault();
    setSeen({ email: true, password: true });
    const first = Object.keys(errors)[0];
    if (first) { form.current.elements[first].focus(); return; }
    setBusy(true); setErr('');
    try { await login(f.email.trim(), f.password); nav('/', { viewTransition: true }); }
    catch (ex) { setErr(ex.message || 'Could not sign in. Try again.'); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell pageTitle="Sign in" title="Welcome back" subtitle="Sign in to rejoin your convoy."
      footer={<>New to ConvoyIQ? <Link className="cq-link" to="/signup" viewTransition>Create an account</Link></>}>
      <form ref={form} onSubmit={submit} noValidate>
        {err && <div className="cq-alert" role="alert">{err}</div>}
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" autoFocus {...bind('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" placeholder="Your password" {...bind('password')} />
        <Button block loading={busy} type="submit">{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </AuthShell>
  );
}