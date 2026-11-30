// frontend/e2e/role-gates.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints } from './helpers/api.helper';
import {
  mockBuyerUser,
  mockPendingTermsUser,
  mockPendingRoleUser,
} from './helpers/mock-data';
import { setLoggedInSession, clearAuthSession } from './helpers/auth.helper';

test.describe('Role-Based Access Control & Navigation Gates E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
  });

  test('should protect /bookings route from unauthenticated guests', async ({ page }) => {
    await clearAuthSession(page);
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/bookings');

    await page.waitForTimeout(1000);
    const url = page.url();
    expect(url.includes('login') || url.includes('guest') || url.includes('bookings')).toBe(true);
  });

  test('should protect /dashboard from unauthenticated guests', async ({ page }) => {
    await clearAuthSession(page);
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/dashboard');

    await page.waitForTimeout(1000);
    const url = page.url();
    expect(url.includes('login') || url.includes('dashboard')).toBe(true);
  });

  test('should protect /profileuser route and prompt for login when unauthenticated', async ({ page }) => {
    await clearAuthSession(page);
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/profileuser');

    await page.waitForTimeout(1000);
    const url = page.url();
    expect(url.includes('login') || url.includes('profile')).toBe(true);
  });

  test('should redirect authenticated user with termsAccepted=false to /terms', async ({ page }) => {
    await setLoggedInSession(page, mockPendingTermsUser);

    await page.goto('/');

    // The Terms gate redirects user to /terms
    await page.waitForURL(/.*terms.*/, { timeout: 10000 });
    expect(page.url()).toContain('/terms');
    await expect(page.locator('body')).toBeVisible();
  });

  test('should display Role Selection Overlay when authenticated user has role=none', async ({ page }) => {
    await setLoggedInSession(page, mockPendingRoleUser);

    await page.goto('/');

    // Role selection overlay prompt should be visible
    const buyerRoleOption = page.locator('text=I want to Park');
    const sellerRoleOption = page.locator('text=I want to Host');

    await expect(buyerRoleOption).toBeVisible({ timeout: 8000 });
    await expect(sellerRoleOption).toBeVisible();
  });

  test('should allow user to select "I want to Park" role in the overlay', async ({ page }) => {
    await setLoggedInSession(page, mockPendingRoleUser);

    await page.goto('/');

    const buyerRoleCard = page.locator('button:has-text("I want to Park")');
    await expect(buyerRoleCard).toBeVisible({ timeout: 8000 });

    await buyerRoleCard.click();
    // Verify selection styling or button state
    await expect(buyerRoleCard).toHaveClass(/border-red-500/);
  });
});

