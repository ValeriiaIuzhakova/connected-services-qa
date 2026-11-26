# Connected Services QA

> 🚧 **Work in progress.** I'm building this portfolio in stages, in the open. The roadmap below
> shows what's done and what's next.

A QA automation portfolio: **Playwright + TypeScript** tests for a small, fictional
connected-vehicle service. An owner signs in, sees their car's connectivity and battery, and asks
the car to refresh its status. The refresh is **asynchronous**, like real connected-car APIs: the
car may answer, be offline, or never answer at all.

The focus is the testing, not the app: test strategy, risk-based coverage, API-first automation,
isolated test data, and honest defect reporting.

## Highlights so far

- **A real defect found and reported:** exploratory testing found that the dashboard shows a
  vehicle as `Online` after a failed refresh.
  [DEF-001](docs/defects/DEF-001-stale-connectivity.md) has the steps, evidence, code-level root cause and a regression test idea.
- **Acceptance criteria and risk analysis** for the refresh feature
  ([Phase 1 exercise](docs/phase-1-exercise.md)).
- **Isolated test data:** every test creates its own user and vehicle through a test-only API, so
  tests run fully in parallel with no shared state.
- **Typed test code:** strict TypeScript (`noUncheckedIndexedAccess` and more), with shared
  response types in `tests/support/`.
- **An honest authorship record:** [`docs/learning-log.md`](docs/learning-log.md) marks every piece
  as Independent, Guided or AI-generated.

## The system under test

`sut/` is a single Node.js process with no framework and no build step. It serves a small web UI
and a REST API, and simulates vehicles in memory. It exists only to be tested and **may contain
deliberate defects**. It was AI-generated on purpose, so that my effort goes into the tests. See
[`sut/README.md`](sut/README.md) for the API, the business rules and the test hooks.

```
POST /refresh ──► PENDING ──► COMPLETED   (vehicle answers in time)
                         ├──► FAILED      (vehicle offline)
                         └──► TIMED_OUT   (no answer before the deadline)
```

## Test approach

| Layer | Tool | What it covers |
|---|---|---|
| **API** (most tests) | Playwright `request` fixture | Contract, authentication, access control, validation, the refresh state machine |
| **E2E** (few, critical journeys) | Playwright + Chromium | Sign-in, vehicle status, refresh outcomes as the user sees them |
| **UI with mocked network** (planned) | `page.route()` | Error and edge states that are hard to produce for real |

Not automated on purpose: pixel-perfect visual checks, load testing, real vehicle or cellular
behaviour. The reasoning is in the [test strategy](docs/test-strategy.md).

## Run it

Requires Node 24 (see `.nvmrc`).

```bash
npm ci
npx playwright install chromium
npm test                          # all tests; starts the app automatically on port 3100
npx playwright test --project=api # API tests only
npm run typecheck                 # strict TypeScript check
npm start                         # run the app yourself: http://127.0.0.1:3000 (demo / demo-password)
```

## Roadmap

| Stage | Status |
|---|---|
| 1. Strategy: acceptance criteria, risks, test strategy, first defect report | ✅ Done |
| 2. Setup and fundamentals: strict TypeScript, Playwright config, first E2E test | ✅ Done |
| 3. API tests: auth, access control, validation, refresh state machine, contract | 🚧 In progress |
| 4. E2E: refresh journeys, mocked UI edge cases, mobile viewport | Planned |
| 5. CI: GitHub Actions, HTML report, traces on failure | Planned |
| 6. Reliability: a deliberately flaky test, investigated with traces, with a root-cause write-up | Planned |
| 7. QA artifacts: release readiness and known limitations | Planned |

## Project structure

```
sut/            system under test (AI-generated, may contain defects)
tests/api/      API tests
tests/e2e/      browser tests against the real app
tests/support/  shared types and helpers
docs/           strategy, acceptance criteria, defect reports, learning log
```

## How this was built

I use Claude as a coach and pair: it reviews my work, gives hints, and generated the system under
test and the first strategy draft. The tests are written by me. The
[learning log](docs/learning-log.md) records exactly who produced what.
