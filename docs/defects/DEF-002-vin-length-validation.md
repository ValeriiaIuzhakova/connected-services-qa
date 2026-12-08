# DEF-002: A 16-character VIN returns 404 instead of 400

## 1. Severity and priority

**Status: Confirmed — 8 December 2026.**

**Severity: Minor**

The vehicle-status API classifies a malformed VIN as a nonexistent vehicle. This violates the documented validation contract and could lead API clients to handle a bad request as a missing resource. No production impact or security consequence has been established.

**Priority: To be agreed.** Fix before declaring VIN validation contract-compliant.

**Reproducibility:** The incorrect result was reproduced in **5/5 runs** with `--repeat-each=5`.

## 2. Environment

- **Application:** Connected Services (local SUT)
- **SUT revision:** `f5d7abe`
- **Date found and verified:** 8 December 2026
- **OS:** Windows 11
- **Node.js used:** `v26.14.0` (`.nvmrc` specifies Node 24)
- **Test runner:** Playwright API tests (`tests/api/validation.spec.ts`)
- **API base URL:** `http://127.0.0.1:3100`
- **SUT start command:** `npm run start:test` (started by Playwright's `webServer` configuration)
- **Reproduction command:** `npx playwright test tests/api/validation.spec.ts --project=api`
- **Repeat command:** `npx playwright test tests/api/validation.spec.ts --project=api --repeat-each=5`

## 3. Preconditions

- Test hooks are enabled (`TEST_HOOKS=1`).
- An isolated user is created with `POST /__test/users`, providing a valid Bearer token.
- The requested VIN is `ZZZ0000000000000`: **16 characters**, all otherwise permitted.
- In the tested SUT, the `ZZZ` prefix is not produced by test hooks (`TSTV` prefix) or demo data (`DEMAVEH` prefix), so this VIN does not identify an existing vehicle. This is a white-box test-data assumption.

According to `sut/README.md`, a VIN must consist of **exactly 17** digits or uppercase letters excluding `I`, `O`, and `Q`.

## 4. Steps to reproduce

1. Run the Playwright API validation suite against the SUT started with test hooks enabled.
2. Create a test user and obtain the returned token.
3. Send `GET /api/vehicles/ZZZ0000000000000/status` with `Authorization: Bearer <token>`.
4. Inspect the HTTP status and `error.code`.

## 5. Expected vs actual results

### Expected

The 16-character VIN fails validation with **HTTP `400`** and **`INVALID_VIN`**.

### Actual — observed

The API returns **HTTP `404`** and **`VEHICLE_NOT_FOUND`**. The status assertion reported:

```text
Expected: 400
Received: 404
```

The same incorrect result was reproduced in **5 out of 5 runs**. Deliberate failures were also performed separately on the status assertion and the error-code assertion, confirming that each catches a mismatch.

## 6. Analysis, recommended fix and regression coverage

**Code-level cause identified in `sut/server.ts`:**

```typescript
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{11,17}$/;
```

The `{11,17}` quantifier accepts VINs between 11 and 17 characters. In `requireOwnedVehicle()`, the 16-character VIN passes this validation, then `vehicles.getVehicle(vin)` fails to find it and returns `404 VEHICLE_NOT_FOUND`.

**Recommended fix:** Require exactly 17 allowed characters:

```typescript
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
```

**Regression coverage:** `tests/api/validation.spec.ts`

| Test input | Expected response | Purpose |
|---|---|---|
| `ZZZ0000000000000I` (17 characters; forbidden `I`) | `400 INVALID_VIN` | Invalid character |
| `ZZZ0000000000000` (16 characters) | `400 INVALID_VIN` | Short-length boundary; DEF-002 |
| `ZZZ000000000000000` (18 characters) | `400 INVALID_VIN` | Long-length boundary |
| `ZZZ00000000000000` (17 characters; absent) | `404 VEHICLE_NOT_FOUND` | Valid format, missing resource |

The known-defect test uses a conditional `test.fail()` for the observed incorrect response. Once fixed, it should pass normally, and the annotation should be removed.

## 7. Follow-up after the fix

- [ ] Verify both `GET /api/vehicles/:vin/status` and `POST /api/vehicles/:vin/refresh` reject 16-character VINs with `400 INVALID_VIN`; remove the conditional `test.fail()`, rerun validation tests, and close DEF-002.
