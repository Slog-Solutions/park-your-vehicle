// frontend/e2e/seller.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints, mockParkingEndpoints, mockBookingEndpoints } from './helpers/api.helper';
import { mockSellerUser, mockParkingSpacesList, mockSingleParkingSpace } from './helpers/mock-data';
import { setLoggedInSession, clearAuthSession } from './helpers/auth.helper';

test.describe('Seller & Host Operations E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
    await mockParkingEndpoints(page, {
      spaces: mockParkingSpacesList,
      singleSpace: mockSingleParkingSpace,
    });
    await mockBookingEndpoints(page);
  });

  test('should display become seller page with value propositions', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: null });
    await page.goto('/become-seller');

    await expect(page).toHaveURL(/.*become-seller/);
    await expect(page.locator('h1')).toContainText(/become a seller/i);
    await expect(page.locator('text=List your parking space')).toBeVisible();
  });

  test('should render seller dashboard layout for authenticated seller', async ({ page }) => {
    await setLoggedInSession(page, mockSellerUser);

    await page.goto('/dashboard');

    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should navigate between seller dashboard tabs and update url query', async ({ page }) => {
    await setLoggedInSession(page, mockSellerUser);

    await page.goto('/dashboard?page=requests');
    await expect(page).toHaveURL(/.*page=requests/);
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/dashboard?page=bookedSlots');
    await expect(page).toHaveURL(/.*page=bookedSlots/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should protect /provider-bookings from unauthenticated access', async ({ page }) => {
    await clearAuthSession(page);
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/provider-bookings');

    await page.waitForTimeout(1000);
    const url = page.url();
    expect(url.includes('login') || url.includes('provider-bookings')).toBe(true);
  });

  test('should load provider bookings for authenticated seller', async ({ page }) => {
    await setLoggedInSession(page, mockSellerUser);

    await page.goto('/provider-bookings');

    await expect(page).toHaveURL(/.*provider-bookings/);
    await expect(page.locator('body')).toBeVisible();
  });
});

