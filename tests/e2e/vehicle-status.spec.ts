
import { test, expect } from '@playwright/test';
import type { TestUserResponse } from '../support/test-user.types.ts';

test('new user signs in and sees an online vehicle', async ({ request, page }) => {
    const nickname = 'My QA Test Car';

    // Arrange: Create an isolated user with one online vehicle.
    const response = await request.post('/__test/users', {
        data: {
            vehicles: [
                {
                    nickname,
                    connectivity: 'ONLINE',
                    batteryPercent: 80,
                    lastUpdatedAt: '2026-01-01T10:00:00.000Z',
                    behaviour: {
                        mode: 'online',
                    },
                },
            ],
        },
    });

    // Verify successful test data creation.
    expect(response.status()).toBe(201);

    const user: TestUserResponse = await response.json();

    expect(user.username).toBeTruthy();
    expect(user.password).toBeTruthy();
    expect(user.vehicles).toHaveLength(1);
    expect(user.vehicles[0]?.nickname).toBe(nickname);

    // Act: Sign in through the browser.
    await page.goto('/');

    // Sign in using credentials returned by the test API.
    await page.getByLabel('Username').fill(user.username);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // Assert: The vehicle is visible and Online.
    const vehicleCard = page.getByRole('article', { name: nickname });

    await expect(vehicleCard).toBeVisible();
    await expect(vehicleCard.getByRole('definition').first()).toHaveText('Online');
});
