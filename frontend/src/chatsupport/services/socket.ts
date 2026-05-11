import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

interface SocketUser {
  id?: string;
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
  "http://localhost:5000";

export const getSocket = (user?: SocketUser): Socket => {
  if (socket?.connected) return socket;

  socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
    withCredentials: true,
    auth: {
      userId: user?.id,
      role: user?.role || "buyer",
      name: user?.name || "User",
      phone: user?.phone || "",
      token: user?.token || localStorage.getItem("token") || "",
    },
    // Limit retries — don't spam the console when backend is unreachable
    reconnectionAttempts: 3,
    reconnectionDelay: 2000,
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
