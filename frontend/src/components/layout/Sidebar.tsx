import React from 'react';
import {
  BellRing,
  CalendarDays,
  LayoutDashboard,
  WalletCards,
  Banknote,
  Sun,
  Moon,
  LucideParkingMeter,
  PlusSquare,
  MessageCircle,
<<<<<<< HEAD
  LogOut,
  Sparkles,
=======
  MessageSquare,
>>>>>>> origin/devops
} from 'lucide-react';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onlineStatus?: boolean;
  onToggleOnline?: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
  className?: string;
  ticketCount?: number;
}

export function Sidebar({
  currentPage,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  onLogout,
  className = '',
  ticketCount = 0,
}: SidebarProps) {
  const menuItems = [
<<<<<<< HEAD
    { icon: LayoutDashboard,     label: 'Dashboard',         id: 'dashboard' },
    { icon: PlusSquare,          label: 'Register Space',    id: 'register' },
    { icon: LucideParkingMeter,  label: 'Spaces',            id: 'spaces' },
    { icon: BellRing,            label: 'Requests',          id: 'requests' },
    { icon: CalendarDays,        label: 'Walk-in Booking',   id: 'walkin-booking' },
    { icon: WalletCards,         label: 'Your Pass',         id: 'your-pass' },
    { icon: MessageCircle,       label: 'Support',           id: 'support',        badge: true },
    { icon: Banknote,            label: 'Pay-Out',           id: 'pay-out' },
=======

    { icon: LucideParkingMeter, label: 'Spaces', id: 'spaces' },
    { icon: BellRing, label: 'Requests', id: 'requests' },
    { icon: CalendarDays, label: 'Walk-in Booking', id: 'walkin-booking' },
    { icon: LayoutDashboard, label: 'Walk-in List', id: 'walkin-list' },
    { icon: WalletCards, label: 'Your Pass', id: 'your-pass' },
    { icon: MessageSquare, label: 'Buyer Chats', id: 'buyer-chats', badge: true },
    { icon: Banknote, label: 'Pay-Out', id: 'pay-out' },
>>>>>>> origin/devops
  ];

  return (
<<<<<<< HEAD
    <aside className={`h-screen w-72 p-4 flex flex-col z-30 transition-all duration-300 ${className}`}>
      {/* Floating Frosted Glass Container */}
      <div className="h-full w-full glass-panel rounded-3xl p-5 flex flex-col shadow-2xl relative overflow-hidden border border-white/60 dark:border-white/10">
        
        {/* Subtle Ambient Glow inside Sidebar */}
        <div className="absolute -top-16 -left-16 w-36 h-36 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -right-16 w-36 h-36 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative pb-6 mb-2 border-b border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => onNavigate('dashboard')}>
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-500 flex items-center justify-center shadow-lg shadow-rose-500/30 text-white font-black text-lg">
              P
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                ParkYourVehicle
                <Sparkles className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
              </h1>
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 tracking-wider uppercase">Provider Portal</p>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto py-2 space-y-1.5 no-scrollbar">
          {menuItems.map(({ icon: Icon, label, id, badge }) => {
            const isActive  = currentPage === id;
            const showBadge = badge && ticketCount > 0;

            return (
              <button
                key={id}
                onClick={() => onNavigate(id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl font-semibold text-sm transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-lg shadow-rose-500/25 scale-[1.02]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Icon
                    className={`w-5 h-5 transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-400 dark:text-slate-400 group-hover:text-rose-500'
                    }`}
                  />
                  <span>{label}</span>
=======
    <div className={`h-screen w-64 bg-white dark:bg-gray-900 flex flex-col ${className}`}>
      <div className="p-6 border-b border-gray-200 dark:border-gray-800">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center">
          <PowerOff className="h-6 w-6 text-teal-600 dark:text-teal-400 mr-2" />
          Provider Dashboard
        </h1>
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
                    className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all duration-200 ${isActive
                        ? 'bg-teal-600 dark:bg-teal-900/40 text-white dark:text-teal-400'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                  >
                    <Icon className={`h-5 w-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-500 dark:text-gray-400'}`} />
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
                <span className="font-medium text-gray-600 dark:text-gray-400">Theme</span>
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
>>>>>>> origin/devops
                </div>

                {showBadge && (
                  <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-bold shadow-sm ${
                    isActive ? 'bg-white text-rose-600' : 'bg-rose-500 text-white animate-pulse'
                  }`}>
                    {ticketCount > 99 ? '99+' : ticketCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Actions: Theme Toggle & Logout */}
        <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/80 space-y-3">
          {/* Theme Toggle Pill */}
          <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
              {darkMode ? <Moon className="w-4 h-4 text-indigo-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              {darkMode ? 'Dark Mode' : 'Light Mode'}
            </span>
            <button
              onClick={onToggleDarkMode}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 focus:outline-none ${
                darkMode ? 'bg-rose-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-300 ${
                  darkMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all border border-transparent hover:border-rose-200 dark:hover:border-rose-900/50"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
