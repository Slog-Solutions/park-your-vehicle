// frontend/e2e/booking-workflow.spec.ts
// Complete End-to-End Playwright Booking Workflow Suite:
// Auth Login -> Parking Discovery -> Availability Verification -> Slot Hold & Booking Creation ->
// Payment Gateway Verification -> Booking Confirmation & Notification -> Cancellation & Refund
import { test, expect } from '@playwright/test';
import { setupCommonMocks, mockAuthEndpoints } from './helpers/api.helper';
import { mockBuyerUser, mockSingleParkingSpace, mockVehicles } from './helpers/mock-data';

test.describe('Complete Parking Booking Workflow E2E', () => {
  test('completes full lifecycle: Login -> Discovery -> Availability -> Hold & Book -> Pay -> Confirm -> Notify -> Cancel & Refund', async ({ page }) => {
    let isLoggedIn = false;
    let holdPayload: any = null;
    let createBookingPayload: any = null;
    let verifyPaymentCalled = false;
    let cancelCalled = false;
    const dialogs: { type: string; message: string }[] = [];

    const discoverableSpace = {
      ...mockSingleParkingSpace,
      status: 'submitted',
      isOnline: true,
    };

    const bookingsStore: any[] = [];

    // Mock Razorpay Checkout SDK before app loads
    await page.addInitScript(() => {
      (window as any).Razorpay = function (opts: any) {
        return {
          on() {},
          open() {
            setTimeout(() => {
              opts.handler({
                razorpay_payment_id: 'pay_e2e_pw_001',
                razorpay_signature: 'sig_e2e_pw_001',
              });
            }, 60);
          },
        };
      };
    });

    page.on('dialog', async (dialog) => {
      dialogs.push({ type: dialog.type(), message: dialog.message() });
      await dialog.accept();
    });

    await setupCommonMocks(page);

    // Stateful auth endpoints
    await mockAuthEndpoints(page, { meUser: null });
    await page.route(/.*\/api\/auth\/me(\?.*)?$/, async (route) => {
      if (!isLoggedIn) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockBuyerUser) });
    });

    await page.route(/.*\/api\/auth\/login(\?.*)?$/, async (route) => {
      isLoggedIn = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          token: 'e2e_buyer_jwt_token',
          user: mockBuyerUser,
        }),
      });
    });

    // Discovery & Availability endpoints
    await page.route(/.*\/api\/parking(\?.*)?$/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [discoverableSpace],
          total: 1,
          page: 1,
          limit: 10,
          totalPages: 1,
        }),
      });
    });

    await page.route(/.*\/api\/parking\/park_indiranagar_01\/availability.*/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalSpots: 50,
          availableSpots: 18,
          vehicleSpots: { twoWheeler: 20, fourWheeler: 25, heavyWheeler: 5 },
          availableVehicleSpots: { twoWheeler: 8, fourWheeler: 9, heavyWheeler: 1 },
        }),
      });
    });

    await page.route(/.*\/api\/parking\/park_indiranagar_01(\?.*)?$/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(discoverableSpace),
      });
    });

    // Vehicles, Fee Preview, Hold Slot, Create Booking & My Bookings
    await page.route(/.*\/api\/booking\/data\/vehicles.*/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockVehicles),
      });
    });

    await page.route(/.*\/api\/payment\/preview-fee.*/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            baseAmount: 100,
            convenienceFee: 10,
            handlingFee: 5,
            gstAmount: 2.7,
            totalAmount: 117.7,
          },
        }),
      });
    });

    await page.route(/.*\/api\/booking\/hold-slot.*/, async (route) => {
      holdPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          reservationId: 'resv_e2e_pw_01',
          expiresAt: new Date(Date.now() + 180000).toISOString(),
          slot: null,
        }),
      });
    });

    await page.route(/.*\/api\/booking$/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      createBookingPayload = route.request().postDataJSON();
      const newBooking = {
        _id: 'bkg_e2e_pw_01',
        createdAt: new Date().toISOString(),
        user: mockBuyerUser,
        parkingSpace: discoverableSpace,
        startTime: createBookingPayload.startTime,
        endTime: createBookingPayload.endTime,
        vehicleNumber: createBookingPayload.vehicleNumber,
        vehicleType: createBookingPayload.vehicleType,
        vehicleModel: createBookingPayload.vehicleModel,
        contactNumber: createBookingPayload.contactNumber,
        bookingType: 'buyer',
        status: 'accepted',
        paymentStatus: 'pending',
        paymentMethod: 'razorpay',
        chargesApplied: true,
        baseAmount: 100,
        convenienceFee: 10,
        handlingFee: 5,
        gstAmount: 2.7,
        totalPrice: 117.7,
        pricePerHour: 50,
      };
      bookingsStore.splice(0, bookingsStore.length, newBooking);
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Booking created and auto-accepted; proceed to payment',
          booking: newBooking,
          referenceId: newBooking._id,
        }),
      });
    });

    await page.route(/.*\/api\/booking\/my-bookings.*/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          bookings: bookingsStore,
          pagination: { page: 1, limit: 50, total: bookingsStore.length, pages: 1, hasMore: false },
        }),
      });
    });

    await page.route(/.*\/api\/payment\/initiate-payment.*/, async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          orderId: 'ord_e2e_pw_01',
          amount: 117.7,
          currency: 'INR',
        }),
      });
    });

    await page.route(/.*\/api\/payment\/verify-payment.*/, async (route) => {
      verifyPaymentCalled = true;
      if (bookingsStore[0]) {
        bookingsStore[0] = {
          ...bookingsStore[0],
          status: 'accepted',
          paymentStatus: 'paid',
          paymentMethod: 'razorpay',
          paymentId: 'pay_e2e_pw_001',
          invoiceNumber: 'INV-E2E-001',
          invoiceUrl: 'https://cdn.test/inv-e2e.pdf',
        };
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Payment verified',
          booking: bookingsStore[0],
        }),
      });
    });

    await page.route(/.*\/api\/booking\/bkg_e2e_pw_01$/, async (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback();
      cancelCalled = true;
      bookingsStore[0] = {
        ...bookingsStore[0],
        status: 'cancelled',
        paymentStatus: 'refunded',
        cancelledAt: new Date().toISOString(),
        refund: {
          status: 'processed',
          amount: 117.7,
          percent: 100,
          processedAt: new Date().toISOString(),
          razorpayRefundId: 'rfnd_e2e_pw_01',
        },
      };
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Booking cancelled and refund initiated.',
          refund: bookingsStore[0].refund,
          booking: bookingsStore[0],
        }),
      });
    });

    await page.route(/.*\/api\/booking\/chat\/unread-summary.*/, async (route) => {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ unreadByBooking: {} }) });
    });

    // ── Step 1: User Authentication (Login UI) ──
    await page.goto('/login');
    await page.locator('#email').fill(mockBuyerUser.email);
    await page.locator('#password').fill('ValidPass@123');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });

    // ── Step 2: Parking Discovery (/find) ──
    await page.goto('/find');
    await expect(page.getByText('Indiranagar Metro Safe Park').first()).toBeVisible({ timeout: 10000 });
    await page.locator('button:has-text("Book")').first().click();

    // ── Step 3: Availability Verification (/parking-details/:id) ──
    await expect(page).toHaveURL(/.*parking-details\/park_indiranagar_01/);
    await expect(page.getByText('Indiranagar Metro Safe Park').first()).toBeVisible({ timeout: 10000 });
    await page.locator('button:has-text("Book Now"), button[style*="E24B4A"]').first().click();

    // ── Step 4: Booking Creation & Slot Protection (/vehicle-details + HoldModal) ──
    await expect(page).toHaveURL(/.*vehicle-details/);
    await expect(page.getByText('Hyundai Creta').first()).toBeVisible({ timeout: 10000 });
    await page.getByText('Hyundai Creta').first().click();

    // Select check-in & check-out dates next month so cancellation is >1h away and refund tier is 100%
    const dateInputs = page.locator('input[placeholder="Pick date"]');
    await dateInputs.nth(0).click();
    await page.locator('.react-datepicker__navigation--next').click();
    await page.locator('.react-datepicker__day--015:not(.react-datepicker__day--outside-month)').first().click();

    const timeSelects = page.locator('select');
    await timeSelects.nth(0).selectOption('10:00');

    await dateInputs.nth(1).click();
    await page.locator('.react-datepicker__day--015:not(.react-datepicker__day--outside-month)').first().click();
    await timeSelects.nth(1).selectOption('12:00');

    // Enter mobile number and accept terms
    await page.locator('input[type="tel"]').fill('9876543210');
    await page.getByText('I agree to the terms and cancellation policy').click();

    // Trigger hold-slot
    await page.locator('button:has-text("Confirm Selection"), button:has-text("Confirm Booking")').first().click();
    await expect(page.getByText('Slot Reserved!')).toBeVisible({ timeout: 10000 });
    expect(holdPayload).toMatchObject({ parkingSpaceId: 'park_indiranagar_01', vehicleType: 'fourWheeler' });

    // Confirm held reservation to create booking
    await page.locator('button:has-text("Confirm & Book")').click();
    await expect(page).toHaveURL(/.*bookings/, { timeout: 10000 });
    expect(createBookingPayload).toMatchObject({
      parkingSpaceId: 'park_indiranagar_01',
      reservationId: 'resv_e2e_pw_01',
    });

    // ── Step 5 & 6: Payment Processing & Booking Confirmation (/bookings) ──
    const payNowBtn = page.locator('button:has-text("Pay Now")').first();
    await expect(payNowBtn).toBeVisible({ timeout: 10000 });
    await payNowBtn.click();

    const razorpayOptionBtn = page.getByText('UPI / Card / Net Banking').first();
    await expect(razorpayOptionBtn).toBeVisible({ timeout: 5000 });
    await razorpayOptionBtn.click();

    await expect(async () => {
      expect(verifyPaymentCalled).toBe(true);
    }).toPass({ timeout: 10000 });

    // ── Step 7: Notification & Paid State Verification ──
    await expect(async () => {
      expect(dialogs.some((d) => d.message.includes('Payment successful!'))).toBe(true);
    }).toPass({ timeout: 5000 });
    await expect(page.locator('button:has-text("Pay Now")')).toHaveCount(0);

    // ── Step 8: Cancellation and Refund Workflow ──
    const cancelBtn = page.locator('button:has-text("Cancel — Get")').first();
    await expect(cancelBtn).toBeVisible({ timeout: 10000 });
    await cancelBtn.click();

    await expect(async () => {
      expect(cancelCalled).toBe(true);
    }).toPass({ timeout: 10000 });

    expect(dialogs.some((d) => d.type === 'confirm' && d.message.includes('Refund'))).toBe(true);
    await expect(async () => {
      expect(dialogs.some((d) => d.type === 'alert' && d.message.includes('cancelled'))).toBe(true);
    }).toPass({ timeout: 5000 });
    await expect(page.getByText(/Refunded ₹117\.70/).first()).toBeVisible({ timeout: 10000 });
  });
});

