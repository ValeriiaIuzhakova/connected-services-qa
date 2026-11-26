# Roadmap and progress

Update this file at the end of every working session: tick what's done and rewrite
**Current step**. Scenario numbers refer to the table in [test-strategy.md](test-strategy.md).

## Current step

**Stage 3, API tests: typing the vehicles response, then test 2 of `tests/api/auth.spec.ts`.**

1. In `tests/support/vehicle.types.ts` (currently empty): an interface for one vehicle in a list
   (`vin`, `nickname`) and one for the `GET /api/vehicles` response (`{ vehicles: [...] }`).
2. Reuse the vehicle interface in `TestUserResponse` (`tests/support/test-user.types.ts`) instead of
   the inline shape.
3. Type `body` in test 1 of `auth.spec.ts`. Check it: misspell `body.vehicels` and confirm
   `npm run typecheck` fails.
4. Test 2: `GET /api/vehicles` with no token returns 401 and the right error code. Does it need a
   test user at all?

The last commit is a WIP commit ("WIP: first API auth test..."). Replace or follow it with a proper
commit once the auth tests are done.

## Open items

- [ ] `expiresAt` in `TestUserResponse` is typed `unknown`; `sut/README.md` says it's an ISO date,
      which arrives as a string in JSON.
- [ ] E2E connectivity assertion uses `getByRole('definition').first()`, which depends on field
      order. Revisit when the card gets more tests. Possible accessibility observation: the UI gives
      no accessible link between a value and its label.
- [ ] When user setup is repeated in several tests, extract a helper into `tests/support/`.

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
- [ ] Auth: no token returns 401 (scenario 3)
- [ ] Auth: expired token returns 401, using `POST /__test/sessions/expire` (scenario 3)
- [ ] Auth, optional: login with a wrong password returns 401; with the right one, 200 and a token
- [ ] Access control: user A gets 403 on user B's vehicle, for status and refresh (scenario 2)
- [ ] Validation: malformed VIN returns 400, unknown VIN returns 404, error body shape (scenario 10)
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
