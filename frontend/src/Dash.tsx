// Dash.tsx
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { getBookingChatSocket } from './bookingchat/services/socket';
import { Dashboard } from './components/dashboard/Dashboard';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { MobileDrawer } from './components/layout/MobileDrawer';
import { Menu } from 'lucide-react';
import Requests from './pages/Requests';
import LoadingScreen from './pages/LoadingScreen';
import { Provider, Booking } from './types';
import { ProviderDashboard } from './components/dashboard/Deatils';
import { Profile } from './components/dashboard/Profile';

import RegisterParking from './pages/RegisterParking';
import ProviderLocations from './components/dashboard/ProviderSpaces';
import { BookingManagement } from './components/dashboard/BookingManagement';
import BookedSlots from './components/dashboard/BookedSlot';
import WalkInBooking from './components/dashboard/WalkInBooking';
import WalkInSlotBooking from './components/dashboard/WalkInSlotBooking';
import WalkInList from './components/dashboard/WalkInList';
import Pass from './components/dashboard/Pass';
import SellerBuyerChats from './components/dashboard/SellerBuyerChats';
import SellerSupportTicket from './components/dashboard/SellerSupportTicket';
import SellerPayoutPanel from './components/dashboard/SellerPayoutPanel';
import { ticketApi } from './chatsupport/services/api';
import { getMyBookingChats } from './bookingchat/services/api';

function Dash() {
  const navigate = useNavigate();
  const location = useLocation();

  const [currentPage, setCurrentPage] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return window.history.state?.usr?.page || params.get('page') || 'dashboard';
  });

  const handleNavigate = (page: string) => {
    setCurrentPage(page);
    navigate(`/dashboard?page=${page}`, { state: { page }, replace: true });
  };

  // Sync currentPage when the URL search param changes (e.g. Navbar clicking Dashboard).
  // We only read from location.search here — NOT location.state — to avoid racing
  // with handleNavigate's direct setCurrentPage call.
  useEffect(() => {
    const page = new URLSearchParams(location.search).get('page');
    if (page) {
      setCurrentPage((prev) => (prev !== page ? page : prev));
    }
  }, [location.search]);

  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ticketCount, setTicketCount] = useState(0);
  const [buyerChatCount, setBuyerChatCount] = useState(0);
  const [darkMode, setDarkMode] = useState(() => {
    try { return JSON.parse(localStorage.getItem('darkMode') || 'false'); }
    catch { return false; }
  });

  const API_BASE_URL = import.meta.env.VITE_BASE_URL;

  const refreshTicketCount = async () => {
    try {
      const res: any = await ticketApi.sellerQueue({ status: 'open', limit: 1 });
      setTicketCount(res?.pagination?.total ?? res?.tickets?.length ?? 0);
    } catch { /* non-fatal */ }
  };

  const refreshBuyerChatCount = async () => {
    try {
      const res = await getMyBookingChats();
      const list = res?.chats || res?.data || [];
      const totalUnread = list.reduce((sum: number, c: any) => sum + (c.unreadCount || 0), 0);
      setBuyerChatCount(totalUnread);
    } catch { /* non-fatal */ }
  };

  useEffect(() => {
    // Reuse the app-wide booking-chat socket instead of opening a 4th independent
    // connection — this component only adds its own listeners/room-joins on top of it,
    // and must NOT disconnect it on cleanup since other components share the same socket.
    let sock: ReturnType<typeof getBookingChatSocket> | null = null;
    const onNewBuyerTicket = () => refreshTicketCount();
    const onBookingChatMessage = () => refreshBuyerChatCount();
    const onBookingChatUnreadCount = () => refreshBuyerChatCount();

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

        sock = getBookingChatSocket({
          id: sellerId,
          role: 'seller',
          name: fetchedProvider.name,
          token,
        });
        sock.on('new_buyer_ticket', onNewBuyerTicket);
        sock.on('booking_chat_message', onBookingChatMessage);
        sock.on('booking_chat_unread_count', onBookingChatUnreadCount);
        sock.emit('register-provider', { userId: sellerId });
        sock.emit('join-seller', sellerId);

        await refreshTicketCount();
        await refreshBuyerChatCount();
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    return () => {
      sock?.off('new_buyer_ticket', onNewBuyerTicket);
      sock?.off('booking_chat_message', onBookingChatMessage);
      sock?.off('booking_chat_unread_count', onBookingChatUnreadCount);
    };
  }, []);

  // Refresh count when seller navigates to buyer-chats page
  useEffect(() => {
    if (currentPage === 'buyer-chats') {
      const t = setTimeout(refreshBuyerChatCount, 1500);
      return () => clearTimeout(t);
    }
  }, [currentPage]);

  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  const handleToggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    try { localStorage.setItem('darkMode', JSON.stringify(newMode)); } catch { }
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-gray-50 dark:bg-gray-900">
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        className="hidden md:flex"
        ticketCount={buyerChatCount}
        onLogout={() => { localStorage.removeItem('token'); navigate('/login'); }}
      />

      <main className="flex-1 overflow-y-auto pb-28 md:pb-0 bg-transparent">
        {/* Mobile top bar */}
        <div className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800">
          <span className="text-base font-bold text-gray-900 dark:text-white">ParkYourVehicles</span>
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" />
          </button>
        </div>

        {currentPage === 'dashboard' && provider && (
          <Dashboard provider={provider} bookings={bookings} />
        )}

        {currentPage === 'register' && (
          <div className="p-6 max-w-7xl mx-auto">
            <RegisterParking />
          </div>
        )}

        {currentPage === 'spaces' && (
          <div className="p-6 max-w-7xl mx-auto">
            <ProviderLocations />
          </div>
        )}

        {currentPage === 'requests' && (
          <div className="p-6 max-w-7xl mx-auto">
            <Requests />
          </div>
        )}

        {currentPage === 'walkin-list' && (
          <div className="p-6 max-w-7xl mx-auto">
            <WalkInList />
          </div>
        )}

        {currentPage === 'your-pass' && (
          <div className="p-6 max-w-7xl mx-auto">
            <Pass />
          </div>
        )}

        {currentPage === 'walkin-booking' && (
          <div className="p-6 max-w-7xl mx-auto">
            <WalkInBooking onSelectSpace={(id: string) => handleNavigate(`walkin-slot-${id}`)} />
          </div>
        )}

        {currentPage.startsWith('walkin-slot-') && (
          <div className="p-6 max-w-7xl mx-auto">
            <WalkInSlotBooking id={currentPage.replace('walkin-slot-', '')} />
          </div>
        )}

        {/* ── Buyer Chats (Dedicated Buyer-Host Messaging) ── */}
        {currentPage === 'buyer-chats' && (
          <SellerBuyerChats provider={provider as any} darkMode={darkMode} />
        )}

        {/* ── Seller Support (Company Customer Care & Raise Ticket) ── */}
        {currentPage === 'support' && (
          <SellerSupportTicket provider={provider as any} darkMode={darkMode} />
        )}

        {currentPage === 'pay-out' && (
          <SellerPayoutPanel />
        )}

        {currentPage === 'ProviderDash' && <ProviderDashboard />}
        {currentPage === 'BookedSlots' && <BookedSlots bookings={bookings} />}
        {currentPage === 'Profile' && <Profile />}
      </main>

      <BottomNav
        currentPage={currentPage}
        onNavigate={handleNavigate}
        onOpenDrawer={() => setDrawerOpen(true)}
        ticketCount={buyerChatCount}
      />

      <MobileDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentPage={currentPage}
        onNavigate={handleNavigate}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        ticketCount={buyerChatCount}
      />
    </div>
  );
}

export default Dash;
