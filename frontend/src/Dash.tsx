// Dash.tsx
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { Dashboard } from './components/dashboard/Dashboard';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { MobileDrawer } from './components/layout/MobileDrawer';
import { Menu, Sparkles, User, LogOut, ShieldCheck } from 'lucide-react';
import Requests from './pages/Requests';
import LoadingScreen from './pages/LoadingScreen';
import { Provider, Booking } from './types';
import { ProviderDashboard } from './components/dashboard/Deatils';
import { Profile } from './components/dashboard/Profile';

import RegisterParking from './pages/RegisterParking';
import ProviderLocations from './components/dashboard/ProviderSpaces';
import BookedSlots from './components/dashboard/BookedSlot';
import WalkInBooking from './components/dashboard/WalkInBooking';
import WalkInSlotBooking from './components/dashboard/WalkInSlotBooking';
import WalkInList from './components/dashboard/WalkInList';
import Pass from './components/dashboard/Pass';
import SellerChatSupport from './components/dashboard/SellerChatSupport';
import SellerPayoutPanel from './components/dashboard/SellerPayoutPanel';
import { ticketApi } from './chatsupport/services/api';

function Dash() {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [loading, setLoading]         = useState(true);
  const [provider, setProvider]       = useState<Provider | null>(null);
  const [bookings, setBookings]       = useState<Booking[]>([]);
  const [drawerOpen, setDrawerOpen]   = useState(false);
  const [ticketCount, setTicketCount] = useState(0);
  const [darkMode, setDarkMode] = useState(() => {
    try { return JSON.parse(localStorage.getItem('darkMode') || 'false'); }
    catch { return false; }
  });

  const API_BASE_URL = import.meta.env.VITE_BASE_URL;
  const socketRef    = useRef<Socket | null>(null);

  const refreshTicketCount = async () => {
    try {
      const res: any = await ticketApi.sellerQueue({ status: 'open', limit: 1 });
      setTicketCount(res?.pagination?.total ?? res?.tickets?.length ?? 0);
    } catch { /* non-fatal */ }
  };

  useEffect(() => {
    const sock = io(import.meta.env.VITE_SOCKET_URL || API_BASE_URL || 'http://localhost:5000');
    socketRef.current = sock;

    const fetchData = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${token}` };

        const providerRes = await axios.get(`${API_BASE_URL}/api/auth/me`, { headers });
        const fetchedProvider = providerRes.data?.user ?? providerRes.data;
        setProvider(fetchedProvider);

        const bookingsRes = await axios.get(`${API_BASE_URL}/api/booking/provider-bookings`, { headers });
        setBookings(bookingsRes.data);

        const sellerId = fetchedProvider._id || fetchedProvider.id;
        sock.emit('register-provider', { userId: sellerId });
        sock.emit('join-seller', sellerId);

        await refreshTicketCount();
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    sock.on('new_buyer_ticket', () => refreshTicketCount());

    fetchData();
    return () => { sock.disconnect(); socketRef.current = null; };
  }, []);

  // Clear badge when seller navigates to support page
  useEffect(() => {
    if (currentPage === 'support') {
      const t = setTimeout(refreshTicketCount, 1500);
      return () => clearTimeout(t);
    }
  }, [currentPage]);

  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const handleStorage = () => {
      try {
        const val = JSON.parse(localStorage.getItem('darkMode') || 'false');
        setDarkMode(val);
      } catch {}
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleToggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    try { 
      localStorage.setItem('darkMode', JSON.stringify(newMode)); 
      window.dispatchEvent(new Event("storage"));
    } catch {}
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen w-full bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden font-sans">
      
      {/* ── AMBIENT GRADIENT MESH CANVAS BACKGROUND ── */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-rose-500/10 dark:bg-rose-600/15 rounded-full blur-[140px] animate-pulse" />
        <div className="absolute bottom-10 right-1/3 w-[500px] h-[500px] bg-indigo-500/10 dark:bg-indigo-600/15 rounded-full blur-[130px]" />
        <div className="absolute top-1/2 right-10 w-[400px] h-[400px] bg-emerald-500/10 dark:bg-emerald-600/10 rounded-full blur-[120px]" />
      </div>

      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        className="hidden md:flex relative z-10"
        ticketCount={ticketCount}
        onLogout={() => { localStorage.removeItem('token'); navigate('/login'); }}
      />

      <main className="relative z-10 flex-1 overflow-y-auto pb-28 md:pb-8 max-h-screen">
        {/* Top Header Bar for Desktop & Mobile */}
        <header className="sticky top-0 z-20 px-4 md:px-8 py-3.5 glass-panel border-b border-white/50 dark:border-white/10 shadow-sm flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div className="hidden sm:flex items-center space-x-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold text-xs">
                PRO
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white capitalize tracking-tight">
                {currentPage.replace('-', ' ')}
              </span>
            </div>
          </div>

          {/* Right Header Status / Seller Info */}
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>Live Provider</span>
            </div>

            {provider && (
              <div
                onClick={() => setCurrentPage('Profile')}
                className="flex items-center space-x-2.5 px-3 py-1.5 rounded-2xl glass-card border border-white/60 dark:border-white/10 cursor-pointer hover:border-rose-500/40 transition-all"
              >
                <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-rose-500 to-pink-500 flex items-center justify-center text-white font-bold text-xs uppercase shadow-sm">
                  {provider.name ? provider.name.charAt(0) : 'S'}
                </div>
                <span className="hidden lg:inline text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
                  {provider.name || 'Seller Admin'}
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Page Content Container */}
        <div className="px-4 md:px-8">
          {currentPage === 'dashboard' && provider && (
            <Dashboard provider={provider} bookings={bookings} />
          )}

          {currentPage === 'register' && (
            <div className="max-w-7xl mx-auto">
              <RegisterParking />
            </div>
          )}

          {currentPage === 'spaces' && (
            <div className="max-w-7xl mx-auto">
              <ProviderLocations />
            </div>
          )}

          {currentPage === 'requests' && (
            <div className="max-w-7xl mx-auto">
              <Requests />
            </div>
          )}

          {currentPage === 'walkin-list' && (
            <div className="max-w-7xl mx-auto">
              <WalkInList />
            </div>
          )}

          {currentPage === 'your-pass' && (
            <div className="max-w-7xl mx-auto">
              <Pass />
            </div>
          )}

          {currentPage === 'walkin-booking' && (
            <div className="max-w-7xl mx-auto">
              <WalkInBooking onSelectSpace={(id: string) => setCurrentPage(`walkin-slot-${id}`)} />
            </div>
          )}

          {currentPage.startsWith('walkin-slot-') && (
            <div className="max-w-7xl mx-auto">
              <WalkInSlotBooking id={currentPage.split('-')[2]} />
            </div>
          )}

          {currentPage === 'support' && (
            <SellerChatSupport provider={provider as any} darkMode={darkMode} />
          )}

          {currentPage === 'pay-out' && (
            <SellerPayoutPanel />
          )}

          {currentPage === 'ProviderDash' && <ProviderDashboard />}
          {currentPage === 'BookedSlots' && <BookedSlots bookings={bookings} />}
          {currentPage === 'Profile' && <Profile />}
        </div>
      </main>

      <BottomNav
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        onOpenDrawer={() => setDrawerOpen(true)}
        ticketCount={ticketCount}
      />

      <MobileDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        ticketCount={ticketCount}
      />
    </div>
  );
}

export default Dash;
