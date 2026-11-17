# Test strategy (draft)

> **Status:** AI-generated draft from 2026-11-09, recovered from the Phase 1 planning chat and saved unchanged.
> I review, extend and own the final version (see `docs/learning-log.md`).

## 0. Is this project a good fit?

**Yes, with three changes.** A connected-vehicle domain fits automotive and connected-car QA roles well, and the scope is small enough to finish. The main risks are spending your time building the app instead of testing it, and writing too much documentation. My changes:

1. **Make the refresh asynchronous.** Real cars take seconds to wake up over a cellular connection, so a refresh shouldn't be a single call that waits for the answer. Instead, `POST /refresh` returns `202 Accepted` with a `refreshId`, and the UI checks back until the refresh finishes. This one choice gives you the most to talk about in interviews: state transitions, waiting without fixed delays, timeouts, `expect.poll`, and flakiness. It's also how real connected-car APIs work.
2. **Give each test its own vehicle.** Use a test-only endpoint to create a vehicle with a set behaviour (online, offline, slow, or "fails N times then works"). Each test gets a unique VIN and token. Tests can then run in parallel without sharing state, which is a strong point for the reliability phase.
3. **Keep the app small: one Node process with no framework.** Use the built-in `node:http` module. Node 24 can run `.ts` files directly by removing the type annotations, so the app needs no build step and no extra packages.

## 1. Recommended architecture

```
 Playwright Test
 ├─ api project ───────── request fixture ─────────┐
 ├─ chromium project ──── browser ── page.route() mocks (UI-only tests)
 └─ mobile project ────── browser ─────────────────┤ (real E2E)
                                                   ▼
                      ┌─────────── SUT: one Node process ───────────┐
                      │ static UI (index.html + app.js, no build)   │
                      │ REST API  /api/...       auth (Bearer token) │
                      │ vehicle-service module (simulated, async)   │
                      │ /__test/* seeding hooks (only if TEST_HOOKS=1)│
                      └─────────────────────────────────────────────┘
```

**API surface (draft):**

| Endpoint | Behaviour |
|---|---|
| `GET /api/vehicles/:vin/status` | `200 {vin, connectivity: ONLINE\|OFFLINE, batteryPercent, lastUpdatedAt}` |
| `POST /api/vehicles/:vin/refresh` | `202 {refreshId, state: PENDING}` |
| `GET /api/refresh/:refreshId` | `PENDING` → `COMPLETED` \| `FAILED` \| `TIMED_OUT` |
| Errors | `400` invalid VIN, `401` missing or expired token, `403` not your vehicle, `404` unknown, `503` vehicle service down |
| `POST /__test/vehicles` | Creates the owner, token and vehicle with a behaviour, and returns the VIN and token |

`playwright.config.ts` starts the app through its `webServer` setting, so the startup command is the same locally and in CI.

## 2. Staged plan (each stage ends with something that runs)

| Stage | Result | Rough effort |
|---|---|---|
| 1. Strategy (now) | Strategy, risk matrix and test cases in `docs/` | 2–3 h |
| 2. Setup and fundamentals | Repo, strict TypeScript, first green UI test, TypeScript drills | 4–6 h |
| 3. API tests | About 10 API tests: contract, auth, validation, state machine | 6–8 h |
| 4. E2E | Seeded-vehicle fixtures, real E2E journeys, mocked UI edge cases, mobile project | 6–8 h |
| 5. CI | GitHub Actions: badge, HTML report, traces kept when a test fails | 3–4 h |
| 6. Reliability | A deliberate flaky failure, investigated with traces, with an RCA | 3–4 h |
| 7. QA artifacts | Defect report, release go/no-go decision, limitations | 2–3 h |
| 8. Publish and interview prep | README polish, review, mock interview, CV wording | 3–4 h |

## 3. Test strategy and candidate scenarios

**Where coverage goes:**
- **API tests carry most of the logic.** They are fast, give precise failures, and cover contract, auth and state.
- **UI tests with mocked network calls** cover rendering states that are hard to produce for real, such as malformed responses or a 500 error. This is the Playwright equivalent of `cy.intercept`.
- **A few real E2E tests** cover the critical journeys only.

**What I won't automate:**
- Pixel-perfect visual checks
- Load testing (on the roadmap)
- Exploratory testing
- Real cellular or vehicle hardware behaviour

| # | Scenario | Why it matters | Layer | Priority |
|---|---|---|---|---|
| 1 | Owner signs in, sees an ONLINE status, refreshes, and the timestamp updates | Core value journey | E2E (real) | P1 |
| 2 | User A cannot read or refresh User B's vehicle | Privacy (vehicle data is personal data) | API | P1 |
| 3 | Expired token: API returns 401 and the UI goes back to sign-in, with no data shown | Security and confused users | API + UI (mocked) | P1 |
| 4 | Offline vehicle: refresh ends as FAILED/OFFLINE and the UI never shows "updated" | A false success misleads the customer | API + E2E (real) | P1 |
| 5 | Refresh state machine: PENDING → terminal state, a terminal state never changes, unknown `refreshId` returns 404 | Core async contract | API | P1 |
| 6 | Slow vehicle that answers in time: UI shows "pending", then the result, with no fixed delays in the test | Most common real-world condition | E2E (real) | P2 |
| 7 | Vehicle never answers: refresh ends as TIMED_OUT and the UI offers a retry | Stuck spinners are a classic complaint | API + UI | P2 |
| 8 | Vehicle service down (503 or 500): UI shows an error the user can act on and doesn't crash | Resilience | UI (mocked) | P2 |
| 9 | Recovery: first refresh fails with 503, retry succeeds | Required journey; proves the app doesn't stay in an error state | E2E (real) | P2 |
| 10 | Malformed VIN returns 400 with an error body; unknown VIN returns 404 | Input validation | API | P2 |
| 11 | Status response matches its contract (schema, types, enums) | Mobile and web clients depend on it | API | P2 |
| 12 | Journey 1 works on an emulated phone | Customers mostly use phones | E2E (mobile project) | P3 |

**I left at least two significant product risks out of this table on purpose.** Finding them is part of your exercise.

## 4. Repository structure

```
connected-services-qa/
├── .github/workflows/ci.yml
├── sut/                    # system under test, kept small
│   ├── server.ts  auth.ts  vehicle-service.ts
│   └── public/ index.html  app.js
├── tests/
│   ├── api/                # request-fixture tests
│   ├── ui/                 # browser + page.route mocks
│   ├── e2e/                # real UI + real API
│   └── support/            # fixtures, types, helpers (page objects only if earned)
├── docs/
│   ├── test-strategy.md  risk-matrix.md  test-cases.md
│   ├── release-readiness.md  rca/
│   └── learning-log.md     # who wrote what: you / guided / AI
├── playwright.config.ts  tsconfig.json  .nvmrc
└── package.json  package-lock.json  README.md
```

`docs/learning-log.md` will record each piece as **Independent**, **Guided** or **AI-generated**. That record is what your truthful CV wording in Phase 8 will come from.
