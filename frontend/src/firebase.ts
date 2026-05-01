import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getMessaging, isSupported } from "firebase/messaging";
const firebaseConfig = {
  apiKey: "AIzaSyB5koVxils4bDNW9wwVwxEWKtQ8a0bm4go",
  authDomain: "parking-4cd30.firebaseapp.com",
  projectId: "parking-4cd30",
  storageBucket: "parking-4cd30.appspot.com", // ✅ FIX
  messagingSenderId: "875862407798",
  appId: "1:875862407798:web:6b2fc80c537c79544efd57",
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const messaging = async () => {
  const supported = await isSupported();
  return supported ? getMessaging(app) : null;
};
