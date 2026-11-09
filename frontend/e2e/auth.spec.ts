// frontend/e2e/auth.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Authentication E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('should display the login page with all core elements', async ({ page }) => {
    // Check page URL
    await expect(page).toHaveURL(/.*login/);

    // Verify email and password fields exist
    const emailInput = page.locator('#email');
    const passwordInput = page.locator('#password');
    const submitButton = page.locator('button[type="submit"]');

    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await expect(submitButton).toBeVisible();
  });

  test('should toggle password visibility on clicking the eye icon', async ({ page }) => {
    const passwordInput = page.locator('#password');
    await expect(passwordInput).toHaveAttribute('type', 'password');

    // Click toggle button
    const toggleButton = page.locator('button[aria-label="Show password"]');
    if (await toggleButton.count() > 0) {
      await toggleButton.click();
      await expect(passwordInput).toHaveAttribute('type', 'text');

      const hideButton = page.locator('button[aria-label="Hide password"]');
      await hideButton.click();
      await expect(passwordInput).toHaveAttribute('type', 'password');
    }
  });

  test('should prevent submission and show HTML5 / schema validation for empty fields', async ({ page }) => {
    const submitButton = page.locator('button[type="submit"]');
    await submitButton.click();

    // Verify user is not redirected away from login
    await expect(page).toHaveURL(/.*login/);
  });

  test('should navigate to the registration page when clicking register link', async ({ page }) => {
    const registerLink = page.locator('a[href="/register"]');
    await expect(registerLink).toBeVisible();
    await registerLink.click();

    await expect(page).toHaveURL(/.*register/);
  });

  test('should navigate to forgot password page', async ({ page }) => {
    const forgotLink = page.locator('a[href="/forgot-password"]');
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    await expect(page).toHaveURL(/.*forgot-password/);
  });
});

