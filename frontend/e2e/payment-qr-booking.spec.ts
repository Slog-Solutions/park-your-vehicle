// frontend/e2e/payment-qr-booking.spec.ts
import { test, expect } from '@playwright/test';
import {
  setupCommonMocks,
  mockParkingEndpoints,
  mockBookingEndpoints,
} from './helpers/api.helper';
import {
  mockBuyerUser,
  mockSingleParkingSpace,
  mockParkingSpacesList,
} from './helpers/mock-data';
import { setLoggedInSession } from './helpers/auth.helper';

test.describe('End-to-End Booking & QR Payment Flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupCommonMocks(page);
    await setLoggedInSession(page, mockBuyerUser);
    await mockParkingEndpoints(page, {
      spaces: mockParkingSpacesList,
      singleSpace: mockSingleParkingSpace,
    });
    await mockBookingEndpoints(page);
  });

  test('Full Journey: Select parking -> Book slot -> Select time -> Generate QR code & Done', async ({ page }) => {
    // ── STEP 1: Select a parking space ──────────────────────────────────────
    await page.goto('/search');
    await expect(page).toHaveURL(/.*search/);

    // Navigate to the parking space details
    await page.goto(`/parking-details/${mockSingleParkingSpace._id}`);
    await expect(page).toHaveURL(new RegExp(`.*parking-details/${mockSingleParkingSpace._id}`));

    // Verify parking facility details render
    await expect(page.locator(`text=${mockSingleParkingSpace.name}`).first()).toBeVisible({ timeout: 10000 });

    // Click "Book Now" CTA
    const bookNowButton = page.getByRole('button', { name: /Book Now/i }).first();
    await expect(bookNowButton).toBeVisible();
    await bookNowButton.click();

    // ── STEP 2: Vehicle selection on /vehicle-details ─────────────────────────
    await page.waitForURL(/.*vehicle-details.*/, { timeout: 10000 });
    expect(page.url()).toContain('/vehicle-details');

    // Click on registered vehicle card (Hyundai Creta)
    const vehicleCard = page.getByText('Hyundai Creta').first();
    await expect(vehicleCard).toBeVisible({ timeout: 8000 });
    await vehicleCard.click();

    // ── STEP 3: Select time & duration ───────────────────────────────────────
    // Verify booking step 2 has loaded
    await expect(page.getByText('Parking Duration')).toBeVisible({ timeout: 5000 });

    // Select duration slab (e.g. 0-2 hr)
    const slabButton = page.locator('button:has-text("0–2 hr"), button:has-text("0-2 hr")').first();
    if (await slabButton.isVisible()) {
      await slabButton.click();
    }

    // Enter contact phone number
    const phoneInput = page.locator('input[placeholder*="mobile number" i], input[type="tel"]').first();
    await expect(phoneInput).toBeVisible();
    await phoneInput.fill('9876543210');

    // Agree to terms & cancellation policy
    const termsAgreement = page.getByText(/agree to the terms/i).first();
    await expect(termsAgreement).toBeVisible();
    await termsAgreement.click();

    // Click "Confirm Selection" to hold slot
    const confirmButton = page.getByRole('button', { name: /Confirm Selection|Confirm Booking/i }).first();
    await expect(confirmButton).toBeVisible();
    await confirmButton.click();

    // ── STEP 4: Confirm slot reservation in Hold Modal ───────────────────────
    const holdModalTitle = page.getByText('Slot Reserved!');
    await expect(holdModalTitle).toBeVisible({ timeout: 8000 });

    // Click "Confirm & Book" inside the Hold Modal
    const confirmAndBookBtn = page.getByRole('button', { name: /Confirm & Book/i }).first();
    await expect(confirmAndBookBtn).toBeVisible();
    await confirmAndBookBtn.click();

    // ── STEP 5: Arrive at /bookings and open payment method chooser ──────────
    await page.waitForURL(/.*bookings.*/, { timeout: 10000 });
    expect(page.url()).toContain('/bookings');

    // Verify booking is visible and has "Pay Now" button
    const payNowButton = page.getByRole('button', { name: /Pay Now/i }).first();
    await expect(payNowButton).toBeVisible({ timeout: 10000 });
    await payNowButton.click();

    // Verify payment method modal opens
    const methodModalHeader = page.getByText('Choose Payment Method');
    await expect(methodModalHeader).toBeVisible({ timeout: 5000 });

    // ── STEP 6: Generate QR and view QR Code modal ───────────────────────────
    const payViaQrBtn = page.getByRole('button', { name: /Pay via QR Code/i }).first();
    await expect(payViaQrBtn).toBeVisible();
    await payViaQrBtn.click();

    // Verify QR Payment Modal displays generated QR code
    const qrModalHeader = page.getByRole('heading', { name: /Scan & Pay/i });
    await expect(qrModalHeader).toBeVisible({ timeout: 8000 });

    // Verify QR code image is rendered with correct alt text
    const qrImage = page.locator('img[alt="Payment QR Code"]');
    await expect(qrImage).toBeVisible();

    // Verify amount and waiting indicator are displayed
    await expect(page.getByText(/Amount/i).first()).toBeVisible();
    await expect(page.getByText(/Waiting for payment confirmation/i)).toBeVisible();

    // ── STEP 7: Done - Close QR payment modal ─────────────────────────────────
    const qrModal = page.locator('.fixed.inset-0.z-50').filter({ hasText: 'Scan & Pay' });
    const closeQrBtn = qrModal.locator('button').first();
    await expect(closeQrBtn).toBeVisible();
    await closeQrBtn.click();

    // Verify modal closes and user is safely back on the bookings overview
    await expect(qrModal).not.toBeVisible();
    await expect(page.locator('body')).toBeVisible();
  });
});
