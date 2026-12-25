import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../controllers/AuthContext.jsx';
import { passwordStrength, validateSignup } from '../../utils/validate.js';
import AuthShell from '../components/AuthShell.jsx';
import TextField from '../components/ui/TextField.jsx';
import Button from '../components/ui/Button.jsx';

function Meter({ password }) {
    const { score, label } = passwordStrength(password);
    if (!password) return null;
    return (
        <div className={`cq-meter lvl-${score}`} aria-live="polite">
            <div>{[1, 2, 3, 4].map((i) => <span key={i} className={i <= score ? 'on' : ''} />)}</div>
            <small>{label}</small>
        </div>
    );
}

export default function SignupPage() {
    const { user, register } = useAuth();
    const nav = useNavigate();
    const form = useRef(null);
    const [f, setF] = useState({ name: '', email: '', password: '' });
    const [seen, setSeen] = useState({});
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    if (user) return <Navigate to="/" replace />;

    const errors = validateSignup(f);
    const show = (k) => (seen[k] ? errors[k] : undefined);
    const bind = (k) => ({
        name: k, value: f[k], error: show(k),
        onChange: (e) => { setF({ ...f, [k]: e.target.value }); setErr(''); },
        onBlur: () => setSeen({ ...seen, [k]: true }),
    });

    const submit = async (e) => {
        e.preventDefault();
        setSeen({ name: true, email: true, password: true });
        const first = Object.keys(errors)[0];
        if (first) { form.current.elements[first].focus(); return; }
        setBusy(true); setErr('');
        try { await register(f.name.trim(), f.email.trim(), f.password); nav('/', { viewTransition: true }); }
        catch (ex) { setErr(ex.message || 'Could not create your account. Try again.'); }
        finally { setBusy(false); }
    };

    return (
        <AuthShell pageTitle="Create account" title="Create your account" subtitle="Start a trip or join one in under a minute."
            footer={<>Already have an account? <Link className="cq-link" to="/login" viewTransition>Sign in</Link></>}>
            <form ref={form} onSubmit={submit} noValidate>
                {err && <div className="cq-alert" role="alert">{err}</div>}
                <TextField label="Your name" autoComplete="name" autoCapitalize="words" placeholder="Name your friends will see" autoFocus {...bind('name')} />
                <TextField label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" {...bind('email')} />
                <TextField label="Password" type="password" autoComplete="new-password" placeholder="At least 6 characters" hint={!show('password') && !f.password ? 'Use 6 or more characters.' : undefined} {...bind('password')} />
                <Meter password={f.password} />
                <Button block loading={busy} type="submit">{busy ? 'Creating account…' : 'Create account'}</Button>
            </form>
        </AuthShell>
    );
}