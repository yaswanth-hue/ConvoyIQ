# ConvoyIQ: roadmap and status

Status as of **7 December 2026**. Target: a finished system plus a paper submitted to **ICCNOVA 2027** (Narsimha Reddy Engineering College, Hyderabad, 4-5 March 2027; Springer, indexed in Web of Science) by the **15 December 2026** deadline. Show the guide a draft first (**11 December** is the working target).

**Status key**
- ✅ **Done and tested**: automated tests pass (test files are named).
- 🟡 **Built, not yet run for real**: code exists and compiles, but it has not run against real MySQL, real routing servers, a real browser or a real phone.
- ⬜ **To do**

---

## 1. Goal

Build a web system for groups travelling in separate vehicles that:
1. shows everyone on a shared live map,
2. detects when a vehicle falls behind (and tells that apart from a lost signal),
3. compares member ETAs and handles intermediate stops,
4. suggests where to regroup,
5. works hands-free (voice),

and **evaluate it honestly** (the evaluation is the paper's contribution): a fixed-distance separation rule versus a time-window rule on the same data.

---

## 2. Roadmap at a glance

| Phase | Content | Status |
|---|---|---|
| 0 | Scope, design, PRC-2 deck | ✅ |
| 1 | Foundation: accounts, trips, database | ✅ / 🟡 |
| 2 | Live pipeline: sockets, shared map | ✅ / 🟡 |
| 3 | Convoy intelligence: detectors, stops, ETA, regroup, voice | ✅ / 🟡 |
| 4 | Make it run for real: first-run fixes, real-world test | ⬜ |
| 5 | Evaluation harness and results | ⬜ |
| 6 | The paper | ⬜ |
| 7 | Submission | ⬜ |
| 8 | Hardening and extras (optional) | ⬜ |

---

## 3. What we have achieved

### Phase 0: Scope and design ✅
- PRC-2 deck done: problem, objectives, base paper (Nakamura et al. 2005), planned evaluation.
- Architecture decided and restructured into **MVC** (see `ARCHITECTURE.md`).

### Phase 1: Foundation
| Item | Status | Evidence / note |
|---|---|---|
| Register, login, JWT, `/me` | ✅ | `backend/tests/integration/rest.test.js` (in-memory DB fake) |
| Create trip, join by 6-character code, list, detail | ✅ | same suite; also covers 403/404/410 cases |
| Owner-only actions (start/end trip, set destination) | ✅ | same suite |
| Database schema (7 tables) | 🟡 | `backend/database/schema.sql`; never run on a real MySQL |
| SQL inside the models | 🟡 | the REST tests use a fake that matches our queries; real SQL syntax is unverified |

### Phase 2: Live pipeline
| Item | Status | Evidence / note |
|---|---|---|
| Socket.IO with JWT auth, trip rooms, input validation | ✅ | `tests/integration/realtime.test.js` |
| Location broadcast, 2-second `trip:state` snapshots | ✅ | same |
| Server-side timestamps (immune to phone clock skew) | ✅ | by design, same suite |
| Sampled position history written to MySQL | 🟡 | code path runs against a stub only |
| React app: login, trips, live trip screen, member panel, alerts | 🟡 | production build passes; views render with test data (`frontend/tests/render.check.mjs`); never opened in a browser |
| MapLibre live map with markers, routes, stop/destination markers | 🟡 | builds; not seen on screen |
| Browser location sharing, wake lock, heartbeat for stopped vehicles | 🟡 | not tried on a phone |

### Phase 3: Convoy intelligence
| Item | Status | Evidence / note |
|---|---|---|
| Fixed-distance separation detector | ✅ | `tests/unit/engine.test.js` |
| Time-window separation detector (sustained and not closing) | ✅ | same; ignores catch-ups, fewer false alarms under jitter |
| Signal lost versus separated | ✅ | same |
| Stops: arrival, leaving, group completion; destination arrival | ✅ | same |
| Per-member target (next stop, then destination) | ✅ | same |
| ETA per member (re-routed every 3 min, counts down in between), group summary | ✅ / 🟡 | logic tested through the sockets using the straight-line fallback; real OSRM routing never reached |
| Regroup suggestion (automatic and on request) | ✅ / 🟡 | event flow tested; route quality depends on real OSRM |
| Voice commands (parser) | ✅ | `frontend/tests/voice.test.js` (18 phrases) |
| Voice recognition and spoken alerts in a browser | 🟡 | Web Speech API untested |
| Vehicle simulator (5 scenarios) | ✅ / 🟡 | `tests/integration/simulator.test.js` runs it for 22 s against the server: 3 vehicles join, move, keep their offsets, no false alarm. The full `lag` run through to the detection alert, and the other 4 scenarios, still need a real run |
| Logging for evaluation (`alerts`, `location_samples`, `eta_log`) | 🟡 | written by the server; schema not yet on a real database |

### Test totals (sandbox, no MySQL/internet/browser)
Engine 17 checks · REST 31 · realtime/sockets 18 · simulator 8 · voice 18 · view rendering 11 · frontend production build OK.

---

## 4. What is left to do

### Phase 4: Make it run for real (do first, today)
- [ ] Install MySQL, run `npm run db:init`, fix any SQL errors.
- [ ] Start backend and frontend; walk through register, create trip, join, map.
- [ ] Run `npm run sim -- --code <CODE> --scenario lag` for about 2.5 minutes and confirm: markers move, laggard turns red (fixed rule at about 1.5 min, window rule about 30 s later), regroup route appears, ETAs update.
- [ ] Run the other four scenarios (`stable`, `jitter`, `dropout`, `catchup`) and note anything odd.
- [ ] Confirm real OSRM routing and Nominatim search work from your network.
- [ ] Test the voice button and spoken alerts in Chrome.
- [ ] Put the app on HTTPS (`npm run dev:https` on the LAN, or a tunnel/deployment) and test on at least two phones.
- [ ] Fix whatever breaks. Send errors or screenshots and they get fixed quickly.

### Phase 5: Evaluation harness and results (the paper's core)
- [ ] Script that replays scenarios through `ConvoyEngine` offline, many runs per scenario with different noise seeds:
  - steady convoy; gradual lag at several rates; GPS jitter at several noise levels; dropouts of several lengths; catch-up.
- [ ] Define ground truth explicitly (when separation truly starts and ends) and write it down.
- [ ] Metrics, for fixed versus window:
  - detection delay, false alarms per run, missed detections,
  - end-to-end location update latency,
  - ETA error (from `eta_log`, `source = 'tomtom'` and `'osrm'` rows, reported separately),
  - stop-arrival correctness, regroup-route success rate.
- [ ] Output CSV, tables and charts.
- [ ] Parameter sweep (threshold, window length) so the 500 m / 30 s choice is justified, not assumed.
- [ ] **Real-world test:** 2-3 phones in vehicles on a real route; save the data. Small is fine, as long as it is reported as small.
- [ ] Label every result as **simulated** or **measured on real drives**. Never mix them up.

### Phase 6: The paper
- [ ] Check the submission page (nrcmec.org) for template, page limit, similarity limit, registration fee.
- [ ] Draft: abstract, introduction, related work, system design, implementation, evaluation, limitations, conclusion, references.
- [ ] Figures: architecture, a detection timeline, results charts, app screenshots from a real run.
- [ ] Update the PRC-2 deck for consistency: map stack (OpenStreetMap/OSRM versus Google Maps) and the extra paper (the deck still lists Bergenhem 2012; the chosen paper is Tsindeliani 2022).
- [ ] Guide review, apply feedback, similarity check, proofread.

### Phase 7: Submission
- [ ] Submit with a day of buffer. Keep the confirmation.

### Phase 8: Hardening and extras (only after the above)
- [ ] Swap in Google Maps/Directions if the paper or guide requires it (change `backend/src/services/routing.js` and `frontend/src/views/components/MapView.jsx`).
- [ ] Background tracking: wrap the app (Capacitor/Expo) so GPS continues with the screen off.
- [ ] Rate limiting, stricter CORS, deployment (HTTPS), monitoring.
- [ ] Trip history and replay screen built on `location_samples` and `alerts`.
- [ ] CI that runs all test suites; a test suite against a real MySQL.

---

## 5. Timeline to the deadline

| Date | Goal |
|---|---|
| **7 Dec (today)** | Phase 4: get the whole stack running with the simulator; fix first-run bugs |
| **8 Dec** | Evaluation harness running; start writing intro, related work, system design |
| **9 Dec** | Run experiments (many runs per scenario); real 2-3 phone drive test; collect `eta_log` |
| **10 Dec** | Results tables and figures; complete first draft of the paper |
| **11 Dec** | **Show the guide** |
| **12-13 Dec** | Apply feedback; conference template; references; similarity check |
| **14 Dec** | **Submit** (one day of buffer) |
| **15 Dec** | Deadline, do not rely on it |

Suggested split for three people: **A** backend, detectors, evaluation harness · **B** frontend, map, real-phone test · **C** experiments, results, paper writing. Everyone reads the final paper.

---

## 6. Risks and open decisions

| Risk | What to do |
|---|---|
| First real run reveals bugs in SQL, browser, or the map | Phase 4 first; time is reserved for it |
| Phones pause GPS when the screen locks | Keep the screen on (wake lock is implemented); mention it as a limitation |
| Public OSRM server is rate limited or down | ETAs then show as estimates (`~`); only use `osrm` rows in results; self-host OSRM via `OSRM_URL` if needed |
| The window detector reacts about 30 s later than the fixed one | This is the trade-off being studied; report delay and false alarms together, honestly |
| Little real-world data (8 days) | Report the real drive as a small validation; label simulated results clearly |
| Acceptance is not guaranteed | Aim for a clear problem, reproducible evaluation, honest limitations, clean writing |
| Maps differ from the deck (OpenStreetMap/OSRM versus Google) | Decide and state it in the paper; both are fine if stated |

**Open decisions:** (1) keep OSM/OSRM or move to Google Maps; (2) default primary detector (`window` is set); (3) final threshold and window values after the sweep; (4) how many real drives are feasible.

---

## 7. Definition of done for submission

- The system runs end to end (app, backend, simulator) from a clean checkout using the README.
- Every number in the paper traces to a script and logged data in this repository.
- Simulated and real-drive results are labelled separately.
- The paper follows the conference template and is within the page and similarity limits.
- The guide has reviewed the draft.