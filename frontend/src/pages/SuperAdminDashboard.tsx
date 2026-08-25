import React, { useState } from "react";
import { AdminLayout } from "../components/superadmin/common";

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
import RevenueRules from "./superadmin/RevenueRules";
import WithdrawalRules from "./superadmin/WithdrawalRules";
import PaymentManagementHub from "./superadmin/PaymentManagementHub";
import StatePricing from "./superadmin/StatePricing";
import MakeCaptain from "./superadmin/MakeCaptain";
import Notification from "./Notification";
import Partners from "./superadmin/Partners";
import SellerVendorReport from "./superadmin/SellerVendorReport";
import RefundPolicy from "./superadmin/RefundPolicy";
import TermsManagement from "./superadmin/TermsManagement";

export default function SuperAdminDashboard() {
  const [activeTab, setActiveTab] = useState("paymendetail"); // Default to Payment Operations Ecosystem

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
      case "payment_revenue_hub":
        return <PaymentManagementHub onNavigateToTab={setActiveTab} />;
      case "paymendetail":
        return <PaymentDetail />;
      case "payin":
        return <PayIn />;
      case "revenue_rules":
        return <PaymentManagementHub onNavigateToTab={setActiveTab} />;
      case "withdrawal_rules":
        return <PaymentManagementHub onNavigateToTab={setActiveTab} />;
      case "statepricing":
        return <StatePricing />;
      case "makecaptain":
        return <MakeCaptain />;
      case "notification":
        return <Notification />;
      case "partners":
        return <Partners />;
      case "sellervendorreport":
        return <SellerVendorReport />;
      case "refundPolicy":
        return <RefundPolicy />;
      case "terms":
        return <TermsManagement />;
      default:
        return <PaymentDetail />;
    }
  };

  return (
    <AdminLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      <div className="animate-in fade-in duration-200">
        {renderContent()}
      </div>
    </AdminLayout>
  );
}
