import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

const AUTH_BYPASS_PATHS = [
  '/auth/refresh-token',
  '/auth/login',
  '/auth/operator/login',
  '/auth/firebase-login',
  '/auth/google',
  '/auth/apple-login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-phone-otp-login',
  '/auth/verify-email',
  '/auth/logout',
];

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const getBaseOrigin = (): string => (import.meta.env.VITE_BASE_URL || '').replace(/\/+$/, '');

export const getApiBaseUrl = (): string => `${getBaseOrigin()}/api`;

export const isBackendApiUrl = (url?: string): boolean => {
  if (!url) return false;
  if (url.startsWith('/api/') || url === '/api') return true;
  const baseOrigin = getBaseOrigin();
  if (baseOrigin && (url.startsWith(`${baseOrigin}/api/`) || url === `${baseOrigin}/api`)) {
    return true;
  }
  if (typeof window !== 'undefined') {
    const sameOriginApi = `${window.location.origin}/api`;
    if (url.startsWith(`${sameOriginApi}/`) || url === sameOriginApi) return true;
  }
  return false;
};

export const isAuthBypassUrl = (url?: string): boolean => {
  if (!url) return false;
  const normalized = url.toLowerCase();
  return AUTH_BYPASS_PATHS.some((path) => {
    const bare = path.slice(1); // e.g. 'auth/login'
    return normalized.includes(path) || normalized.startsWith(bare);
  });
};

export const setAuthHeader = (config: InternalAxiosRequestConfig, token: string): void => {
  if (!config.headers) {
    config.headers = {} as any;
  }
  const headers: any = config.headers;
  if (typeof headers.set === 'function') {
    headers.set('Authorization', `Bearer ${token}`);
  } else {
    headers.Authorization = `Bearer ${token}`;
  }
};

const hasBearerToken = (config?: InternalAxiosRequestConfig): boolean => {
  const headers: any = config?.headers;
  const authHeader =
    (typeof headers?.get === 'function' ? headers.get('Authorization') : undefined) ||
    headers?.Authorization ||
    headers?.authorization;
  return Boolean(authHeader || (typeof localStorage !== 'undefined' && localStorage.getItem('token')));
};

const clearSessionAndRedirect = (): void => {
  try {
    localStorage.removeItem('token');
    if (
      typeof window !== 'undefined' &&
      window.location.pathname !== '/login' &&
      window.location.pathname !== '/operator-login'
    ) {
      window.location.href = '/login';
    }
  } catch {
    // ignore storage/navigation errors
  }
};

let inflightRefresh: Promise<string> | null = null;
export const refreshClient = axios.create({ withCredentials: true });

export const refreshAccessToken = (): Promise<string> => {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const { data } = await refreshClient.post(`${getApiBaseUrl()}/auth/refresh-token`, {});
      const newToken = data?.accessToken || data?.token;
      if (!newToken) {
        throw new Error('Refresh response did not include an access token');
      }
      localStorage.setItem('token', newToken);
      return newToken;
    } catch (err) {
      clearSessionAndRedirect();
      throw err;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
};

export const attachAuthRefreshInterceptor = (
  instance: AxiosInstance,
  options: { onlyBackendUrls?: boolean } = {}
): number => {
  return instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalRequest = error.config as RetryableConfig | undefined;
      if (
        error.response?.status !== 401 ||
        !originalRequest ||
        originalRequest._retry ||
        (options.onlyBackendUrls && !isBackendApiUrl(originalRequest.url)) ||
        isAuthBypassUrl(originalRequest.url) ||
        !hasBearerToken(originalRequest)
      ) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      setAuthHeader(originalRequest, newToken);
      return instance(originalRequest);
    }
  );
};

let globalInterceptorsInstalled = false;

export const installGlobalAxiosAuthInterceptors = (): void => {
  if (globalInterceptorsInstalled) return;
  globalInterceptorsInstalled = true;

  axios.interceptors.request.use((config) => {
    if (isBackendApiUrl(config.url)) {
      config.withCredentials = true;
    }
    return config;
  });

  attachAuthRefreshInterceptor(axios, { onlyBackendUrls: true });
};

const getFetchUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input?.url || '';
};

const hasFetchAuthHeader = (input: RequestInfo | URL, init?: RequestInit): boolean => {
  const initHeaders = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  return Boolean(initHeaders.get('Authorization') || (typeof localStorage !== 'undefined' && localStorage.getItem('token')));
};

let globalFetchInstalled = false;

export const installGlobalFetchAuthInterceptor = (): void => {
  if (globalFetchInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  globalFetchInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = getFetchUrl(input);
    const shouldHandle =
      isBackendApiUrl(url) && !isAuthBypassUrl(url) && hasFetchAuthHeader(input, init);

    if (!shouldHandle) {
      return originalFetch(input, init);
    }

    const requestInit: RequestInit = {
      ...init,
      credentials: init?.credentials ?? 'include',
    };
    const retrySource = input instanceof Request ? input.clone() : input;

    const response = await originalFetch(input, requestInit);
    if (response.status !== 401) {
      return response;
    }

    const newToken = await refreshAccessToken();
    const retryHeaders = new Headers(
      requestInit.headers || (retrySource instanceof Request ? retrySource.headers : undefined)
    );
    retryHeaders.set('Authorization', `Bearer ${newToken}`);

    return originalFetch(retrySource, {
      ...requestInit,
      headers: retryHeaders,
    });
  };
};

export const installGlobalAuthInterceptors = (): void => {
  installGlobalAxiosAuthInterceptors();
  installGlobalFetchAuthInterceptor();
};
