import { useCallback, useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../models/placesApi.js';

/** Debounced search-as-you-type state. Stale requests are aborted; repeated queries come from a cache. */
export function usePlaceSearch({ bias, minChars = 3, delay = 300 } = {}) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const picked = useRef('');           // text we set ourselves after a pick: do not search for it
    const cache = useRef(new Map());
    const biasRef = useRef(bias);
    biasRef.current = bias;

    useEffect(() => {
        const q = query.trim();
        if (q === picked.current) return undefined;
        setError('');
        if (q.length < minChars) { setResults([]); setLoading(false); return undefined; }
        const hit = cache.current.get(q.toLowerCase());
        if (hit) { setResults(hit); setLoading(false); return undefined; }

        setLoading(true);
        const ctl = new AbortController();
        const t = setTimeout(async () => {
            try {
                const r = await searchPlaces(q, { bias: biasRef.current, signal: ctl.signal });
                cache.current.set(q.toLowerCase(), r);
                setResults(r);
            } catch (e) {
                if (e.name === 'AbortError') return;
                setResults([]);
                setError(e.message);
            }
            setLoading(false);
        }, delay);
        return () => { clearTimeout(t); ctl.abort(); };
    }, [query, minChars, delay]);

    const onChange = useCallback((v) => { picked.current = ''; setQuery(v); }, []);
    const pick = useCallback((text) => { picked.current = text.trim(); setQuery(text); setResults([]); }, []);
    const reset = useCallback(() => { picked.current = ''; setQuery(''); setResults([]); setError(''); }, []);

    return { query, onChange, pick, reset, results, loading, error, searched: query.trim().length >= minChars };
}