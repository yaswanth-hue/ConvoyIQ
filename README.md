# ConvoyIQ

A web app for groups travelling in separate vehicles. Everyone shares a live map; the server watches the convoy and tells you who is falling behind, when each vehicle will arrive, and where to regroup.

```
convoyiq/
├── backend/     Node + Express + Socket.IO + MySQL   (MVC: models / controllers / routes / views / services)
├── frontend/    React + Vite + MapLibre              (MVC: models / controllers / views)
└── docs/
    ├── ROADMAP.md        goal, what is done, what is left, timeline to the 15 Dec deadline
    └── ARCHITECTURE.md   how the layers fit together, data flow, socket contract, database
```

## Quick start

Requirements: Node 18+ (22 recommended), MySQL 8 or MariaDB 10.5+.

```bash
# terminal 1: backend
cd backend
npm install
cp .env.example .env        # set DB_PASSWORD and JWT_SECRET
npm run db:init             # creates the database + tables
npm run dev                 # http://localhost:4000

# terminal 2: frontend
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## Demo without any cars

1. Open http://localhost:5173, create an account, **Start a trip** and choose a **destination** (needed so the app can pick the lead vehicle).
2. Copy the 6-character trip code.
3. In a third terminal:
   ```bash
   cd backend
   npm run sim -- --code ABC123 --scenario lag
   ```
   Scenarios: `stable`, `lag` (one vehicle falls behind), `jitter` (GPS noise near the threshold), `dropout` (signal loss), `catchup` (falls behind, then recovers).
4. Watch markers move, the laggard turn red, an orange regroup route appear, and the alerts and ETAs update. Turn on "Alerts" for spoken warnings, or use the voice button ("who is behind", "ETA", "add stop here", "regroup", "status").

## Real phones

Browsers only allow location access over HTTPS (or localhost):
```bash
cd frontend && npm run dev:https    # then open https://<your-laptop-ip>:5173 on the phone
```
Keep the screen on while driving. A browser tab cannot track location in the background.

## Tests

```bash
cd backend  && npm test                  # engine unit tests + REST tests (in-memory DB fake)
cd backend  && npm run test:integration  # realtime/Socket.IO test, ~35 s
cd backend  && npm run test:sim          # runs the simulator against the server, ~22 s
cd frontend && npm test                  # voice parsing + view rendering
cd frontend && npm run build             # production build
```
The tests do not need MySQL. Anything that touches real SQL, real routing servers or a real browser is listed as untested in `docs/ROADMAP.md`.

## Configuration (backend/.env)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 4000 | API + Socket.IO port |
| `JWT_SECRET` | none (required) | signs login tokens |
| `CLIENT_ORIGIN` | any | allowed browser origin(s), comma-separated |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | localhost / 3306 / root / empty / convoyiq | MySQL connection |
| `PRIMARY_DETECTOR` | `window` | which separation rule drives alerts and regroup: `window` or `fixed` (both always run and are logged) |
| `OSRM_URL` | public OSRM demo server | routing/ETA server; set to self-host |
| `ETA_INTERVAL_S` | 180 | how often each member's ETA is re-routed (it counts down in between) |
| `REGROUP_AHEAD_S` | 240 | regroup point is this many seconds ahead of the leader on the route; the leader's next stop is used instead if it is nearer |
| `ETA_FACTOR` | 1 | multiplies OSRM and estimate durations (OSRM assumes free-flowing roads); not applied to TomTom |
| `TOMTOM_API_KEY` | empty | enables live-traffic ETAs and regroup routes; falls back to OSRM |
| `TOMTOM_DAILY_LIMIT` | 600 | maximum TomTom calls per day (UTC); the count resets on restart |
| `MAX_ACCURACY_M` | 100 | GPS fixes less precise than this are ignored (raise it for laptop testing) |

## Maps and routing

OpenStreetMap tiles, the public OSRM server and Nominatim search: free, no API key, fair-use limits. This differs from the original deck (Google Maps Platform). To switch, change `backend/src/services/routing.js` and `frontend/src/views/components/MapView.jsx`.