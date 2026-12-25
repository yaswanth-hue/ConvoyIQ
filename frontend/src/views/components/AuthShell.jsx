import { useEffect } from 'react';

export function Logo() {
    return (
        <div className="cq-logo" aria-label="ConvoyIQ">
            <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
                <rect width="32" height="32" rx="9" fill="#cd6e30" />
                <path d="M6 22c5 0 5-8 10-8s5-5 10-5" fill="none" stroke="#112024" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="8" cy="22" r="2.6" fill="#112024" /><circle cx="24" cy="9" r="2.6" fill="#112024" />
            </svg>
            <span>Convoy<b>IQ</b></span>
        </div>
    );
}

const feats = ['Live map of every vehicle in your group', 'Alerts when someone falls behind, not when GPS jitters', 'Traffic-aware arrival times and one-tap regroup'];

function Art() {
    return (
        <svg className="cq-art" viewBox="0 0 600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <path className="cq-ridge b" d="M0 420V300l70-48 60 36 90-92 80 70 70-46 110 90 120-60v170z" />
            <path className="cq-ridge a" d="M0 420V340l90-40 80 30 100-60 90 50 80-34 160 70v64z" />
            <path className="cq-route" d="M-10 330C110 330 130 230 250 236S420 150 610 110" />
            {[[120, 281, 0], [252, 236, 0.4], [359, 213, 0.8]].map(([x, y, d], i) => (
                <g key={i} className="cq-dot" style={{ '--d': `${d}s` }}>
                    <circle className="ring" cx={x} cy={y} r="9" /><circle cx={x} cy={y} r="6" fill={i === 2 ? '#cd6e30' : '#628280'} />
                </g>
            ))}
            <path d="M557 123l-7-16a8 8 0 1 1 14 0z" fill="#dcc8aa" /><circle cx="557" cy="105" r="3" fill="#112024" />
        </svg>
    );
}

/** Shared frame for Login and Signup: brand panel on wide screens, compact logo on phones. */
export default function AuthShell({ title, subtitle, pageTitle, children, footer }) {
    useEffect(() => {
        document.documentElement.classList.add('cq-dark');
        document.title = `${pageTitle} · ConvoyIQ`;
        return () => { document.documentElement.classList.remove('cq-dark'); document.title = 'ConvoyIQ'; };
    }, [pageTitle]);
    return (
        <div className="cq-shell">
            <aside className="cq-brand" aria-hidden="true">
                <Logo />
                <h2>Keep every vehicle in sight.</h2>
                <p>One live map for the whole group, with alerts that fire only when someone really falls behind.</p>
                <ul className="cq-feats">{feats.map((f) => <li key={f}>{f}</li>)}</ul>
                <Art />
            </aside>
            <main className="cq-main">
                <div className="cq-compact cq-rise" style={{ '--i': 0 }}><Logo /></div>
                <section className="cq-card cq-rise" style={{ '--i': 1 }}>
                    <h1 className="cq-title">{title}</h1>
                    <p className="cq-sub">{subtitle}</p>
                    {children}
                </section>
                <p className="cq-foot cq-rise" style={{ '--i': 2 }}>{footer}</p>
            </main>
        </div>
    );
}