import { z } from 'zod';

export const envSchema = z.object({
  VITE_MAPBOX_TOKEN: z.string().min(1, "VITE_MAPBOX_TOKEN is required"),
  VITE_RAZORPAY_KEY: z.string().min(1, "VITE_RAZORPAY_KEY is required"),
  VITE_FIREBASE_API_KEY: z.string().min(1, "VITE_FIREBASE_API_KEY is required"),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1, "VITE_FIREBASE_AUTH_DOMAIN is required"),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1, "VITE_FIREBASE_PROJECT_ID is required"),
  VITE_FIREBASE_STORAGE_BUCKET: z.string().min(1, "VITE_FIREBASE_STORAGE_BUCKET is required"),
  VITE_FIREBASE_MESSAGING_SENDER_ID: z.string().min(1, "VITE_FIREBASE_MESSAGING_SENDER_ID is required"),
  VITE_FIREBASE_APP_ID: z.string().min(1, "VITE_FIREBASE_APP_ID is required"),
  VITE_FIREBASE_VAPID_KEY: z.string().min(1, "VITE_FIREBASE_VAPID_KEY is required"),
  VITE_GOOGLE_CLIENT_ID: z.string().min(1, "VITE_GOOGLE_CLIENT_ID is required"),
  VITE_BASE_URL: z.string().min(1, "VITE_BASE_URL is required"),
  VITE_SOCKET_URL: z.string().min(1, "VITE_SOCKET_URL is required"),
});

export type EnvInput = z.infer<typeof envSchema>;
