import React, { useState } from "react";
import { 
  MdDashboard, 
  MdPeople, 
  MdLocalParking, 
  MdConfirmationNumber, 
  MdPayment, 
  MdSupervisorAccount,
  MdAssessment,
  MdSupportAgent, 
  MdSettingsSystemDaydream, 
  MdSettings,
  MdExpandMore,
  MdExpandLess,
  MdOutlineSecurity,
  MdOutlineRule,
  MdOutlineCampaign,
  MdOutlineCardGiftcard,
  MdOutlineGavel,
  MdOutlineHandshake,
  MdOutlineAttachMoney,
  MdNotificationsActive,
  MdAdminPanelSettings,
  MdVerifiedUser,
  MdAccessTime
} from "react-icons/md";

export interface NavItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  badgeColor?: string;
  isPriority?: boolean;
  subheading?: string;
}

export interface NavSection {
  title: string;
  icon: React.ReactNode;
  items: NavItem[];
  defaultOpen?: boolean;
}

const SIDEBAR_SECTIONS: NavSection[] = [
  {
    title: "Dashboard",
    icon: <MdDashboard className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "dashboard", label: "Executive Analytics", icon: <MdDashboard /> },
    ],
  },
  {
    title: "Payment Management",
    icon: <MdPayment className="text-lg text-emerald-600" />,
    defaultOpen: true,
    items: [
      { id: "paymendetail", label: "Payment Operations", icon: <MdPayment />, badge: "PRIMARY", badgeColor: "bg-emerald-100 text-emerald-800", isPriority: true, subheading: "Transactions & Ledger" },
      { id: "payment_revenue_hub", label: "Revenue & Settlement Hub", icon: <MdOutlineRule />, badge: "NEW", badgeColor: "bg-purple-100 text-purple-800", isPriority: true},
      { id: "statepricing", label: "State Pricing Rules", icon: <MdOutlineAttachMoney />,  },
      { id: "sellervendorreport", label: "Seller & Vendor Reports", icon: <MdOutlineAttachMoney />,  },
    ],
  },
  {
    title: "User Management",
    icon: <MdPeople className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "users", label: "All Users & KYC", icon: <MdPeople /> },
      { id: "admin", label: "Platform Admins", icon: <MdAdminPanelSettings /> },
      { id: "vehicletracker", label: "Vehicle Tracker", icon: <MdAdminPanelSettings /> },
    ],
  },
  {
    title: "Owner / Captains",
    icon: <MdSupervisorAccount className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "captains", label: "Verified Captains", icon: <MdSupervisorAccount /> },
      { id: "makecaptain", label: "Make Captain", icon: <MdVerifiedUser />, badge: "NEW", badgeColor: "bg-amber-100 text-amber-800" },
    ],
  },
  {
    title: "Support & Tickets",
    icon: <MdSupportAgent className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "tickets", label: "Support Tickets", icon: <MdSupportAgent />, badge: "ACTIVE", badgeColor: "bg-blue-100 text-blue-800" },
    ],
  },
  {
    title: "System & Partners",
    icon: <MdSettingsSystemDaydream className="text-lg" />,
    defaultOpen: false,
    items: [
      { id: "partners", label: "B2B API Partners", icon: <MdOutlineHandshake /> },
      { id: "action", label: "System Actions & Logs", icon: <MdOutlineRule /> },
      { id: "notification", label: "Push Notifications", icon: <MdNotificationsActive /> },
    ],
  },
  {
    title: "Settings & Config",
    icon: <MdSettings className="text-lg" />,
    defaultOpen: false,
    items: [
       { id: "refundPolicy", label: "Refund Policy", icon: <MdOutlineAttachMoney /> },
      { id: "withdrawal_rules", label: "Settlement Hold & Withdrawal Rules", icon: <MdAccessTime /> },
      { id: "coupon", label: "Coupon Management", icon: <MdOutlineCardGiftcard /> },
      { id: "banners", label: "App Banners", icon: <MdOutlineCampaign /> },
      { id: "terms", label: "Terms & Conditions", icon: <MdOutlineGavel /> },
    ],
  },
];

interface AdminSidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isCollapsed?: boolean;
}

export default function AdminSidebar({ activeTab, setActiveTab }: AdminSidebarProps) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    SIDEBAR_SECTIONS.forEach((sec) => {
      initial[sec.title] = sec.defaultOpen ?? true;
    });
    return initial;
  });

  const toggleSection = (title: string) => {
    setOpenSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <aside className="w-64 min-h-screen bg-white text-gray-700 flex flex-col border-r border-gray-200 shrink-0 select-none shadow-sm">
      {/* Navigation Tree */}
      <div className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1.5 custom-scrollbar">
        {SIDEBAR_SECTIONS.map((section) => {
          const isOpen = openSections[section.title];
          const hasActiveItem = section.items.some((item) => item.id === activeTab);

          return (
            <div key={section.title} className="space-y-0.5">
              {/* Section Header */}
              <button
                type="button"
                onClick={() => toggleSection(section.title)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors ${
                  hasActiveItem ? "text-red-600 font-bold" : "text-gray-500 hover:text-gray-800 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className={hasActiveItem ? "text-red-600" : "text-gray-400"}>{section.icon}</span>
                  <span className="truncate">{section.title}</span>
                </div>
                {isOpen ? (
                  <MdExpandLess className="text-gray-400 text-base shrink-0" />
                ) : (
                  <MdExpandMore className="text-gray-400 text-base shrink-0" />
                )}
              </button>

              {/* Submenu Items */}
              {isOpen && (
                <div className="space-y-0.5 pl-1 pt-0.5">
                  {section.items.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <React.Fragment key={item.id}>
                        {item.subheading && (
                          <div className="text-[10px] font-extrabold uppercase tracking-widest text-red-600 px-2.5 pt-2 pb-1 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600 inline-block"></span>
                            <span className="truncate">{item.subheading}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-all duration-150 ${
                            isActive
                              ? "bg-red-600 text-white shadow-md shadow-red-600/20 font-bold"
                              : "text-gray-600 hover:bg-red-50/70 hover:text-red-700"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className={`text-base shrink-0 ${isActive ? "text-white" : "text-gray-400"}`}>
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge && (
                            <span
                              className={`ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                isActive ? "bg-white/20 text-white" : item.badgeColor || "bg-gray-200 text-gray-700"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Security Footer */}
      <div className="px-4 py-3.5 border-t border-gray-200 bg-gray-50/80">
        <div className="flex items-center gap-2.5 text-xs text-gray-500">
          <MdOutlineSecurity className="text-red-600 text-base shrink-0" />
          <div className="min-w-0">
            <p className="font-bold text-gray-800 truncate">Slog Security Guard</p>
            <p className="text-[10px] text-gray-500 truncate">RBAC • Seller Console</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
