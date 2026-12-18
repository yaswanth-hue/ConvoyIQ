import { useRef, useState } from 'react';
import { createRecognizer } from '../../utils/voice.js';

/** Push-to-talk. Passes the recognizer's alternatives to onCommand(alts: string[]). */
export default function VoiceControl({ onCommand }) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const rec = useRef(null);
  const supported = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!supported) return <button disabled title="Speech recognition is not available in this browser">🎤 Voice unavailable</button>;

  const start = () => {
    if (listening) { rec.current?.stop(); return; }
    const r = createRecognizer();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      const alts = Array.from(e.results[0]).map((a) => a.transcript);
      setHeard(alts[0]);
      onCommand(alts);
    };
    r.onerror = (e) => setHeard(`(${e.error})`);
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <div className="voice">
      <button className={listening ? 'primary pulse' : ''} onClick={start}>{listening ? '● Listening…' : '🎤 Voice command'}</button>
      {heard && <span className="muted small">heard: “{heard}”</span>}
    </div>
  );
}
