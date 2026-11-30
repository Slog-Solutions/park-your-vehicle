import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import api from '../utils/api';
import {
  installGlobalFetchAuthInterceptor,
  isAuthBypassUrl,
  isBackendApiUrl,
  refreshAccessToken,
  refreshClient,
} from '../utils/authRefresh';

describe('authRefresh & api 401 auto-refresh', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('identifies auth bypass URLs and backend API URLs', () => {
    expect(isAuthBypassUrl('/api/auth/login')).toBe(true);
    expect(isAuthBypassUrl('auth/refresh-token')).toBe(true);
    expect(isAuthBypassUrl('/api/auth/logout')).toBe(true);
    expect(isAuthBypassUrl('/api/auth/me')).toBe(false);
    expect(isAuthBypassUrl('/api/booking/my')).toBe(false);

    expect(isBackendApiUrl('/api/booking/my')).toBe(true);
    expect(isBackendApiUrl('https://api.mapbox.com/geocoding/v5/test')).toBe(false);
  });

  it('deduplicates concurrent refreshAccessToken calls into a single request', async () => {
    localStorage.setItem('token', 'expired_token');
    let refreshCalls = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return {
        data: { accessToken: 'fresh_token_1', refreshToken: 'fresh_ref_1' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const [t1, t2, t3] = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
      refreshAccessToken(),
    ]);

    expect(refreshCalls).toBe(1);
    expect(t1).toBe('fresh_token_1');
    expect(t2).toBe('fresh_token_1');
    expect(t3).toBe('fresh_token_1');
    expect(localStorage.getItem('token')).toBe('fresh_token_1');
  });

  it('automatically refreshes expired token on 401 and retries original request', async () => {
    localStorage.setItem('token', 'expired_token');

    refreshClient.defaults.adapter = async (config) => ({
      data: { accessToken: 'new_access_token' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    const seenAuthHeaders: string[] = [];
    api.defaults.adapter = async (config) => {
      const auth =
        (typeof (config.headers as any)?.get === 'function'
          ? (config.headers as any).get('Authorization')
          : (config.headers as any)?.Authorization) || '';
      seenAuthHeaders.push(auth);

      if (auth === 'Bearer expired_token') {
        const err: any = new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
          status: 401,
          statusText: 'Unauthorized',
          data: { message: 'Not authorized, token failed' },
          headers: {},
          config,
        });
        throw err;
      }

      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const res = await api.get('/auth/me');
    expect(res.data).toEqual({ ok: true });
    expect(seenAuthHeaders).toEqual(['Bearer expired_token', 'Bearer new_access_token']);
    expect(localStorage.getItem('token')).toBe('new_access_token');
  });

  it('does not attempt refresh when login itself returns 401', async () => {
    let refreshCalled = false;
    refreshClient.defaults.adapter = async (config) => {
      refreshCalled = true;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };

    api.defaults.adapter = async (config) => {
      throw new axios.AxiosError('Invalid credentials', 'ERR_BAD_REQUEST', config, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        data: { message: 'Invalid credentials' },
        headers: {},
        config,
      });
    };

    await expect(api.post('auth/login', { email: 'a@b.com', password: 'bad' })).rejects.toBeTruthy();
    expect(refreshCalled).toBe(false);
  });

  it('clears token when refresh fails', async () => {
    localStorage.setItem('token', 'expired_token');

    refreshClient.defaults.adapter = async (config) => {
      throw new axios.AxiosError('Refresh expired', 'ERR_BAD_REQUEST', config, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        data: { message: 'Invalid or expired refresh token' },
        headers: {},
        config,
      });
    };

    await expect(refreshAccessToken()).rejects.toBeTruthy();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('auto-refreshes and retries backend fetch() calls on 401 while passing through external URLs', async () => {
    localStorage.setItem('token', 'expired_fetch_token');

    refreshClient.defaults.adapter = async (config) => ({
      data: { accessToken: 'fresh_fetch_token' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    const seenFetchCalls: Array<{ url: string; auth: string | null; credentials?: RequestCredentials }> = [];
    const originalFetch = window.fetch;
    window.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const auth = headers.get('Authorization');
      seenFetchCalls.push({ url, auth, credentials: init?.credentials });

      if (url.startsWith('/api/') && auth === 'Bearer expired_fetch_token') {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    try {
      installGlobalFetchAuthInterceptor();

      const res = await window.fetch('/api/booking/provider-bookings', {
        headers: { Authorization: 'Bearer expired_fetch_token' },
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(seenFetchCalls).toEqual([
        { url: '/api/booking/provider-bookings', auth: 'Bearer expired_fetch_token', credentials: 'include' },
        { url: '/api/booking/provider-bookings', auth: 'Bearer fresh_fetch_token', credentials: 'include' },
      ]);

      const extRes = await window.fetch('https://api.mapbox.com/geocoding/v5/test');
      expect(extRes.status).toBe(200);
      expect(seenFetchCalls[2]).toEqual({
        url: 'https://api.mapbox.com/geocoding/v5/test',
        auth: null,
        credentials: undefined,
      });
    } finally {
      window.fetch = originalFetch;
    }
  });
});
