import React, { useState } from "react";
import Sidebar from "./superadmin/Sidebar";

import Dashboard from "./superadmin/Dashboard";
import AdminSupportTickets from "./superadmin/AdminSupportTickets";
import Users from "./superadmin/User";
import Captains from "./superadmin/Captain";
import Admins from "./superadmin/Admin";
import Action from "./superadmin/Action";
import CouponPage from "./superadmin/Coupon";
import Banners from "./superadmin/Banners";
import PaymentDetail from "./superadmin/PaymentDetail";
import PayIn from "./superadmin/PayIn";
import StatePricing from "./superadmin/StatePricing";
import MakeCaptain from "./superadmin/MakeCaptain";
import Notification from "./Notification";
import Partners from "./superadmin/Partners";
import SuperAdminSettlement from "../components/fastag/SuperAdminSettlement";
import AdminBankSettings from "../components/fastag/AdminBankSettings";

export default function SuperAdminDashboard() {
  const [activeTab, setActiveTab] = useState("dashboard");

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard":
        return <Dashboard />;
      case "tickets":
        return <AdminSupportTickets />;
      case "users":
        return <Users />;
      case "captains":
        return <Captains />;
      case "admin":
        return <Admins />;
      case "action":
        return <Action />;
      case "coupon":
        return <CouponPage />;
      case "banners":
        return <Banners />;
      case "paymendetail":
        return <PaymentDetail />;
      case "payin":
        return <PayIn />;
      case "statepricing":
        return <StatePricing />;
      case "makecaptain":
        return <MakeCaptain />;
      case "notification":
        return <Notification />;
      case "partners":
        return <Partners />;
      case "fastag":
        return <SuperAdminSettlement />;
      case "fastag-settings":
        return <AdminBankSettings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <div className="flex-1 p-6">
        {renderContent()}
      </div>
    </div>
  );
}
