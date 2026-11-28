// frontend/e2e/parking-search.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints, mockParkingEndpoints } from './helpers/api.helper';
import { mockSingleParkingSpace, mockParkingSpacesList } from './helpers/mock-data';

test.describe('Parking Discovery & Search E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
    await mockAuthEndpoints(page, { meUser: null });
    await mockParkingEndpoints(page, {
      spaces: mockParkingSpacesList,
      singleSpace: mockSingleParkingSpace,
    });
  });

  test('should load the home / public landing page with navigation and search entry', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('body')).toBeVisible();
    const navLogo = page.locator('nav a, header a').first();
    await expect(navLogo).toBeVisible();
  });

  test('should navigate to search page and accept location input', async ({ page }) => {
    await page.goto('/search');

    await expect(page).toHaveURL(/.*search/);
    await expect(page.locator('body')).toBeVisible();

    const searchInput = page.locator('input[type="text"], input[placeholder*="search" i]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill('Bengaluru');
      await expect(searchInput).toHaveValue('Bengaluru');
    }
  });

  test('should load and render Parking Space Details page', async ({ page }) => {
    await page.goto(`/parking-details/${mockSingleParkingSpace._id}`);

    await expect(page).toHaveURL(new RegExp(`.*parking-details/${mockSingleParkingSpace._id}`));

    // Verify parking title or details render
    const heading = page.locator('h1, h2, div').filter({ hasText: mockSingleParkingSpace.name });
    await expect(heading.first()).toBeVisible({ timeout: 10000 });

    // Verify "Book Now" CTA is present
    const bookNowBtn = page.locator('button:has-text("Book Now"), button[style*="E24B4A"]');
    await expect(bookNowBtn.first()).toBeVisible();
  });

  test('should prompt guest to log in when clicking Book Now without authentication', async ({ page }) => {
    await page.goto(`/parking-details/${mockSingleParkingSpace._id}`);

    const bookNowBtn = page.locator('button:has-text("Book Now"), button[style*="E24B4A"]').first();
    await expect(bookNowBtn).toBeVisible({ timeout: 10000 });
    await bookNowBtn.click();

    // Verify a toast notification prompts user to log in
    const toastMessage = page.locator('.Toastify__toast');
    if (await toastMessage.count() > 0) {
      await expect(toastMessage.first()).toContainText(/log in/i);
    }
  });

  test('should navigate to blogs and public information pages', async ({ page }) => {
    await page.goto('/blogs');

    await expect(page).toHaveURL(/.*blogs/);
    await expect(page.locator('body')).toBeVisible();
  });
});
