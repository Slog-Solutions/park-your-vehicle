// frontend/src/pages/Requests.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  Clock3,
  CalendarDays,
  Key,
  Search,
  Filter,
  Tag,
  CreditCard,
  User,
  MapPin,
  MessageSquareText
} from 'lucide-react';
import { motion } from 'framer-motion';
import LoadingScreen from './LoadingScreen';
import { useAuth } from '../context/AuthContext';
import BookingChatModal from '../bookingchat/components/BookingChatModal';
import { fetchBookingChatUnreadSummary } from '../bookingchat/services/api';
import { getBookingChatSocket, onBookingChatUnread } from '../bookingchat/services/socket';

// ⭐ rating service + star icon
import { sellerToBuyerRating } from '../services/sellerToBuyerRating.service';
import { FaComments, FaStar } from 'react-icons/fa';

type StatusT =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'confirmed'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'overdue';

interface ParkingSpaceRef {
  _id?: string;
  title?: string;
  name?: string;
  address?: any;
}

interface Booking {
  _id?: string;
  id?: string;

  user?: { _id?: string; name?: string };
  customerName?: string;

  startTime?: string;
  endTime?: string;
  totalPrice?: number;
  paymentStatus?: 'paid' | 'pending' | string;

  status?: StatusT;
  otpVerified?: boolean;
  providerId?: string | null;
  sessionEndAt?: string | null;
  startedAt?: string | null;

  parkingSpace?: ParkingSpaceRef;

  parkingSpaceTitle?: string;
  parkingSpaceAddress?: string;

  serviceName?: string;
  space?: ParkingSpaceRef;
  parking?: ParkingSpaceRef;

  sellerRatedBuyer?: boolean;
  userParkingInsights?: {
    totalBookingsForThisParking?: number;
    lastBookingTime?: string;
    averageRating?: number;
    text?: string;
  };
}

type BuyerRatingSummary = Record<string, { average: number; count: number }>;

type ParkingComment = {
  _id?: string;
  comment?: string;
  score?: number;
  rating?: number;
  createdAt?: string;
  fromUser?: { name?: string; _id?: string };
};

const ProviderBookings = () => {
  const { user } = useAuth();
  const authUserId = user?.id || user?._id || '';
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const [buyerRatings, setBuyerRatings] = useState<BuyerRatingSummary>({});

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'accepted' | 'rejected' | 'confirmed' | 'active' | 'completed' | 'cancelled'
  >('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'specific'>('all');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [parkingSelection, setParkingSelection] = useState<string>('');

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { all: bookings.length };
    bookings.forEach((b) => {
      const st = b.status || 'pending';
      map[st] = (map[st] || 0) + 1;
    });
    return map;
  }, [bookings]);

  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [selectedBooking, setSelectedBooking] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [verifyingOtp, setVerifyingOtp] = useState<string | null>(null);
  const [secondOtpInput, setSecondOtpInput] = useState('');
  const [verifyingSecondOtp, setVerifyingSecondOtp] = useState<string | null>(null);

  // Manual cancel reason modal state
  const [cancelReasonModalOpen, setCancelReasonModalOpen] = useState(false);
  const [cancelReasonBookingId, setCancelReasonBookingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // ⭐ rating modal state
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  // ⭐ parking comments modal state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [comments, setComments] = useState<ParkingComment[]>([]);
  const [commentsForTitle, setCommentsForTitle] = useState<string>('');
  const [chatModalBooking, setChatModalBooking] = useState<Booking | null>(null);
  const [chatUnreadByBooking, setChatUnreadByBooking] = useState<Record<string, number>>({});

  // Helpers
  const getParkingTitle = (b: Booking): string => {
    return (
      b.parkingSpaceTitle ||
      b.parkingSpace?.title ||
      b.parkingSpace?.name ||
      b.space?.title ||
      b.space?.name ||
      b.parking?.title ||
      b.parking?.name ||
      b.serviceName ||
      'Parking Space'
    );
  };

  const getParkingId = (b: Booking): string | undefined =>
    b.parkingSpace?._id || b.space?._id || b.parking?._id;

  //for pagination
const [currentPage, setCurrentPage] = useState(1);

const [pagination, setPagination] = useState({
  currentPage: 1,
  totalPages: 1,
  totalBookings: 0,
  limit: 15,
  hasNextPage: false,
  hasPrevPage: false,
});

  useEffect(() => {
    const fetchBookings = async (page = 1) => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(
          `${import.meta.env.VITE_BASE_URL}/api/booking/provider-bookings?page=${page}&bookingType=buyer`,
          { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
        );

        if (!response.ok) throw new Error('Failed to fetch bookings');

        const data = await response.json();
        const list: Booking[] = (data.bookings || data) as Booking[];

        const sorted = [...list].sort((a, b) => {
          const timeA = a.startTime ? new Date(a.startTime).getTime() : 0;
          const timeB = b.startTime ? new Date(b.startTime).getTime() : 0;
          return timeB - timeA;
        });

        setBookings(sorted);
        if (data.pagination) {
  setPagination(data.pagination);
}

        try {
          const uniqueBuyerIds = Array.from(
            new Set(sorted.map(b => b.user?._id).filter((x): x is string => Boolean(x)))
          );

          const canFetch = sellerToBuyerRating && typeof (sellerToBuyerRating as any).getBuyerRating === 'function';

          if (canFetch && uniqueBuyerIds.length) {
            const results = await Promise.allSettled(
              uniqueBuyerIds.map(async (buyerId) => {
                const summary = await (sellerToBuyerRating as any).getBuyerRating(buyerId);
                return { buyerId, summary };
              })
            );

            setBuyerRatings(prev => {
              const next = { ...prev };
              for (const r of results) {
                if (r.status === 'fulfilled') {
                  const { buyerId, summary } = r.value as any;
                  if (summary && typeof summary.average === 'number') {
                    next[buyerId] = { average: summary.average, count: summary.count ?? 0 };
                  }
                }
              }
              return next;
            });
          }
        } catch {
          // ignore rating hydration errors
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    fetchBookings(currentPage);
  }, [currentPage]);

  useEffect(() => {
    if (!authUserId) return;

    getBookingChatSocket({
      id: authUserId,
      name: user?.name,
      role: 'seller',
      token: localStorage.getItem('token'),
    });

    const cleanupUnread = onBookingChatUnread(({ bookingId, unreadCount, role }) => {
      if (role !== 'seller') return;
      setChatUnreadByBooking((prev) => ({ ...prev, [bookingId]: unreadCount }));
    });

    return () => {
      cleanupUnread?.();
    };
  }, [authUserId, user?.name]);

  useEffect(() => {
    if (!authUserId) return;

    const paidBookingIds = bookings
      .filter((booking) => booking.paymentStatus === 'paid')
      .map((booking) => String(booking._id ?? booking.id ?? ''))
      .filter(Boolean);

    if (!paidBookingIds.length) {
      setChatUnreadByBooking({});
      return;
    }

    fetchBookingChatUnreadSummary(paidBookingIds)
      .then((summary) => setChatUnreadByBooking(summary))
      .catch((err) => console.warn('requests booking chat unread summary error', err));
  }, [bookings, authUserId]);

  useEffect(() => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
}, [currentPage]);

  const parkingOptions = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => set.add(getParkingTitle(b)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bookings]);

  const canRejectBooking = (booking: Booking) => {
    if (!booking.startTime) return true;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return true;
    return Date.now() < startTs - 60 * 60 * 1000;
  };

  const canEnterOtp = (booking: Booking) => {
    if (!booking.startTime) return false;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return false;
    return Date.now() >= startTs - 15 * 60 * 1000;
  };

  const canCancelBooking = (booking: Booking) => {
    if (!booking.startTime) return false;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return false;
    return Date.now() < startTs - 24 * 60 * 60 * 1000;
  };

  const timeUntilStartText = (booking: Booking) => {
    if (!booking.startTime) return 'Start time not specified';
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return 'Start time invalid';
    const diff = startTs - Date.now();
    if (diff <= 0) return 'Starting now';
    const mins = Math.ceil(diff / (60 * 1000));
    if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} to start`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs} hr${hrs > 1 ? 's' : ''}${remMins ? ` ${remMins} min` : ''} to start`;
  };

  const handleStatusChange = async (bookingId: any, newStatus: any) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/booking/${bookingId}/status`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        alert(`Error: ${error.message}`);
        return;
      }

      const data = await response.json();
      const updatedBooking = (data as any).booking || null;

      setBookings((prev) =>
        prev.map((b) =>
          (b._id || b.id) === bookingId
            ? { ...b, status: newStatus, providerId: updatedBooking?.providerId || b.providerId }
            : b
        )
      );

      alert(`Booking status updated to ${newStatus}.`);
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Failed to update status.');
    }
  };

  const handleCancelBooking = (bookingId: string) => {
    const booking = bookings.find((b) => (b._id || b.id) === bookingId);
    if (!booking) return alert('Booking not found');
    if (!canCancelBooking(booking)) {
      return alert('Cannot cancel this booking online. Please contact customer care.');
    }
    handleStatusChange(bookingId, 'cancelled');
  };

  const handleManualCancelOverdue = (bookingId: string) => {
    const booking = bookings.find((b) => (b._id || b.id) === bookingId);
    if (!booking) return alert('Booking not found');

    const sessionEndTs = booking.sessionEndAt ? new Date(booking.sessionEndAt).getTime() : null;
    if (!sessionEndTs || sessionEndTs > Date.now()) {
      return alert('Session has not ended yet.');
    }

    // Open modal for reason
    setCancelReasonBookingId(bookingId);
    setCancelReason('');
    setCancelReasonModalOpen(true);
  };

  const submitCancelWithReason = async () => {
    if (!cancelReasonBookingId) return;

    const booking = bookings.find((b) => (b._id || b.id) === cancelReasonBookingId);
    if (!booking) return alert('Booking not found');

    const reason = (cancelReason || '').trim();
    if (!reason) return alert('Please enter a reason for cancellation.');

    setSubmittingCancel(true);
    try {
      const token = localStorage.getItem('token');
      const notifyMessage = 'Your booking has been cancelled by the parking owner. You can now remove your vehicle.';
      const res = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/booking/${cancelReasonBookingId}/status`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status: 'cancelled', notifyMessage, cancelReason: reason }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        console.error('manual cancel failed', data);
        return alert(data.message || 'Failed to cancel booking');
      }

      const updated = (data as any).booking || data;
      setBookings((prev) => prev.map((b) => ((b._id || b.id) === cancelReasonBookingId ? { ...b, status: 'cancelled', ...updated } : b)));
      setCancelReasonModalOpen(false);
      setCancelReasonBookingId(null);
      setCancelReason('');
      alert('Booking cancelled and customer notified.');
    } catch (err) {
      console.error('Manual cancel error', err);
      alert('Failed to cancel booking.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const onRejectBooking = async (bookingId: string, reason: string) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/booking/${bookingId}/status`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status: 'rejected', reason }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        return alert(`Error: ${error.message}`);
      }

      setBookings((prev) =>
        prev.map((b) => ((b._id || b.id) === bookingId ? { ...b, status: 'rejected' } : b))
      );
    } catch (error) {
      console.error('Failed to reject booking', error);
      alert('Failed to reject booking.');
    }
  };

  const verifyOtpForBooking = async (bookingId: string) => {
    if (!otpInput.trim()) return alert('Please enter OTP');
    setVerifyingOtp(bookingId);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/booking/${bookingId}/verify-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ otp: otpInput }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        alert(data.message || 'OTP verification failed');
        setVerifyingOtp(null);
        return;
      }

      const returned = (data as any).booking || (data as any);
      setBookings((prev) =>
        prev.map((b) =>
          (b._id || b.id) === bookingId
            ? {
                ...b,
                status: 'confirmed',
                otpVerified: true,
                startedAt: returned?.startedAt || new Date().toISOString(),
                sessionEndAt: returned?.sessionEndAt || null,
              }
            : b
        )
      );
      setOtpInput('');
      setVerifyingOtp(null);
      alert('OTP verified — booking confirmed!');
    } catch (err) {
      console.error('verify OTP error', err);
      alert('Error verifying OTP');
      setVerifyingOtp(null);
    }
  };

  const verifySecondOtpForBooking = async (bookingId: string) => {
    if (!secondOtpInput.trim() || secondOtpInput.length !== 6) {
      return alert('Please enter a valid 6-digit second OTP');
    }
    setVerifyingSecondOtp(bookingId);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/booking/${bookingId}/verify-second-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ otp: secondOtpInput }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        alert(`Error: ${data.message || 'Failed to verify second OTP'}`);
        setVerifyingSecondOtp(null);
        return;
      }

      const returned = (data as any).booking || (data as any);
      setBookings((prev) =>
        prev.map((b) => ((b._id || b.id) === bookingId ? { ...b, ...(returned || {}), status: 'completed' } : b))
      );
      setSecondOtpInput('');
      setVerifyingSecondOtp(null);
      alert('Parking session completed!');
    } catch (err) {
      console.error('verifySecondOtpForBooking error:', err);
      setVerifyingSecondOtp(null);
    }
  };

  const handleReject = (bookingId: string) => {
    const booking = bookings.find((b) => (b._id || b.id) === bookingId);
    if (!booking) return alert('Booking not found.');
    if (!canRejectBooking(booking)) {
      return alert('You can only reject a booking earlier than 1 hour before the start time.');
    }
    setSelectedBooking(bookingId);
    setRejectReasons((prev) => ({ ...prev, [bookingId]: '' }));
  };

  const confirmReject = () => {
    if (!selectedBooking) return;
    const reason = (rejectReasons[selectedBooking] || '').trim();
    if (!reason) return alert('Please provide a reason before rejecting.');
    onRejectBooking(selectedBooking, reason);
    setSelectedBooking(null);
    setRejectReasons((prev) => {
      const next = { ...prev };
      delete next[selectedBooking!];
      return next;
    });
  };

  const formatCompactDate = (dateString: string) => {
    const date = new Date(dateString);
    return {
      dateString: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'accepted': return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'rejected': return <XCircle className="h-4 w-4 text-red-600" />;
      case 'confirmed': return <Key className="h-4 w-4 text-blue-600" />;
      case 'active': return <Clock className="h-4 w-4 text-emerald-600" />;
      case 'completed': return <Tag className="h-4 w-4 text-gray-600" />;
      case 'cancelled': return <XCircle className="h-4 w-4 text-orange-600" />;
      default: return <Clock3 className="h-4 w-4 text-amber-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'accepted': return 'text-green-700 bg-green-100 border-green-300 dark:bg-green-900/50 dark:text-green-300 dark:border-green-700';
      case 'rejected': return 'text-red-700 bg-red-100 border-red-300 dark:bg-red-900/50 dark:text-red-300 dark:border-red-700';
      case 'confirmed': return 'text-blue-700 bg-blue-100 border-blue-300 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-700';
      case 'completed': return 'text-gray-700 bg-gray-100 border-gray-300 dark:bg-gray-900/50 dark:text-gray-300 dark:border-gray-700';
      case 'active': return 'text-emerald-700 bg-emerald-100 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700';
      case 'cancelled': return 'text-orange-700 bg-orange-100 border-orange-300 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-700';
      default: return 'text-amber-700 bg-amber-100 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700';
    }
  };

  const getPaymentColor = (paymentStatus: string) =>
    paymentStatus === 'paid'
      ? 'text-green-700 bg-green-100 border-green-300 dark:bg-green-900/50 dark:text-green-300 dark:border-green-700'
      : 'text-amber-700 bg-amber-100 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700';

  const filterBookings = () => {
    return bookings.filter((b) => {
      const buyerName = (b.user?.name || b.customerName || '').toLowerCase();
      const service = (b.serviceName || '').toLowerCase();
      const parkingTitle = getParkingTitle(b);
      const parkingLower = parkingTitle.toLowerCase();

      const q = searchTerm.toLowerCase();
      const matchesSearch = !q || buyerName.includes(q) || service.includes(q) || parkingLower.includes(q);

      const matchesParkingDropdown = !parkingSelection || parkingTitle === parkingSelection;
      const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
      const matchesPayment = paymentFilter === 'all' || b.paymentStatus === paymentFilter;

      let matchesDate = true;
      const bookingDate = b.startTime ? new Date(b.startTime) : null;
      const today = new Date();

      if (bookingDate) {
        if (dateFilter === 'today') {
          matchesDate = bookingDate.toDateString() === today.toDateString();
        } else if (dateFilter === 'week') {
          const weekAgo = new Date();
          weekAgo.setDate(today.getDate() - 7);
          matchesDate = bookingDate >= weekAgo;
        } else if (dateFilter === 'month') {
          const monthAgo = new Date();
          monthAgo.setMonth(today.getMonth() - 1);
          matchesDate = bookingDate >= monthAgo;
        } else if (dateFilter === 'specific' && specificDate) {
          matchesDate = bookingDate.toISOString().split('T')[0] === specificDate;
        }
      }

      return matchesSearch && matchesParkingDropdown && matchesStatus && matchesDate && matchesPayment;
    });
  };

  const filteredBookings = filterBookings();

  const fetchBuyerComments = async (buyerId: string) => {
    setCommentsLoading(true);
    setCommentsError(null);
    setComments([]);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(
        `${import.meta.env.VITE_BASE_URL}/api/seller-rating/buyer-comments/${buyerId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const data = await res.json();
      setComments(data || []);
    } catch (err) {
      setCommentsError('Failed to load comments.');
    } finally {
      setCommentsLoading(false);
    }
  };

  const openBookingChat = (booking: Booking) => {
    // Requests is the seller-facing bookings screen in this dashboard, so the
    // booking chat entry lives here as well.
    setChatModalBooking(booking);
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen space-y-6 pb-12">
      <div className="max-w-7xl mx-auto space-y-6">

<<<<<<< HEAD
        {/* ── Header ── */}
        <div className="text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center justify-center p-6 glass-panel rounded-3xl shadow-xl border border-white/60 dark:border-white/10"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 flex items-center justify-center text-white mr-4 shadow-lg shadow-rose-500/25">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div className="text-left">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Parking Requests & Sessions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Real-time management for reservations, OTP check-ins, and active parking sessions
=======
        {/* ── Header Banner & Real-time Stats ── */}
        <div className="mb-8 bg-gradient-to-r from-teal-700 via-emerald-800 to-teal-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none">
            <CalendarDays className="h-64 w-64" />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-3.5 py-1 rounded-full text-xs font-bold text-teal-200 mb-3 border border-white/10">
                <CalendarDays className="h-3.5 w-3.5" /> Customer Requests Management
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white">
                Parking Requests
              </h1>
              <p className="text-sm text-teal-100/80 mt-1 max-w-xl font-medium">
                Review, accept, and manage incoming customer parking reservations and active sessions in real-time.
>>>>>>> origin/devops
              </p>
            </div>

            {/* Quick Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3 text-center min-w-[90px]">
                <p className="text-[10px] text-teal-200 font-extrabold uppercase tracking-wider">Total</p>
                <p className="text-2xl font-black text-white mt-0.5">{bookings.length}</p>
              </div>
              <div className="bg-amber-500/20 backdrop-blur-md border border-amber-400/20 rounded-2xl p-3 text-center min-w-[90px]">
                <p className="text-[10px] text-amber-200 font-extrabold uppercase tracking-wider">Pending</p>
                <p className="text-2xl font-black text-amber-300 mt-0.5">{statusCounts['pending'] || 0}</p>
              </div>
              <div className="bg-emerald-500/20 backdrop-blur-md border border-emerald-400/20 rounded-2xl p-3 text-center min-w-[90px]">
                <p className="text-[10px] text-emerald-200 font-extrabold uppercase tracking-wider">Active</p>
                <p className="text-2xl font-black text-emerald-300 mt-0.5">{statusCounts['active'] || 0}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3 text-center min-w-[90px]">
                <p className="text-[10px] text-teal-200 font-extrabold uppercase tracking-wider">Done</p>
                <p className="text-2xl font-black text-white mt-0.5">{statusCounts['completed'] || 0}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Status Tab Navigation Bar ── */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
          {[
            { id: 'all', label: 'All Requests' },
            { id: 'pending', label: 'Pending' },
            { id: 'accepted', label: 'Accepted' },
            { id: 'active', label: 'In Session' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' },
            { id: 'rejected', label: 'Rejected' },
          ].map((tab) => {
            const count = statusCounts[tab.id] || 0;
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all duration-200 border ${
                  isActive
                    ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/20'
                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── Filters Card ── */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
<<<<<<< HEAD
          className="glass-panel rounded-3xl p-6 shadow-xl border border-white/60 dark:border-white/10 space-y-4"
        >
          <div className="flex items-center justify-between border-b pb-3 border-slate-200/60 dark:border-slate-800/80">
            <div className="flex items-center">
              <Filter className="h-5 w-5 text-rose-500 mr-2" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Quick Filters</h3>
            </div>
            <div className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">
              {filteredBookings.length} booking{filteredBookings.length !== 1 ? 's' : ''} shown
=======
          className="mb-8 bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm border border-gray-200 dark:border-gray-700"
        >
          <div className="flex items-center justify-between mb-4 border-b pb-3 border-gray-100 dark:border-gray-700">
            <div className="flex items-center">
              <Filter className="h-4 w-4 text-teal-600 dark:text-teal-400 mr-2" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">Refine Search & Criteria</h3>
            </div>
            <div className="text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-3 py-1 rounded-full border border-teal-200 dark:border-teal-800">
              {filteredBookings.length} request{filteredBookings.length !== 1 ? 's' : ''} found
>>>>>>> origin/devops
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search customer, service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all outline-none"
              />
            </div>

            {/* Parking Space dropdown */}
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
              <select
                value={parkingSelection}
                onChange={(e) => setParkingSelection(e.target.value)}
                className="w-full appearance-none pl-9 pr-8 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all outline-none"
              >
                <option value="">All Parking Spaces</option>
                {parkingOptions.map((title) => (
                  <option key={title} value={title}>{title}</option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">▾</span>
            </div>

            {/* Date */}
            <div className="flex gap-2">
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value as any);
                  if (e.target.value !== 'specific') setSpecificDate('');
                }}
                className={`py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all outline-none ${dateFilter === 'specific' ? 'w-1/2 px-2' : 'w-full px-3'}`}
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
                <option value="specific">Specific Date</option>
              </select>
              {dateFilter === 'specific' && (
                <input
                  type="date"
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="w-1/2 px-2 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all outline-none"
                />
              )}
            </div>

            {/* Payment */}
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as any)}
              className="px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all outline-none"
            >
              <option value="all">All Payments</option>
              <option value="paid">Pre-Paid Only</option>
              <option value="pending">Pending Payment</option>
            </select>
          </div>

          {/* Active filter chips */}
          {(searchTerm || parkingSelection || statusFilter !== 'all' || dateFilter !== 'all' || paymentFilter !== 'all') && (
            <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mr-1">Active:</span>
              {searchTerm && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  Search: <b className="ml-1">{searchTerm}</b>
                  <button onClick={() => setSearchTerm('')} className="ml-1.5 font-bold hover:text-teal-600">×</button>
                </span>
              )}
              {parkingSelection && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Space: <b className="ml-1">{parkingSelection}</b>
                  <button onClick={() => setParkingSelection('')} className="ml-1.5 font-bold hover:text-emerald-700">×</button>
                </span>
              )}
              {statusFilter !== 'all' && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Status: <b className="ml-1">{statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}</b>
                  <button onClick={() => setStatusFilter('all')} className="ml-1.5 font-bold hover:text-blue-600">×</button>
                </span>
              )}
              {dateFilter !== 'all' && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Date: <b className="ml-1">{dateFilter === 'specific' ? specificDate : dateFilter.charAt(0).toUpperCase() + dateFilter.slice(1)}</b>
                  <button onClick={() => { setDateFilter('all'); setSpecificDate(''); }} className="ml-1.5 font-bold hover:text-indigo-600">×</button>
                </span>
              )}
              {paymentFilter !== 'all' && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  Payment: <b className="ml-1">{paymentFilter.charAt(0).toUpperCase() + paymentFilter.slice(1)}</b>
                  <button onClick={() => setPaymentFilter('all')} className="ml-1.5 font-bold hover:text-purple-600">×</button>
                </span>
              )}
              <button
                onClick={() => { setSearchTerm(''); setParkingSelection(''); setStatusFilter('all'); setDateFilter('all'); setSpecificDate(''); setPaymentFilter('all'); }}
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Clear All
              </button>
            </div>
          )}
        </motion.div>

        {/* ── Booking Grid ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
          {filteredBookings.map((booking) => {
            const stableId = booking._id || booking.id!;
            const startDate = booking.startTime ? formatCompactDate(booking.startTime) : null;
            const endDate = booking.endTime ? formatCompactDate(booking.endTime) : null;
            const parkingTitle = getParkingTitle(booking);
            const parkingId = getParkingId(booking);

            return (
              <motion.div
                key={stableId}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="bg-white dark:bg-gray-800 rounded-xl shadow-lg hover:shadow-2xl border border-gray-100 dark:border-gray-700 transition-all duration-300 overflow-hidden flex flex-col"
              >

                {/* ── Card Header: status badge IN-FLOW (not absolute) ── */}
                <div className="p-5 border-b border-gray-100 dark:border-gray-700">

                  {/* Status badge — full-width row at top so nothing overlaps */}
                  <div className="flex items-center justify-between mb-4">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase border shadow-sm ${getStatusColor(booking.status || 'pending')}`}>
                      {getStatusIcon(booking.status || 'pending')}
                      {(booking.status || 'pending').charAt(0).toUpperCase() + (booking.status || 'pending').slice(1)}
                    </span>

                    {/* Payment badge aligned right */}
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border shadow-sm ${getPaymentColor(booking.paymentStatus || 'pending')}`}>
                      <CreditCard className="h-3 w-3" />
                      {booking.paymentStatus === 'paid' ? 'Pre-Paid' : 'Due'}
                    </span>
                  </div>

                  {/* Buyer info row */}
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-primary-100 dark:bg-primary-900/50 rounded-full shrink-0">
                      <User className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {/* Name */}
                      <h3 className="text-base font-extrabold text-gray-900 dark:text-white truncate leading-tight">
                        {booking.user?.name || booking.customerName || 'Unknown Customer'}
                      </h3>

                      {/* Buyer star rating */}
                      {booking.user?._id && buyerRatings[booking.user._id] && (
                        <div className="flex items-center gap-0.5 mt-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <FaStar
                              key={n}
                              size={12}
                              className={n <= Math.round(buyerRatings[booking.user!._id!].average) ? 'text-yellow-500' : 'text-gray-300 dark:text-gray-600'}
                            />
                          ))}
                          <span className="text-xs text-gray-500 ml-1">
                            {buyerRatings[booking.user._id].average} ({buyerRatings[booking.user._id].count})
                          </span>
                        </div>
                      )}

                      {/* Parking title — full row, no competing button */}
                      <div className="flex items-center gap-1 mt-1.5">
                        <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 truncate">
                          {parkingTitle}
                        </p>
                      </div>

                      {/* Address */}
                      {booking.parkingSpaceAddress && (
                        <p className="text-xs text-gray-400 dark:text-gray-500 truncate mt-0.5 ml-4">
                          {booking.parkingSpaceAddress}
                        </p>
                      )}

                      {booking.userParkingInsights && (
                        <div className="mt-3 rounded-2xl border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900 p-3 text-sm text-gray-700 dark:text-gray-300">
                          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">
                            User parking insights
                          </div>
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <span className="font-semibold text-gray-900 dark:text-white">Total bookings:</span>
                              <span>{booking.userParkingInsights.totalBookingsForThisParking ?? 'N/A'}</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span className="font-semibold text-gray-900 dark:text-white">Last booked:</span>
                              <span>
                                {booking.userParkingInsights.lastBookingTime
                                  ? formatCompactDate(booking.userParkingInsights.lastBookingTime).dateString + ' ' + formatCompactDate(booking.userParkingInsights.lastBookingTime).time
                                  : 'N/A'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span className="font-semibold text-gray-900 dark:text-white">Avg rating:</span>
                              <span>
                                {typeof booking.userParkingInsights.averageRating === 'number' && booking.userParkingInsights.averageRating > 0
                                  ? booking.userParkingInsights.averageRating.toFixed(1)
                                  : 'Not rated yet'}
                              </span>
                            </div>
                          </div>
                          {booking.userParkingInsights.text && (
                            <p className="mt-3 text-xs leading-5 text-gray-500 dark:text-gray-400">
                              {booking.userParkingInsights.text}
                            </p>
                          )}
                        </div>
                      )}

                      {/* View Buyer Comments — own row so it never fights the title */}
                      {booking.user?._id && (
                        <button
                          onClick={async () => {
                            setCommentsForTitle(booking.user?.name || 'Buyer');
                            setCommentsOpen(true);
                            await fetchBuyerComments(booking.user!._id!);
                          }}
                          className="mt-2 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-indigo-300 text-indigo-700 dark:text-indigo-300 dark:border-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          View Buyer Comments
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Check-in / Check-out times ── */}
                <div className="p-5 border-b border-gray-100 dark:border-gray-700">
                  <div className="grid grid-cols-2 gap-3">
                    {/* Check-in */}
                    <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                      <div className="flex items-center gap-1.5 text-primary-600 dark:text-primary-400 mb-2">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-semibold uppercase text-[10px] tracking-wider">Check-in</span>
                      </div>
                      {startDate ? (
                        <>
                          <p className="font-bold text-sm text-gray-900 dark:text-white leading-tight">{startDate.time}</p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-tight">{startDate.dateString}</p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-400 font-medium">N/A</p>
                      )}
                    </div>

                    {/* Check-out */}
                    <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                      <div className="flex items-center gap-1.5 text-red-500 dark:text-red-400 mb-2">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-semibold uppercase text-[10px] tracking-wider">Check-out</span>
                      </div>
                      {endDate ? (
                        <>
                          <p className="font-bold text-sm text-gray-900 dark:text-white leading-tight">{endDate.time}</p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-tight">{endDate.dateString}</p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-400 font-medium">N/A</p>
                      )}
                    </div>
                  </div>

                  {/* Price row — moved here, below times */}
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                        ₹{booking.totalPrice ? Math.ceil(booking.totalPrice) : 'N/A'}
                      </span>
                      <span className="text-xs text-gray-400 font-medium">total</span>
                    </div>
                    <span className="text-xs text-gray-400 font-medium">
                      Session ID: <span className="font-mono font-semibold">{String(stableId).slice(-6)}</span>
                    </span>
                  </div>
                </div>

                {/* ── Actions ── */}
                <div className="p-5 flex flex-col gap-3 flex-grow">

                  {booking.paymentStatus === 'paid' && !['completed', 'cancelled'].includes(String(booking.status || '')) && (
                    <button
                      type="button"
                      onClick={() => openBookingChat(booking)}
                      className="relative w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-700 shadow-sm transition hover:bg-emerald-100 flex items-center justify-center gap-2"
                    >
                      <FaComments className="text-sm" />
                      Chat With Buyer
                      {Number(chatUnreadByBooking[stableId] || 0) > 0 && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-black text-white">
                          {chatUnreadByBooking[stableId]}
                        </span>
                      )}
                    </button>
                  )}

                  {/* Rate Buyer */}
                  {booking.status === 'completed' && !booking.sellerRatedBuyer && (
                    <button
                      onClick={() => { setRatingBooking(booking); setRatingValue(5); setRatingComment(''); setRatingModalOpen(true); }}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2.5 rounded-lg text-sm font-bold shadow-md shadow-indigo-500/30 flex items-center justify-center gap-2 transition-colors"
                    >
                      <FaStar /> Rate Buyer
                    </button>
                  )}

                  {/* Pending actions */}
                  {booking.status === 'pending' && (
                    <div>
                      {selectedBooking === stableId ? (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800 space-y-2">
                          <textarea
                            value={rejectReasons[stableId] || ''}
                            onChange={(e) => setRejectReasons((prev) => ({ ...prev, [stableId]: e.target.value }))}
                            placeholder="Reason for rejection..."
                            className="w-full px-3 py-2 border border-red-300 dark:border-red-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 resize-none placeholder-red-400"
                            rows={2}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button onClick={confirmReject} className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg text-sm font-bold shadow-md transition-colors">
                              Confirm Reject
                            </button>
                            <button onClick={() => setSelectedBooking(null)} className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-3 py-2 rounded-lg text-sm font-medium transition-colors">
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => handleStatusChange(booking._id, 'accepted')}
                            className="bg-primary-600 hover:bg-primary-700 text-white px-3 py-2.5 rounded-lg text-sm font-bold shadow-md shadow-primary-500/30 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <CheckCircle className="h-4 w-4" /> Accept
                          </button>
                          <button
                            onClick={() => setSelectedBooking(stableId)}
                            disabled={!canRejectBooking(booking)}
                            className={`px-3 py-2.5 rounded-lg text-sm font-medium shadow-md flex items-center justify-center gap-1.5 transition-colors ${
                              canRejectBooking(booking)
                                ? 'bg-red-600 text-white hover:bg-red-700 shadow-red-500/30'
                                : 'bg-gray-200 text-gray-500 cursor-not-allowed dark:bg-gray-700 dark:text-gray-400'
                            }`}
                            title={!canRejectBooking(booking) ? 'Cannot reject within 1 hour of start time' : 'Reject booking'}
                          >
                            <XCircle className="h-4 w-4" />
                            {canRejectBooking(booking) ? 'Reject' : 'Locked'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Check-IN OTP */}
                  {booking.paymentStatus === 'paid' && booking.status === 'accepted' && (
                    <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-300 dark:border-blue-800 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Key className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="text-sm font-bold text-blue-800 dark:text-blue-300">Verify Check-In OTP</span>
                      </div>

                      {canEnterOtp(booking) ? (
                        /* Stack input + button vertically so button text never clips */
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="Enter 6-digit OTP"
                            value={verifyingOtp === stableId ? otpInput : ''}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 6);
                              setVerifyingOtp(stableId);
                              setOtpInput(cleaned);
                            }}
                            className="w-full px-4 py-2.5 border border-blue-300 dark:border-blue-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center tracking-widest font-mono"
                            maxLength={6}
                          />
                          <button
                            onClick={() => verifyOtpForBooking(stableId)}
                            disabled={verifyingOtp === stableId && otpInput.length !== 6}
                            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md shadow-blue-500/30 transition-colors"
                          >
                            {verifyingOtp === stableId && otpInput.length === 6 ? 'Verifying...' : 'Confirm Check-In'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 p-2.5 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                          <Clock3 className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                            {timeUntilStartText(booking)}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Check-OUT OTP */}
                  {(booking.status === 'confirmed' || booking.status === 'active' || booking.status === 'overdue') && (
                    <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-300 dark:border-emerald-800 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Verify Check-Out OTP</span>
                        </div>
                        <span className="text-xs text-gray-400 font-medium">
                          {booking.startedAt ? 'In progress' : 'Awaiting start'}
                        </span>
                      </div>

                      {/* Stack vertically — same fix as check-in */}
                      <div className="flex flex-col gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Enter 6-digit OTP"
                          value={verifyingSecondOtp === stableId ? secondOtpInput : ''}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setVerifyingSecondOtp(stableId);
                            setSecondOtpInput(cleaned);
                          }}
                          className="w-full px-4 py-2.5 border border-emerald-300 dark:border-emerald-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-center tracking-widest font-mono"
                          maxLength={6}
                        />
                        <button
                          onClick={() => verifySecondOtpForBooking(stableId)}
                          disabled={verifyingSecondOtp === stableId && secondOtpInput.length !== 6}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md shadow-emerald-500/30 transition-colors"
                        >
                          {verifyingSecondOtp === stableId && secondOtpInput.length === 6 ? 'Ending...' : 'Confirm Check-Out'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Manual cancel when session end crossed and user didn't check out */}
                  {(() => {
                    const sessionEndTs = booking.sessionEndAt ? new Date(booking.sessionEndAt).getTime() : null;
                    const isSessionOver = !!sessionEndTs && sessionEndTs < Date.now();
                    const checkNotDone = booking.status !== 'completed' && booking.status !== 'cancelled';
                    if (isSessionOver && checkNotDone) {
                      return (
                        <button
                          onClick={() => handleManualCancelOverdue(stableId)}
                          className="w-full bg-red-700 hover:bg-red-800 text-white px-3 py-2.5 rounded-lg text-sm font-bold shadow-md transition-colors"
                        >
                          Cancel — Session Ended (Manual)
                        </button>
                      );
                    }

                    return (
                      // Cancel booking (normal cancellation window)
                      booking.status !== 'completed' && booking.status !== 'cancelled' && booking.status !== 'pending' ? (
                        <button
                          onClick={() => handleCancelBooking(stableId)}
                          disabled={!canCancelBooking(booking)}
                          className={`w-full text-sm px-3 py-2.5 rounded-lg font-medium shadow-md transition-colors ${
                            canCancelBooking(booking)
                              ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-orange-500/30'
                              : 'bg-gray-200 text-gray-500 cursor-not-allowed dark:bg-gray-700 dark:text-gray-400'
                          }`}
                          title={canCancelBooking(booking) ? 'Cancel booking (Refund Policy Applies)' : 'Cancellation window closed (within 24 hours of start)'}
                        >
                          {canCancelBooking(booking) ? 'Cancel Booking' : 'Cancellation Window Closed'}
                        </button>
                      ) : null
                    );
                  })()}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* ── Pagination ── */}
        {/* ── Pagination ── */}
        {filteredBookings.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl px-6 py-4 shadow-sm"
          >
            {/* Left info */}
            <div className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              Showing page <span className="font-bold text-teal-600 dark:text-teal-400">{pagination.currentPage}</span> of{' '}
              <span className="font-bold text-gray-900 dark:text-white">{pagination.totalPages || 1}</span>{' '}
              <span className="text-gray-400 dark:text-gray-500 font-normal ml-1">
                ({pagination.totalBookings || filteredBookings.length} total bookings)
              </span>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={!pagination.hasPrevPage && pagination.currentPage === 1}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 border ${
                  pagination.hasPrevPage || pagination.currentPage > 1
                    ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-white border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 shadow-sm cursor-pointer'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed'
                }`}
              >
                ← Previous
              </button>

              {/* Numbered Page Pills */}
              {Array.from({ length: pagination.totalPages || 1 }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-xl text-xs font-extrabold flex items-center justify-center transition-all duration-150 border ${
                    pageNum === pagination.currentPage
                      ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/20'
                      : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600'
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                onClick={() => setCurrentPage((prev) => prev + 1)}
                disabled={!pagination.hasNextPage && pagination.currentPage >= (pagination.totalPages || 1)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 border ${
                  pagination.hasNextPage || pagination.currentPage < (pagination.totalPages || 1)
                    ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700 shadow-sm shadow-teal-600/20 cursor-pointer'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed'
                }`}
              >
                Next →
              </button>
            </div>
          </motion.div>
        )}

        {/* Empty state */}
        {filteredBookings.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 mt-6 shadow-sm p-8"
          >
            <div className="w-16 h-16 bg-teal-50 dark:bg-teal-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-teal-100 dark:border-teal-800">
              <CalendarDays className="h-8 w-8 text-teal-600 dark:text-teal-400" />
            </div>
            <h3 className="text-xl font-black text-gray-900 dark:text-white mb-2">No Requests Found</h3>
            <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto text-xs font-medium leading-relaxed mb-6">
              {searchTerm || parkingSelection || statusFilter !== 'all' || dateFilter !== 'all' || paymentFilter !== 'all'
                ? 'Your current filters returned no matching results. Try clearing your filters or selecting a different status tab.'
                : "You don't have any customer booking requests at the moment. New requests will appear here instantly."}
            </p>
            {(searchTerm || parkingSelection || statusFilter !== 'all' || dateFilter !== 'all' || paymentFilter !== 'all') && (
              <button
                onClick={() => { setSearchTerm(''); setParkingSelection(''); setStatusFilter('all'); setDateFilter('all'); setSpecificDate(''); setPaymentFilter('all'); }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-600/20 transition-all"
              >
                Reset All Filters
              </button>
            )}
          </motion.div>
        )}
      </div>

      {/* ── Rating Modal (unchanged logic) ── */}
      <BookingChatModal
        isOpen={!!chatModalBooking}
        bookingId={String(chatModalBooking?._id ?? chatModalBooking?.id ?? '') || null}
        bookingTitle={getParkingTitle(chatModalBooking || {})}
        currentUser={
          authUserId
            ? {
                id: authUserId,
                name: user?.name,
                role: 'seller',
                token: localStorage.getItem('token'),
              }
            : null
        }
        onClose={() => setChatModalBooking(null)}
        onUnreadCountChange={(bookingId, unreadCount) =>
          setChatUnreadByBooking((prev) => ({ ...prev, [bookingId]: unreadCount }))
        }
      />

      {ratingModalOpen && ratingBooking && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl w-full max-w-md border border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Rate Buyer</h3>
            <div className="flex gap-1 mb-4 justify-center">
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} onClick={() => setRatingValue(n)} className={n <= ratingValue ? 'text-yellow-500' : 'text-gray-400'} aria-label={`Rate ${n}`}>
                  <FaStar size={28} />
                </button>
              ))}
            </div>
            <textarea
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Write feedback (optional)"
              className="w-full border dark:border-gray-600 rounded-lg p-2 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white"
              rows={3}
            />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setRatingModalOpen(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
              <button
                onClick={async () => {
                  if (!ratingBooking) return;
                  setSubmittingRating(true);
                  try {
                    await sellerToBuyerRating.rateBuyer({
                      bookingId: ratingBooking._id || ratingBooking.id!,
                      rating: ratingValue,
                      comment: ratingComment
                    });
                    setBookings(prev => prev.map(b =>
                      (b._id || b.id) === (ratingBooking._id || ratingBooking.id)
                        ? { ...b, sellerRatedBuyer: true }
                        : b
                    ));
                    setRatingModalOpen(false);
                    setRatingBooking(null);
                    setRatingComment('');
                    setRatingValue(5);
                    alert('Rating submitted ✅');
                  } catch (err: any) {
                    alert(err?.response?.data?.message || 'Failed to submit rating');
                  } finally {
                    setSubmittingRating(false);
                  }
                }}
                disabled={submittingRating}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-colors"
              >
                {submittingRating ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Buyer Comments Modal (unchanged logic) ── */}
      {commentsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[10000]">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl w-full max-w-lg border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Feedback — <span className="text-indigo-600 dark:text-indigo-400">{commentsForTitle}</span>
              </h3>
              <button onClick={() => setCommentsOpen(false)} className="px-3 py-1 rounded-md border text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                Close
              </button>
            </div>

            {commentsLoading && <div className="text-center py-8 text-gray-600 dark:text-gray-300">Loading comments…</div>}
            {!commentsLoading && commentsError && <div className="text-center py-8 text-red-600 dark:text-red-400">{commentsError}</div>}
            {!commentsLoading && !commentsError && comments.length === 0 && <div className="text-center py-8 text-gray-500 dark:text-gray-400">No comments yet.</div>}

            {!commentsLoading && !commentsError && comments.length > 0 && (
              <div className="space-y-3 max-h-80 overflow-auto pr-1">
                {comments.map((c) => {
                  const stars = typeof c.score === 'number' ? c.score : (typeof c.rating === 'number' ? c.rating : 0);
                  return (
                    <div key={c._id || Math.random().toString(36)} className="p-3 border rounded-lg border-gray-200 dark:border-gray-700">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map(n => (
                            <FaStar key={n} size={13} className={n <= Math.round(stars) ? 'text-yellow-500' : 'text-gray-300 dark:text-gray-600'} />
                          ))}
                        </div>
                        <span className="text-xs text-gray-500">{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ''}</span>
                      </div>
                      {c.comment && <p className="text-sm text-gray-800 dark:text-gray-200">{c.comment}</p>}
                      {c.fromUser?.name && <p className="text-xs mt-1 text-gray-500">by {c.fromUser.name}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Cancel Reason Modal ── */}
      {cancelReasonModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl w-full max-w-md border border-gray-200 dark:border-gray-700 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Cancel Booking</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Please enter the reason for cancellation. The customer will be notified immediately.</p>
            
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Customer did not check out on time, vehicle blocking, etc."
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none"
              rows={4}
            />
            
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setCancelReasonModalOpen(false);
                  setCancelReasonBookingId(null);
                  setCancelReason('');
                }}
                disabled={submittingCancel}
                className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={submitCancelWithReason}
                disabled={submittingCancel || !cancelReason.trim()}
                className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-bold transition-colors disabled:cursor-not-allowed"
              >
                {submittingCancel ? 'Cancelling...' : 'Confirm Cancel & Notify'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProviderBookings;
