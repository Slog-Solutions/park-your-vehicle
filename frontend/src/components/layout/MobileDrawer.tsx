import React, { useEffect } from 'react';
import {
  X,
  PlusSquare,
  LucideParkingMeter,
  BellRing,
  CalendarDays,
  LayoutDashboard,
  WalletCards,
  Banknote,
  MessageSquare,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentPage: string;
  onNavigate: (page: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  ticketCount?: number;
}

const menuItems = [
  { icon: LayoutDashboard,    label: 'Dashboard',        id: 'dashboard',       badge: false },
  { icon: PlusSquare,         label: 'Register Space',   id: 'register',        badge: false },
  { icon: LucideParkingMeter, label: 'Spaces',           id: 'spaces',          badge: false },
  { icon: BellRing,           label: 'Requests',         id: 'requests',        badge: false },
  { icon: CalendarDays,       label: 'Walk-in Booking',  id: 'walkin-booking',  badge: false },
  { icon: WalletCards,        label: 'Your Pass',        id: 'your-pass',       badge: false },
  { icon: MessageSquare,      label: 'Buyer Chats',      id: 'buyer-chats',     badge: true  },
  { icon: Banknote,           label: 'Pay-Out',          id: 'pay-out',         badge: false },
];

export function MobileDrawer({
  isOpen,
  onClose,
  currentPage,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  ticketCount = 0,
}: MobileDrawerProps) {
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const handleNavigate = (id: string) => {
    onNavigate(id);
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`md:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div
        className={`md:hidden fixed top-0 left-0 z-50 h-full w-80 glass-modal p-6 shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out border-r border-white/40 dark:border-white/10 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
<<<<<<< HEAD
        <div className="flex items-center justify-between pb-5 mb-3 border-b border-slate-200/60 dark:border-slate-800/80">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-600 to-pink-500 flex items-center justify-center text-white font-bold">
              P
            </div>
            <div>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1">
                ParkYourVehicle
                <Sparkles className="w-3 h-3 text-rose-500" />
              </span>
              <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Seller Portal</p>
            </div>
=======
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <PowerOff className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            <span className="text-base font-bold text-gray-900 dark:text-white">Provider Dashboard</span>
>>>>>>> origin/devops
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Menu */}
<<<<<<< HEAD
        <nav className="flex-1 overflow-y-auto space-y-1 py-2">
          {menuItems.map(({ icon: Icon, label, id, badge }) => {
            const isActive  = currentPage === id;
            const showBadge = badge && ticketCount > 0;

            return (
              <button
                key={id}
                onClick={() => handleNavigate(id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl font-semibold text-sm transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-md shadow-rose-500/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-400'}`} />
                  <span>{label}</span>
                </div>

                {showBadge && (
                  <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-bold ${
                    isActive ? 'bg-white text-rose-600' : 'bg-rose-500 text-white'
                  }`}>
                    {ticketCount > 99 ? '99+' : ticketCount}
                  </span>
                )}
              </button>
            );
          })}
=======
        <nav className="flex-1 overflow-y-auto px-4 py-4">
          <ul className="space-y-1">
            {menuItems.map(({ icon: Icon, label, id, badge }) => {
              const isActive  = currentPage === id;
              const showBadge = badge && ticketCount > 0;
              return (
                <li key={id}>
                  <button
                    onClick={() => handleNavigate(id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    <Icon className={`h-5 w-5 flex-shrink-0 ${isActive ? 'text-teal-600' : 'text-gray-500 dark:text-gray-400'}`} />
                    <span className="font-medium text-sm flex-1 text-left">{label}</span>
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
          </ul>
>>>>>>> origin/devops
        </nav>

        {/* Theme toggle */}
        <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/80">
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
              {darkMode ? <Moon className="w-4 h-4 text-indigo-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              Theme
            </span>
            <button
              onClick={onToggleDarkMode}
<<<<<<< HEAD
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 ${
                darkMode ? 'bg-rose-600' : 'bg-slate-300'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-300 ${
                darkMode ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
=======
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                darkMode ? 'bg-teal-600' : 'bg-gray-200 dark:bg-gray-700'
              }`}
            >
              <div className="pointer-events-none absolute left-1.5">
                {darkMode ? <Moon className="h-4 w-4 text-white" /> : null}
              </div>
              <div className="pointer-events-none absolute right-1.5">
                {!darkMode ? <Sun className="h-4 w-4 text-teal-500" /> : null}
              </div>
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${darkMode ? 'translate-x-6' : 'translate-x-1'}`} />
            </div>
>>>>>>> origin/devops
          </div>
        </div>
      </div>
    </>
  );
}
