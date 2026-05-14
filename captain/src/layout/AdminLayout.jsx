import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from "react-router-dom";
import AdminSidbar from '../admin/component/AdminSidbar';
import { getSocket, disconnectSocket } from '../config/socket';
import { api } from '../config/api';

function AdminnLayout() {
  const [ticketCount, setTicketCount]   = useState(0);
  const location                         = useLocation();
  const socketRef                        = useRef(null);

  // Fetch open ticket count from REST (reliable, doesn't depend on socket)
  const refreshCount = async () => {
    try {
      const res = await api.get("/api/tickets/captain/my-tickets", {
        params: { status: "open", limit: 1 },
      });
      const total = res.data?.pagination?.total ?? res.data?.tickets?.length ?? 0;
      setTicketCount(total);
    } catch { /* non-fatal */ }
  };

  // Initialize the global socket once on mount
  useEffect(() => {
    const sock = getSocket();
    if (!sock) return;
    socketRef.current = sock;

    // Named handler so we remove only THIS listener on cleanup,
    // not any other "new_user_ticket" handlers (e.g. ChatSupport's).
    const onNewTicket = () => setTicketCount(prev => prev + 1);
    sock.on("new_user_ticket", onNewTicket);

    // Bootstrap count from REST
    refreshCount();

    return () => {
      sock.off("new_user_ticket", onNewTicket);
    };
  }, []);

  // Clear badge when captain navigates to the chat page
  useEffect(() => {
    if (location.pathname === "/admin/chat") {
      setTicketCount(0);
    }
  }, [location.pathname]);

  const isChat = location.pathname === "/admin/chat";

  return (
    <div className="flex">
      <AdminSidbar ticketCount={ticketCount} />

      {/* Chat page gets zero padding so it can fill edge-to-edge */}
      <div className={`flex-1 min-h-screen ${isChat ? "bg-gray-100" : "bg-gray-100"}`}>
        <div className={`ml-60 min-h-screen ${isChat ? "p-0" : "p-6"} bg-gray-100`}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default AdminnLayout;
