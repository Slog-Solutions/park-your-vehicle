import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { io } from 'socket.io-client';
import { refreshAccessToken } from '../utils/authRefresh';

const SocketContext = createContext<any>(null);
export const useSocket = () => useContext(SocketContext);

export function SocketProvider({ children }: { children: React.ReactNode }) {

  const SOCKET_URL =
    import.meta.env.VITE_SOCKET_URL ||
    import.meta.env.VITE_BASE_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  const socket = useMemo(() => {
    return io(SOCKET_URL, {
      path: '/socket.io',
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
      auth: (cb) => {
        cb({ token: localStorage.getItem('token') || '' });
      },
    });
  }, [SOCKET_URL]);

  useEffect(() => {
    let refreshAttempted = false;

    const handleConnect = () => {
      refreshAttempted = false;
      console.log('[socket] connected', socket.id);

      // join user room
      const userId = localStorage.getItem("userId");
      if (userId) {
        socket.emit("join-room", userId);
      }
    };

    const handleConnectError = async (err: any) => {
      console.error('[socket] connect error', err);
      const msg = String(err?.message || '');
      if (
        !refreshAttempted &&
        localStorage.getItem('token') &&
        /jwt|token|auth|unauthorized|expired/i.test(msg)
      ) {
        refreshAttempted = true;
        try {
          await refreshAccessToken();
          socket.connect();
        } catch {
          // refreshAccessToken handles clearing expired session
        }
      }
    };

    const handleDisconnect = (reason: any) =>
      console.warn('[socket] disconnected', reason);

    const handleBookingUpdated = (data: any) => {
      console.log("booking-updated", data);
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', handleConnectError);
    socket.on('disconnect', handleDisconnect);

    // GLOBAL LISTENER
    socket.on("booking-updated", handleBookingUpdated);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.off("booking-updated", handleBookingUpdated);
    };
  }, [socket]);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
}
