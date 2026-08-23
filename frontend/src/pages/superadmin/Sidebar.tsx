import React from "react";

type SidebarProps = {
  activeTab: string;
  setActiveTab: (tab: string) => void;
};

const sidebarItems = [
  { id: "dashboard", label: "Dashboard" },
  { id: "tickets", label: "Support Tickets" },
  { id: "users", label: "Users" },
  { id: "captains", label: "Captains" },
  { id: "admin", label: "Admins" },
  { id: "action", label: "Action" },
  { id: "coupon", label: "Coupon"},
  { id: "banners", label: "Banners"},
  { id: "payment_revenue_hub", label: "⚡ Payment & Revenue Hub" },
  { id: "paymendetail", label: "Payment details"},
  { id: "payin", label: "Pay-In"},
  { id: "revenue_rules", label: "Revenue Engine & Rules"},
  { id: "withdrawal_rules", label: "Settlement & Withdrawals"},
  { id:"statepricing", label: "State Pricing"},
  { id: "makecaptain", label: "Make Captain", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V4a2 2 0 10-4 0v1.341C8.67 6.165 8 7.388 8 9v5.159c0 .538-.214 1.055-.595 1.436L6 17h5m4 0v1a3 3 0 11-6 0v-1h6z" /></svg>), gradient: "from-yellow-500 to-orange-600" },
  { id: "notification", label: "Push Notifications"},
  { id: "partners", label: "API Partners"},
  { id: "terms", label: "Terms & Conditions"},
  { id: "analytics", label: "Analytics" },
];

export default function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  return (
    <div className="w-64 min-h-screen bg-white shadow-md p-4 border-r">
      
      {/* 🔹 Title */}
      <h2 className="text-xl font-bold text-purple-700 mb-6">
        Super Admin
      </h2>

      {/* 🔹 Menu */}
      <ul className="space-y-2">
        {sidebarItems.map((item) => (
          <li
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`cursor-pointer px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              activeTab === item.id
                ? "bg-purple-600 text-white shadow"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {item.label}
          </li>
        ))}
      </ul>

      {/* 🔹 Footer (optional later) */}
      <div className="mt-10 text-xs text-gray-400">
        © Super Admin Panel
      </div>
    </div>
  );
}
