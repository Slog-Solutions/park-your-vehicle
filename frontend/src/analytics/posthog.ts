import posthog from 'posthog-js';
import { env } from '../config/env';

let initialized = false;

export const initPostHog = () => {
  if (initialized) return;

  const key = env.POSTHOG_KEY;
  const host = env.POSTHOG_HOST;

  if (!key) {
    console.warn('[PostHog] Project API key is missing. Analytics will not be sent.');
    return;
  }

  console.log('[PostHog Debug] Initializing PostHog with key:', key, 'and host:', host);
  // Initialize PostHog Cloud only once
  posthog.init(key, {
    api_host: host || 'https://us.i.posthog.com',
    autocapture: true,
    capture_pageview: false, // We'll manage manual page view tracking explicitly
    capture_performance: true,
    session_recording: {
      maskAllInputFields: true,
      maskInputFn: (text) => text,
    },
    loaded: (ph) => {
      initialized = true;
      console.log('[PostHog Debug] SDK loaded successfully callback fired.');
      
      // Setup error listeners on load
      setupGlobalErrorTracking();
    }
  });
};

const setupGlobalErrorTracking = () => {
  window.addEventListener('error', (event) => {
    posthog.capture('js_error', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      stack: event.error?.stack,
      route: window.location.pathname,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    posthog.capture('unhandled_promise_rejection', {
      reason: String(event.reason),
      stack: event.reason?.stack,
      route: window.location.pathname,
    });
  });
};

export const getPostHog = () => posthog;
