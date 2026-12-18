# ConvoyIQ architecture

## MVC mapping

| Layer | Backend (`backend/src`) | Frontend (`frontend/src`) |
|---|---|---|
| **Model**: data and persistence | `models/` hold **all SQL** (`userModel`, `tripModel`, `stopModel`, `telemetryModel`); `config/db.js` is the connection pool | `models/` are the data clients: `apiClient` (HTTP + token), `authApi`, `tripApi`, `placesApi`, `socketClient` |
| **View**: what the caller sees | `views/presenters.js` shape model rows into the JSON contract (camelCase, no password hashes) | `views/pages` and `views/components` are React markup only, plus `views/styles.css` |
| **Controller**: behaviour | `controllers/` handle requests (`authController`, `tripController`, `stopController`) and the live channel (`realtimeController`, the Socket.IO gateway) | `controllers/` are hooks holding state and actions (`useTripController`, `useTripsController`, `useTripSocket`, `useGeolocation`, `voiceController`, `AuthContext`) |
| Routing / glue | `routes/` map URLs to controllers; `middleware/` does auth, trip-membership checks, errors | `App.jsx` routes pages; `main.jsx` boots the app |
| **Services**: domain logic with no I/O of its own | `services/convoyEngine.js` (detectors, stops, targets), `planner.js` (ETA, regroup), `routing.js` (OSRM client), `geo.js`, `tokenService.js`, `tripCode.js` | `utils/` (`format.js`, `voice.js` parser) |

Rules of the layout: models are the only code that talks to MySQL; controllers never write SQL; views never fetch data; the convoy engine knows nothing about HTTP, sockets or the database, so the same file runs the live server, the simulator and the evaluation experiments.

## Folder tree

```
backend/
  database/schema.sql            tables: users, trips, trip_members, stops, location_samples, alerts, eta_log
  scripts/initDb.js              creates the database + tables
  scripts/simulate.js            drives fake vehicles through the real Socket.IO API
  src/
    server.js  app.js            entry points (HTTP + Socket.IO / Express app)
    config/    env.js db.js
    routes/    index.js auth.routes.js trip.routes.js
    middleware/ auth.js tripAccess.js errorHandler.js
    controllers/ authController tripController stopController realtimeController
    models/    userModel tripModel stopModel telemetryModel
    views/     presenters.js
    services/  convoyEngine planner routing geo tokenService tripCode
    utils/     asyncHandler validators
  tests/       unit/engine.test.js  integration/{rest,realtime,simulator}.test.js  helpers/{memoryPool,stubPool}.js

frontend/
  src/
    main.jsx  App.jsx
    models/       apiClient authApi tripApi placesApi socketClient
    controllers/  AuthContext useTripController useTripsController useTripSocket useGeolocation voiceController
    views/        pages/{LoginPage,TripsPage,TripPage}  components/{MapView,MemberList,Alerts,StopsPanel,VoiceControl}  styles.css
    utils/        format.js voice.js
  tests/       voice.test.js  render.check.mjs
```

## Request flow (REST)

`HTTP request → routes → middleware (JWT, membership) → controller → model (SQL) → presenter → JSON`

Example: `PUT /api/trips/:id/destination` → `requireOwner` → `tripController.setDestination` → `tripModel.setDestination` → `syncTrip()` pushes the new plan to everyone connected → `destinationView` → response.

## Live flow (Socket.IO)

```
phone ──location:update──▶ realtimeController ──▶ ConvoyEngine.ingest()
                                  │                    ├─ fixed + window separation detectors
                                  │                    ├─ signal lost / recovered
                                  │                    └─ stop / destination arrival
                                  ├──▶ room: 'location:update', 'convoy:event', 'trip:state' (every 2 s)
                                  ├──▶ Planner: ETA re-routed every ETA_INTERVAL_S (3 min) per member ──▶ 'route:update' (to that member)
                                  └──▶ on separation start: Planner.regroup() ──▶ 'regroup:suggestion' (laggard's route) + 'regroup:rally' (meeting point, to the room)
                                       meeting point = REGROUP_AHEAD_S ahead of the leader, or the leader's next stop if nearer; 'regroup:clear' when the last laggard rejoins
```

Design decisions that matter:

- **Server clock.** Every update is stamped on arrival, so phone clock differences cannot corrupt detection.
- **Live state lives in memory** (one `ConvoyEngine` per active trip); MySQL only gets sampled positions (about one per member per 30 s), every engine event, and every ETA prediction.
- **Two detectors on the same data.** `fixed`: gap to the leader above 500 m. `window`: gap above 500 m for every sample across 30 s and not closing (slope over the recent half of the window). Both use hysteresis (clear below 80 % of the threshold). `PRIMARY_DETECTOR` chooses which one drives alerts; both are always logged, which is what makes the comparison in the paper possible.
- **Signal loss is not separation.** A member silent for 15 s becomes `lost` and is skipped by the detectors.
- **Leader** = live member closest to the destination (falls back to the owner without one).
- **Regroup rule.** Laggards are routed to the first stop the leader has not reached; if none, to the leader's position.
- **Routing fallback.** If OSRM is unreachable the planner returns a straight-line estimate tagged `source: 'estimate'`. Rows with `source = 'tomtom'` (live traffic) or `'osrm'` (free-flow) are valid routed ETAs; report them separately.

The full Socket.IO event contract is documented at the top of `backend/src/controllers/realtimeController.js`.

## Database

| Table | Purpose |
|---|---|
| `users`, `trips`, `trip_members` | accounts, trips (6-character join code, optional destination, status), membership with `owner`/`member` role |
| `stops` | ordered stops per trip with a radius in metres |
| `location_samples` | sampled history of positions (about one row per member per 30 s) |
| `alerts` | every engine event: `separation:start/end` per detector, `signal:lost/recovered`, `stop:*`, `destination:arrived` |
| `eta_log` | each ETA prediction; compare `predicted_at + predicted_duration_s` with the matching arrival event in `alerts` to get ETA error |

## Testing strategy

| Suite | What it proves | What it cannot prove |
|---|---|---|
| `backend/tests/unit/engine.test.js` | detector, stop and destination logic on synthetic drives | behaviour on real GPS data |
| `backend/tests/integration/rest.test.js` | routes, middleware, controllers and JSON contract over real HTTP | SQL correctness (uses an in-memory fake) |
| `backend/tests/integration/realtime.test.js` | Socket.IO auth, rooms, broadcast, events, ETA, regroup | real database, real OSRM |
| `backend/tests/integration/simulator.test.js` | the simulator drives 3 vehicles through the real API; leader choice, offsets, ETA | full-length scenarios, real road routes |
| `frontend/tests/*` | voice parsing; views render with realistic data | map, geolocation, speech APIs, real browser behaviour |