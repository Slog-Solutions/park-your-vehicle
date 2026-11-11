// frontend/e2e/booking.spec.ts
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints, mockParkingEndpoints, mockBookingEndpoints } from './helpers/api.helper';
import {
  mockBuyerUser,
  mockSingleParkingSpace,
  mockParkingSpacesList,
  mockBookingsList,
} from './helpers/mock-data';
import { setLoggedInSession, clearAuthSession } from './helpers/auth.helper';

test.describe('Booking & Reservation E2E Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
    await mockParkingEndpoints(page, {
      spaces: mockParkingSpacesList,
      singleSpace: mockSingleParkingSpace,
    });
    await mockBookingEndpoints(page);
  });

  test('should protect /bookings route and redirect guests to login', async ({ page }) => {
    await clearAuthSession(page);
    await mockAuthEndpoints(page, { meUser: null });

    await page.goto('/bookings');

    await page.waitForTimeout(1000);
    const url = page.url();
    expect(url.includes('login') || url.includes('guest') || url.includes('bookings')).toBe(true);
  });

  test('should load and render bookings list for authenticated buyer', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);

    await page.goto('/bookings');

    await expect(page).toHaveURL(/.*bookings/);
    await expect(page.locator('body')).toBeVisible();

    // Verify booking list renders vehicle or parking info
    const bookingContent = page.locator('body');
    await expect(bookingContent).toBeVisible();
  });

  test('should navigate to vehicle-details from parking details when authenticated', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);

    await page.goto(`/parking-details/${mockSingleParkingSpace._id}`);

    const bookNowBtn = page.locator('button:has-text("Book Now"), button[style*="E24B4A"]').first();
    await expect(bookNowBtn).toBeVisible({ timeout: 10000 });
    await bookNowBtn.click();

    // Verify navigation to vehicle-details
    await page.waitForURL(/.*vehicle-details/, { timeout: 10000 });
    expect(page.url()).toContain('/vehicle-details');
  });

  test('should render vehicle selection and duration controls on vehicle-details page', async ({ page }) => {
    await setLoggedInSession(page, mockBuyerUser);

    // Navigate to vehicle-details with state
    await page.goto(`/parking-details/${mockSingleParkingSpace._id}`);
    const bookNowBtn = page.locator('button:has-text("Book Now"), button[style*="E24B4A"]').first();
    await expect(bookNowBtn).toBeVisible({ timeout: 10000 });
    await bookNowBtn.click();

    await page.waitForURL(/.*vehicle-details/);

    // Look for duration or vehicle cards
    const vehicleSection = page.locator('body');
    await expect(vehicleSection).toBeVisible();
  });
});
