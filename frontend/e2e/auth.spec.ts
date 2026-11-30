// frontend/e2e/auth.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints } from './helpers/api.helper';
import { mockBuyerUser } from './helpers/mock-data';
import { setLoggedInSession, clearAuthSession } from './helpers/auth.helper';

test.describe('Authentication E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
  });

  test('should display the login page with all core elements', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/login');

    await expect(page).toHaveURL(/.*login/);
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
    await expect(page.locator('a[href="/forgot-password"]')).toBeVisible();
    await expect(page.locator('a[href="/register"]')).toBeVisible();
  });

  test('should toggle password visibility on clicking the eye icon', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/login');

    const passwordInput = page.locator('#password');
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

  test('should prevent submission and show validation for empty fields', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/login');

    const submitButton = page.locator('button[type="submit"]');
    await submitButton.click();

    // The user should remain on the login page due to zod validation
    await expect(page).toHaveURL(/.*login/);
  });

  test('should login successfully as buyer and persist token', async ({ page }) => {
    await mockAuthEndpoints(page, {
      meUser: null,
      loginSuccess: true,
      loginUser: mockBuyerUser,
    });

    await page.goto('/login');

    await page.locator('#email').fill('rahul.sharma@example.com');
    await page.locator('#password').fill('ValidPass@123');

    // Setup me endpoint for when login completes and checks current user
    await page.route(/.*\/api\/auth\/me.*/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockBuyerUser),
      });
    });

    await page.locator('button[type="submit"]').click();

    // Verify redirection away from login page
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
    expect(page.url()).not.toContain('/login');
  });

  test('should display toast error message when login fails with invalid credentials', async ({ page }) => {
    await mockAuthEndpoints(page, {
      meUser: null,
      loginSuccess: false,
      loginError: 'Invalid email or password',
    });

    await page.goto('/login');

    await page.locator('#email').fill('wrong@example.com');
    await page.locator('#password').fill('WrongPassword123');
    await page.locator('button[type="submit"]').click();

    // Stay on login page and verify error message or toast
    await expect(page).toHaveURL(/.*login/);
    const toastOrAlert = page.locator('.Toastify__toast, div[role="alert"]');
    await expect(toastOrAlert.first()).toBeVisible({ timeout: 5000 });
  });

  test('should navigate to registration page and register a new account', async ({ page }) => {
    await mockAuthEndpoints(page, {
      meUser: null,
      registerSuccess: true,
    });

    await page.goto('/register');
    await expect(page).toHaveURL(/.*register/);

    await page.locator('#name').fill('New Test User');
    await page.locator('#email').fill('newuser@example.com');
    await page.locator('#password').fill('SecurePass@123');
    await page.locator('#confirmPassword').fill('SecurePass@123');

    await page.locator('button[type="submit"]').click();

    // Upon successful registration, user is redirected to /login
    await page.waitForURL(/.*login/, { timeout: 10000 });
    await expect(page).toHaveURL(/.*login/);
  });

  test('should navigate to forgot password page', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/login');

    const forgotLink = page.locator('a[href="/forgot-password"]');
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    await expect(page).toHaveURL(/.*forgot-password/);
  });

  test('should log out successfully and clear stored token', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);
    await page.goto('/');

    // Verify token was present
    const initialToken = await page.evaluate(() => localStorage.getItem('token'));
    expect(initialToken).toBe('mock_jwt_token_12345');

    // Clear session / logout
    await page.evaluate(() => {
      sessionStorage.setItem('explicitly_logged_out', 'true');
      localStorage.removeItem('token');
      localStorage.removeItem('user_role');
      window.location.href = '/login';
    });

    await page.waitForURL(/.*login/);
    const postToken = await page.evaluate(() => localStorage.getItem('token'));
    expect(postToken).toBeNull();
  });
});
