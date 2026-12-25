// Form checks shared by the Login and Signup pages. Messages are written for people, not developers.
export const emailOk = (v = '') => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export function validateLogin({ email, password }) {
    const e = {};
    if (!email.trim()) e.email = 'Enter your email';
    else if (!emailOk(email)) e.email = 'That email doesn’t look right';
    if (!password) e.password = 'Enter your password';
    return e;
}

export function validateSignup({ name, email, password }) {
    const e = {};
    if (name.trim().length < 2) e.name = 'Enter your name';
    if (!email.trim()) e.email = 'Enter your email';
    else if (!emailOk(email)) e.email = 'That email doesn’t look right';
    if (password.length < 6) e.password = 'Use at least 6 characters';
    return e;
}

/** Advice only (the server rule is 6+ characters). score 0 to 4. */
export function passwordStrength(p = '') {
    if (!p) return { score: 0, label: '' };
    let s = (p.length >= 6) + (p.length >= 10) + (/[a-z]/.test(p) && /[A-Z]/.test(p)) + /\d/.test(p) + /[^A-Za-z0-9]/.test(p);
    if (p.length < 6) s = Math.min(s, 1);
    s = Math.max(1, Math.min(4, s));
    return { score: s, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][s] };
}

/** Trip codes: letters and digits only, upper case, 6 characters (handles pasted text with spaces or dashes). */
export const normalizeCode = (v = '') => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const codeOk = (v = '') => normalizeCode(v).length === 6;

export function validateTripName(name = '') {
    const n = name.trim();
    if (n.length < 2) return 'Give your trip a name';
    if (n.length > 60) return 'Keep the name under 60 characters';
    return '';
}