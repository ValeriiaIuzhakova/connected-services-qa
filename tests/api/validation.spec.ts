import { test, expect } from '@playwright/test';
import { createTestUser } from '../support/test-user.helpers.ts';
import type { ApiErrorResponse } from '../support/api-error.types.ts';

test('GET vehicle status returns 400 for a VIN with a forbidden character', async ({ request }) => {
  // Arrange: The 17-character VIN contains forbidden 'I'.
  const user = await createTestUser(request);
  const invalidVin = 'ZZZ0000000000000I';

  // Act: Request status with the invalid VIN.
  const response = await request.get(`/api/vehicles/${invalidVin}/status`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });

  // Assert: Invalid characters must fail validation, not resource lookup.
  expect(response.status()).toBe(400);
  const body: ApiErrorResponse = await response.json();
  expect(body).toMatchObject({
    error: { code: 'INVALID_VIN', message: expect.any(String) },
  });
});

test('GET vehicle status returns 400 for a 16-character VIN (DEF-002)', async ({ request }) => {
  // Arrange: The README requires exactly 17 characters.
  const user = await createTestUser(request);
  const shortVin = 'ZZZ0000000000000';

  // Act: Request status with the too-short VIN.
  const response = await request.get(`/api/vehicles/${shortVin}/status`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });
  const body: ApiErrorResponse = await response.json();

  // Guard: Validate the error envelope before marking a known failure.
  // If setup breaks or the response shape changes, the test must fail normally.
  expect(body).toMatchObject({
    error: { code: expect.any(String), message: expect.any(String) },
  });

  // DEF-002: Current SUT accepts 11-17 characters, reaching the 404 lookup.
  // Annotate only the documented, specific wrong response. If fixed, this
  // becomes a normal pass; unrelated errors must not be treated as expected.
  test.fail(
    response.status() === 404 && body.error.code === 'VEHICLE_NOT_FOUND',
    'DEF-002: VIN length validation; see docs/defects/DEF-002-vin-length-validation.md'
  );

  // Assert: A 16-character VIN must be rejected as malformed.
  expect(response.status()).toBe(400);
  expect(body).toMatchObject({
    error: { code: 'INVALID_VIN', message: expect.any(String) },
  });
});

test('GET vehicle status returns 400 for an 18-character VIN', async ({ request }) => {
  // Arrange: The VIN is one character longer than the 17-character contract.
  const user = await createTestUser(request);
  const longVin = 'ZZZ000000000000000';

  // Act: Request status with the too-long VIN.
  const response = await request.get(`/api/vehicles/${longVin}/status`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });

  // Assert: The upper boundary must be enforced.
  expect(response.status()).toBe(400);
  const body: ApiErrorResponse = await response.json();
  expect(body).toMatchObject({
    error: { code: 'INVALID_VIN', message: expect.any(String) },
  });
});

test('GET vehicle status returns 404 for a valid-format unknown VIN', async ({ request }) => {
  // Arrange: The SUT currently generates TSTV... test VINs and DEMAVEH... demo VINs.
  // This valid 17-character ZZZ... VIN cannot collide with those generators.
  // Revisit this white-box assumption if VIN creation changes.
  const user = await createTestUser(request);
  const unknownVin = 'ZZZ00000000000000';

  // Act: Request status for a vehicle that does not exist.
  const response = await request.get(`/api/vehicles/${unknownVin}/status`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });

  // Assert: Missing and malformed vehicles have different errors.
  expect(response.status()).toBe(404);
  const body: ApiErrorResponse = await response.json();
  expect(body).toMatchObject({
    error: { code: 'VEHICLE_NOT_FOUND', message: expect.any(String) },
  });
});
