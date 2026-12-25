import { useId, useState } from 'react';

const eye = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const eyeOff = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;

/** Labelled input with an inline message. type="password" gets a show/hide button. Extra props go to <input>. */
export default function TextField({ label, error, hint, type = 'text', ...props }) {
    const id = useId();
    const [show, setShow] = useState(false);
    const pw = type === 'password';
    const msg = error || hint;
    return (
        <div className="cq-field">
            <label className="cq-label" htmlFor={id}>{label}</label>
            <div className={`cq-input-wrap${pw ? ' cq-has-toggle' : ''}`}>
                <input id={id} className="cq-input" type={pw && show ? 'text' : type}
                    aria-invalid={error ? 'true' : undefined} aria-describedby={msg ? `${id}-msg` : undefined} {...props} />
                {pw && (
                    <button type="button" className="cq-toggle" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>
                        {show ? eyeOff : eye}
                    </button>
                )}
            </div>
            {msg && <div id={`${id}-msg`} className={`cq-msg${error ? ' err' : ''}`} role={error ? 'alert' : undefined}>{msg}</div>}
        </div>
    );
}