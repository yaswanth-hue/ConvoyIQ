import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../controllers/AuthContext.jsx';
import { Logo } from './AuthShell.jsx';

const back = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;

/** Frame for the signed-in pages: sticky top bar (logo + account, or back + title) and a centred content column. */
export default function AppShell({ pageTitle, title, backTo, wide, children }) {
    const { user, logout } = useAuth();
    useEffect(() => {
        document.documentElement.classList.add('cq-dark');
        document.title = `${pageTitle} · ConvoyIQ`;
        return () => { document.documentElement.classList.remove('cq-dark'); document.title = 'ConvoyIQ'; };
    }, [pageTitle]);
    return (
        <div className="cq-app">
            <header className="cq-top">
                <div className={`cq-top-in${backTo && !wide ? ' cq-narrow' : ''}`}>
                    {backTo ? (
                        <>
                            <Link className="cq-back" to={backTo} viewTransition aria-label="Back">{back}</Link>
                            <span className="cq-top-title">{title}</span>
                            <span className="cq-top-gap" />
                        </>
                    ) : (
                        <>
                            <Logo />
                            <div className="cq-user">
                                <span className="cq-avatar" aria-hidden="true">{(user.name || '?').trim().charAt(0).toUpperCase()}</span>
                                <span className="cq-uname">{user.name}</span>
                                <button className="cq-btn cq-btn-ghost cq-sm" onClick={logout}>Sign out</button>
                            </div>
                        </>
                    )}
                </div>
            </header>
            <main className="cq-wrap">{children}</main>
        </div>
    );
}