import admin from "firebase-admin";

// FIREBASE_PRIVATE_KEY is stored in SSM with literal two-character \n sequences.
// Whether the env parser already expanded them or not, this replace lands on a
// real PEM either way (if they were expanded, it's a harmless no-op).
//
// The guard matters: this used to be an unguarded .replace() on a possibly
// undefined value, which threw a TypeError at module load and killed the
// process. That accident was, in practice, the entire production deploy gate.
// The gate is now /health/ready in index.js — so fail here with a message that
// says what is actually wrong instead of a stack trace about 'replace'.
if (!process.env.FIREBASE_PRIVATE_KEY) {
  console.error(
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

let firebaseApp;

if (!admin.apps.length) {
  firebaseApp = admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
} else {
  firebaseApp = admin.app();
}

export { firebaseApp };
