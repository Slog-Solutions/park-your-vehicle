import React from 'react';
import {
  BellRing,
  CalendarDays,
  LayoutDashboard,
  WalletCards,
  Banknote,
  PowerOff,
  Sun,
  Moon,
  LucideParkingMeter,
  PlusSquare,
  MessageCircle,
  MessageSquare,
  Users,
  Home,
  PenTool,
  LayoutGrid,
  Menu,
} from 'lucide-react';

import { useTranslation } from 'react-i18next';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onlineStatus: boolean;
  onToggleOnline: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
  className?: string;
  ticketCount?: number;
  canAccess?: (page: string) => boolean;
  isOperator?: boolean;
  workingFor?: string | null;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  currentPage,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  className = '',
  ticketCount = 0,
  canAccess = () => true,
  isOperator = false,
  workingFor = null,
  onToggleCollapse,
}: SidebarProps) {
  const { t } = useTranslation();

  const allItems = [
    ...(isOperator ? [{ icon: Home, label: t('operator.controlPanel', 'Control Panel'), id: 'home', badge: false }] : []),
    { icon: LucideParkingMeter, label: t('seller.spaces', 'Spaces'), id: 'spaces' },
    { icon: PlusSquare, label: t('common.registerSpace', 'Register Space'), id: 'register' },
    { icon: LayoutGrid, label: t('seller.slotControl', 'Slot Control'), id: 'slot-control' },
    { icon: PenTool, label: t('seller.layoutDesigner', 'Layout Designer'), id: 'layout-designer' },
    { icon: BellRing, label: t('dashboard.requests', 'Requests'), id: 'requests' },
    { icon: CalendarDays, label: t('seller.walkInBooking', 'Walk-in Booking'), id: 'walkin-booking' },
    { icon: LayoutDashboard, label: t('dashboard.walkInList', 'Walk-in List'), id: 'walkin-list' },
    { icon: WalletCards, label: t('dashboard.yourPass', 'Your Pass'), id: 'your-pass' },
    { icon: MessageSquare, label: t('dashboard.buyerChats', 'Buyer Chats'), id: 'buyer-chats', badge: true },
    { icon: Banknote, label: t('seller.payouts', 'Pay-Out'), id: 'pay-out' },
    { icon: Users, label: t('seller.operators', 'Operators'), id: 'operators' },
    ...(isOperator ? [{ icon: LayoutDashboard, label: t('common.dashboard', 'Dashboard'), id: 'dashboard', badge: false }] : []),
  ];
  const menuItems = allItems.filter((i) => canAccess(i.id));

  const handleKeyToggle = (handler: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(); }
  };

  return (
    <div className={`h-screen ${isOperator ? 'w-72' : 'w-64'} bg-white dark:bg-gray-900 flex flex-col ${className}`}>
      <div className="p-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center">
            <PowerOff className="h-6 w-6 text-teal-600 dark:text-teal-400 mr-2" />
            {isOperator ? t('operator.console', 'Operator Console') : t('dashboard.providerDashboard', 'Provider Dashboard')}
          </h1>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
              title="Close navigation"
              aria-label="Close navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
        </div>
        {isOperator && workingFor && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Working for <b>{workingFor}</b></p>
        )}
      </div>

      {/* Nav box */}
      <div className="mx-4 my-4 p-4 border border-gray-200 dark:border-gray-800 rounded-lg">
        <nav>
          <ul className="space-y-2">
            {menuItems.map(({ icon: Icon, label, id, badge }) => {
              const isActive = currentPage === id;
              const showBadge = badge && ticketCount > 0;
              return (
                <li key={id}>
                  <button
                    onClick={() => onNavigate(id)}
                    className={`w-full flex items-center space-x-3 px-4 ${isOperator ? 'py-4 text-base' : 'py-3'} rounded-lg transition-all duration-200 ${isActive
                        ? 'bg-teal-600 dark:bg-teal-900/40 text-white dark:text-teal-400'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                  >
                    <Icon className={`${isOperator ? 'h-6 w-6' : 'h-5 w-5'} flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-500 dark:text-gray-400'}`} />
                    <span className="font-medium flex-1 text-left">{label}</span>
                    {showBadge && (
                      <span className="inline-flex items-center justify-center rounded-full bg-red-500 text-white font-bold"
                        style={{ minWidth: 18, height: 18, fontSize: 10, padding: '0 4px' }}>
                        {ticketCount > 99 ? '99+' : ticketCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}

            {/* Theme toggle */}
            <li className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between px-4 py-2">
                <span className="font-medium text-gray-600 dark:text-gray-400">{t('dashboard.theme', 'Theme')}</span>
                <div
                  role="switch"
                  aria-checked={darkMode}
                  tabIndex={0}
                  onKeyDown={handleKeyToggle(onToggleDarkMode)}
                  title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 cursor-pointer ${darkMode ? 'bg-teal-600' : 'bg-gray-200 dark:bg-gray-700'
                    }`}
                  onClick={onToggleDarkMode}
                >
                  <div className="pointer-events-none absolute left-1.5">
                    {darkMode ? <Moon className="h-4 w-4 text-white" /> : null}
                  </div>
                  <div className="pointer-events-none absolute right-1.5">
                    {!darkMode ? <Sun className="h-4 w-4 text-teal-500" /> : null}
                  </div>
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${darkMode ? 'translate-x-6' : 'translate-x-1'}`} />
                </div>
              </div>
            </li>
          </ul>
        </nav>
      </div>

      <div className="flex-1" />

    </div>
  );
}
