// frontend/e2e/helpers/auth.helper.ts
import { Page } from '@playwright/test';
import { mockBuyerUser } from './mock-data';
import { mockAuthEndpoints } from './api.helper';

export async function setLoggedInSession(
  page: Page,
  user: any = mockBuyerUser,
  token: string = 'mock_jwt_token_12345'
) {
  // Pre-seed localStorage before page scripts execute without overwriting deliberate logouts
  await page.addInitScript(
    ({ t, r }: { t: string; r: string }) => {
      if (sessionStorage.getItem('explicitly_logged_out') === 'true') {
        window.localStorage.removeItem('token');
        window.localStorage.removeItem('user_role');
        return;
      }
      if (!window.localStorage.getItem('token')) {
        window.localStorage.setItem('token', t);
        window.localStorage.setItem('user_role', r);
      }
    },
    { t: token, r: user.role || 'buyer' }
  );

  // Set up mock GET /api/auth/me for this user
  await mockAuthEndpoints(page, { meUser: user });
}

export async function clearAuthSession(page: Page) {
  await page.context().clearCookies();
  await page.addInitScript(() => {
    window.sessionStorage.setItem('explicitly_logged_out', 'true');
    window.localStorage.clear();
  });
}
