# Phase 1 Exercise — Acceptance Criteria, Risks & Test Strategy

**Project:** Connected Services QA Automation  
**Feature:** Vehicle Status Refresh  
**References:** `sut/README.md`, `sut/public/app.js`, `docs/defects/DEF-001-stale-connectivity.md`

## 1. Acceptance Criteria — Vehicle Status Refresh

The acceptance criteria are derived from the business rules in `sut/README.md`. Exact UI messages and button behavior are based on the current `app.js` implementation and should be validated with the Product Owner.

### AC-01: Refresh initiation

**Given** an authenticated user is viewing a vehicle's status  
**When** they click **Refresh status**  
**Then:**
- The button changes to `Refreshing…` and becomes disabled.
- The UI displays `Contacting your vehicle…`.
- The application initiates an asynchronous refresh operation and polls its status.
- The button becomes available again when the operation finishes or fails, provided the session remains active.

### AC-02: Successful refresh — COMPLETED

**Given** a vehicle refresh is in progress  
**When** the backend reports `COMPLETED`  
**Then:**
- Connectivity is updated to `Online`.
- The dashboard retrieves and displays the latest connectivity, battery level, and `lastUpdatedAt` values.
- `lastUpdatedAt` reflects the latest successful vehicle contact.
- The UI displays `Status updated.`
- The refresh button becomes available again.

### AC-03: Failed refresh — FAILED

**Given** a vehicle initially displays `Connectivity: Online`  
**When** its refresh operation completes with `FAILED / VEHICLE_OFFLINE`  
**Then:**
- The backend changes connectivity to `OFFLINE`.
- The dashboard updates connectivity to `Offline` without requiring a reload or reauthentication.
- The UI displays `Your vehicle appears to be offline. Please try again later.`
- `lastUpdatedAt` remains unchanged because no successful contact occurred.
- The refresh button becomes available again.

**Known defect:** DEF-001 — the frontend currently fails to synchronize connectivity after a failed refresh.

### AC-04a: Server-side timeout — TIMED_OUT

**Given** a vehicle does not respond before the backend's configured `REFRESH_TIMEOUT_MS` deadline  
**When** the backend transitions the refresh from `PENDING` to `TIMED_OUT`  
**Then:**
- The terminal operation state is `TIMED_OUT`.
- The UI displays `Your vehicle did not respond in time. Please try again.`
- The refresh button becomes available again.
- The application does not report a successful refresh.

**Configuration:** Default server deadline is 10 seconds; `npm run start:test` uses 3 seconds.

**Open question:** The README does not specify whether `TIMED_OUT` changes connectivity or how the UI should represent the last known status.

### AC-04b: Client-side polling timeout

**Given** the backend continues reporting `PENDING`  
**When** the frontend reaches its 30-second polling limit (`MAX_POLL_DURATION_MS`)  
**Then:**
- The frontend stops polling and treats the operation as locally timed out.
- The UI displays `Your vehicle did not respond in time. Please try again.`
- The refresh button becomes available again.
- The application does not present the operation as successfully completed.

**Important distinction:** A client-side timeout does not establish that the backend operation has failed or reached a terminal state. The backend may still complete later.

### AC-05: Service unavailable — HTTP 503

**Given** the user initiates a vehicle refresh  
**When** the refresh-start API returns HTTP `503 Service Unavailable`  
**Then:**
- No refresh operation is created.
- The UI displays `The service is temporarily unavailable. Please try again.`
- No refresh polling occurs.
- The refresh button becomes available again.
- The UI does not indicate that the status was successfully updated.

**Implementation note:** The current UI retains the previously displayed vehicle status. Whether it should explicitly mark that information as unverified requires product clarification.

### AC-06: Other refresh and polling errors

**Given** the user initiates a refresh  
**When** the refresh-start request fails for a reason other than 503, or returns an invalid successful response without a refresh ID  
**Then:**
- The UI displays `The refresh could not be started. Please try again.`
- No refresh polling begins.
- The refresh button becomes available again.

**Given** a refresh operation is already being polled  
**When** polling fails because of an API or network error  
**Then:**
- The UI displays `Something went wrong. Please try again.`
- The refresh button becomes available again.
- The application does not falsely report refresh success.

**Additional test condition:** If refreshing vehicle-status data fails after a completed operation, the UI must not incorrectly claim that the displayed data was updated.

### AC-07: Session expires during refresh

**Given** an authenticated user has initiated a refresh  
**When** an API request returns `401` because the access token has expired  
**Then:**
- The stored token is cleared.
- The user is returned to the sign-in view.
- The UI displays `Your session has expired. Please sign in again.`
- No successful refresh confirmation is displayed.

### AC-08: Authentication and vehicle ownership

**Given** a user is authenticated  
**When** they request vehicle information or initiate or inspect a refresh  
**Then:**
- They can only view their own vehicles and their associated refresh operations.
- Requests targeting another user's vehicles or refresh operations are denied.
- Unauthenticated requests are rejected.
- Unauthorized vehicle data or refresh results are never exposed.

**API coverage:** `GET /api/vehicles`, `GET /api/vehicles/:vin/status`, `POST /api/vehicles/:vin/refresh`, and `GET /api/refresh/:refreshId`.

The API specification defines `401 UNAUTHENTICATED`, `401 TOKEN_EXPIRED`, and `403 FORBIDDEN`. The precise response for accessing another user's refresh ID should be verified rather than assumed.

---

## 2. Additional Product Risks

### Risk 1 — Concurrent refreshes and race conditions

**Likelihood:** High — users may repeatedly click Refresh when a response is delayed.  
**Impact:** Medium — duplicate requests or out-of-order responses could create misleading vehicle status or feedback.

**Risk:** Multiple refresh operations may be initiated simultaneously, potentially producing duplicate backend operations or inconsistent UI updates.

**Impact on the driver:** The driver may see outdated connectivity information or feedback that does not correspond to the most recent refresh attempt.

**How to test:**
- Rapidly click Refresh and verify the UI prevents duplicate submissions for the same vehicle.
- Send concurrent `POST /refresh` requests directly to the API for the same vehicle.
- Refresh different vehicles simultaneously and verify their states remain independent.
- Use Playwright's `page.route()` to delay specific responses and check that outdated data does not overwrite newer information.

**Specification gap:** The README does not define how the API should handle a second refresh request while the first remains `PENDING`. This requires a product/API contract decision.

### Risk 2 — Misleading connectivity after failures

**Likelihood:** High for the known failed-refresh scenario; frequency in normal usage is unknown.  
**Impact:** High — incorrect connectivity information may lead drivers to assume their vehicle is reachable when it is offline.

**Risk:** After a failed refresh, timeout, or service error, the dashboard may display stale connectivity without adequately communicating its validity.

**Impact on the driver:** The driver may rely on outdated status information, potentially expecting connected services to work when the vehicle cannot be reached.

**How to test:**
- Reproduce `FAILED / VEHICLE_OFFLINE` and compare backend connectivity with the dashboard (DEF-001).
- Verify `lastUpdatedAt` remains unchanged after a failed refresh.
- Simulate server and client timeouts, validating that the UI does not imply successful contact.
- Simulate HTTP 503 and verify appropriate error feedback.
- Verify recovery after a subsequent successful refresh, including clearing obsolete error messages.

**Specification gap:** The required treatment of stale or unverified connectivity following timeouts and service failures is not explicitly defined.

---

## 3. API vs E2E Testing — 60-Second Interview Answer

I would prioritize API tests for validating business logic, state transitions, and error handling because they are faster, more isolated, and easier to diagnose.

At the API level, I'd verify `PENDING → COMPLETED / FAILED / TIMED_OUT`, connectivity changes, timestamp rules, authentication, authorization, invalid requests, and service failures.

At the E2E level, I'd cover a smaller set of critical customer journeys to verify that the browser accurately reflects backend state and communicates outcomes clearly.

DEF-001 demonstrates why both levels matter: the backend correctly updated connectivity to `OFFLINE`, but the frontend continued displaying `Online`. API tests alone wouldn't have detected that inconsistency; an E2E assertion against the displayed connectivity would.

I wouldn't test everything through E2E because browser tests are slower, more susceptible to flakiness, and harder to diagnose when they fail.

My approach would be to run fast API checks on every push, supported by a focused set of E2E tests covering the most important user-visible risks.