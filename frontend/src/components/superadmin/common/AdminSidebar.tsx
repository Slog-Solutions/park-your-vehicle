import React, { useState } from "react";
import { 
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
  MdAccessTime,
  MdMenu,
  MdMailOutline,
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
    title: "Payment Management",
    icon: <MdPayment className="text-lg text-emerald-600" />,
    defaultOpen: true,
    items: [
      { id: "paymendetail", label: "Payment Operations", icon: <MdPayment />, badge: "PRIMARY", badgeColor: "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300", isPriority: true },
    ],
  },
  {
    title: "User Management",
    icon: <MdPeople className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "users", label: "All Users & KYC", icon: <MdPeople /> },
      { id: "customercare", label: "Manage Customer Care", icon: <MdSupportAgent /> },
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
      { id: "makecaptain", label: "Make Captain", icon: <MdVerifiedUser />, badge: "NEW", badgeColor: "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300" },
    ],
  },
  {
    title: "Support & Tickets",
    icon: <MdSupportAgent className="text-lg" />,
    defaultOpen: true,
    items: [
      { id: "enquiries", label: "Seller & Buyer Enquiries", icon: <MdMailOutline />, badge: "NEW", badgeColor: "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300" },
      { id: "tickets", label: "Support Tickets", icon: <MdSupportAgent />, badge: "ACTIVE", badgeColor: "bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300" },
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
  onToggleCollapse?: () => void;
}

export default function AdminSidebar({ activeTab, setActiveTab, onToggleCollapse }: AdminSidebarProps) {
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
    <aside className="w-64 min-h-screen bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 flex flex-col border-r border-gray-200 dark:border-slate-800 shrink-0 select-none shadow-sm transition-colors">
      {/* Sidebar Header with Close Hamburger */}
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-gray-200 dark:border-slate-800">
        <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          Super Admin Menu
        </span>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1 rounded-lg text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close navigation menu"
            aria-label="Close navigation menu"
          >
            <MdMenu className="text-xl" />
          </button>
        )}
      </div>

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
                  hasActiveItem ? "text-[#E01E42] dark:text-red-400 font-bold" : "text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-100 hover:bg-gray-50 dark:hover:bg-slate-800/70"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className={hasActiveItem ? "text-[#E01E42] dark:text-red-400" : "text-gray-400 dark:text-slate-500"}>{section.icon}</span>
                  <span className="truncate">{section.title}</span>
                </div>
                {isOpen ? (
                  <MdExpandLess className="text-gray-400 dark:text-slate-500 text-base shrink-0" />
                ) : (
                  <MdExpandMore className="text-gray-400 dark:text-slate-500 text-base shrink-0" />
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
                          <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#E01E42] dark:text-red-400 px-2.5 pt-2 pb-1 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#E01E42] dark:bg-red-400 inline-block"></span>
                            <span className="truncate">{item.subheading}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-all duration-150 ${
                            isActive
                              ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/20 font-bold"
                              : "text-gray-600 dark:text-slate-300 hover:bg-[#E01E42]/5 dark:hover:bg-slate-800/80 hover:text-[#E01E42] dark:hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className={`text-base shrink-0 ${isActive ? "text-white" : "text-gray-400 dark:text-slate-500"}`}>
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge && (
                            <span
                              className={`ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                isActive ? "bg-white/20 text-white" : item.badgeColor || "bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-slate-300"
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
      <div className="px-4 py-3.5 border-t border-gray-200 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/90">
        <div className="flex items-center gap-2.5 text-xs text-gray-500 dark:text-slate-400">
          <MdOutlineSecurity className="text-red-600 dark:text-red-400 text-base shrink-0" />
          <div className="min-w-0">
            <p className="font-bold text-gray-800 dark:text-slate-200 truncate">Super Admin</p>
            <p className="text-[10px] text-gray-500 dark:text-slate-400 truncate">RBAC • Super Admin Console</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
