import { io } from "socket.io-client";

// Strip any trailing path so socket connects to the server root
const BASE_URL = (() => {
  const raw = import.meta.env.VITE_REACT_BASE_URL || import.meta.env.VITE_BASE_URL;
  if (raw) {
    try {
      const u = new URL(raw);
      return `${u.protocol}//${u.host}`;
    } catch {
      return raw;
    }
  }
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:5000`;
  }
  return "http://localhost:5000";
})();

let _socket = null;
// Tracks whether we're in the middle of creating a socket so concurrent
// getSocket() calls (e.g. React StrictMode double-invoke) don't race.
let _creating = false;

/**
 * Returns the singleton Socket.io instance.
 * Creates it on first call, or reuses it if connecting / already connected.
 */
export function getSocket() {
  const token       = localStorage.getItem("token") || "";
  const user        = (() => { try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; } })();
  const captainId   = user?._id || user?.id || "";
  const captainName = user?.name || "Captain";

  if (_socket) {
    _socket.auth = { userId: captainId, name: captainName, role: "captain", token };
    if (_socket.connected) return _socket;
  }

  // Return the same socket if it is still in the process of connecting.
  // This prevents React StrictMode's double-invoke from destroying a
  // socket that hasn't finished its handshake yet.
  if (_creating && _socket) return _socket;

  // Socket exists but is fully disconnected — clean it up before recreating.
  if (_socket && !_creating) {
    console.log("[CaptainSocket] Cleaning disconnected socket");
    _socket.removeAllListeners();
    _socket.disconnect();
    _socket = null;
  }

  if (!captainId) {
    console.error("[CaptainSocket] captainId missing — user not logged in");
    return null;
  }

  console.log("[CaptainSocket] Creating socket →", BASE_URL, "captainId:", captainId);
  _creating = true;

  _socket = io(BASE_URL, {
    transports: ["polling", "websocket"],
    withCredentials: false,
    auth: { userId: captainId, name: captainName, role: "captain", token },
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    timeout: 10000,
  });

  _socket.on("connect", () => {
    _creating = false;
    console.log("✅ [CaptainSocket] CONNECTED", _socket.id);

    // Primary room: User._id
    _socket.emit("join-captain", captainId);

    // Secondary room: HiredCaptain._id (handles mismatched stored IDs)
    fetch(`${BASE_URL}/api/my-hired-info`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        const hcId = data?.hiredCaptain?._id;
        if (hcId && hcId !== captainId) {
          _socket.emit("join-captain", hcId);
          console.log("[CaptainSocket] join-captain (hiredId):", hcId);
        }
      })
      .catch(err => console.warn("[CaptainSocket] my-hired-info:", err.message));
  });

  _socket.on("disconnect", (reason) => {
    _creating = false;
    console.log("❌ [CaptainSocket] DISCONNECTED:", reason);
  });

  _socket.on("connect_error", (err) => {
    _creating = false;
    console.error("🚨 [CaptainSocket] ERROR:", err.message);
  });

  _socket.on("reconnect", (n) => console.log(`✅ [CaptainSocket] reconnected after ${n} attempts`));

  return _socket;
}

/** Call when the captain logs out to clean up. */
export function disconnectSocket() {

  console.log("[CaptainSocket] disconnectSocket called");

  if (_socket) {
    _socket.removeAllListeners();
    _socket.disconnect();
    _socket = null;

    console.log("[CaptainSocket] socket cleaned successfully");
  }
}

export default getSocket;