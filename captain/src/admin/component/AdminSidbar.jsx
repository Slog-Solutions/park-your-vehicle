// AdminSidebar.jsx
import React, { useContext } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import UserContext from '../../context/userContext';
import { disconnectSocket } from '../../config/socket';
import { api } from '../../config/api';

const menuItems = [
  {
    label: 'Parking Spaces',
    path: '/admin/captains',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    label: 'Requests',
    path: '/admin/request',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
  },
  {
    label: 'Support Chat',
    path: '/admin/chat',
    badge: true,
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
  },
];

function AdminSidebar({ ticketCount = 0 }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useContext(UserContext);

  const handleLogout = async () => {
    if (localStorage.getItem('token')) {
      await api.post('/api/auth/logout').catch(() => {});
    }
    disconnectSocket();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    toast.success('Logged out successfully');
    navigate('/');
  };

  // Get user display info
  const user = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; }
  })();

  return (
    <>
      <div className="fixed top-0 left-0 h-screen w-60 flex flex-col bg-white border-r border-gray-100 shadow-sm z-50">

        {/* Brand */}
        <div className="px-5 py-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-linear-to-br from-teal-500 to-cyan-600 rounded-xl flex items-center justify-center shadow-md shadow-teal-200 shrink-0">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-black text-gray-900 tracking-tight leading-none">
                Captain<span className="text-teal-600">Panel</span>
              </p>
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">Area Management</p>
            </div>
          </div>
        </div>

        {/* Captain info */}
        <div className="px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2.5 bg-teal-50 rounded-xl px-3 py-2.5">
            <div className="w-8 h-8 bg-linear-to-br from-teal-400 to-cyan-500 rounded-lg flex items-center justify-center shrink-0 text-white font-bold text-sm">
              {(user?.name || 'C')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-800 leading-none truncate">{user?.name || 'Captain'}</p>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 bg-teal-500 rounded-full animate-pulse" />
                <p className="text-[10px] text-gray-400 font-medium">Active</p>
              </div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 px-2 mb-2">
            Navigation
          </p>
          {menuItems.map((item) => {
            const isActive  = location.pathname === item.path;
            const showBadge = item.badge && ticketCount > 0;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 text-left group ${
                  isActive
                    ? 'bg-linear-to-r from-teal-500 to-cyan-500 text-white shadow-md shadow-teal-200'
                    : 'text-gray-500 hover:bg-teal-50 hover:text-teal-700'
                }`}
              >
                <span className={isActive ? 'text-white' : 'text-gray-400 group-hover:text-teal-500'}>
                  {item.icon}
                </span>
                <span className="flex-1">{item.label}</span>
                {showBadge && (
                  <span
                    className="inline-flex items-center justify-center rounded-full text-white font-bold text-[10px]"
                    style={{
                      minWidth: 18, height: 18, padding: '0 5px',
                      background: isActive ? 'rgba(255,255,255,0.3)' : '#ef4444',
                      animation: 'badgePulse 2s ease-in-out infinite',
                    }}
                  >
                    {ticketCount > 99 ? '99+' : ticketCount}
                  </span>
                )}
                {isActive && !showBadge && (
                  <span className="w-1.5 h-1.5 bg-white rounded-full opacity-80" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="px-3 py-4 border-t border-gray-100">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-gray-500 hover:bg-red-50 hover:text-red-600 transition-all duration-150 group"
          >
            <span className="text-gray-400 group-hover:text-red-500 transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </span>
            Log Out
          </button>
        </div>
      </div>

      <ToastContainer position="top-right" autoClose={2000} toastClassName="!rounded-xl !text-sm !font-medium" />
      <style>{`
        @keyframes badgePulse {
          0%, 100% { transform: scale(1); }
          50%       { transform: scale(1.2); }
        }
      `}</style>
    </>
  );
}

export default AdminSidebar;
