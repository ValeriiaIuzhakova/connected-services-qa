import { test, expect } from '@playwright/test';
import { createTestUser } from '../support/test-user.helpers.ts';
import type { ApiErrorResponse } from '../support/api-error.types.ts';

test('GET /api/vehicles/:vin/status returns 403 for a vehicle owned by another user', async ({ request }) => {
  // Arrange: Create two isolated users.
  const userA = await createTestUser(request, { vehicles: [] });
  expect(userA.vehicles).toHaveLength(0);

  const userB = await createTestUser(request);
  const vehicleB = userB.vehicles[0];

  if (!vehicleB) {
    throw new Error('Test setup failed: user B has no vehicle');
  }

  // Guard: Confirm B can access their own vehicle.
  const ownerResponse = await request.get(
    `/api/vehicles/${vehicleB.vin}/status`,
    {
      headers: {
        Authorization: `Bearer ${userB.token}`,
      },
    }
  );

  expect(ownerResponse.status()).toBe(200);

  // Act: User A attempts to access user B's vehicle.
  const response = await request.get(
    `/api/vehicles/${vehicleB.vin}/status`,
    {
      headers: {
        Authorization: `Bearer ${userA.token}`,
      },
    }
  );

  // Assert: Access is forbidden.
  expect(response.status()).toBe(403);

  const body: ApiErrorResponse = await response.json();
  expect(body.error.code).toBe('FORBIDDEN');
});

test('POST /api/vehicles/:vin/refresh returns 403 for a vehicle owned by another user', async ({ request }) => {
  // Arrange: Create two isolated users.
  const userA = await createTestUser(request, { vehicles: [] });
  expect(userA.vehicles).toHaveLength(0);

  const userB = await createTestUser(request);
  const vehicleB = userB.vehicles[0];

  if (!vehicleB) {
    throw new Error('Test setup failed: user B has no vehicle');
  }

  // Guard: Confirm B can access their own vehicle.
  const ownerResponse = await request.get(
    `/api/vehicles/${vehicleB.vin}/status`,
    {
      headers: {
        Authorization: `Bearer ${userB.token}`,
      },
    }
  );

  expect(ownerResponse.status()).toBe(200);

  // Act: User A attempts to refresh user B's vehicle.
  const response = await request.post(
    `/api/vehicles/${vehicleB.vin}/refresh`,
    {
      headers: {
        Authorization: `Bearer ${userA.token}`,
      },
    }
  );

  // Assert: The refresh request is forbidden.
  expect(response.status()).toBe(403);

  const body: ApiErrorResponse = await response.json();
  expect(body.error.code).toBe('FORBIDDEN');
});
