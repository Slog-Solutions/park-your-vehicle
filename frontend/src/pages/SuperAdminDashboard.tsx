import React, { useState } from "react";
import Sidebar from "@/pages/superadmin/Sidebar";

import Dashboard from "@/pages/superadmin/Dashboard";
import AdminSupportTickets from "@/pages/superadmin/AdminSupportTickets";
import Users from "@/pages/superadmin/User";
import Captains from "@/pages/superadmin/Captain";
import Admins from "@/pages/superadmin/Admin";
import Action from "@/pages/superadmin/Action";
import CouponPage from "@/pages/superadmin/Coupon";
import Banners from "@/pages/superadmin/Banners";
import PaymentDetail from "@/pages/superadmin/PaymentDetail";
import PayIn from "@/pages/superadmin/PayIn";
import StatePricing from "@/pages/superadmin/StatePricing";
import MakeCaptain from "@/pages/superadmin/MakeCaptain";
import Notification from "@/pages/Notification";
import Partners from "@/pages/superadmin/Partners";
import AnalyticsDashboard from "@/components/superadmin/Analytics/Dashboard";
import SuperAdminSettlement from "@/components/fastag/SuperAdminSettlement";
import AdminBankSettings from "@/components/fastag/AdminBankSettings";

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
      case "analytics":
        return <AnalyticsDashboard />;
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
