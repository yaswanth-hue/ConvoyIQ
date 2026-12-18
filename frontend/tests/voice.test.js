import { parseCommand } from '../src/utils/voice.js';

const cases = [
  ['add stop', { intent: 'add_stop', name: null }],
  ['Add stop here', { intent: 'add_stop', name: null }],
  ['add a stop called tea break', { intent: 'add_stop', name: 'tea break' }],
  ['Who is behind?', { intent: 'who_behind' }],
  ["who's falling behind", { intent: 'who_behind' }],
  ['is anyone behind', { intent: 'who_behind' }],
  ['what is the ETA', { intent: 'eta' }],
  ['when do we arrive', { intent: 'eta' }],
  ['regroup', { intent: 'regroup' }],
  ['re group please', { intent: 'regroup' }],
  ['how is everyone', { intent: 'status' }],
  ['status', { intent: 'status' }],
  ['mute', { intent: 'mute' }],
  ['unmute', { intent: 'unmute' }],
  ['stop speaking', { intent: 'mute' }],
  ['recenter the map', { intent: 'recenter' }],
  ['play some music', null],
  ['', null],
];

let failed = 0;
for (const [input, want] of cases) {
  const got = parseCommand(input);
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  "${input}" -> ${JSON.stringify(got)}`);
}
console.log(failed ? `\n${failed} failed` : '\nAll voice parsing checks passed');
process.exit(failed ? 1 : 0);
