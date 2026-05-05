import React, { useEffect } from 'react';
import {
  X,
  PlusSquare,
  LucideParkingMeter,
  BellRing,
  CalendarDays,
  LayoutDashboard,
  WalletCards,
  Sun,
  Moon,
  PowerOff,
} from 'lucide-react';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentPage: string;
  onNavigate: (page: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const menuItems = [
  { icon: PlusSquare, label: 'Register Space', id: 'register' },
  { icon: LucideParkingMeter, label: 'Spaces', id: 'spaces' },
  { icon: BellRing, label: 'Requests', id: 'requests' },
  { icon: CalendarDays, label: 'Walk-in Booking', id: 'walkin-booking' },
  { icon: LayoutDashboard, label: 'Walk-in List', id: 'walkin-list' },
  { icon: WalletCards, label: 'Your Pass', id: 'your-pass' },
];

export function MobileDrawer({
  isOpen,
  onClose,
  currentPage,
  onNavigate,
  darkMode,
  onToggleDarkMode,
}: MobileDrawerProps) {
  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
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
        className={`md:hidden fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div
        className={`md:hidden fixed top-0 left-0 z-50 h-full w-72 bg-white dark:bg-gray-900 shadow-xl flex flex-col transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <PowerOff className="h-5 w-5 text-primary-500" />
            <span className="text-base font-bold text-gray-900 dark:text-white">Provider Dashboard</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-gray-500 hover:text-gray-800 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Menu items */}
        <nav className="flex-1 overflow-y-auto px-4 py-4">
          <ul className="space-y-1">
            {menuItems.map(({ icon: Icon, label, id }) => (
              <li key={id}>
                <button
                  onClick={() => handleNavigate(id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 ${
                    currentPage === id
                      ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                      : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  <Icon className={`h-5 w-5 flex-shrink-0 ${
                    currentPage === id ? 'text-primary-500' : 'text-gray-500 dark:text-gray-400'
                  }`} />
                  <span className="font-medium text-sm">{label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Theme toggle at bottom */}
        <div className="px-4 py-4 border-t border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-gray-50 dark:bg-gray-800">
            <span className="font-medium text-sm text-gray-600 dark:text-gray-400">Theme</span>
            <div
              role="switch"
              aria-checked={darkMode}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleDarkMode(); } }}
              onClick={onToggleDarkMode}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                darkMode ? 'bg-primary-500' : 'bg-gray-200 dark:bg-gray-700'
              }`}
            >
              <div className="pointer-events-none absolute left-1.5">
                {darkMode ? <Moon className="h-4 w-4 text-white" /> : null}
              </div>
              <div className="pointer-events-none absolute right-1.5">
                {!darkMode ? <Sun className="h-4 w-4 text-primary-500" /> : null}
              </div>
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  darkMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
