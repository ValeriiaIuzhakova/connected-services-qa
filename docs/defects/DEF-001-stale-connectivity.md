# DEF-001: Vehicle dashboard shows stale connectivity after failed refresh

## 1. Severity and priority

**Severity: Major**

After a failed refresh, the dashboard incorrectly shows the vehicle as `Online`, potentially leading drivers to believe their vehicle is reachable when it is actually offline.

**Mitigating factors:** An offline error message is displayed, and connectivity is corrected after signing out and back in.

**Priority: High**

The defect affects a core vehicle-status journey and is consistently reproducible. The affected frontend code path has been identified, making the fix targeted and suitable for prioritization before release.

**Reproducibility:** 3/3 attempts with fresh initial state.

## 2. Environment

- **Application:** Connected Services (local SUT)
- **URL:** http://127.0.0.1:3000/
- **SUT revision:** `c7c7d07`
- **Start command:** `npm start`
- **Browser:** Google Chrome 157.0.8103.39 (arm64)
- **OS:** macOS Tahoe 26.7.2 (Build 25G332)
- **Found:** 10 November 2026
- **Evidence:** 11 November 2026
- **Test type:** Manual exploratory testing using Chrome DevTools

## 3. Preconditions

- SUT server freshly started using `npm start`, restoring the initial in-memory demo data. Browser reload alone does not reset backend state.
- User authenticated with `demo` / `demo-password`.
- **Weekend car** (`DEMAVEH0000000002`) initially displays `Connectivity: Online`.
- Simulated vehicle service is configured to fail refresh operations with `VEHICLE_OFFLINE`.

## 4. Steps to reproduce

1. Open Chrome DevTools → Network → Fetch/XHR and clear the existing request log.
2. Click **Refresh status** on Weekend car.
3. Wait for the message: `Your vehicle appears to be offline. Please try again later.`
4. Observe the Connectivity value on the same vehicle card.

**Result:** Connectivity remains `Online` despite the failed refresh.

### Additional backend verification

Without reloading or signing out, execute the following in Chrome DevTools → Console:

```javascript
const response = await fetch(
  '/api/vehicles/DEMAVEH0000000002/status',
  {
    headers: {
      Authorization: `Bearer ${sessionStorage.getItem('csqa.token')}`
    }
  }
);
console.log(response.status, await response.json());
```

Compare the API connectivity value with the dashboard.

## 5. Expected vs actual results

### Expected

According to `sut/README.md`:

> `FAILED` sets connectivity to `OFFLINE`. It does **not** change `lastUpdatedAt`: that is the time of the last successful contact.

After a failed refresh, the dashboard should display `Connectivity: Offline` without requiring reauthentication or a page reload. The last successful contact timestamp must remain unchanged.

### Actual

- Refresh operation completes with `FAILED / VEHICLE_OFFLINE`.
- UI displays the appropriate offline error message.
- **Connectivity incorrectly remains `Online`.**
- Vehicle-status API correctly reports `OFFLINE`.
- `lastUpdatedAt` remains unchanged in the backend.
- Signing out and back in updates the dashboard to `Offline`.

## 6. Evidence

**Single verified run — 11 November 2026**

### Screenshot

![Weekend car showing stale connectivity after a failed refresh](img/DEF-001-stale-connectivity.png)

*Figure 1. Weekend car displays Connectivity: Online alongside an offline error message. The selected Network response confirms that the same vehicle's refresh operation failed.*

- **Red arrow:** Stale `Online` connectivity displayed on the Weekend car card.
- **Network panel:** Shows one refresh operation and its polling requests, identified by refresh ID `dcb81fb7-4249-4314-aa78-453a68beece5`.
- **Response tab:** Confirms VIN `DEMAVEH0000000002`, `state: FAILED`, and `failureReason: VEHICLE_OFFLINE`.
- No automatic follow-up `GET /api/vehicles/:vin/status` was observed after the failed refresh.

### Refresh API response

```json
{
  "refreshId": "dcb81fb7-4249-4314-aa78-453a68beece5",
  "vin": "DEMAVEH0000000002",
  "state": "FAILED",
  "createdAt": "2026-11-11T19:47:48.509Z",
  "failureReason": "VEHICLE_OFFLINE",
  "completedAt": "2026-11-11T19:47:50.014Z"
}
```

### Vehicle status API verification

Endpoint: `GET /api/vehicles/DEMAVEH0000000002/status`

| Field | Before refresh | After FAILED refresh |
|---|---|---|
| HTTP status | 200 | 200 |
| Connectivity | `ONLINE` | `OFFLINE` |
| Battery | 41% | 41% |
| `lastUpdatedAt` | `2026-11-08T19:33:07.814Z` | `2026-11-08T19:33:07.814Z` |
| Dashboard connectivity | `Online` | `Online` (incorrect) |

The authenticated API request was executed before and after the refresh without reloading or reauthenticating.

**Conclusion:** The backend correctly changes connectivity to `OFFLINE` and preserves `lastUpdatedAt`, while the existing frontend view continues displaying stale connectivity.

## 7. Analysis and root cause

**Confirmed defect:** The frontend does not synchronize the displayed connectivity after a failed refresh, despite the backend reporting the correct state.

**Code-level root cause: Confirmed in `sut/public/app.js`.**

In `refreshVehicle()`:

- **Lines 143–146 (`COMPLETED`):** Calls `await loadStatus(card, vin)` to retrieve updated vehicle data.
- **Lines 147–149 (`FAILED`):** Updates only the error message, without calling `loadStatus()`.
- **Lines 98–109 (`loadStatus`):** Fetches and renders the current connectivity, battery, and last-updated timestamp.

Consequently, the `FAILED` branch leaves the previous `Online` value displayed until the vehicle status is loaded again.

**Affected component:** Frontend refresh-completion handling / UI state synchronization.

### Recommended fix

Update the `FAILED` branch to synchronize vehicle status with the backend, similarly to the `COMPLETED` branch.

**Important:** Call `loadStatus()` before setting the final offline feedback message, since `loadStatus()` can write `Status is currently unavailable.` into the same message element.

Handle status-fetch failures explicitly so that an unsuccessful re-fetch does not silently leave stale connectivity information or misrepresent the final state.

## 8. Regression test idea

**Test level:** Playwright UI/E2E integration test.

**Scenario:** Connectivity updates correctly after a failed vehicle refresh.

1. Create an isolated test user with a vehicle initially `ONLINE` and configured for a failed refresh using `POST /__test/users`.
2. Authenticate as the test user and open the dashboard.
3. Verify initial `Connectivity: Online` and record `lastUpdatedAt`.
4. Trigger **Refresh status** through the UI.
5. Wait until the refresh operation completes with `FAILED / VEHICLE_OFFLINE`.
6. Verify that the backend reports `connectivity: OFFLINE`.
7. Assert that the dashboard displays `Connectivity: Offline` without reloading or reauthenticating.
8. Verify the offline message and that `lastUpdatedAt` remains unchanged.

**Automation considerations:**

- Use isolated test users and vehicles instead of shared demo data.
- Ensure independent test state for parallel execution.
- Synchronize using observable API/UI conditions, not fixed delays.
- Cover the case where fetching the updated vehicle status fails.
- Capture Playwright traces, screenshots, and relevant API responses on failure.