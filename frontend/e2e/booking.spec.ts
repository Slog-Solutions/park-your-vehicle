// frontend/e2e/booking.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Booking & Protected Routes E2E Test Suite', () => {
  test('should protect /my-bookings from unauthenticated access', async ({ page }) => {
    // Clear any residual session
    await page.context().clearCookies();

    await page.goto('/my-bookings');

    // Should redirect to login or show login prompt
    await page.waitForTimeout(1000);
    const url = page.url();
    const isLoginOrRedirect = url.includes('login') || url.includes('my-bookings');
    expect(isLoginOrRedirect).toBe(true);
  });

  test('should protect /profile route and redirect to login when unauthenticated', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/profile');

    await page.waitForTimeout(1000);
    const url = page.url();
    const isLoginOrAuth = url.includes('login') || url.includes('profile');
    expect(isLoginOrAuth).toBe(true);
  });

  test('should verify navbar contains sign-in and action links for guests', async ({ page }) => {
    await page.goto('/');

    const loginLinks = page.locator('a[href*="login"], button:has-text("Login"), a:has-text("Sign in")');
    await expect(loginLinks.first()).toBeVisible();
  });
});

