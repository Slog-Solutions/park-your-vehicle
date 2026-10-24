// import { useEffect, useRef, useState } from "react";
// import { messaging } from "../firebase";
// import { getToken, onMessage } from "firebase/messaging";
// import { toast } from "react-toastify";
// import api from "../utils/api";

// export const useFirebaseMessaging = (user: any) => {
//   const [fcmToken, setFcmToken] = useState<string | null>(null);
//   const listenerSet = useRef(false);

//   useEffect(() => {
//     console.log("1 inside hook")
//     if (!user || !user._id) return; // only run if user exists
// console.log("2  inside hook after check user")
//     const requestPermissionAndToken = async () => {
//       try {
//         const permission = await Notification.requestPermission();
//         if (permission !== "granted") return;

//         const token = await getToken(messaging, {
//           vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
//         });
//         console.log("3 Your Token",token)
//         if (!token) return;

//         const storageKey = `fcm_token_${user._id}`;
//         const savedToken = localStorage.getItem(storageKey);

//         if (token !== savedToken) {
        
//           setFcmToken(token);
//           localStorage.setItem(storageKey, token);

//           // ✅ Send to backend with user._id
//              console.log("4 Your not saved so sended to save to backend")
//           await api.post("/users/save-token", {
//             userId: user._id,
//             fcmToken: token,
//             deviceInfo: navigator.userAgent,
//           });
//         } else {
//              console.log("5 Entered Else in Hook")
//           setFcmToken(savedToken);
//         }
//       } catch (err) {
//         console.error("FCM token error:", err);
//       }
//     };

//     // Set up message listener only once
//     if (!listenerSet.current) {
//       onMessage(messaging, (payload) => {
//         toast.info(
//           `${payload.notification?.title || "Notification"}: ${
//             payload.notification?.body || ""
//           }`,
//           { position: "top-right", autoClose: 5000 }
//         );
//       });
//       listenerSet.current = true;
//     }

//     requestPermissionAndToken();
//   }, [user?._id]);

//   return fcmToken;
// };
import { useEffect, useRef, useState } from "react";
import { messaging } from "../firebase";
import { getToken, onMessage } from "firebase/messaging";
import { toast } from "react-toastify";
import api from "../utils/api";

type StoredFcm = { token: string; userId: string };

export const useFirebaseMessaging = (user: any) => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const listenerRef = useRef<{ unsub?: () => void }>({});

  useEffect(() => {
    if (!user || !user._id) return;
    // Operators (seller staff logins) don't receive push notifications yet,
    // and the backend refuses their device-token registration.
    if ((user as any).role === 'operator') return;

    let mounted = true;
    const localKey = `fcm_token`;

    const requestPermissionAndToken = async () => {
      try {
        // ✅ FIX: get messaging instance
        const msg = await messaging();
        if (!msg) {
          console.log("Messaging not supported");
          return;
        }

        // Only prompt if not already granted
        if (Notification.permission !== "granted") {
          const permission = await Notification.requestPermission();
          if (permission !== "granted") {
            console.log("1.a Notification permission not granted");
            return;
          }
        }

        // ✅ FIX: use msg instead of messaging
        const token = await getToken(msg, {
          vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
        });

        console.log("1.b FCM token:", token);
        if (!token) return;

        let saved: StoredFcm | null = null;
        const savedRaw = localStorage.getItem(localKey);
        if (savedRaw) {
          try {
            saved = JSON.parse(savedRaw) as StoredFcm;
          } catch {
            saved = null;
          }
        }

        const needSendToBackend =
          !saved || saved.token !== token || saved.userId !== user._id;

        localStorage.setItem(
          localKey,
          JSON.stringify({ token, userId: user._id })
        );

        if (needSendToBackend) {
          if (mounted) setFcmToken(token);

          try {
            await api.post("/users/save-token", {
              userId: user._id,
              fcmToken: token,
              deviceInfo: navigator.userAgent,
            });
            console.log("2. Saved FCM token to backend");
          } catch (err) {
            console.error("2.b Failed to save token:", err);
          }
        } else {
          if (mounted) setFcmToken(saved!.token);
        }
      } catch (err) {
        console.error("3. FCM token error:", err);
      }
    };

    // ✅ FIX: setup listener AFTER getting messaging instance
    const setupListener = async () => {
      const msg = await messaging();
      if (!msg) return;

      if (!listenerRef.current.unsub) {
        const unsub = onMessage(msg, (payload) => {
          const notification = {
            id: Date.now().toString(),
            title: payload.notification?.title || "Notification",
            message: payload.notification?.body || "",
            time: new Date().toISOString(),
            isRead: false,
          };

          try {
            const stored = JSON.parse(
              localStorage.getItem("app_notifications") || "[]"
            );
            stored.unshift(notification);
            localStorage.setItem(
              "app_notifications",
              JSON.stringify(stored.slice(0, 50))
            );
          } catch {}

          toast.info(
            `${payload.notification?.title || "Notification"}: ${
              payload.notification?.body || ""
            }`,
            { position: "top-right", autoClose: 5000 }
          );
        });

        listenerRef.current.unsub =
          typeof unsub === "function" ? unsub : undefined;
      }
    };

    requestPermissionAndToken();
    setupListener();

    const onFocus = () => requestPermissionAndToken();
    window.addEventListener("focus", onFocus);

    return () => {
      mounted = false;
      window.removeEventListener("focus", onFocus);

      if (listenerRef.current.unsub) {
        try {
          listenerRef.current.unsub();
        } catch (e) {
          console.warn("Cleanup error:", e);
        }
        listenerRef.current.unsub = undefined;
      }
    };
  }, [user?._id]);

  return fcmToken;
};

export default useFirebaseMessaging;