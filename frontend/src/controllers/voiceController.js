import { fmtDuration } from '../utils/format.js';
import { parseCommand } from '../utils/voice.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Executes a spoken command. ctx supplies what it needs from the trip controller:
 *   { members, groupEta, primary, lastPos, addStop(lat,lng,name), requestRegroup(),
 *     setSpeakOn(bool), recenter(), say(text), notify(text) }
 */
export function handleVoice(alts, ctx) {
  const { members, groupEta, primary, lastPos, say } = ctx;
  const cmd = alts.map(parseCommand).find(Boolean);
  if (!cmd) return say('Sorry, I did not catch a command. Try: who is behind, ETA, add stop, or regroup.');

  switch (cmd.intent) {
    case 'add_stop': {
      if (!lastPos) return say('I do not have your location yet. Turn on location sharing first.');
      const name = cmd.name ? cap(cmd.name) : '';
      return ctx.addStop(lastPos.lat, lastPos.lng, name).then((ok) => ok && say(`${name || 'Stop'} added at your location`));
    }
    case 'who_behind': {
      const behind = members.filter((m) => m.status === 'ok' && m.flags?.[primary]).map((m) => m.name);
      const lost = members.filter((m) => m.status === 'lost').map((m) => m.name);
      const parts = [];
      if (behind.length) parts.push(`${behind.join(' and ')} ${behind.length > 1 ? 'are' : 'is'} falling behind`);
      if (lost.length) parts.push(`${lost.join(' and ')} lost signal`);
      return say(parts.length ? `${parts.join('. ')}.` : 'Everyone is with the convoy.');
    }
    case 'eta': {
      if (!groupEta) return say('No arrival estimates yet.');
      const slow = members.find((m) => m.userId === groupEta.slowestUserId);
      return say(`Everyone reaches their next point within ${fmtDuration(groupEta.maxS)}${slow ? `. ${slow.name} is last` : ''}.`);
    }
    case 'status': {
      const ok = members.filter((m) => m.status === 'ok').length;
      const lost = members.filter((m) => m.status === 'lost').length;
      const behind = members.filter((m) => m.status === 'ok' && m.flags?.[primary]).length;
      return say(`${members.length} vehicles. ${ok} online, ${behind} behind, ${lost} without signal.`);
    }
    case 'regroup':
      return ctx.requestRegroup().then((r) => say(r.ok ? 'Regroup route sent.' : r.error));
    case 'mute': ctx.setSpeakOn(false); return ctx.notify('Spoken alerts off');
    case 'unmute': ctx.setSpeakOn(true); return say('Spoken alerts on');
    case 'recenter': return ctx.recenter();
    default: return undefined;
  }
}
