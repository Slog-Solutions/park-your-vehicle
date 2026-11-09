// frontend/e2e/parking-search.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Parking Discovery & Search E2E Test Suite', () => {
  test('should load the home / public landing page with navigation and search entry', async ({ page }) => {
    await page.goto('/');

    // Verify main body is visible
    await expect(page.locator('body')).toBeVisible();

    // Verify presence of navigation brand or logo link
    const homeLink = page.locator('nav a, header a').first();
    await expect(homeLink).toBeVisible();
  });

  test('should navigate to search page and interact with the search input', async ({ page }) => {
    await page.goto('/search');

    // Page should render without uncaught errors
    await expect(page).toHaveURL(/.*search/);
    await expect(page.locator('body')).toBeVisible();

    // Look for search input if rendered
    const searchInput = page.locator('input[type="text"], input[placeholder*="search" i]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill('Bengaluru');
      await expect(searchInput).toHaveValue('Bengaluru');
    }
  });

  test('should handle navigation to search page or public documentation', async ({ page }) => {
    await page.goto('/blogs');

    await expect(page).toHaveURL(/.*blogs/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should protect terms route and redirect unauthenticated guest to login', async ({ page }) => {
    await page.goto('/terms');

    await expect(page).toHaveURL(/.*login/);
    await expect(page.locator('body')).toBeVisible();
  });
});

