import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

interface SocketUser {
  id?: string;
  _id?: string;
  role?: string;
  name?: string;
  phone?: string;
  token?: string;
}

// Use the same URL resolution as the main SocketContext so both sockets
// connect to the same backend.
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  import.meta.env.VITE_BASE_URL ||
  (typeof window !== 'undefined' ? window.location.origin : '');

export const getSocket = (user?: SocketUser): Socket => {
  if (socket?.connected) return socket;
  const resolvedUserId = user?.id || user?._id;

  socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
    withCredentials: true,
    auth: {
      userId: resolvedUserId,
      role: user?.role || "buyer",
      name: user?.name || "User",
      phone: user?.phone || "",
      token: user?.token || localStorage.getItem("token") || "",
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () =>
    console.log("[Support Socket] connected:", socket?.id)
  );
  socket.on("disconnect", (reason) =>
    console.log("[Support Socket] disconnected:", reason)
  );
  socket.on("connect_error", (err) =>
    console.warn("[Support Socket] connection failed (backend may be starting up):", err.message)
  );

  return socket;
};

export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
