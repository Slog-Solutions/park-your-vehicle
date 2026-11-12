// frontend/e2e/operator.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints, mockOperatorEndpoints } from './helpers/api.helper';
import { mockOperatorUser } from './helpers/mock-data';

test.describe('Operator Portal E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
  });

  test('should display operator login page with required elements', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/operator-login');

    await expect(page).toHaveURL(/.*operator-login/);
    await expect(page.locator('h1')).toContainText(/operator/i);
    await expect(page.locator('#op-username')).toBeVisible();
    await expect(page.locator('#op-password')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('should toggle operator password visibility', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/operator-login');

    const passwordInput = page.locator('#op-password');
    await expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleButton = page.locator('button[aria-label="Show password"]');
    if (await toggleButton.count() > 0) {
      await toggleButton.click();
      await expect(passwordInput).toHaveAttribute('type', 'text');

      const hideButton = page.locator('button[aria-label="Hide password"]');
      await hideButton.click();
      await expect(passwordInput).toHaveAttribute('type', 'password');
    }
  });

  test('should keep submit button disabled when fields are empty', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/operator-login');

    const submitButton = page.locator('button[type="submit"]');
    await expect(submitButton).toBeDisabled();

    // Fill only username - should still be disabled
    await page.locator('#op-username').fill('op_suresh');
    await expect(submitButton).toBeDisabled();

    // Fill password - now should be enabled
    await page.locator('#op-password').fill('pass123');
    await expect(submitButton).toBeEnabled();
  });

  test('should show inline error alert on invalid operator credentials', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await mockOperatorEndpoints(page, {
      loginSuccess: false,
      loginError: 'Invalid operator credentials',
    });

    await page.goto('/operator-login');

    await page.locator('#op-username').fill('invalid_op');
    await page.locator('#op-password').fill('wrongpassword');
    await page.locator('button[type="submit"]').click();

    // Verify inline alert appears
    const alertBox = page.locator('div[role="alert"]');
    await expect(alertBox).toBeVisible({ timeout: 5000 });
    await expect(alertBox).toContainText(/invalid/i);
  });

  test('should sign in successfully and redirect operator to dashboard', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await mockOperatorEndpoints(page, { loginSuccess: true });

    await page.goto('/operator-login');

    // Route me endpoint to return operator once logged in
    await page.route(/.*\/api\/auth\/me.*/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockOperatorUser),
      });
    });

    await page.locator('#op-username').fill('op_suresh');
    await page.locator('#op-password').fill('SecretOperator@123');
    await page.locator('button[type="submit"]').click();

    // Redirection to /dashboard
    await page.waitForURL(/.*dashboard.*/, { timeout: 10000 });
    expect(page.url()).toContain('/dashboard');
  });

  test('should provide a link to switch to regular user sign-in', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/operator-login');

    const userLoginLink = page.locator('a:has-text("Sign in here")');
    await expect(userLoginLink).toBeVisible();
    await userLoginLink.click();

    await expect(page).toHaveURL(/.*login/);
  });
});
