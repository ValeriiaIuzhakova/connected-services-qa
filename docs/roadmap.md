# Roadmap and progress

Update this file at the end of every working session: tick what's done and rewrite
**Current step**. Scenario numbers refer to the table in [test-strategy.md](test-strategy.md).

## Current step

**Stage 3, API tests: Refresh state machine (scenario 5).**

1. Create a separate refresh API spec using isolated users and vehicle behavior configured
   through the test hook.
2. Cover `POST /refresh` returning `202 PENDING`, followed by `COMPLETED` for online,
   `FAILED` for offline, and `TIMED_OUT` for unresponsive vehicles.
3. Poll `GET /api/refresh/:refreshId` with `expect.poll`; avoid fixed sleeps.
4. Check `404 REFRESH_NOT_FOUND` for an unknown refresh ID. Verify terminal states
   remain unchanged in a separate check.
5. Run typecheck, deliberate failure checks, and repeated execution before updating
   the roadmap and learning log.

## Open items

- [ ] `expiresAt` in `TestUserResponse` is typed `unknown`; `sut/README.md` says it's an ISO date,
      which arrives as a string in JSON.
- [ ] E2E connectivity assertion uses `getByRole('definition').first()`, which depends on field
      order. Revisit when the card gets more tests. Possible accessibility observation: the UI gives
      no accessible link between a value and its label.
- [x] Extracted repeated user creation into `createTestUser` in `tests/support/`.
      Kept scenario-specific guards in the tests. Bearer headers remain explicit.
- [ ] Investigate whether an unauthorized `POST /refresh` can start
      a refresh despite returning 403. Black-box option: an online
      vehicle with a short response delay and a distinct
      `reportedBatteryPercent` makes a leaked refresh observable,
      but proving absence requires waiting past the response delay.
      Alternative: a read-only test hook to verify no refresh was created.
- [ ] DEF-002 (confirmed on `f5d7abe`, reproduced 5/5): after the fix, verify
      status and refresh both reject 16-character VINs with `400 INVALID_VIN`;
      remove conditional `test.fail()` and close the defect.
- [ ] Review the fixed unknown-VIN test's white-box assumption if vehicle
      generation changes or test hooks begin accepting caller-chosen VINs.

## Stages

### 1. Strategy ✅
- [x] Test strategy draft and 12 candidate scenarios (AI-generated draft)
- [x] Acceptance criteria, two additional product risks, API vs E2E answer
      ([phase-1-exercise.md](phase-1-exercise.md))
- [x] Exploratory session and defect report [DEF-001](defects/DEF-001-stale-connectivity.md)

### 2. Setup and fundamentals ✅
- [x] `package.json`, `tsconfig.json`, `.nvmrc` reviewed and explained
- [x] Playwright installed and pinned; `playwright.config.ts` with `api` and `chromium` projects
- [x] First E2E test: API-seeded user signs in and sees an online vehicle
      (`tests/e2e/vehicle-status.spec.ts`)
- [x] Debugging tools used: headed, UI mode, Inspector, a deliberate failure, `--repeat-each`
- [x] TypeScript drill: typed the test-hook response (`tests/support/test-user.types.ts`)

### 3. API tests 🚧 (target: about 10 tests)
- [x] Auth: valid token returns 200 (baseline)
- [x] Auth: no token returns 401 (scenario 3)
- [x] Auth: expired token returns 401, using `POST /__test/sessions/expire` (scenario 3)
- [ ] Auth, optional: login with a wrong password returns 401; with the right one, 200 and a token
- [x] Access control: user A gets 403 on user B's vehicle, for status and refresh (scenario 2)
- [x] Validation: malformed VIN returns 400, unknown VIN returns 404, error body shape (scenario 10)
      — four tests, including the confirmed expected failure DEF-002; checked 5/5 repeats
- [ ] Refresh state machine with `expect.poll`: online → COMPLETED, offline → FAILED,
      unresponsive → TIMED_OUT; unknown `refreshId` returns 404 (scenario 5)
- [ ] Terminal states never change (scenario 5)
- [ ] Flaky vehicle: first N refreshes return 503, then success (scenario 9, API part)
- [ ] Contract: status response field types and allowed values (scenario 11)
- [ ] Risk 1 from the Phase 1 exercise: concurrent `POST /refresh` for the same vehicle

### 4. E2E
- [ ] Refresh journey: ONLINE, refresh, timestamp updates (scenario 1)
- [ ] Offline vehicle: UI never shows "updated" (scenario 4); covers DEF-001 as a regression test
- [ ] Slow vehicle: pending, then result, no fixed waits (scenario 6)
- [ ] Unresponsive vehicle: TIMED_OUT and a retry option (scenario 7)
- [ ] Mocked UI with `page.route()`: service down 503/500 (scenario 8), expired token returns to
      sign-in (scenario 3, UI part)
- [ ] Recovery: 503, then retry succeeds (scenario 9)
- [ ] Fixtures for seeded users and vehicles
- [ ] Mobile project: journey 1 on an emulated phone (scenario 12)

### 5. CI
- [ ] GitHub Actions workflow: typecheck and tests on every push and PR
- [ ] HTML report as an artifact; traces kept on failure
- [ ] Status badge in the README

### 6. Reliability
- [ ] Introduce a deliberately flaky test, investigate it with traces, fix it
- [ ] Root-cause write-up in `docs/rca/`

### 7. QA artifacts
- [ ] Release readiness: go/no-go decision with evidence
- [ ] Known limitations and what's not tested, and why

### 8. Polish
- [ ] README final pass, remove "work in progress"
- [ ] Final review of the whole repo; learning log complete
