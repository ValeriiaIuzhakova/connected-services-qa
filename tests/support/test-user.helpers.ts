import { expect, type APIRequestContext } from '@playwright/test';
import type { TestUserResponse } from './test-user.types.ts';

interface CreateTestUserOptions {
  vehicles?: Array<{
    nickname?: string;
    connectivity?: 'ONLINE' | 'OFFLINE';
  }>;
}

export async function createTestUser(
  request: APIRequestContext,
  options?: CreateTestUserOptions
): Promise<TestUserResponse> {
  const response = options === undefined
    ? await request.post('/__test/users')
    : await request.post('/__test/users', { data: options });

  expect(response.status()).toBe(201);

  const user: TestUserResponse = await response.json();
  return user;
}
