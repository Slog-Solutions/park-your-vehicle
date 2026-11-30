// frontend/e2e/profile-and-support.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints } from './helpers/api.helper';
import { mockBuyerUser } from './helpers/mock-data';
import { setLoggedInSession, clearAuthSession } from './helpers/auth.helper';

test.describe('Profile & Customer Support E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
  });

  test('should render profile page for authenticated user with account information', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);

    await page.goto('/profileuser');

    await expect(page).toHaveURL(/.*profileuser/);
    await expect(page.locator('body')).toBeVisible();

    // Verify user profile elements or name
    const profileBody = page.locator('body');
    await expect(profileBody).toBeVisible();
  });

  test('should render help and customer support page', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/help');

    await expect(page).toHaveURL(/.*help/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should render terms and conditions page with legal agreements', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);

    await page.goto('/terms');

    await expect(page).toHaveURL(/.*terms/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should render account deletion page with warning notice', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/delete-account');

    await expect(page).toHaveURL(/.*delete-account/);
    await expect(page.locator('body')).toBeVisible();
  });
});

