# Learning log

Honest record of who produced what. Used for truthful CV and interview statements.

**Legend:** **Independent**: I wrote it without help · **Guided**: I wrote it after hints or review · **AI-generated**: written by Claude, reviewed by me

| Date | Item | Authorship | Notes |
|---|---|---|---|
| 2026-11-09 | SUT (`sut/`: server, auth, simulated vehicle service, test hooks, UI) | AI-generated | Intentionally out of learning scope. May contain deliberate defects for the test suite to find. |
| 2026-11-09 | `package.json`, `tsconfig.json`, `.nvmrc`, `.gitignore` (initial) | AI-generated | Reviewed and explained by me on 2026-11-15 in Phase 2 |
| 2026-11-09 | Test strategy draft and 12 candidate scenarios | AI-generated (draft) | I review, extend and own the final version |
| 2026-11-10 | Exploratory session: found the stale-connectivity defect after a failed refresh | Independent | Also noticed that sign-out/sign-in shows the correct state, which points to a front-end defect |
| 2026-11-10 | Root cause of the stale-connectivity defect from the Network tab: no `GET /status` after `FAILED`, unlike `COMPLETED` | Guided | Hint: compare the requests after a failed and a successful refresh |
| 2026-11-10 | UX proposal: "Last contact with vehicle" plus a separate last-attempt line | Guided idea, AI-written proposal | The idea to create a UX proposal and not a defect, and problem framing were mine; Claude wrote the proposal and acceptance criteria |
| 2026-11-11 | DEF-001 defect report | Guided | Written by me and revised after two review rounds with Claude |
| 2026-11-11 | Code-level root cause in app.js | Guided | Found by me; hint from Claude: compare the success and failure branches |
| 2026-11-11 | Single-run evidence with before/after API verification | Guided | Claude suggested the method; I carried it out |
| 2026-11-12 | Phase 1 exercise: acceptance criteria, risks, API vs E2E answer | Independent | Written by me; revised after one review round with Claude |
| 2026-11-15 | Explained `package.json`, `tsconfig.json` and `.nvmrc` | Independent | Claude's review added: `engines` only warns; Node strips types without checking them. Claude spotted that local Node 22 didn't match .nvmrc (24); I fixed it with nvm use |
| 2026-11-15 | npm install blocked: registry and lockfile fix | Guided | Claude diagnosed the 403 (a network filter blocked the public npm registry) and the stale hidden lockfile; I ran the fix (install through an internal registry mirror, then switch the lockfile back to the public registry) |
| 2026-11-15 | Playwright install and dependency analysis | Independent | Explained devDependencies vs dependencies, the transitive packages, and why the lockfile diff is large; pinned the exact version after a hint |
| 2026-11-15 | `playwright.config.ts` and `npm test` script | Independent | Wrote it using the Playwright docs; fixed the TypeScript `noPropertyAccessFromIndexSignature` error myself (`process.env['CI']`) |
| 2026-11-15 | Config improvements after review | Guided | Claude flagged the `reuseExistingServer` risk; I moved tests to their own port (3100) so they never reuse a manual server with test hooks off, and added `fullyParallel` because each test creates isolated data. Added single port constant.|
| 2026-11-19 | First Playwright E2E test — user setup, UI sign-in, connectivity assertion | Guided | Created a fresh user via API for fast, deterministic, isolated test data, while keeping UI sign-in within E2E scope. Used `await expect(locator).toHaveText()` for auto-retrying assertions instead of a one-time `expect(await locator.textContent())`. Chose `vehicleCard.getByRole('definition').first()` with `toHaveText('Online')` for a precise assertion and clear failure message. Trade-off: `.first()` relies on field order rather than associating the value with its Connectivity label. A more stable label-based locator would be preferable if supported by the UI. |
| 2026-11-24 | TypeScript drill — API response typing and module imports | Guided | Added a `TestUserResponse` interface because `response.json()` returns `any`, so TypeScript couldn't catch typos like `user.usrname`. Initially ran into an import error because I missed the `.ts` extension required by our NodeNext/ESM setup. That also hid the typo error, since TypeScript couldn't resolve the interface. Moved the shared type to `tests/support/` so I can reuse it in both E2E and API tests without duplicating code. |
| 2026-11-26 | `README.md` (project overview, roadmap, how to run) | AI-generated | Written by Claude from the project context at my request |
| 2026-11-26 | `CLAUDE.md` (coaching rules, authorship rules, conventions) and `docs/roadmap.md` (progress tracker) | AI-generated | Drafted by Claude from our sessions so the coaching setup is portable across machines |
| 2026-11-30 | `package.json`, `package-lock.json` | Guided | Fixed cross-platform Playwright startup using `cross-env`; typecheck, API and Chromium tests passed on Windows 11. |
| 2026-12-01 | Vehicle response types, `ApiErrorResponse`, and no-token API test | Guided | Added shared response types so TypeScript checks API data instead of treating it as `any`. Typecheck caught the `vehicls` typo before runtime. The no-token test needs no user setup because it creates no state. Asserted `401 UNAUTHENTICATED` using the error code rather than the message, which may change. |
| 2026-12-01 | Expired-token API test | Guided | Added a pre-expiry `200` check to prove the token changes from valid to expired, and a `204` guard to confirm the expiration hook worked. Deliberately skipped expiration and got `Received: 200` instead of `401`, confirming the test detects missing expiration. |
