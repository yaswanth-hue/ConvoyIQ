export default function Button({ loading, variant = 'primary', block, className = '', children, ...p }) {
    return (
        <button className={`cq-btn cq-btn-${variant}${block ? ' cq-btn-block' : ''} ${className}`} aria-busy={loading || undefined} {...p} disabled={loading || p.disabled}>
            {loading && <span className="cq-spin" aria-hidden="true" />}
            <span>{children}</span>
        </button>
    );
}