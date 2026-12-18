/**
 * Voice commands (push-to-talk, Web Speech API; works in Chrome/Edge/Safari).
 * parseCommand is pure so it can be tested without a browser.
 *
 * Supported phrases:
 *   "add stop" / "add stop here" / "add stop called <name>"
 *   "who is behind" / "who's falling behind"
 *   "ETA" / "how long" / "when do we arrive"
 *   "regroup"
 *   "status" / "how is everyone"
 *   "mute" / "unmute"    (spoken alerts)
 *   "recenter"
 */
export function parseCommand(raw) {
  const t = String(raw || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;

  const m = t.match(/\badd (?:a )?stop(?: here)?(?: (?:called|named|for) (.+))?$/);
  if (m) return { intent: 'add_stop', name: m[1] ? m[1].trim() : null };

  if (/\bunmute\b|\bspeak alerts\b|\bturn on (?:voice|alerts)\b/.test(t)) return { intent: 'unmute' };
  if (/\bmute\b|\bsilence\b|\bstop (?:speaking|talking|alerts)\b/.test(t)) return { intent: 'mute' };
  if (/\bre ?group\b/.test(t)) return { intent: 'regroup' };
  if (/\bwho(?: s| is|s)? (?:falling )?behind\b|\banyone (?:falling )?behind\b|\bwho (?:is )?lost\b/.test(t)) {
    return { intent: 'who_behind' };
  }
  if (/\beta\b|\bhow long\b|\barrival time\b|\bwhen (?:do|will) we arrive\b|\bhow far\b/.test(t)) return { intent: 'eta' };
  if (/\bstatus\b|\bsummary\b|\bhow is everyone\b|\bhow are we doing\b|\bhow is the convoy\b/.test(t)) return { intent: 'status' };
  if (/\bre ?center\b|\bcenter (?:the )?map\b/.test(t)) return { intent: 'recenter' };
  return null;
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function speak(text) {
  if (!canSpeak() || !text) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

export function createRecognizer() {
  if (typeof window === 'undefined') return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  return SR ? new SR() : null;
}
