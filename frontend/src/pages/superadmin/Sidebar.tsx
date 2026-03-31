import React from "react";

type SidebarProps = {
  activeTab: string;
  setActiveTab: (tab: string) => void;
};

const sidebarItems = [
  { id: "dashboard", label: "Dashboard" },
  { id: "users", label: "Users" },
  { id: "captains", label: "Captains" },
  { id: "admin", label: "Admins" },
  { id: "action", label: "Action" },
  { id: "coupon", label: "Coupon"},
  { id: "paymendetail", label: "Payment details"},
  { id:"statepricing", label: "State Pricing"}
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