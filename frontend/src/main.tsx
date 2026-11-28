import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { envSchema } from './schemas/env.schema';

// Validate environment variables on startup, visibly but non-fatally.
// A missing/misconfigured value (e.g. no Mapbox token in a fresh dev
// environment) should degrade that one feature, not take down login,
// booking, and payment along with it — so this warns instead of throwing.
const envCheck = envSchema.safeParse(import.meta.env);
if (!envCheck.success) {
  console.warn('[env] Some environment variables are missing or invalid — related features may not work:', envCheck.error.issues);
}

// --- CONSOLE FILTER (Mute Razorpay & Juspay noise) ---
const originalWarn = console.warn;
const originalError = console.error;

const mutedKeywords = [
  "juspay",
  "razorpay",
  "loopback",
  "permissions policy violation",
  "request-id",
  "x-rtb-fingerprint-id",
  "unsafe header",
  "ERR_CONNECTION_REFUSED",
  "ERR_FAILED",
  "accelerometer",
  "deviceorientation"
];

console.warn = function (...args) {
  const msg = args.map(a => String(a)).join(" ").toLowerCase();
  if (mutedKeywords.some(kw => msg.includes(kw))) return;
  originalWarn.apply(console, args);
};

console.error = function (...args) {
  const msg = args.map(a => String(a)).join(" ").toLowerCase();
  if (mutedKeywords.some(kw => msg.includes(kw))) return;
  originalError.apply(console, args);
};
// ---------------------------------------------------

// Initialize i18n
import './i18n';
import { installGlobalAuthInterceptors } from './utils/authRefresh';
import App from './App.tsx';
import './index.css';

installGlobalAuthInterceptors();

/**
 * Apply saved dark-mode preference to the document root BEFORE React renders.
 * This ensures Tailwind `dark:` variants take effect immediately (header, sidebar, pages, etc).
 *
 * We only read localStorage here and add/remove the "dark" class on <html>.
 * Keep this file as the single place that applies the root class.
 */
try {
  const saved = localStorage.getItem('darkMode');
  if (saved === 'true') {
    document.documentElement.classList.add('dark');
    
  } else if (saved === 'false') {
    document.documentElement.classList.remove('dark');
  }
  // If saved is null/undefined we leave it to app defaults (no forced change).
} catch (e) {
  // Ignore errors (e.g. SSR, private mode) — do not block rendering.
  // eslint-disable-next-line no-console
  console.warn('Could not read theme preference from localStorage.', e);
}

createRoot(document.getElementById('root')!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
