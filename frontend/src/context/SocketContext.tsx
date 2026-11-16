import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { io } from 'socket.io-client';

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
    socket.on('connect', () => {
      console.log('[socket] connected', socket.id);

      // join user room
      const userId = localStorage.getItem("userId");
      if (userId) {
        socket.emit("join-room", userId);
      }
    });

    socket.on('connect_error', (err: any) =>
      console.error('[socket] connect error', err)
    );

    socket.on('disconnect', (reason: any) =>
      console.warn('[socket] disconnected', reason)
    );

    // GLOBAL LISTENER
    socket.on("booking-updated", (data: any) => {
      console.log("booking-updated", data);
    });

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("booking-updated");
    };
  }, [socket]);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
}
