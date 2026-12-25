import { normalizeCode } from '../../../utils/validate.js';

/** Six boxes backed by one real input, so typing, pasting, deleting and mobile keyboards all behave normally. */
export default function CodeInput({ value, onChange, label = 'Trip code', length = 6, ...p }) {
    const next = Math.min(value.length, length - 1);
    return (
        <div className="cq-code">
            {Array.from({ length }, (_, i) => <i key={i} className={`${i === next ? 'on' : ''}${value[i] ? ' full' : ''}`}>{value[i] || ''}</i>)}
            <input value={value} onChange={(e) => onChange(normalizeCode(e.target.value))} aria-label={label}
                autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} {...p} />
        </div>
    );
}