import { useEffect, useId, useRef, useState } from 'react';
import { usePlaceSearch } from '../../controllers/usePlaceSearch.js';

/**
 * Search box with a live dropdown (like maps and delivery apps). Calls onSelect(place) when a row is chosen;
 * place = { name, detail, short, label, lat, lng }. clearOnSelect empties the box afterwards.
 */
export default function PlaceSearch({ placeholder = 'Search a place', bias, onSelect, clearOnSelect = false, disabled = false }) {
    const s = usePlaceSearch({ bias });
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const box = useRef(null);
    const list = useRef(null);
    const listId = useId();

    useEffect(() => {
        const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', away);
        document.addEventListener('touchstart', away);
        return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); };
    }, []);

    useEffect(() => { setActive(-1); }, [s.results]);
    useEffect(() => { if (open) list.current?.scrollIntoView({ block: 'nearest' }); }, [open, s.results, s.loading]);

    const choose = (p) => {
        setOpen(false);
        if (clearOnSelect) s.reset(); else s.pick(p.label);
        onSelect(p);
    };

    const onKeyDown = (e) => {
        const n = s.results.length;
        if (e.key === 'ArrowDown' && n) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % n); }
        else if (e.key === 'ArrowUp' && n) { e.preventDefault(); setOpen(true); setActive((a) => (a <= 0 ? n - 1 : a - 1)); }
        else if (e.key === 'Enter') {
            e.preventDefault(); // never submit a surrounding form from the search box
            const p = s.results[active >= 0 ? active : 0];
            if (open && p) choose(p);
        } else if (e.key === 'Escape') setOpen(false);
    };

    const showList = open && s.query.trim().length >= 3;
    return (
        <div className="ps" ref={box}>
            <input
                value={s.query}
                disabled={disabled}
                placeholder={placeholder}
                autoComplete="off"
                role="combobox"
                aria-expanded={showList}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                onChange={(e) => { s.onChange(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onKeyDown={onKeyDown}
            />
            {s.query && <button type="button" className="ps-clear" aria-label="Clear" onClick={() => { s.reset(); setOpen(false); }}>✕</button>}
            {showList && (
                <ul className="ps-list" id={listId} role="listbox" ref={list}>
                    {s.results.map((p, i) => (
                        <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                            <button
                                type="button"
                                className={i === active ? 'on' : ''}
                                onMouseEnter={() => setActive(i)}
                                onClick={() => choose(p)}
                            >
                                <span className="ps-pin">📍</span>
                                <span className="grow"><b>{p.name}</b>{p.detail && <span className="muted small ps-detail">{p.detail}</span>}</span>
                            </button>
                        </li>
                    ))}
                    {s.loading && <li className="ps-note muted small">Searching…</li>}
                    {!s.loading && s.error && <li className="ps-note error">{s.error}</li>}
                    {!s.loading && !s.error && s.searched && !s.results.length && <li className="ps-note muted small">No places found</li>}
                </ul>
            )}
        </div>
    );
}