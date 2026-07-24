import {
  LayoutDashboard,
  LucideHome,
  LucideParkingMeter,
  BellRing,
  MessageSquare,
  Menu,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface BottomNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onOpenDrawer: () => void;
  ticketCount?: number;
}

const navItems = [
  { icon: LayoutDashboard,    label: 'Dashboard',  id: 'dashboard',  badge: false },
  { icon: LucideParkingMeter, label: 'Spaces',     id: 'spaces',     badge: false },
  { icon: BellRing,           label: 'Requests',   id: 'requests',   badge: false },
  { icon: MessageSquare,      label: 'Buyer Chats', id: 'buyer-chats', badge: true },
];

export function BottomNav({ currentPage, onNavigate, onOpenDrawer, ticketCount = 0 }: BottomNavProps) {
  const navigate = useNavigate();

  return (
    <nav className="md:hidden fixed z-30 bottom-3 left-3 right-3 glass-panel rounded-2xl p-2 shadow-2xl border border-white/60 dark:border-white/10">
      <div className="flex justify-around items-center">
        {/* Home */}
        <button
          onClick={() => navigate('/')}
          className="flex flex-col items-center py-1.5 flex-1 text-slate-500 dark:text-slate-400 hover:text-rose-500 transition-colors"
        >
          <LucideHome className="h-5 w-5" />
          <span className="text-[10px] mt-1 font-semibold">Home</span>
        </button>

        {navItems.map(({ icon: Icon, label, id, badge }) => {
          const isActive  = currentPage === id;
          const showBadge = badge && ticketCount > 0;
          return (
            <button
              key={id}
              onClick={() => onNavigate(id)}
<<<<<<< HEAD
              className={`flex flex-col items-center py-1.5 flex-1 transition-all duration-200 relative ${
                isActive ? 'text-rose-500 font-bold scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
=======
              className={`flex flex-col items-center py-3 flex-1 transition-colors duration-200 relative ${
                isActive ? 'text-teal-600' : 'text-gray-600 dark:text-gray-400'
>>>>>>> origin/devops
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {showBadge && (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex items-center justify-center rounded-full bg-rose-500 text-white font-extrabold shadow-sm"
                    style={{ minWidth: 16, height: 16, fontSize: 9, padding: '0 3px' }}>
                    {ticketCount > 9 ? '9+' : ticketCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-1 font-semibold">{label}</span>
            </button>
          );
        })}

        {/* More drawer */}
        <button
          onClick={onOpenDrawer}
          className="flex flex-col items-center py-1.5 flex-1 text-slate-500 dark:text-slate-400 hover:text-rose-500 transition-colors"
        >
          <Menu className="h-5 w-5" />
          <span className="text-[10px] mt-1 font-semibold">More</span>
        </button>
      </div>
    </nav>
  );
}
