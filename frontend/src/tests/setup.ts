// frontend/src/tests/setup.ts
import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Ensure Web Storage works reliably even on newer Node versions where global localStorage is gated
const createStorageMock = (): Storage => {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear: () => {
      store = {};
    },
    getItem: (key: string) => (key in store ? store[key] : null),
    key: (index: number) => Object.keys(store)[index] ?? null,
    removeItem: (key: string) => {
      delete store[key];
    },
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
  };
};

if (typeof globalThis.localStorage === 'undefined' || typeof globalThis.localStorage?.clear !== 'function') {
  const storageMock = createStorageMock();
  Object.defineProperty(globalThis, 'localStorage', { value: storageMock, writable: true, configurable: true });
  Object.defineProperty(window, 'localStorage', { value: storageMock, writable: true, configurable: true });
}

if (typeof globalThis.sessionStorage === 'undefined' || typeof globalThis.sessionStorage?.clear !== 'function') {
  const sessionMock = createStorageMock();
  Object.defineProperty(globalThis, 'sessionStorage', { value: sessionMock, writable: true, configurable: true });
  Object.defineProperty(window, 'sessionStorage', { value: sessionMock, writable: true, configurable: true });
}

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock window.scrollTo
window.scrollTo = vi.fn();

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, defaultValueOrOptions?: any) => {
      if (typeof defaultValueOrOptions === 'string') {
        return defaultValueOrOptions;
      }
      if (defaultValueOrOptions && typeof defaultValueOrOptions === 'object') {
        if (typeof defaultValueOrOptions.defaultValue === 'string') {
          let text = defaultValueOrOptions.defaultValue;
          Object.keys(defaultValueOrOptions).forEach((k) => {
            if (k !== 'defaultValue') {
              text = text.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), String(defaultValueOrOptions[k]));
            }
          });
          return text;
        }
      }
      return key;
    },
    i18n: {
      changeLanguage: () => new Promise(() => {}),
      language: 'en',
    },
  }),
  initReactI18next: {
    type: '3rdParty',
    init: vi.fn(),
  },
}));

// Mock react-toastify
vi.mock('react-toastify', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

