// Dash.tsx
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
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
import OperatorHome from './components/dashboard/operators/OperatorHome';
import LayoutDesignerPage from './components/parking-layout/LayoutDesignerPage';
import SlotControlPanel from './components/parking-layout/SlotControlPanel';
import OperatorManagement from './components/dashboard/operators/OperatorManagement';
import OperatorChangePassword from './pages/OperatorChangePassword';
import { canAccessPage, firstAllowedPage, isOperator as isOperatorUser } from './utils/operatorAccess';
import { toast } from 'react-toastify';

function Dash() {
  const navigate = useNavigate();
  const location = useLocation();

  const [rawPage, setCurrentPage] = useState(() => {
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
  const operator = isOperatorUser(provider);
  const canAccess = (page: string) => canAccessPage(provider, page);
  // Never render a page the signed-in operator has no permission for
  // (the backend enforces this too; this just keeps the UI honest).
  const currentPage = canAccess(rawPage) ? rawPage : firstAllowedPage(provider);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ticketCount, setTicketCount] = useState(0);
  const [buyerChatCount, setBuyerChatCount] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vendor_sidebar_open') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const handleToggle = () => {
      setIsSidebarOpen((prev) => {
        const next = !prev;
        try { localStorage.setItem('vendor_sidebar_open', String(next)); } catch {}
        return next;
      });
    };
    window.addEventListener('toggle_vendor_sidebar', handleToggle);
    return () => window.removeEventListener('toggle_vendor_sidebar', handleToggle);
  }, []);
  const [darkMode, setDarkMode] = useState(() => {
    try { return JSON.parse(localStorage.getItem('darkMode') || 'false'); }
    catch { return false; }
  });

  const API_BASE_URL = import.meta.env.VITE_BASE_URL;
  const socketRef = useRef<Socket | null>(null);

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
    const sock = io(import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : ''), {
      auth: (cb) => cb({ token: localStorage.getItem('token') || '' }),
      withCredentials: true,
      transports: ['websocket', 'polling']
    });
    socketRef.current = sock;

    const fetchData = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${token}` };

        const providerRes = await axios.get(`${API_BASE_URL}/api/auth/me`, { headers });
        const fetchedProvider = providerRes.data?.user ?? providerRes.data;
        setProvider(fetchedProvider);

        const fetchedIsOperator = isOperatorUser(fetchedProvider);
        // Operators only fetch what their permissions allow.
        if (!fetchedIsOperator || canAccessPage(fetchedProvider, 'requests')) {
          const bookingsRes = await axios.get(`${API_BASE_URL}/api/booking/provider-bookings`, { headers });
          setBookings(bookingsRes.data);
        }

        // Operators join the owning seller's socket room, not their own id.
        const sellerId = fetchedIsOperator
          ? fetchedProvider.seller?.id
          : (fetchedProvider._id || fetchedProvider.id);
        if (sellerId) {
          sock.emit('register-provider', { userId: sellerId });
          sock.emit('join-seller', sellerId);
        }

        if (!fetchedIsOperator) {
          await refreshTicketCount();
          await refreshBuyerChatCount();
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    sock.on('new_buyer_ticket', () => refreshTicketCount());
    sock.on('booking_chat_message', () => refreshBuyerChatCount());
    sock.on('booking_chat_unread_count', () => refreshBuyerChatCount());

    fetchData();
    return () => { sock.disconnect(); socketRef.current = null; };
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

  // This screen is the seller workspace. A buyer (or anyone without a
  // seller/operator account) landing here — e.g. a stale bookmark, a typed
  // URL — would otherwise see the full seller shell and only discover the
  // problem when a seller-only API call comes back 403. Send them off with
  // an explanation instead.
  const deniedRole = !loading && provider && !operator && (provider as any)?.role !== 'seller';

  useEffect(() => {
    if (deniedRole) {
      toast.info("This dashboard is for parking sellers.");
      navigate('/become-seller', { replace: true });
    }
  }, [deniedRole, navigate]);

  if (!loading && operator && (provider as any)?.mustChangePassword) {
    return <OperatorChangePassword />;
  }

  if (loading || deniedRole) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-gray-50 dark:bg-gray-900 relative">
      {isSidebarOpen && (
        <Sidebar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          darkMode={darkMode}
          onToggleDarkMode={handleToggleDarkMode}
          className="hidden md:flex transition-all duration-200"
          ticketCount={buyerChatCount}
          canAccess={canAccess}
          isOperator={operator}
          workingFor={(provider as any)?.seller?.name}
          onLogout={() => { localStorage.removeItem('token'); navigate('/login'); }}
          onToggleCollapse={() => {
            setIsSidebarOpen(false);
            try { localStorage.setItem('vendor_sidebar_open', 'false'); } catch {}
          }}
        />
      )}

      <main className="flex-1 overflow-y-auto pb-28 md:pb-0 bg-transparent relative">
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

        {operator && (
          <div className="px-4 py-2 text-xs sm:text-sm bg-teal-50 dark:bg-teal-900/20 text-teal-800 dark:text-teal-300 border-b border-teal-100 dark:border-teal-900/40">
            Signed in as <b>{(provider as any)?.name}</b> (operator) for <b>{(provider as any)?.seller?.name || 'your seller'}</b>
          </div>
        )}

        {currentPage === 'dashboard' && provider && (
          <Dashboard provider={provider} bookings={bookings} onNavigate={handleNavigate} />
        )}

        {currentPage === 'register' && (
          <div className="p-6 max-w-7xl mx-auto">
            <RegisterParking />
          </div>
        )}

        {currentPage === 'spaces' && (
          <div className="p-6 max-w-7xl mx-auto">
            <ProviderLocations
              onRegister={() => handleNavigate('register')}
              canRegister={canAccess('register')}
            />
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

        {currentPage === 'operators' && <OperatorManagement />}

        {currentPage === 'layout-designer' && <LayoutDesignerPage />}

        {currentPage === 'slot-control' && (
          <SlotControlPanel
            canBlock={!operator || ((provider as any)?.permissions || []).includes('slots.manage')}
            canMove={!operator || ((provider as any)?.permissions || []).includes('bookings.operate')}
            canDesign={canAccess('layout-designer')}
            onOpenDesigner={() => handleNavigate('layout-designer')}
          />
        )}

        {currentPage === 'home' && operator && (
          <OperatorHome operator={provider} onNavigate={handleNavigate} />
        )}

        {currentPage === 'pay-out' && (
          <div className="p-6 max-w-7xl mx-auto">
            <SellerPayoutPanel />
          </div>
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
        canAccess={canAccess}
        isOperator={operator}
      />

      <MobileDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentPage={currentPage}
        onNavigate={handleNavigate}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        ticketCount={buyerChatCount}
        canAccess={canAccess}
        isOperator={operator}
      />
    </div>
  );
}

export default Dash;
