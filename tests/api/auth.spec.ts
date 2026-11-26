import { test, expect } from '@playwright/test';
import type { TestUserResponse } from '../support/test-user.types.ts';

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

  const body = await response.json();
  expect(body.vehicles).toHaveLength(1);
  expect(body.vehicles[0]?.nickname).toBe(nickname);
});
