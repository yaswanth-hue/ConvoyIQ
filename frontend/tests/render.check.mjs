import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import React from 'react';
import { renderToString } from 'react-dom/server';

const vite = await createServer({ plugins: [react()], server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = async (p) => (await vite.ssrLoadModule(p)).default;
const MemberList = await load('/src/views/components/MemberList.jsx');
const Alerts = await load('/src/views/components/Alerts.jsx');
const { RegroupBanners } = await vite.ssrLoadModule('/src/views/components/Alerts.jsx');
const StopsPanel = await load('/src/views/components/StopsPanel.jsx');
const NavOverlay = await load('/src/views/components/NavOverlay.jsx');
const PlaceConfirm = await load('/src/views/components/PlaceConfirm.jsx');

const state = {
  ts: Date.now(), leaderId: 1,
  groupEta: { maxS: 900, minS: 300, spreadS: 600, slowestUserId: 3 },
  members: [
    { userId: 1, name: 'Aarav', lat: 17.5, lng: 78.4, speed: 16, status: 'ok', gapM: null, flags: { fixed: false, window: false }, target: { type: 'destination', name: 'Gachibowli' }, eta: { etaS: 300, source: 'osrm', target: { name: 'Gachibowli' } } },
    { userId: 2, name: 'Mira', lat: 17.5, lng: 78.4, speed: 10, status: 'ok', gapM: 640, flags: { fixed: true, window: true }, target: { type: 'stop', name: 'Tea stop' }, eta: { etaS: 900, source: 'estimate', target: { name: 'Tea stop' } } },
    { userId: 3, name: 'Dev', lat: 17.5, lng: 78.4, speed: null, status: 'lost', gapM: null, flags: { fixed: false, window: false }, target: null, eta: null },
  ],
};
const html = [
  renderToString(React.createElement(MemberList, { state, tripMembers: [{ id: 1, name: 'Aarav' }, { id: 9, name: 'Idle' }], selfId: 2, primary: 'window' })),
  renderToString(React.createElement(MemberList, { state: null, tripMembers: [{ id: 1, name: 'Aarav' }], selfId: 1, primary: 'window' })),
  renderToString(React.createElement(Alerts, {
    primary: 'window', events: [
      { type: 'separation', state: 'start', detector: 'window', name: 'Mira', gapM: 640, ts: Date.now() },
      { type: 'signal', state: 'lost', name: 'Dev', ts: Date.now() },
      { type: 'stop', state: 'group-complete', stopName: 'Tea stop', ts: Date.now() },
      { type: 'stop', state: 'left', stopName: 'Tea stop', name: 'X', ts: Date.now() },
    ]
  })),
  renderToString(React.createElement(RegroupBanners, { selfId: 2, regroups: { 2: { userId: 2, name: 'Mira', leaderName: 'Aarav', target: { name: 'Tea stop' }, durationS: 240, distanceM: 3200, leaderEtaS: 120, source: 'osrm' } } })),
  renderToString(React.createElement(StopsPanel, { stops: [{ id: 1, seq: 1, name: 'Tea stop', radiusM: 100 }], destination: { name: 'Gachibowli' }, isOwner: true, mode: 'none', setMode() { }, stopName: '', setStopName() { }, canAddHere: false, onAddHere() { }, onDelete() { } })),
  renderToString(React.createElement(StopsPanel, { stops: [], destination: null, isOwner: true, mode: 'none', setMode() { }, stopName: '', setStopName() { }, canAddHere: false, onAddHere() { }, onDelete() { }, onPick() { }, bias: null })),
  renderToString(React.createElement(NavOverlay, { on: false, canStart: true, view: 'follow', setView() { }, onStart() { }, onExit() { }, nav: {}, hasPos: false, people: [], selfId: 1, hidden: false })),
  renderToString(React.createElement(NavOverlay, {
    on: true, canStart: true, view: 'overview', setView() { }, onStart() { }, onExit() { }, hasPos: true, selfId: 1, hidden: false,
    nav: { error: '', rerouting: false, guide: { arrow: '←', distToNextM: 450, instruction: 'Turn left onto Outer Ring Road', road: 'Main Road', remainingM: 5200, remainingS: 780, arrivedEnd: false } },
    people: [{ userId: 1, name: 'Aarav', lat: 17.44012, lng: 78.34891 }, { userId: 2, name: 'Mira', lat: 17.5, lng: 78.4 }]
  })),
  renderToString(React.createElement(RegroupBanners, { selfId: 1, regroups: {}, rally: { target: { name: 'Waiting point (about 4 min ahead)' }, leaderName: 'Aarav', leaderEtaS: 240, laggards: [{ userId: 2, name: 'Mira' }] } })),
  renderToString(React.createElement(RegroupBanners, { selfId: 2, regroups: {}, rally: { target: { name: 'Waiting point (about 4 min ahead)' }, leaderName: 'Aarav', leaderEtaS: 240, laggards: [{ userId: 2, name: 'Mira' }] } })),
  renderToString(React.createElement(PlaceConfirm, { pending: { kind: 'stop', place: { name: 'Tea Point', detail: 'Hyderabad, India' } }, nextNumber: 2, busy: false, onConfirm() { }, onCancel() { } })),
].join('\n');

const must = ['Waiting point (about 4 min ahead)', 'catching up', 'reaches it in', 'Search a place to add as a stop', 'Search to set the destination', 'Start navigation', 'Turn left onto Outer Ring Road', '450 m', 'Convoy positions', '17.44012', '78.34891', 'Add as stop 2?', 'Tea Point', 'Mira', 'behind', 'no signal', 'not sharing location yet', 'within', 'falling behind', 'Everyone reached Tea stop', 'Regroup at', 'Gachibowli', 'Add stop here'];
let bad = 0;
for (const s of must) { const ok = html.includes(s); if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  renders "${s}"`); }
const leaked = html.includes('X left') || html.includes('X reached');
console.log(leaked ? 'FAIL  noisy "left" events leaked into the feed' : 'PASS  noisy "left" events are hidden');
await vite.close();
process.exit(bad || leaked ? 1 : 0);