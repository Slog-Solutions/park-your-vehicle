import { logger } from './logger.js';
import admin from "firebase-admin";

// FIREBASE_PRIVATE_KEY is stored in SSM with literal two-character \n sequences.
// Whether the env parser already expanded them or not, this replace lands on a
// real PEM either way (if they were expanded, it's a harmless no-op).
if (!process.env.FIREBASE_PRIVATE_KEY) {
  logger.warn(
    "[firebase] FIREBASE_PRIVATE_KEY is not set — Firebase Admin cannot initialise. " +
    "Check /parkfinder/prod/firebase-key in SSM Parameter Store."
  );
}

const serviceAccount = {
  type: process.env.FIREBASE_TYPE,
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
  private_key: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
  client_id: process.env.FIREBASE_CLIENT_ID,
  auth_uri: process.env.FIREBASE_AUTH_URI,
  token_uri: process.env.FIREBASE_TOKEN_URI,
  auth_provider_x509_cert_url: process.env.FIREBASE_AUTH_PROVIDER,
  client_x509_cert_url: process.env.FIREBASE_CLIENT_CERT_URL,
  universe_domain: process.env.FIREBASE_UNIVERSE_DOMAIN,
  TOKEN_POLICY: process.env.FIREBASE_TOKEN_POLICY,
};

let firebaseApp = null;

if (!admin.apps.length) {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PRIVATE_KEY) {
    try {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } catch (e) {
      logger.warn("[firebase] Failed to initialize Firebase Admin:", e.message);
    }
  } else {
    logger.warn("[firebase] Firebase credentials not configured — skipping admin.initializeApp");
  }
} else {
  firebaseApp = admin.app();
}

export { firebaseApp };
