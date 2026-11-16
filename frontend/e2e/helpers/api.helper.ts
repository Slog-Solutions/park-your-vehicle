// frontend/e2e/helpers/api.helper.ts
import { Page } from '@playwright/test';
import {
  mockBuyerUser,
  mockParkingSpacesList,
  mockSingleParkingSpace,
  mockVehicles,
  mockBookingsList,
  mockQrImage,
} from './mock-data';

export async function setupCommonMocks(page: Page) {
  // Prevent third-party external analytics or external assets from failing / blocking
  await page.route(/.*posthog\.com.*/, (route) => route.fulfill({ status: 200, body: '{}' }));
  await page.route(/.*google-analytics\.com.*/, (route) => route.fulfill({ status: 200, body: '{}' }));

  // Mock terms and conditions check
  await page.route(/.*\/api\/terms-conditions\/latest.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          _id: 'term_001',
          type: 'buyer',
          version: '1.0',
          title: 'Terms and Conditions',
          content: '<p>Welcome to ParkYourVehicles. By using our service, you agree to these standard conditions.</p>',
          effectiveDate: new Date().toISOString(),
        },
      }),
    });
  });

  // Default notifications / announcements / banners
  await page.route(/.*\/api\/banner.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, banners: [] }),
    });
  });
}

export async function mockAuthEndpoints(
  page: Page,
  options?: {
    meUser?: any;
    loginSuccess?: boolean;
    loginUser?: any;
    loginError?: string;
    registerSuccess?: boolean;
    registerError?: string;
  }
) {
  const meUser = options?.meUser !== undefined ? options.meUser : mockBuyerUser;

  // GET /api/auth/me
  await page.route(/.*\/api\/auth\/me(\?.*)?$/, async (route) => {
    if (!meUser) {
      await route.fulfill({ status: 401, body: JSON.stringify({ message: 'Unauthorized' }) });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(meUser),
      });
    }
  });

  // POST /api/auth/login
  await page.route(/.*\/api\/auth\/login$/, async (route) => {
    if (options?.loginSuccess === false) {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: options.loginError || 'Invalid email or password' }),
      });
    } else {
      const user = options?.loginUser || mockBuyerUser;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock_jwt_token_12345',
          user,
        }),
      });
    }
  });

  // POST /api/auth/register
  await page.route(/.*\/api\/auth\/register$/, async (route) => {
    if (options?.registerSuccess === false) {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: options.registerError || 'Registration failed' }),
      });
    } else {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'User registered successfully',
        }),
      });
    }
  });

  // POST /api/auth/select-role
  await page.route(/.*\/api\/auth\/select-role$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Role updated successfully' }),
    });
  });

  // POST /api/auth/accepet-term
  await page.route(/.*\/api\/auth\/accepet-term$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Terms accepted' }),
    });
  });
}

export async function mockOperatorEndpoints(
  page: Page,
  options?: {
    loginSuccess?: boolean;
    loginError?: string;
  }
) {
  await page.route(/.*\/api\/auth\/operator\/login$/, async (route) => {
    if (options?.loginSuccess === false) {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: options.loginError || 'Invalid operator credentials' }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock_operator_token_999',
          user: {
            id: 'op_789',
            _id: 'op_789',
            name: 'Suresh Kumar',
            username: 'op_suresh',
            role: 'operator',
            permissions: ['checkin', 'checkout', 'dashboard'],
          },
        }),
      });
    }
  });
}

export async function mockParkingEndpoints(
  page: Page,
  options?: {
    spaces?: any[];
    singleSpace?: any;
  }
) {
  const spaces = options?.spaces || mockParkingSpacesList;
  const single = options?.singleSpace || mockSingleParkingSpace;

  // Single space GET /api/parking/:id
  await page.route(/.*\/api\/parking\/[a-zA-Z0-9_-]+$/, async (route) => {
    const url = route.request().url();
    if (url.includes('/my-spaces') || url.includes('/search')) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(single),
    });
  });

  // Parking list / search GET /api/parking*
  await page.route(/.*\/api\/parking(\?.*)?$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: spaces,
        total: spaces.length,
        page: 1,
        limit: 10,
        totalPages: 1,
      }),
    });
  });

  // My spaces (seller)
  await page.route(/.*\/api\/parking\/my-spaces.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ spaces }),
    });
  });
}

export async function mockBookingEndpoints(page: Page) {
  // User vehicles
  await page.route(/.*\/api\/booking\/data\/vehicles.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockVehicles),
    });
  });

  // Hold slot
  await page.route(/.*\/api\/booking\/hold-slot.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        reservationId: 'hold_res_12345',
        expiresAt: new Date(Date.now() + 600000).toISOString(),
        slot: { id: 'slot_A1', levelName: 'Ground Floor', label: 'Spot A1' },
      }),
    });
  });

  // Fee preview
  await page.route(/.*\/api\/payment\/preview-fee.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          baseAmount: 100,
          convenienceFee: 10,
          handlingFee: 5,
          gstAmount: 15,
          totalAmount: 130,
        },
      }),
    });
  });

  // Payment create-qr
  await page.route(/.*\/api\/payment\/create-qr.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        qrId: 'qr_test_888',
        qrImage: mockQrImage,
        amount: 130,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      }),
    });
  });

  // Create booking
  await page.route(/.*\/api\/booking$/, async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          booking: mockBookingsList[0],
          referenceId: mockBookingsList[0]._id,
        }),
      });
    } else {
      await route.fallback();
    }
  });

  // My bookings
  await page.route(/.*\/api\/booking\/my-bookings.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockBookingsList),
    });
  });

  // Provider bookings (for seller)
  await page.route(/.*\/api\/booking\/provider.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ bookings: mockBookingsList, total: mockBookingsList.length }),
    });
  });
}
