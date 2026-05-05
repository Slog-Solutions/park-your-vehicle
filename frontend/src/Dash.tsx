// Dash.tsx
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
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

function Dash() {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('darkMode') || 'false');
    } catch {
      return false;
    }
  });

  const API_BASE_URL = import.meta.env.VITE_BASE_URL;
  
  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL);

    const fetchData = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${token}` };

        const providerRes = await axios.get(`${API_BASE_URL}/api/auth/me`, { headers });
        const fetchedProvider = providerRes.data?.user ?? providerRes.data;
        setProvider(fetchedProvider);

        const bookingsRes = await axios.get(`${API_BASE_URL}/api/booking/provider-bookings`, { headers });
        setBookings(bookingsRes.data);

        const userId = fetchedProvider._id;
        socket.emit('register-provider', { userId });
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const handleToggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    try { localStorage.setItem('darkMode', JSON.stringify(newMode)); } catch {}
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  return (
    // Use min-h-screen and full width so the layout always fills the viewport
    <div className="flex min-h-screen w-full bg-gray-50 dark:bg-gray-900">
      {/* NOTE: Sidebar should use h-full so it inherits parent's height (avoid h-screen here) */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        className="hidden md:flex"
        onLogout={() => {
          localStorage.removeItem('token');
          navigate('/login');
        }}
      />

      {/* Main area: make this fill remaining space and also min-h-screen */}
<main className="flex-1 overflow-y-auto pb-28 md:pb-0 bg-transparent">
          {/* Mobile top bar — hamburger to open drawer */}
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

  {/* ✅ NEW PAGES START */}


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

  {/* ✅ NEW PAGES END */}
  {/* Walk-in Booking List */}
{currentPage === 'walkin-booking' && (
  <div className="p-6 max-w-7xl mx-auto">
    <WalkInBooking onSelectSpace={(id: string) => setCurrentPage(`walkin-slot-${id}`)} />
  </div>
)}

{/* Walk-in Slot Booking (NO SIDEBAR ENTRY) */}
{currentPage.startsWith('walkin-slot-') && (
  <div className="p-6 max-w-7xl mx-auto">
    <WalkInSlotBooking id={currentPage.split('-')[2]} />
  </div>
)}

  {currentPage === 'ProviderDash' && <ProviderDashboard />}
  {currentPage === 'BookedSlots' && <BookedSlots bookings={bookings} />}
  {currentPage === 'Profile' && <Profile />}

</main>

        {/* BottomNav usually only for mobile; it can overlap on top of main content.
            The outer container has no white background so overlapping won't show white gaps. */}
        <BottomNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          onOpenDrawer={() => setDrawerOpen(true)}
        />

        <MobileDrawer
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          darkMode={darkMode}
          onToggleDarkMode={handleToggleDarkMode}
        />
      </div>

  );
}

export default Dash;
