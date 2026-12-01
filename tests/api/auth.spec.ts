import { test, expect } from '@playwright/test';
import type { TestUserResponse } from '../support/test-user.types.ts';
import type { VehiclesResponse } from '../support/vehicle.types.ts';
import type { ApiErrorResponse } from '../support/api-error.types.ts';

test('GET /api/vehicles returns 200 with a valid token', async ({ request }) => {
  // Arrange: Create an isolated test user.
  const nickname = 'Auth Test Car';
  const createResponse = await request.post('/__test/users', {
    data: {
      vehicles: [
        {
          nickname,
          connectivity: 'ONLINE',
        },
      ],
    },
  });

  expect(createResponse.status()).toBe(201);

  const user: TestUserResponse = await createResponse.json();

  // Act: Access the user's vehicles with their token.
  const response = await request.get('/api/vehicles', {
    headers: {
      Authorization: `Bearer ${user.token}`,
    },
  });

  // Assert: The request succeeds.
  expect(response.status()).toBe(200);

  const body: VehiclesResponse = await response.json();
  expect(body.vehicles).toHaveLength(1);
  expect(body.vehicles[0]?.nickname).toBe(nickname);
});

test('GET /api/vehicles returns 401 without a token', async ({ request }) => {
  // Arrange: No user or token needed.

  // Act: Request vehicles without an Authorization header.
  const response = await request.get('/api/vehicles');

  // Assert: Verify the status and specific authentication error.
  expect(response.status()).toBe(401);

  const body: ApiErrorResponse = await response.json();
  expect(body.error.code).toBe('UNAUTHENTICATED');
});

test('GET /api/vehicles returns 401 with an expired token', async ({ request }) => {
  // Arrange: Create an isolated user with a valid token.
  const createResponse = await request.post('/__test/users');
  expect(createResponse.status()).toBe(201);

  const user: TestUserResponse = await createResponse.json();

  // Guard: Confirm this token works before expiring it.
  const validResponse = await request.get('/api/vehicles', {
    headers: {
      Authorization: `Bearer ${user.token}`,
    },
  });

  expect(validResponse.status()).toBe(200);

  // Expire the token and verify the test setup succeeded.
  const expireResponse = await request.post('/__test/sessions/expire', {
    data: { token: user.token },
  });

  expect(expireResponse.status()).toBe(204);

  // Act: Access the protected endpoint with the expired token.
  const response = await request.get('/api/vehicles', {
    headers: {
      Authorization: `Bearer ${user.token}`,
    },
  });

  // Assert: The API identifies the expired token.
  expect(response.status()).toBe(401);

  const body: ApiErrorResponse = await response.json();
  expect(body.error.code).toBe('TOKEN_EXPIRED');
});
