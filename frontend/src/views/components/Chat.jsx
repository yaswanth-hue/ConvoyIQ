import { useEffect, useRef, useState } from 'react';
import { tripApi } from '../../models/tripApi.js';
import { eventText } from '../../utils/format.js';

const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function Chat({ tripId, selfId, messages, events, primary, visible }) {
    const [text, setText] = useState('');
    const [rec, setRec] = useState(false);
    const [error, setError] = useState('');
    const recorder = useRef(null);
    const end = useRef(null);

    // chat messages and convoy updates in one timeline (signal lost/online entries are left out)
    const rows = [
        ...messages.map((m) => ({ ts: m.ts, m })),
        ...events.map((e) => ({ ts: e.ts, v: eventText(e, primary) })).filter((r) => r.v && !/signal|online/i.test(r.v.text)),
    ].sort((a, b) => a.ts - b.ts);

    useEffect(() => { if (visible) end.current?.scrollIntoView({ block: 'nearest' }); }, [rows.length, visible]);
    useEffect(() => () => recorder.current?.state === 'recording' && recorder.current.stop(), []);

    const send = (body) => tripApi.sendMessage(tripId, body).then(() => { setError(''); return true; })
        .catch((e) => { setError(e.message); return false; });

    const sendText = async () => {
        const t = text.trim();
        if (t && await send({ text: t })) setText('');
    };

    const record = async () => {
        if (rec) { recorder.current.stop(); return; }
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch { setError('Cannot use the microphone. Allow it in the browser (needs https or localhost).'); return; }
        const r = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
        const chunks = [];
        const started = Date.now();
        const limit = setTimeout(() => r.state === 'recording' && r.stop(), 60000);
        r.ondataavailable = (e) => chunks.push(e.data);
        r.onstop = () => {
            clearTimeout(limit);
            stream.getTracks().forEach((t) => t.stop());
            setRec(false);
            const reader = new FileReader();
            reader.onload = () => send({ audio: reader.result, durationS: (Date.now() - started) / 1000 });
            reader.readAsDataURL(new Blob(chunks, { type: r.mimeType }));
        };
        recorder.current = r;
        r.start();
        setRec(true);
    };

    return (
        <section className="chat">
            {!rows.length && <p className="sub">No messages yet. Say hello to your convoy.</p>}
            <ul>
                {rows.map(({ ts, m, v }, i) => (m ? (
                    <li key={`m${m.id}`} className={m.userId === selfId ? 'msg mine' : 'msg'}>
                        <span className="sub">{m.userId === selfId ? 'You' : m.name} · {time(ts)}</span>
                        {m.audio ? <audio controls preload="metadata" src={m.audio} aria-label={`Voice message, ${m.durationS} seconds`} /> : <span>{m.text}</span>}
                    </li>
                ) : <li key={`e${ts}-${i}`} className="update">{v.text} · {time(ts)}</li>))}
            </ul>
            <div ref={end} />
            <div className="composer">
                {error && <div className="error" role="alert">{error}</div>}
                <input value={text} maxLength={500} placeholder="Message" aria-label="Message"
                    onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendText()} />
                <button className={rec ? 'stop' : ''} onClick={record} aria-label={rec ? 'Stop and send' : 'Record voice message'}>{rec ? '■ Send' : '🎙'}</button>
                <button className="primary" onClick={sendText} disabled={!text.trim()}>Send</button>
            </div>
        </section>
    );
}