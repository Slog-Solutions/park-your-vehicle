import React from "react";
import { useAuth } from "../../context/AuthContext";
import SellerChatSupport from "../../components/dashboard/SellerChatSupport";

export default function AdminSupportTickets() {
  const { user } = useAuth();
  const adminUser = user || (() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}"); }
    catch { return { name: "SuperAdmin" }; }
  })();

  return (
    <div className="h-[calc(100vh-3rem)] rounded-2xl overflow-hidden shadow-lg border bg-white">
      <div className="bg-purple-700 px-6 py-4 flex items-center justify-between text-white">
        <div>
          <h2 className="text-lg font-bold">Company Customer Support Workspace</h2>
          <p className="text-xs text-purple-200">Manage all incoming buyer & seller support tickets across the platform</p>
        </div>
        <span className="px-3 py-1 bg-purple-600 rounded-full text-xs font-semibold uppercase tracking-wider">
          SuperAdmin View
        </span>
      </div>
      <div className="h-[calc(100%-4rem)]">
        <SellerChatSupport
          provider={{ _id: adminUser?._id || adminUser?.id, name: adminUser?.name || "SuperAdmin" }}
          isAdmin={true}
        />
      </div>
    </div>
  );
}
