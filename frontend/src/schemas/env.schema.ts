import { z } from 'zod';

// Everything here is OPTIONAL by design:
// - VITE_BASE_URL / VITE_SOCKET_URL are meant to be blank in most deployments
//   — the app falls back to window.location.origin (same-origin behind
//   nginx/ALB, works on any host/port). Requiring them non-empty would make
//   it impossible to ever deploy with that (correct, intentional) setup.
// - VITE_FIREBASE_API_KEY / AUTH_DOMAIN / PROJECT_ID / STORAGE_BUCKET /
//   MESSAGING_SENDER_ID / APP_ID aren't read anywhere in the codebase —
//   firebase.ts hardcodes its own config directly. Requiring them blocked
//   the entire app over values nothing consumes.
// - VITE_FIREBASE_VAPID_KEY only gates push-notification subscription;
//   VITE_GOOGLE_CLIENT_ID only gates the Google login button. Neither is
//   core functionality (login/booking/payment work without them) and
//   neither should be able to prevent the app from loading at all.
export const envSchema = z.object({
  // These two gate real, widely-used features (maps, payment) — kept as a
  // soft "required" so a genuine misconfiguration still surfaces as a clear
  // console warning (via safeParse in main.tsx), it just no longer crashes
  // the whole app the way a thrown .parse() error did.
  VITE_MAPBOX_TOKEN: z.string().min(1, "VITE_MAPBOX_TOKEN is not set — map features will not work"),
  VITE_RAZORPAY_KEY: z.string().min(1, "VITE_RAZORPAY_KEY is not set — payment will not work"),
  VITE_CASHFREE_MODE: z.enum(['sandbox', 'production']).optional(),
  VITE_FIREBASE_API_KEY: z.string().optional(),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().optional(),
  VITE_FIREBASE_PROJECT_ID: z.string().optional(),
  VITE_FIREBASE_STORAGE_BUCKET: z.string().optional(),
  VITE_FIREBASE_MESSAGING_SENDER_ID: z.string().optional(),
  VITE_FIREBASE_APP_ID: z.string().optional(),
  VITE_FIREBASE_VAPID_KEY: z.string().optional(),
  VITE_GOOGLE_CLIENT_ID: z.string().optional(),
  VITE_BASE_URL: z.string().optional(),
  VITE_SOCKET_URL: z.string().optional(),
  VITE_POSTHOG_KEY: z.string().optional(),
  VITE_POSTHOG_HOST: z.string().optional(),
});

export type EnvInput = z.infer<typeof envSchema>;
