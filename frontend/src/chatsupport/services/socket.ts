import { io, Socket } from "socket.io-client";

interface SocketUser {
  id?: string;
  _id?: string;
  role?: string;
  name?: string;
  phone?: string;
  token?: string;
}

const getSocketUrl = (): string => {
  const raw = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_BASE_URL;
  if (raw) return raw;
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:5000`;
  }
  return "http://localhost:5000";
};

const SOCKET_URL = getSocketUrl();

// ── Singleton socket instance ─────────────────────────────────────────────────
// We keep ONE persistent socket for the entire lifetime of the app.
// It is never recreated on re-renders or React StrictMode double-invokes.
let _socket: Socket | null = null;

export const getSocket = (user?: SocketUser): Socket => {
  const resolvedUserId = user?.id || user?._id || "";
  const token = user?.token || localStorage.getItem("token") || "";
  const role = user?.role || "buyer";
  const name = user?.name || "User";

  // If socket already exists, just refresh auth data and return it
  if (_socket) {
    (_socket as any).auth = { userId: resolvedUserId, role, name, token };
    if (!_socket.connected) {
      _socket.connect();
    }
    return _socket;
  }

  // Create a new persistent socket
  _socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
    withCredentials: true,
    auth: { userId: resolvedUserId, role, name, token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,
  });

  _socket.on("connect", () =>
    console.log("[SupportSocket] ✅ connected:", _socket?.id)
  );
  _socket.on("disconnect", (reason) =>
    console.log("[SupportSocket] ❌ disconnected:", reason)
  );
  _socket.on("connect_error", (err) =>
    console.warn("[SupportSocket] connection error:", err.message)
  );

  return _socket;
};

export const getSingletonSocket = (): Socket | null => _socket;

export const disconnectSocket = (): void => {
  if (_socket) {
    _socket.disconnect();
    _socket = null;
  }
};
