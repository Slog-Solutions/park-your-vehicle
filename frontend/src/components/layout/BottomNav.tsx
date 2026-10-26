import {
  LayoutDashboard,
  LucideHome,
  LucideParkingMeter,
  BellRing,
  MessageSquare,
  Menu,
  Home as HomeIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface BottomNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onOpenDrawer: () => void;
  ticketCount?: number;
  canAccess?: (page: string) => boolean;
  isOperator?: boolean;
}

export function BottomNav({ currentPage, onNavigate, onOpenDrawer, ticketCount = 0, canAccess = () => true, isOperator = false }: BottomNavProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const allNavItems = [
    ...(isOperator ? [{ icon: HomeIcon, label: t('operator.panel', 'Panel'), id: 'home', badge: false }] : []),
    { icon: LayoutDashboard, label: t('common.dashboard', 'Dashboard'), id: 'dashboard', badge: false },
    { icon: LucideParkingMeter, label: t('seller.spaces', 'Spaces'), id: 'spaces', badge: false },
    { icon: BellRing, label: t('dashboard.requests', 'Requests'), id: 'requests', badge: false },
    { icon: MessageSquare, label: t('dashboard.buyerChats', 'Buyer Chats'), id: 'buyer-chats', badge: true },
  ];
  const navItems = allNavItems.filter((i) => canAccess(i.id));

  return (
    <nav className="md:hidden fixed z-30 bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 pb-safe">
      <div className="flex justify-around items-center">
        {/* Home */}
        <button
          onClick={() => navigate('/')}
          className="flex flex-col items-center py-3 flex-1 text-gray-600 dark:text-gray-400 transition-colors duration-200"
        >
          <LucideHome className="h-6 w-6" />
          <span className="text-xs mt-1 font-medium">{t('common.home', 'Home')}</span>
        </button>

        {navItems.map(({ icon: Icon, label, id, badge }) => {
          const isActive  = currentPage === id;
          const showBadge = badge && ticketCount > 0;
          return (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`flex flex-col items-center py-3 flex-1 transition-colors duration-200 relative ${
                isActive ? 'text-teal-600' : 'text-gray-600 dark:text-gray-400'
              }`}
            >
              <div className="relative">
                <Icon className="h-6 w-6" />
                {showBadge && (
                  <span className="absolute -top-1 -right-2 inline-flex items-center justify-center rounded-full bg-red-500 text-white font-bold"
                    style={{ minWidth: 16, height: 16, fontSize: 9, padding: '0 3px' }}>
                    {ticketCount > 9 ? '9+' : ticketCount}
                  </span>
                )}
              </div>
              <span className="text-xs mt-1 font-medium">{label}</span>
            </button>
          );
        })}

        {/* More drawer */}
        <button
          onClick={onOpenDrawer}
          className="flex flex-col items-center py-3 flex-1 text-gray-600 dark:text-gray-400 transition-colors duration-200"
        >
          <Menu className="h-6 w-6" />
          <span className="text-xs mt-1 font-medium">{t('dashboard.more', 'More')}</span>
        </button>
      </div>
    </nav>
  );
}
