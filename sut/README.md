# System under test (SUT)

A deliberately small, fictional connected-vehicle service. **It exists only to be tested.**
One Node.js process (no framework, no build step) serves the web UI and a REST API.
The vehicle backend is simulated in memory: all data is lost when the server stops.

> The SUT may contain defects. Finding them is the job of the test suite.

## Run it

```bash
npm start              # http://127.0.0.1:3000, demo user: demo / demo-password
npm run start:test     # test hooks ON, refresh deadline 3 s
```

| Env var | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP port (binds to 127.0.0.1) |
| `REFRESH_TIMEOUT_MS` | `10000` | Deadline after which a pending refresh becomes `TIMED_OUT` |
| `TOKEN_TTL_MS` | `1800000` | Access token lifetime (30 min) |
| `TEST_HOOKS` | off | `1` enables the `/__test/*` endpoints |

## API

All `/api/*` endpoints except login require `Authorization: Bearer <token>`.
Errors always have the shape `{ "error": { "code": "...", "message": "..." } }`.

| Method & path | Success | Notes |
|---|---|---|
| `POST /api/auth/login` `{username, password}` | `200 {token, expiresAt}` | `401 INVALID_CREDENTIALS`, `400 INVALID_REQUEST` |
| `GET /api/vehicles` | `200 {vehicles: [{vin, nickname}]}` | Only the caller's vehicles |
| `GET /api/vehicles/:vin/status` | `200 {vin, nickname, connectivity, batteryPercent, lastUpdatedAt}` | `connectivity`: `ONLINE` \| `OFFLINE`; `lastUpdatedAt`: ISO 8601 |
| `POST /api/vehicles/:vin/refresh` | `202 {refreshId, vin, state: "PENDING", createdAt}` | `503 VEHICLE_SERVICE_UNAVAILABLE` |
| `GET /api/refresh/:refreshId` | `200 {refreshId, vin, state, createdAt, completedAt?, failureReason?}` | `404 REFRESH_NOT_FOUND` |

Common errors: `401 UNAUTHENTICATED` / `401 TOKEN_EXPIRED`, `400 INVALID_VIN`, `404 VEHICLE_NOT_FOUND`,
`403 FORBIDDEN` (vehicle belongs to another user), `400 INVALID_JSON`, `500 INTERNAL_ERROR`.

### Business rules

- A VIN is 17 characters: digits and capital letters except `I`, `O`, `Q`.
- A refresh is asynchronous: `PENDING` → exactly one of `COMPLETED`, `FAILED` (`failureReason: VEHICLE_OFFLINE`)
  or `TIMED_OUT`. Terminal states never change.
- `COMPLETED` updates `lastUpdatedAt` (and battery, if the vehicle reports a new value) and sets connectivity `ONLINE`.
- `FAILED` sets connectivity to `OFFLINE`. It does **not** change `lastUpdatedAt`: that is the time of the last successful contact.
- Users can only see and act on their own vehicles and their own refresh requests.

## Refresh lifecycle

```
POST /refresh ──► PENDING ──(vehicle answers in time)──► COMPLETED   (online / flaky after N failures)
     │                    ├─(vehicle reports offline)──► FAILED      (offline)
     │                    └─(deadline passes)──────────► TIMED_OUT   (unresponsive, or delay > deadline)
     └─► 503 (flaky: first N attempts are rejected before any refresh is created)
```

## Test hooks (`TEST_HOOKS=1` only)

**`POST /__test/users`** creates a new user with new vehicles and returns credentials and a ready-to-use token.
Each call creates fresh, isolated data, so tests can run in parallel.

```json
{
  "vehicles": [
    { "nickname": "My car", "connectivity": "ONLINE", "batteryPercent": 80,
      "lastUpdatedAt": "2026-01-01T10:00:00.000Z",
      "behaviour": { "mode": "online", "responseDelayMs": 300, "reportedBatteryPercent": 75 } }
  ]
}
```

All fields are optional. With no body, it creates one online vehicle. Behaviour modes:

| `mode` | Extra fields | Result of a refresh |
|---|---|---|
| `online` | `responseDelayMs` (default 300), `reportedBatteryPercent` | `COMPLETED` after the delay (`TIMED_OUT` if delay > deadline) |
| `offline` | `responseDelayMs` | `FAILED` / `VEHICLE_OFFLINE` |
| `unresponsive` | none | `TIMED_OUT` at the deadline |
| `flaky` | `failuresBeforeSuccess` (required), `responseDelayMs`, `reportedBatteryPercent` | First N `POST /refresh` calls return `503`, then like `online` |

Response: `201 {username, password, token, expiresAt, vehicles: [{vin, nickname}]}`

**`POST /__test/sessions/expire` `{token}`** expires that token immediately (`204`), so tests never wait for real expiry.

## UI notes for test authors

- The token is stored in `sessionStorage` under `csqa.token`.
- Each vehicle is an `article` named after its nickname, which works with `getByRole('article', { name })`.
- Timestamps are shown in a fixed `YYYY-MM-DD HH:MM:SS UTC` format, independent of locale.
- The UI polls the refresh status every 500 ms.
