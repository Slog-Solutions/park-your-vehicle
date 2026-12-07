// frontend/src/components/parking/MyBookings.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import io from "socket.io-client";
import {
  FaMapMarkerAlt,
  FaArrowLeft,
  FaCheckCircle,
  FaComments,
  FaMoneyBillWave,
  FaTimesCircle,
  FaClipboard,
  FaClock,
  FaCar,
  FaParking,
  FaHistory,
  FaExclamationTriangle,
  FaStar,
  FaFileInvoice,
  FaQrcode,
  FaCreditCard,
  FaShareAlt,
} from "react-icons/fa";
import { MdTimer, MdPayment, MdDirectionsCar } from "react-icons/md";
import LoadingScreen from "../../pages/LoadingScreen";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import BookingChatModal from "../../bookingchat/components/BookingChatModal";
import { fetchBookingChatUnreadSummary } from "../../bookingchat/services/api";
import { getBookingChatSocket, onBookingChatUnread } from "../../bookingchat/services/socket";
import { useTranslation } from "react-i18next";
import { classifyCashfreeCheckoutResult, openCashfreeCheckout } from "../../utils/cashfree";

type Refund = {
  percent?: number;
  amount?: number;
  processedAt?: string | null;
  status?: 'pending' | 'processed' | 'failed' | 'not_applicable' | null;
  razorpayRefundId?: string | null;
  reason?: string | null;
  message?: string | null;
};

type Booking = {
  _id: string;
  createdAt?: string;
  parkingSpace: any | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string;
  paymentStatus?: string;

  totalPrice?: number;

  // ✅ ADD THESE
  baseAmount?: number;
  gstAmount?: number;
  convenienceFee?: number;
  handlingFee?: number;
  lateFee?: number;
  chargesApplied?: boolean;

  priceParking?: number;
  pricePerHour?: number;

  secondOtp?: string | null;
  secondOtpExpires?: string | null;
  otp?: string | null;
  otpExpires?: string | null;

  refund?: Refund | null;

  buyerRatedSeller?: boolean;
  sellerRatedBuyer?: boolean;
  finePaid?: boolean;

  customerName?: string;
  contactNumber?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  vehicleModel?: string;
  chassisNumber?: string;
  bookingType?: string;
  paymentMethod?: string;
  invoiceNumber?: string;
  invoiceUrl?: string;
};

// ── NEW: QR payment data shape ──
type QrData = {
  qrId: string;
  qrImage: string;
  amount: number;
  expiresAt: number; // unix timestamp (seconds)
};

// `||` not `??` — VITE_SOCKET_URL is baked in as an empty string (not undefined)
// when unset, and `??` only falls through on null/undefined, not "".
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const API_BASE = (import.meta.env.VITE_BASE_URL ?? "").replace(/\/+$/, "");
const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY;

const PaymentPendingTimer: React.FC<{ booking: Booking; onExpire: () => void }> = ({ booking, onExpire }) => {
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState(() => {
    const expiresAt = new Date(booking.createdAt || Date.now()).getTime() + 180 * 1000; // 3 min payment window (backend PAYMENT_WINDOW_MS)
    return Math.max(0, expiresAt - Date.now());
  });

  useEffect(() => {
    if (timeLeft <= 0) {
      onExpire();
      return;
    }
    const timer = setInterval(() => {
      const expiresAt = new Date(booking.createdAt || Date.now()).getTime() + 180 * 1000; // 3 min payment window (backend PAYMENT_WINDOW_MS)
      const ms = Math.max(0, expiresAt - Date.now());
      setTimeLeft(ms);
      if (ms <= 0) {
        clearInterval(timer);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [booking.createdAt, timeLeft, onExpire]);

  if (timeLeft <= 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 mt-2">
        <FaTimesCircle className="text-red-500 shrink-0 text-xs" />
        <span className="text-[12px] font-bold text-red-700">{t('bookings.transactionExpired', 'Transaction failed — reservation expired')}</span>
      </div>
    );
  }

  const s = Math.floor(timeLeft / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 mt-2">
      <MdTimer className="text-amber-500 shrink-0 text-xs" />
      <span className="text-[12px] font-bold text-amber-700">
        {t('bookings.paymentPendingTimer', 'Payment pending — expires in {{time}}', { time: `${m}:${sec.toString().padStart(2, '0')}` })}
      </span>
    </div>
  );
};

// QR expiry countdown timer — synced with the real slot-hold deadline
const QrExpiryTimer: React.FC<{ expiresAt: number; onExpire: () => void }> = ({ expiresAt, onExpire }) => {
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState(() => {
    return Math.max(0, expiresAt * 1000 - Date.now()); // expiresAt is in unix seconds, convert to ms
  });

  useEffect(() => {
    if (timeLeft <= 0) {
      onExpire();
      return;
    }
    const timer = setInterval(() => {
      const ms = Math.max(0, expiresAt * 1000 - Date.now());
      setTimeLeft(ms);
      if (ms <= 0) {
        clearInterval(timer);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, timeLeft, onExpire]);

  const s = Math.floor(timeLeft / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;

  if (timeLeft <= 0) {
    return (
      <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-red-50 border border-red-100 px-3 py-2">
        <FaTimesCircle className="text-red-500 text-sm shrink-0" />
        <span className="text-[11px] font-semibold text-red-700">{t('bookings.qrCodeExpired', 'QR code expired')}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
      <MdTimer className="text-amber-500 text-sm shrink-0" />
      <span className="text-[11px] font-semibold text-amber-700">
        {t('bookings.qrExpiresIn', 'QR expires in {{time}}', { time: `${m}:${sec.toString().padStart(2, '0')}` })}
      </span>
    </div>
  );
};

const MyBookings: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const authUserId = user?.id || user?._id || "";
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const socketRef = useRef<any>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null); // booking id being cancelled (disables its button)
  const cancellingRef = useRef<string | null>(null); // synchronous double-submit guard
  const verifiedCashfreeOrderRef = useRef<string | null>(null);
  const fetchInFlightRef = useRef<Promise<void> | null>(null);
  const failedChargeSpacesRef = useRef<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState("all");
  const [expiredBookings, setExpiredBookings] = useState<Record<string, boolean>>({});

  // store OTPs generated/returned by server keyed by bookingId
  const [generatedOtps, setGeneratedOtps] = useState<Record<string, { otp: string; expiresAt?: string }>>({});

  // ---------- Rating UI state (buyer rating seller) ----------
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  const [showPriceBreakdown, setShowPriceBreakdown] = useState<Record<string, boolean>>({});
  const [showFineBreakdown, setShowFineBreakdown] = useState<Record<string, boolean>>({});
  const [showBookingDetails, setShowBookingDetails] = useState<Record<string, boolean>>({});

  // ── NEW: Payment method modal state ──
  const [payMethodModal, setPayMethodModal] = useState<{ open: boolean; booking: Booking | null }>({
    open: false,
    booking: null,
  });

  // ── NEW: QR modal state (keyed by bookingId → QrData) ──
  const [qrModalData, setQrModalData] = useState<{ open: boolean; bookingId: string; data: QrData | null }>({
    open: false,
    bookingId: "",
    data: null,
  });

  // ── NEW: QR paid status keyed by bookingId ──
  const [qrPaidStatus, setQrPaidStatus] = useState<Record<string, boolean>>({});

  // ── NEW: QR loading state ──
  const [qrLoading, setQrLoading] = useState(false);
  const [chatModalBooking, setChatModalBooking] = useState<Booking | null>(null);
  const [chatUnreadByBooking, setChatUnreadByBooking] = useState<Record<string, number>>({});

  const applyChargesToBooking = async (booking: Booking) => {
    const spaceId = booking.parkingSpace?._id ? String(booking.parkingSpace._id) : "";
    try {
      const needsActiveChargeCalc =
        !booking.chargesApplied &&
        booking.paymentStatus === "pending" &&
        ["pending", "accepted", "confirmed", "active", "overdue"].includes(booking.status || "");

      if (!needsActiveChargeCalc || !spaceId || failedChargeSpacesRef.current.has(spaceId)) {
        return booking;
      }

      const res = await api.post<any>('/payment/charge-fee', {
        bookingId: booking._id,
        parkingSpaceId: spaceId,
      });

      const data = res.data?.data;
      if (!data?.summary || !data?.fees) return booking;

      return {
        ...booking,
        totalPrice: data.summary.finalAmount,
        convenienceFee: data.fees.convenienceFee.finalAmount,
        handlingFee: data.fees.handlingFee.finalAmount,
        lateFee: data.fees.lateFee.finalAmount,
        gstAmount: data.summary.gstAmount,
        baseAmount: data.baseAmount,
        chargesApplied: true,
      };
    } catch (err: any) {
      if (err?.response?.status === 404 && spaceId) {
        failedChargeSpacesRef.current.add(spaceId);
      }
      console.error("Charge fee error:", err);
      return booking;
    }
  };

  const mapInBatches = async <T, R>(items: T[], batchSize: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
    const results: R[] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      const slice = items.slice(i, i + batchSize);
      const batchOut = await Promise.all(slice.map(fn));
      results.push(...batchOut);
    }
    return results;
  };

  const fetchBookings = useCallback(async () => {
    if (fetchInFlightRef.current) {
      return fetchInFlightRef.current;
    }

    const run = (async () => {
      try {
        setError("");
        const token = localStorage.getItem("token");
        const headers: Record<string, string> = {};
        if (token && token !== "null" && token !== "undefined") {
          headers.Authorization = `Bearer ${token}`;
        }

        const response = await axios.get<any>(`${API_BASE}/api/booking/my-bookings`, {
          headers,
          params: { page: 1, limit: 50 },
          withCredentials: true,
        });

        // Handle both old array format and new pagination format
        const rawBookings: Booking[] = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.data?.bookings)
            ? response.data.bookings
            : [];

        const updatedBookings = await mapInBatches(rawBookings, 4, (b: Booking) => applyChargesToBooking(b));

        setBookings(updatedBookings);
        setError("");
      } catch (err: any) {
        console.error("fetchBookings error:", err);
        const serverMsg = err?.response?.data?.message || err?.response?.data?.error;
        setError(serverMsg ? `Failed to fetch bookings: ${serverMsg}` : "Failed to fetch bookings");
      } finally {
        setLoading(false);
        fetchInFlightRef.current = null;
      }
    })();

    fetchInFlightRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    fetchBookings();

    // init socket.io and handlers
    try {
      socketRef.current = io(SOCKET_URL, {
        autoConnect: true,
        auth: (cb) => cb({ token: localStorage.getItem('token') || '' }),
        withCredentials: true,
        transports: ['websocket', 'polling']
      });

      socketRef.current.on("connect", () => {
        console.log("socket connected", socketRef.current.id);
      });

      // booking-updated: payload { booking }
      socketRef.current.on("booking-updated", (payload: any) => {
        const updated = payload?.booking ?? payload;

        if (!updated?._id) return;

        console.log("🔥 UPDATED STATUS:", updated.status);

        let existingBooking: Booking | undefined;
        setBookings((prev) => {
          existingBooking = prev.find((b) => b._id === updated._id);
          return prev.map((b) =>
            b._id === updated._id
              ? {
                ...b,
                ...updated,
                parkingSpace:
                  typeof updated.parkingSpace === "object" && updated.parkingSpace
                    ? updated.parkingSpace
                    : b.parkingSpace,
                user:
                  typeof updated.user === "object" && updated.user
                    ? updated.user
                    : b.user,
                baseAmount: updated.baseAmount ?? b.baseAmount,
                gstAmount: updated.gstAmount ?? b.gstAmount,
                convenienceFee: updated.convenienceFee ?? b.convenienceFee,
                handlingFee: updated.handlingFee ?? b.handlingFee,
                lateFee: updated.lateFee ?? b.lateFee,
              }
              : b
          );
        });
        fetchBookings();

        // Auto-open rating popup when booking transitions to completed
        if (updated.status === "completed") {
          setTimeout(() => {
            setBookings((prev) => {
              const booking = prev.find((b) => b._id === updated._id);
              if (booking && !booking.buyerRatedSeller) {
                setRatingBooking(booking);
                setRatingValue(5);
                setRatingComment("");
                setRatingModalOpen(true);
              }
              return prev;
            });
          }, 700);
        }

        // ── NEW: If this booking had a QR open and payment is now paid, mark as paid ──
        if (updated.paymentStatus === "paid") {
          setQrPaidStatus((prev) => {
            if (prev[updated._id]) return prev; // already marked
            // only mark if we have QR data for this booking
            return { ...prev, [updated._id]: true };
          });
        }
      });

      // booking-overdue: payload { bookingId }
      socketRef.current.on("booking-overdue", (payload: any) => {
        if (!payload) return;
        const id = payload.bookingId ?? payload._id;
        if (!id) return;
        setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "overdue" } : b)));
      });

      socketRef.current.on("booking-completed", (payload: any) => {
        const id = payload?.bookingId;

        if (!id) return;

        setBookings((prev) => {
          const completedBooking = prev.find((b) => b._id === id);

          // AUTO OPEN RATING POPUP
          if (
            completedBooking &&
            !completedBooking.buyerRatedSeller
          ) {
            setTimeout(() => {
              setRatingBooking({
                ...completedBooking,
                status: "completed",
              });

              setRatingValue(5);
              setRatingComment("");
              setRatingModalOpen(true);
            }, 700);
          }

          return prev.map((b) =>
            b._id === id
              ? {
                ...b,
                status: "completed",
                secondOtp: null,
                secondOtpExpires: null,
              }
              : b
          );
        });
      });
    } catch (e) {
      console.warn("socket init failed", e);
    }

    return () => {
      try {
        if (socketRef.current) socketRef.current.disconnect();
      } catch (e) { }
    };
  }, []);

  useEffect(() => {
    if (!authUserId) return;

    getBookingChatSocket({
      id: authUserId,
      name: user?.name || "",
      role: "buyer",
      token: localStorage.getItem("token"),
    });

    const cleanupUnread = onBookingChatUnread(({ bookingId, unreadCount, role }) => {
      if (role !== "buyer") return;
      setChatUnreadByBooking((prev) => ({ ...prev, [bookingId]: unreadCount }));
    });

    return () => {
      cleanupUnread?.();
    };
  }, [authUserId, user?.name]);

  useEffect(() => {
    if (!authUserId) return;

    const paidBookingIds = bookings
      .filter((booking) => booking.paymentStatus === "paid")
      .map((booking) => booking._id);

    if (!paidBookingIds.length) {
      setChatUnreadByBooking({});
      return;
    }

    fetchBookingChatUnreadSummary(paidBookingIds)
      .then((summary) => setChatUnreadByBooking(summary))
      .catch((err) => console.warn("booking chat unread summary error", err));
  }, [bookings, authUserId]);

  // ---------------- helpers ----------------
  const loadRazorpayScript = async () =>
    new Promise((resolve, reject) => {
      if ((window as any).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => reject(new Error("Failed to load Razorpay script"));
      document.body.appendChild(script);
    });

  const requestOTPFromServer = async (bookingId: string) => {
    const token = localStorage.getItem("token");
    const response = await axios.post(
      `${API_BASE}/api/booking/${bookingId}/generate-otp`,
      {},
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
    );
    return response.data;
  };

  const computePriceMeta = (space: any) => {
    const baseRaw = space?.priceParking ?? space?.price ?? space?.pricePerHour ?? 0;
    const base = Number(baseRaw) || 0;
    let rawDiscount = space?.discount ?? space?.discountPercent ?? space?.discount_percentage ?? 0;
    if (typeof rawDiscount === "string") rawDiscount = rawDiscount.replace?.("%", "") ?? rawDiscount;
    if (typeof rawDiscount === "object" && rawDiscount !== null) {
      rawDiscount = rawDiscount.percent ?? rawDiscount.value ?? rawDiscount.amount ?? 0;
    }
    const discountNum = Number(rawDiscount);
    const discountPercent = Number.isFinite(discountNum) ? Math.max(0, Math.min(100, discountNum)) : 0;
    return { basePrice: +base.toFixed(2), discountPercent, hasDiscount: discountPercent > 0 };
  };

  const getHoursDuration = (startISO?: string | null, endISO?: string | null) => {
    try {
      if (!startISO || !endISO) return 0;
      const start = new Date(startISO).getTime();
      const end = new Date(endISO).getTime();
      if (isNaN(start) || isNaN(end) || end <= start) return 0;
      const ms = end - start;
      return ms / (1000 * 60 * 60);
    } catch {
      return 0;
    }
  };

  const computeTotalsForBooking = (booking: Booking) => {
    const space = booking.parkingSpace ?? {};
    const meta = computePriceMeta(space);
    const perHour = Number(booking.priceParking ?? booking.pricePerHour ?? meta.basePrice ?? 0) || 0;
    const hours = getHoursDuration(booking.startTime, booking.endTime) || 0;
    const effectiveHours = hours > 0 ? hours : 1;
    const originalTotal = +(perHour * effectiveHours);
    const discountedTotal = +(originalTotal * (1 - (meta.discountPercent / 100)));
    return {
      perHour,
      hours: effectiveHours,
      originalTotal: +originalTotal.toFixed(2),
      discountedTotal: +discountedTotal.toFixed(2),
      discountPercent: meta.discountPercent,
      hasDiscount: meta.hasDiscount,
    };
  };

  const getHoursUntilStart = (booking: Booking) => {
    if (!booking.startTime) return -Infinity;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return -Infinity;
    return (startTs - Date.now()) / (1000 * 60 * 60);
  };

  // Flat processing fee the backend deducts from every cancellation refund.
  const REFUND_FEE = 10;

  // Mirrors the backend cancellation policy EXACTLY (controllers/booking.js
  // deleteById) so the amount shown on the button/dialog always equals the
  // amount actually refunded. Tiers by hours-until-start: <=24h 40%, <=72h 60%,
  // else 85%; minus a flat Rs.10 fee; blocked within 1h of start or when the
  // paid amount is <= Rs.30.
  const getRefundQuote = (booking: Booking) => {
    const hrs = getHoursUntilStart(booking);
    const paid = Number(booking.totalPrice || 0);
    const eligible = hrs > 1 && paid > 30;
    let percent = 85;
    if (hrs <= 24) percent = 40;
    else if (hrs <= 72) percent = 60;
    const refundAmount = eligible ? Math.max(0, (paid * percent) / 100 - REFUND_FEE) : 0;
    return { eligible, percent, paid, fee: REFUND_FEE, refundAmount };
  };

  const getCancelRefundPercent = (booking: Booking) => getRefundQuote(booking).percent;

  const formatAddress = (address: any): string => {
    if (!address) return "Location not specified";
    if (typeof address === "string") return address;
    if (typeof address === "object") {
      const parts = [
        address.street,
        address.city,
        address.state,
        address.zipCode,
        address.country
      ].filter(Boolean);
      return parts.join(", ") || "Location not specified";
    }
    return "Location not specified";
  };

  const canEnterOtp = (booking: Booking) => {
    if (!booking.startTime) return false;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return false;
    return Date.now() >= startTs - 15 * 60 * 1000;
  };

  const canCancel = (booking: Booking) => {
    // Matches the backend guards: > 1h before start AND paid amount > Rs.30.
    return getRefundQuote(booking).eligible;
  };

  // ---------------- actions ----------------

  // ── NEW: Open payment method chooser modal ──
  const openPayMethodModal = (booking: Booking) => {
    setPayMethodModal({ open: true, booking });
  };

  const closePayMethodModal = () => {
    setPayMethodModal({ open: false, booking: null });
  };

  // ── NEW: Generate QR and open QR modal ──
  const handlePayViaQr = async (booking: Booking) => {
    closePayMethodModal();
    setQrLoading(true);

    // Open the QR modal immediately in loading state
    setQrModalData({ open: true, bookingId: booking._id, data: null });

    try {
      const token = localStorage.getItem("token");
      // Backend expects: bookingId → /api/payment/create-qr (type: "normal")
      const { data } = await api.post(
        '/payment/create-qr',
        { bookingId: booking._id },

      );

      if (!data.success) throw new Error(data.message || "QR creation failed");

      setQrModalData({
        open: true,
        bookingId: booking._id,
        data: {
          qrId: data.qrId,
          qrImage: data.qrImage,
          amount: data.amount,
          expiresAt: data.expiresAt,
        },
      });
    } catch (err: any) {
      console.error("QR generation error:", err);
      setQrModalData({ open: false, bookingId: "", data: null });
      alert(err?.response?.data?.message || "Failed to generate QR. Try again.");
    } finally {
      setQrLoading(false);
    }
  };

  // ── NEW: Close QR modal ──
  const closeQrModal = () => {
    setQrModalData({ open: false, bookingId: "", data: null });
  };

  const applyPaidBookingUpdate = useCallback((bookingId: string, payload: any) => {
    const updatedBooking = payload?.booking;
    setBookings((prev) =>
      prev.map((b) =>
        b._id === bookingId
          ? updatedBooking
            ? {
                ...b,
                ...updatedBooking,
                parkingSpace:
                  typeof updatedBooking.parkingSpace === "object" && updatedBooking.parkingSpace
                    ? updatedBooking.parkingSpace
                    : b.parkingSpace,
                user:
                  typeof updatedBooking.user === "object" && updatedBooking.user
                    ? updatedBooking.user
                    : b.user,
                paymentStatus: "paid",
                status: updatedBooking.status || "accepted",
              }
            : { ...b, paymentStatus: "paid", status: "accepted" }
          : b
      )
    );
    fetchBookings();

    const otpObj = payload?.otp;
    if (otpObj?.otp) {
      setGeneratedOtps((prev) => ({
        ...prev,
        [bookingId]: { otp: otpObj.otp, expiresAt: otpObj.expiresAt },
      }));
    }
  }, [fetchBookings]);

  const verifyAndFinalizeCashfreePayment = useCallback(async (bookingId: string, orderId: string) => {
    const token = localStorage.getItem("token");
    try {
      const { data: verifyResp } = await axios.post<any>(
        `${API_BASE}/api/payment/cashfree-verify`,
        {
          bookingId,
          orderId,
          extend: false,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      try { sessionStorage.removeItem("pending_cf_payment"); } catch { /* ignore storage errors */ }

      if (verifyResp?.success) {
        alert("Payment successful via Cashfree!");
        closePayMethodModal();
        applyPaidBookingUpdate(bookingId, verifyResp);
      } else {
        alert(verifyResp?.message || "Payment is still being confirmed. Please check back in a moment.");
        fetchBookings();
      }
    } catch (verifyErr: any) {
      try { sessionStorage.removeItem("pending_cf_payment"); } catch { /* ignore storage errors */ }
      if (verifyErr?.response?.status === 400) {
        alert(verifyErr?.response?.data?.message || "Cashfree payment was not completed. Please try again.");
      } else {
        console.warn("Cashfree verification sync error (webhook will confirm):", verifyErr);
        alert("Payment submitted! Confirming your booking with Cashfree — it will update shortly.");
      }
      fetchBookings();
    }
  }, [applyPaidBookingUpdate, fetchBookings]);

  // ── Existing Razorpay UPI/Card flow (unchanged) ──
  const handlePayViaRazorpay = async (
    bookingId: string,
    amountInRupees: number,
    opts?: { isFailover?: boolean }
  ): Promise<void> => {
    closePayMethodModal();
    try {
      const amountInPaise = Math.round(Number(amountInRupees) * 100);

      const { data: paymentData } = await axios.post<any>(
        `${API_BASE}/api/payment/initiate-payment`,
        { bookingId, amount: amountInPaise, isPaise: true, isFailover: Boolean(opts?.isFailover) },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );

      if (paymentData?.gatewayRedirect === "cashfree") {
        if (!opts?.isFailover) {
          if (paymentData?.message) alert(paymentData.message);
          return handlePayViaCashfree(bookingId, amountInRupees, { isFailover: true });
        }
        throw new Error(paymentData?.message || "Payment gateways are temporarily unavailable");
      }

      await loadRazorpayScript();

      const options = {
        key: RZP_KEY,
        amount: paymentData.amount,
        currency: "INR",
        order_id: paymentData.orderId,
        handler: async (response: any) => {
          try {
            const verifyResp = await axios.post(
              `${API_BASE}/api/payment/verify-payment`,
              {
                bookingId,
                razorpay_order_id: paymentData.orderId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                extend: false,
                isPaise: true,
              },
              { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
            );

            alert("Payment successful!");
            closePayMethodModal();
            applyPaidBookingUpdate(bookingId, verifyResp?.data);
          } catch (e) {
            // The Razorpay handler only fires on a SUCCESSFUL payment, so the
            // money is already captured. A failure here is only the verify call
            // (network/server); the server webhook + reconciler will confirm the
            // booking and the socket 'booking-updated' event will sync the UI.
            console.error("verify-payment client sync failed (webhook will confirm):", e);
            alert("Payment received! We're confirming your booking — it will update automatically in a few moments.");
            setBookings((prev) =>
              prev.map((b) => (b._id === bookingId ? { ...b, paymentStatus: "paid", status: "accepted" } : b))
            );
            fetchBookings();
          }
        },
        prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
        theme: { color: "#FFC107" },
        modal: {
          ondismiss: () => {
            // User closed checkout without completing — booking stays pending, they can retry.
            console.log("Razorpay checkout dismissed");
          },
        },
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.on("payment.failed", (resp: any) => {
        console.error("Razorpay payment.failed:", resp?.error);
        alert(`Payment failed: ${resp?.error?.description || "please try again"}`);
      });
      razorpay.open();
    } catch (err) {
      console.error("handlePayViaRazorpay error:", err);
      alert("Failed to initiate payment");
    }
  };

  // ── Cashfree SDK flow ──
  const handlePayViaCashfree = async (
    bookingId: string,
    amountInRupees: number,
    opts?: { isFailover?: boolean }
  ): Promise<void> => {
    closePayMethodModal();
    try {
      const amountInPaise = Math.round(Number(amountInRupees) * 100);
      const token = localStorage.getItem("token");

      const { data: initData } = await axios.post<any>(
        `${API_BASE}/api/payment/cashfree-initiate`,
        { bookingId, amount: amountInPaise, isPaise: true, isFailover: Boolean(opts?.isFailover) },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (initData?.gatewayRedirect === "razorpay") {
        if (!opts?.isFailover) {
          if (initData?.message) alert(initData.message);
          return handlePayViaRazorpay(bookingId, amountInRupees, { isFailover: true });
        }
        throw new Error(initData?.message || "Payment gateways are temporarily unavailable");
      }

      if (!initData.success || !initData.paymentSessionId) {
        throw new Error(initData.message || "Failed to initiate Cashfree payment");
      }

      try {
        sessionStorage.setItem(
          "pending_cf_payment",
          JSON.stringify({ bookingId, orderId: initData.orderId })
        );
      } catch { /* ignore storage errors */ }

      const cfResult = await openCashfreeCheckout(initData.paymentSessionId, initData.cashfreeMode);
      const outcome = classifyCashfreeCheckoutResult(cfResult);

      if (outcome.status === "redirect") {
        return;
      }

      if (outcome.status === "cancelled") {
        try { sessionStorage.removeItem("pending_cf_payment"); } catch { /* ignore */ }
        return;
      }

      if (outcome.status === "error") {
        try { sessionStorage.removeItem("pending_cf_payment"); } catch { /* ignore */ }
        throw new Error(outcome.message);
      }

      // Verify payment with backend once modal finishes with paymentDetails
      await verifyAndFinalizeCashfreePayment(bookingId, initData.orderId);
    } catch (err: any) {
      console.error("handlePayViaCashfree error:", err);
      alert(err?.response?.data?.message || err.message || "Failed to start Cashfree payment");
    }
  };

  // Recover and verify if Cashfree redirected back to /bookings?cf_order_id=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cfOrderId = params.get("cf_order_id");
    if (!cfOrderId || verifiedCashfreeOrderRef.current === cfOrderId) return;

    let pendingBookingId: string | undefined;
    try {
      const rawPending = sessionStorage.getItem("pending_cf_payment");
      if (rawPending) {
        const parsed = JSON.parse(rawPending);
        if (parsed?.orderId === cfOrderId && parsed?.bookingId) {
          pendingBookingId = parsed.bookingId;
        }
      }
    } catch { /* ignore storage parse errors */ }

    const matchedBooking = bookings.find((b: any) => b?.cashfreeOrderId === cfOrderId);
    const resolvedBookingId = pendingBookingId || matchedBooking?._id;
    if (!resolvedBookingId) return;

    verifiedCashfreeOrderRef.current = cfOrderId;
    window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash || ""}`);
    verifyAndFinalizeCashfreePayment(resolvedBookingId, cfOrderId);
  }, [bookings, verifyAndFinalizeCashfreePayment]);

  // ── Original handlePayNow now just opens the method chooser ──
  const handlePayNow = (booking: Booking) => {
    openPayMethodModal(booking);
  };

  const handleCancelBooking = async (booking: Booking) => {
    // Synchronous double-submit guard: a slow Razorpay refund round-trip makes
    // users tap twice; without this, two concurrent DELETEs both attempt the
    // refund (2nd rejected) and surface a confusing error.
    if (cancellingRef.current) return;

    const isPaid = booking.paymentStatus === "paid";
    let confirmMsg: string;
    if (isPaid) {
      const q = getRefundQuote(booking);
      const hrs = getHoursUntilStart(booking);

      // Still block if cancellation is within 1 hour
      if (hrs <= 1) {
        alert(t('bookings.cancelNotAllowedWithin1h', "Cancellation isn't allowed within 1 hour of the start time."));
        return;
      }

      if (q.paid <= 30) {
        // Allow cancellation but notify about 0 refund
        confirmMsg =
          `Cancel booking?\n\n` +
          `Paid: ₹${q.paid.toFixed(2)}\n` +
          `Note: Refunds are not provided for amounts ₹30 or less.\n\n` +
          `Are you sure you want to proceed with cancellation?`;
      } else {
        const gross = +((q.paid * q.percent) / 100).toFixed(2);
        confirmMsg =
          `Cancel booking?\n\n` +
          `Paid: ₹${q.paid.toFixed(2)}\n` +
          `Refund (${q.percent}%): ₹${gross.toFixed(2)}\n` +
          `Processing fee: −₹${q.fee.toFixed(2)}\n` +
          `You will receive: ₹${q.refundAmount.toFixed(2)}\n\n` +
          `Refunds reflect within 2-3 working days. Proceed?`;
      }
    } else {
      confirmMsg = "Cancel this unpaid booking?";
    }
    if (!window.confirm(confirmMsg)) return;

    cancellingRef.current = booking._id;
    setCancellingId(booking._id);
    try {
      const response = await axios.delete(`${API_BASE}/api/booking/${booking._id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });

      if (response?.data?.booking) {
        const returned = response.data.booking;
        setBookings((prev) => prev.map((b) => (b._id === returned._id ? returned : b)));
      } else {
        setBookings((prev) => prev.filter((b) => b._id !== booking._id));
      }
      alert(response?.data?.message || "Booking cancelled.");
    } catch (err: any) {
      console.error("cancel booking error:", err);
      // Keep the card and re-enable the button so the user can retry. The card's
      // own socket 'booking-updated' listener keeps its state fresh.
      alert(err?.response?.data?.message ?? "Couldn't cancel right now. Please try again.");
    } finally {
      cancellingRef.current = null;
      setCancellingId(null);
    }
  };

  const handleExtendAndPay = async (booking: Booking) => {
    try {
      const totals = computeTotalsForBooking(booking);
      const amountRupees = Number(totals.perHour || 0);
      await loadRazorpayScript();
      const amountInPaise = Math.round(amountRupees * 100);

      const { data: paymentData } = await axios.post(
        `${API_BASE}/api/payment/initiate-payment`,
        { bookingId: booking._id, amount: amountInPaise, extend: true, isPaise: true },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );

      const options = {
        key: RZP_KEY,
        amount: paymentData.amount,
        currency: "INR",
        order_id: paymentData.orderId,
        handler: async (response: any) => {
          try {
            const verifyResp = await axios.post(
              `${API_BASE}/api/payment/verify-payment`,
              {
                bookingId: booking._id,
                razorpay_order_id: paymentData.orderId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                extend: true,
                isPaise: true,
              },
              { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
            );

            const originalEndTs = booking.endTime ? new Date(booking.endTime).getTime() : Date.now();
            const newEnd = new Date(originalEndTs + 60 * 60 * 1000);
            setBookings((prev) =>
              prev.map((b) =>
                b._id === booking._id ? { ...b, endTime: newEnd.toISOString(), paymentStatus: "paid", status: "active" } : b
              )
            );

            if (verifyResp?.data?.booking) {
              const returned = verifyResp.data.booking;
              setBookings((prev) => prev.map((b) => (b._id === returned._id ? returned : b)));
            }
            fetchBookings();

            alert("Extension payment successful — booking extended by 1 hour.");

            const maybeOtp = verifyResp?.data?.otp;
            if (maybeOtp?.otp) {
              setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: maybeOtp.otp, expiresAt: maybeOtp.expiresAt } }));
              navigate("/track", { state: { parkingSpace: booking.parkingSpace, otp: maybeOtp.otp, bookingId: booking._id, expiresAt: maybeOtp.expiresAt } });
              return;
            }
          } catch (e) {
            console.error("Extension payment verification failed", e);
            alert("Extension payment verification failed");
          }
        },
        prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
        theme: { color: "#FFC107" },
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.open();
    } catch (err) {
      console.error("handleExtendAndPay error:", err);
      alert("Failed to create extension payment. Please try again.");
    }
  };

  const handlePayFine = async (booking: Booking) => {
    try {
      const now = Date.now();
      const endTs = booking.endTime ? new Date(booking.endTime).getTime() : now;
      const totals = computeTotalsForBooking(booking);
      const fallbackPerHour = totals.perHour || 0;
      const bookingTotalPrice = Number(booking.priceParking ?? 0);
      const fineInPaise = Math.round((booking.totalPrice || 0) * 100);

      await loadRazorpayScript();

      const { data: paymentData } = await axios.post(
        `${API_BASE}/api/payment/initiate-payment`,
        { bookingId: booking._id, amount: fineInPaise, isPaise: true, fine: true },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );

      const options = {
        key: RZP_KEY,
        amount: paymentData.amount,
        currency: "INR",
        order_id: paymentData.orderId,
        handler: async (response: any) => {
          try {
            const verifyResp = await axios.post(
              `${API_BASE}/api/payment/verify-payment`,
              {
                bookingId: booking._id,
                razorpay_order_id: paymentData.orderId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                extend: false,
                isPaise: true,
                fine: true,
              },
              { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
            );

            const returnedBooking = verifyResp?.data?.booking;
            const returnedOtpObj = verifyResp?.data?.otp;

            if (returnedBooking) {
              setBookings((prev) =>
                prev.map((b) =>
                  b._id === returnedBooking._id ? { ...returnedBooking, finePaid: true } : b
                )
              );
            } else {
              setBookings((prev) =>
                prev.map((b) =>
                  b._id === booking._id ? { ...b, paymentStatus: "paid", finePaid: true } : b
                )
              );
            }
            fetchBookings();

            if (returnedOtpObj?.otp) {
              setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: returnedOtpObj.otp, expiresAt: returnedOtpObj.expiresAt } }));
              alert(`Fine paid. Checkout OTP generated: ${returnedOtpObj.otp}. Provide this to provider to checkout.`);
              return;
            }

            try {
              const otpRes = await requestOTPFromServer(booking._id);
              setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: otpRes.otp, expiresAt: otpRes.expiresAt } }));
              alert(`Fine paid. Checkout OTP generated: ${otpRes.otp}. Provide this to provider to checkout.`);
            } catch (otpErr) {
              console.error("Failed to generate OTP after fine payment", otpErr);
              alert("Fine paid but failed to generate checkout OTP. Contact provider/admin.");
            }
          } catch (e) {
            console.error("Fine payment verification failed", e);
            alert("Fine payment verification failed");
          }
        },
        prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
        theme: { color: "#FFC107" },
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.open();
    } catch (err) {
      console.error("handlePayFine error:", err);
      alert("Failed to initiate fine payment. Try again.");
    }
  };

  const handleGenerateOtpForCompletion = async (booking: Booking) => {
    try {
      const res = await requestOTPFromServer(booking._id);
      setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: res.otp, expiresAt: res.expiresAt } }));
    } catch (err) {
      console.error("Failed to generate OTP", err);
      alert("Failed to generate OTP. Try again.");
    }
  };

  const handleTrackNow = async (booking: Booking) => {
    try {
      const res = await requestOTPFromServer(booking._id);
      navigate("/track", {
        state: {
          parkingSpace: booking.parkingSpace,
          otp: res.otp,
          bookingId: booking._id,
          expiresAt: res.expiresAt,
        },
      });
    } catch (e) {
      console.error("handleTrackNow error:", e);
      alert("Failed to generate OTP. Try again.");
    }
  };

  // ---------------- Rating: buyer -> seller functions ----------------
  const openRatingFor = (booking: Booking) => {
    setRatingBooking(booking);
    setRatingValue(5);
    setRatingComment("");
    setRatingModalOpen(true);
  };

  const submitRating = async () => {
    if (!ratingBooking) return;
    try {
      setRatingSubmitting(true);
      const token = localStorage.getItem("token");
      if (!ratingValue || ratingValue < 1 || ratingValue > 5) {
        alert(t('bookings.ratingSelectValid', 'Please select a rating between 1 and 5.'));
        setRatingSubmitting(false);
        return;
      }

      const resp = await axios.post(
        `${API_BASE}/api/ratings`,
        {
          bookingId: ratingBooking._id,
          score: ratingValue,
          comment: ratingComment,
        },
        { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
      );

      setBookings((prev) => prev.map((b) => (b._id === ratingBooking._id ? { ...b, buyerRatedSeller: true } : b)));
      setRatingModalOpen(false);
      setRatingBooking(null);
      alert(t('bookings.ratingSubmitted', 'Thanks! Your rating was submitted.'));
    } catch (err: any) {
      console.error("rating error", err);
      const status = err?.response?.status;
      const data = err?.response?.data;
      const serverMsg = data?.message || data?.error || JSON.stringify(data || {});
      alert(`Failed to save rating${status ? ` (status ${status})` : ""}.\nServer: ${serverMsg}`);
      console.groupCollapsed("Rating error details");
      console.log("Error object:", err);
      if (err?.response) {
        console.log("Response headers:", err.response.headers);
        console.log("Response data:", err.response.data);
        console.log("Response status:", err.response.status);
      }
      console.groupEnd();
    } finally {
      setRatingSubmitting(false);
    }
  };

  const statusLabel = (s?: string) => {
    switch (s) {
      case "pending":
        return { label: "Pending", color: "text-yellow-600", bgColor: "bg-yellow-100", borderColor: "border-yellow-200", icon: FaClock };
      case "accepted":
        return { label: "Accepted", color: "text-blue-600", bgColor: "bg-blue-100", borderColor: "border-blue-200", icon: FaCheckCircle };
      case "confirmed":
        return { label: "Confirmed", color: "text-indigo-600", bgColor: "bg-indigo-100", borderColor: "border-indigo-200", icon: FaCheckCircle };
      case "active":
        return { label: "Active", color: "text-green-600", bgColor: "bg-green-100", borderColor: "border-green-200", icon: FaCar };
      case "overdue":
        return { label: "Overdue", color: "text-red-600", bgColor: "bg-red-100", borderColor: "border-red-200", icon: FaExclamationTriangle };
      case "rejected":
        return { label: "Rejected", color: "text-red-600", bgColor: "bg-red-100", borderColor: "border-red-200", icon: FaTimesCircle };
      case "completed":
        return { label: "Completed", color: "text-gray-600", bgColor: "bg-gray-100", borderColor: "border-gray-200", icon: FaHistory };
      case "cancelled":
        return { label: "Cancelled", color: "text-red-600", bgColor: "bg-red-50", borderColor: "border-red-200", icon: FaTimesCircle };
      default:
        return { label: s ?? "Unknown", color: "text-gray-600", bgColor: "bg-gray-100", borderColor: "border-gray-200", icon: FaClock };
    }
  };

  const getStatusAccent = (status?: string) => {
    switch (status) {
      case 'active': return '#10B981';
      case 'overdue': return '#EF4444';
      case 'accepted': return '#3B82F6';
      case 'confirmed': return '#6366F1';
      case 'pending': return '#F59E0B';
      case 'completed': return '#8B5CF6';
      case 'cancelled': return '#9CA3AF';
      default: return '#6366F1';
    }
  };

  const formatTime = (iso?: string | null) => {
    if (!iso) return 'N/A';
    const d = new Date(iso);
    return (
      d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) +
      '\n' +
      d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
    );
  };

  const formatDuration = (startISO?: string | null, endISO?: string | null) => {
    const h = getHoursDuration(startISO, endISO);
    if (h <= 0) return '--';
    const hrs = Math.floor(h);
    const mins = Math.round((h - hrs) * 60);
    if (hrs === 0) return `${mins}m`;
    if (mins === 0) return `${hrs}h`;
    return `${hrs}h ${mins}m`;
  };

  const formatVehicleType = (vt?: string) => {
    if (!vt) return '—';
    if (vt === 'twoWheeler') return t('vehicles.twoWheeler', 'Two Wheeler');
    if (vt === 'fourWheeler') return t('vehicles.fourWheeler', 'Four Wheeler');
    if (vt === 'heavyWheeler') return t('vehicles.heavyWheeler', 'Heavy Wheeler');
    return vt.charAt(0).toUpperCase() + vt.slice(1);
  };

  const FILTERS = [
    { id: 'all', label: t('common.all', 'All') },
    { id: 'upcoming', label: t('common.upcoming', 'Upcoming') },
    { id: 'active', label: t('common.active', 'Active') },
    { id: 'overdue', label: t('common.overdue', 'Overdue') },
    { id: 'completed', label: t('common.completed', 'Completed') },
    { id: 'cancelled', label: t('common.cancelled', 'Cancelled') },
  ];

  const displayedBookings = bookings.filter((b) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'upcoming') return ['pending', 'accepted', 'confirmed'].includes(b.status || '');
    return b.status === activeTab;
  });

  const statCounts = {
    upcoming: bookings.filter(b => ['pending', 'accepted', 'confirmed'].includes(b.status || '')).length,
    active: bookings.filter(b => b.status === 'active').length,
    overdue: bookings.filter(b => b.status === 'overdue').length,
    completed: bookings.filter(b => b.status === 'completed').length,
  };

  const handleDownloadInvoice = async (bookingOrId: Booking | string) => {
    try {
      const bookingObj = typeof bookingOrId === "object" ? bookingOrId : bookings.find(b => b._id === bookingOrId);
      const bookingId = typeof bookingOrId === "string" ? bookingOrId : bookingOrId._id;

      let invoiceUrl = bookingObj?.invoiceUrl;
      let invoiceNumber = bookingObj?.invoiceNumber;

      if (!invoiceUrl) {
        const res = await api.get(`payment/invoice/${bookingId}`);
        if (res.data?.invoiceUrl) {
          invoiceUrl = res.data.invoiceUrl;
          invoiceNumber = res.data.invoiceNumber || invoiceNumber;
        } else if (typeof res.data === 'string' && res.data.startsWith('%PDF')) {
          const blob = new Blob([res.data], { type: 'application/pdf' });
          const blobUrl = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = `${invoiceNumber || `invoice-${bookingId}`}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.URL.revokeObjectURL(blobUrl);
          return;
        }
      }

      if (!invoiceUrl) {
        alert(t('bookings.invoiceNotAvailable', 'Invoice not available for this booking yet'));
        return;
      }

      try {
        const fileResponse = await fetch(invoiceUrl + "?fl_attachment");
        const blob = await fileResponse.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `${invoiceNumber || `invoice-${bookingId}`}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(blobUrl);
      } catch {
        window.open(invoiceUrl, "_blank");
      }
    } catch (err) {
      console.error("Download failed:", err);
      alert(t('bookings.invoiceDownloadFailed', 'Failed to download invoice. Please try again later.'));
    }
  };

  const getFineBreakdown = (booking: Booking) => {
    const totalFine = Number(booking.totalPrice || 0);
    const perHour = Number(booking.priceParking ?? booking.pricePerHour ?? 0);
    const now = Date.now();
    const end = booking.endTime ? new Date(booking.endTime).getTime() : now;
    const overdueMs = Math.max(0, now - end);
    const hours = Math.ceil(overdueMs / (1000 * 60 * 60));

    if (hours <= 0) {
      return { baseFine: 0, overdueCharge: 0, hours: 0, perHour, totalFine };
    }

    const baseFine = 100;
    const overdueCharge = hours * perHour;
    return { baseFine, overdueCharge, hours, perHour, totalFine };
  };

  const openBookingChat = (booking: Booking) => {
    // Direct booking chat stays isolated from support chat so buyer and seller
    // can continue talking only for this paid booking.
    setChatModalBooking(booking);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0F2F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* ── Pink hero banner — loading skeleton ── */}
        <div
          className="relative overflow-hidden"
          style={{
            backgroundImage: `url('/my-bookings-bg.png')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            minHeight: 200,
          }}
        >
          {/* soft left scrim so text is readable */}
          <div className="absolute inset-0 bg-gradient-to-r from-pink-500/60 via-pink-400/30 to-transparent" />
          <div className="relative px-5 pb-8 pt-12">
            <h1 className="font-headline text-2xl font-bold tracking-wide text-white drop-shadow">{t('bookings.title', 'My Bookings')}</h1>
            <p className="mt-0.5 text-[12px] text-white/80 font-medium">{t('bookings.subtitle', 'Track & manage your bookings')}</p>
            <div className="mt-6 grid grid-cols-4 gap-2">
              {[t('common.upcoming', 'Upcoming'), t('common.active', 'Active'), t('common.overdue', 'Overdue'), t('common.completed', 'Done')].map((l) => (
                <div key={l} className="rounded-2xl bg-white/80 border border-white/60 p-3 text-center animate-pulse backdrop-blur-sm">
                  <div className="h-6 w-6 rounded-full bg-pink-200 mx-auto mb-1" />
                  <div className="h-2 w-10 rounded bg-pink-100 mx-auto" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-4 p-4 pt-5">
          {[1, 2, 3].map((k) => <div key={k} className="h-56 animate-pulse rounded-3xl bg-white shadow-sm" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F0F2F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <div
          className="relative overflow-hidden"
          style={{
            backgroundImage: `url('/my-bookings-bg.png')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            minHeight: 160,
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-pink-500/60 via-pink-400/30 to-transparent" />
          <div className="relative px-5 pb-8 pt-12">
            <button type="button" onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/30 backdrop-blur-sm border border-white/40 text-white mb-4 transition-all active:scale-95">
              <FaArrowLeft size={14} />
            </button>
            <h1 className="font-headline text-2xl font-bold tracking-wide text-white drop-shadow">{t('bookings.title', 'My Bookings')}</h1>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 border border-red-100">
              <FaExclamationTriangle className="text-red-500 text-2xl" />
            </div>
            <div>
              <p className="font-bold text-[#1C1C2E]">{t('bookings.failedToLoad', 'Failed to load')}</p>
              <p className="text-sm text-[#9CA3AF] mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchBookings();
              }}
              className="rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#4338CA] active:scale-95 transition-all"
            >
              {t('common.retry', 'Retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- render ----------------
  return (
    <div className="min-h-screen bg-[#F0F2F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 md:pb-0 pb-24">

      {/* ── Pink hero header with embedded stats ── */}
      <div
        className="relative overflow-hidden"
        style={{
          backgroundImage: `url('/src/assest/my bookings.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
          minHeight: 210,
        }}
      >
        {/* Left-side scrim for legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-pink-600/55 via-pink-400/25 to-transparent pointer-events-none" />
        {/* Bottom fade into page bg */}
        <div className="absolute bottom-0 inset-x-0 h-8 bg-gradient-to-t from-[#F0F2F8] dark:from-slate-950 to-transparent pointer-events-none" />

        {/* "Drive Park Repeat" italic callout — top-right */}
        <div className="absolute top-5 right-5 text-right pointer-events-none select-none">
          <p className="font-headline text-[22px] italic leading-tight text-white/90 drop-shadow-md">Drive</p>
          <p className="font-headline text-[22px] italic leading-tight text-white/90 drop-shadow-md">Park</p>
          <p className="font-headline text-[22px] italic leading-tight text-white/90 drop-shadow-md">Repeat</p>
        </div>

        <div className="relative px-5 pt-10 pb-5">
          {/* Back + Title */}
          <div className="flex items-center gap-3 mb-5">
            <button type="button" onClick={() => navigate(-1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/30 backdrop-blur-sm border border-white/40 text-white transition-all active:scale-95 shadow">
              <FaArrowLeft size={14} />
            </button>
            <div>
              <h1 className="font-headline text-[22px] font-bold tracking-wide text-white leading-tight drop-shadow">{t('bookings.title', 'My Bookings')}</h1>
              <p className="text-[12px] text-white/80 font-medium">{t('bookings.subtitle', 'Track & manage your bookings')}</p>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-4 gap-2">
            {([
              { label: t('common.upcoming', 'Upcoming'), count: statCounts.upcoming,  icon: <FaClock  className="text-indigo-400" size={16} /> },
              { label: t('common.active', 'Active'),   count: statCounts.active,    icon: <FaCheckCircle className="text-emerald-500" size={16} /> },
              { label: t('common.overdue', 'Overdue'), count: statCounts.overdue,   icon: <FaExclamationTriangle className="text-rose-500" size={16} /> },
              { label: t('common.completed', 'Done'),    count: statCounts.completed, icon: <FaHistory className="text-sky-500" size={16} /> },
            ] as { label: string; count: number; icon: React.ReactNode }[]).map((s) => (
              <div
                key={s.label}
                className="flex flex-col items-center gap-1 rounded-2xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-white/60 dark:border-slate-800 py-3 px-2 shadow-sm"
              >
                {s.icon}
                <span className="text-xl font-bold leading-none text-[#1C1C2E] dark:text-white">{s.count}</span>
                <span className="text-[9px] font-semibold text-[#6B7280] dark:text-slate-400">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Filter chips ── */}
      <div className="flex gap-2 overflow-x-auto px-4 py-3.5 [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((f) => {
          const isActive = activeTab === f.id;
          return (
            <button key={f.id} type="button" onClick={() => setActiveTab(f.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-[12px] font-bold transition-all duration-200 ${isActive
                ? 'bg-[#4F46E5] text-white shadow-md shadow-indigo-200/60'
                : 'bg-white text-[#6B7280] border border-gray-100 shadow-sm'
                }`}>
              {f.label}
            </button>
          );
        })}
      </div>

      {/* ── Booking list ── */}
      <div className="px-4 pb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
        {displayedBookings.length === 0 ? (
          <div className="col-span-full flex flex-col items-center gap-4 rounded-3xl bg-white py-16 px-8 text-center shadow-sm border border-gray-100">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50">
              <FaParking className="text-[#4F46E5] text-3xl" />
            </div>
            <div>
              <p className="text-lg font-black text-[#1C1C2E]">{t('bookings.noBookingsFound', 'No bookings found')}</p>
              <p className="text-sm text-[#9CA3AF] mt-1 leading-relaxed">
                {activeTab === 'all'
                  ? t('bookings.noBookingsYet', 'You have no bookings yet.')
                  : t('bookings.noFilterBookings', 'No {{filter}} bookings here.', {
                      filter: FILTERS.find((f) => f.id === activeTab)?.label || activeTab,
                    })}
              </p>
            </div>
          </div>
        ) : (
          displayedBookings.map((booking) => {
            const fine = getFineBreakdown(booking);
            const now = Date.now();
            const endTs = booking.endTime ? new Date(booking.endTime).getTime() : NaN;
            const isBookingActive = booking.status === 'active';
            const isOverdue = booking.status === 'overdue';
            const accent = getStatusAccent(booking.status);

            const totals = computeTotalsForBooking(booking);
            const extensionAmount = Math.ceil(totals.perHour);
            const generated = generatedOtps[booking._id] ?? (booking.secondOtp ? { otp: booking.secondOtp, expiresAt: booking.secondOtpExpires } : undefined);

            const payableStatuses = ['pending', 'accepted', 'confirmed'];
            const isExpiredLocally = expiredBookings[booking._id];
            const showPayNow = booking.paymentStatus === 'pending' && payableStatuses.includes(booking.status || '') && !isExpiredLocally;

            const overdueMs = !isNaN(endTs) ? Math.max(0, now - endTs) : 0;
            const overdueHours = overdueMs > 0 ? Math.ceil(overdueMs / (1000 * 60 * 60)) : 0;
            const bookingTotalPrice = Number(booking.totalPrice ?? 0);
            const finePerHour = bookingTotalPrice > 0 ? bookingTotalPrice : totals.perHour;

            const hasEnded = !isNaN(endTs) && now > endTs;
            const showPayFine =
              hasEnded &&
              !['completed', 'cancelled'].includes(booking.status || '') &&
              !booking.finePaid;

            const refundQuote = getRefundQuote(booking);
            const refundPercent = refundQuote.percent;
            const paidAmount = refundQuote.paid;
            const refundAmount = refundQuote.refundAmount; // exact amount backend will refund (after Rs.10 fee)
            // Status-aware check: only show refund badge if status is pending or processed
            // This prevents false-zero bug where paymentStatus === 'refunded' but amount is unpopulated
            const hasRefund = booking.refund?.status === 'pending' || booking.refund?.status === 'processed';

            const msLeft = !isNaN(endTs) ? Math.max(0, endTs - now) : 0;
            const minsLeft = Math.floor(msLeft / 60000);
            const hrsLeft = Math.floor(minsLeft / 60);
            const minRemainder = minsLeft % 60;
            const timeLeftStr = hrsLeft > 0
              ? t('bookings.timeLeftHours', '{{hrs}}h {{mins}}m left', { hrs: hrsLeft, mins: minRemainder })
              : minsLeft > 0
                ? t('bookings.timeLeftMins', '{{mins}}m left', { mins: minsLeft })
                : t('bookings.endingNow', 'Ending now');
            const timeLeftColor = minsLeft <= 15 ? '#EF4444' : minsLeft <= 30 ? '#F59E0B' : '#10B981';

            const statusBadgeLabel = (() => {
              switch (booking.status) {
                case 'pending': return t('common.pending', 'Pending');
                case 'accepted': return t('bookings.statusAccepted', 'Accepted');
                case 'confirmed': return t('bookings.statusConfirmed', 'Confirmed');
                case 'active': return t('common.active', 'Active');
                case 'overdue': return t('common.overdue', 'Overdue');
                case 'completed': return t('common.completed', 'Completed');
                case 'cancelled': return t('common.cancelled', 'Cancelled');
                case 'cancellation_pending': return t('bookings.statusCancellationPending', 'Cancellation Pending');
                case 'rejected': return t('bookings.statusRejected', 'Rejected');
                default: return booking.status ?? t('bookings.statusUnknown', 'Unknown');
              }
            })();

            return (
              /* ── Ticket Card ── */
              <div key={booking._id} className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_28px_rgba(0,0,0,0.09)]">

                {/* ── Colored header section ── */}
                <div className="relative overflow-hidden px-4 py-3"
                  style={{ background: `linear-gradient(135deg, ${accent}E0 0%, ${accent}A0 100%)` }}>
                  <div className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute right-12 bottom-0 h-10 w-10 rounded-full bg-black/10" />

                  <div className="relative flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 backdrop-blur-sm">
                          <FaParking className="text-white text-xs" />
                        </div>
                        <h3 className="font-bold text-white text-[14px] leading-tight truncate">
                          {booking.parkingSpace?.title || t('bookings.parkingSpace', 'Parking Space')}
                        </h3>
                      </div>
                      <div className="ml-9 flex items-center gap-1 mt-0.5">
                        <FaMapMarkerAlt size={8} className="text-white/70 shrink-0" />
                        <p className="text-[10px] text-white/75 truncate">{formatAddress(booking.parkingSpace?.address)}</p>
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/20 border border-white/30 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      {statusBadgeLabel}
                    </span>
                  </div>
                </div>

                {/* ── Ticket notch divider ── */}
                <div className="relative flex items-center -my-px">
                  <div className="absolute -left-3 h-5 w-5 rounded-full bg-[#F0F2F8]" />
                  <div className="flex-1 border-t border-dashed border-gray-200 mx-3" />
                  <div className="absolute -right-3 h-5 w-5 rounded-full bg-[#F0F2F8]" />
                </div>

                {/* ── Check-in / Check-out ── */}
                <div className="px-4 pt-3 pb-2.5">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1" style={{ color: `${accent}99` }}>{t('bookings.checkIn', 'Check-in')}</p>
                      {booking.startTime ? (
                        <>
                          <p className="text-[14px] font-bold text-[#1C1C2E] leading-none">
                            {new Date(booking.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] font-medium mt-0.5">
                            {new Date(booking.startTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[14px] font-bold text-[#1C1C2E]">N/A</p>}
                    </div>

                    <div className="flex flex-col items-center gap-1 px-2 shrink-0">
                      <div className="h-px w-8 bg-gray-200" />
                      <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#6B7280] whitespace-nowrap">
                        {formatDuration(booking.startTime, booking.endTime)}
                      </span>
                      <div className="h-px w-8 bg-gray-200" />
                    </div>

                    <div className="flex-1 text-right">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1 text-[#059669]/60">{t('bookings.checkOut', 'Check-out')}</p>
                      {booking.endTime ? (
                        <>
                          <p className="text-[14px] font-bold text-[#1C1C2E] leading-none">
                            {new Date(booking.endTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] font-medium mt-0.5">
                            {new Date(booking.endTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[14px] font-bold text-[#1C1C2E]">N/A</p>}
                    </div>
                  </div>
                </div>

                {/* ── Price Breakdown ── */}
                <div className="px-3 pb-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowPriceBreakdown((prev) => ({
                        ...prev,
                        [booking._id]: !prev[booking._id],
                      }))
                    }
                    className="flex w-full items-center justify-between rounded-lg bg-[#F8FAFC] border border-[#F1F5F9] px-3 py-1.5 transition-all hover:bg-[#F1F5F9]"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black text-[#4F46E5] uppercase tracking-wider">
                        {t('bookings.priceBreakdown', 'PRICE BREAKDOWN')}
                      </span>
                      <span className="rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[9px] font-extrabold text-[#4F46E5]">
                        ₹{(booking.totalPrice || 0).toFixed(2)}
                      </span>
                    </div>
                    <span
                      className="text-[#4F46E5] text-[8px] transition-transform duration-200"
                      style={{ display: "inline-block", transform: showPriceBreakdown[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
                    >
                      ▼
                    </span>
                  </button>

                  {showPriceBreakdown[booking._id] && (
                    <div className="mt-1.5 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] px-3 py-2 space-y-2 animate-fadeIn">
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>{t('bookings.parkingPrice', 'Parking price')}</span>
                        <span className="font-semibold text-[#1C1C2E]">
                          ₹{(booking.baseAmount ?? booking.totalPrice ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>{t('bookings.convenienceFee', 'Convenience fee')}</span>
                        <span className="font-bold text-green-600">
                          {booking.convenienceFee > 0 ? `₹${booking.convenienceFee.toFixed(2)}` : t('bookings.free', 'FREE')}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>{t('bookings.handlingFee', 'Handling fee')}</span>
                        <span className="font-bold text-green-600">
                          {booking.handlingFee > 0 ? `₹${booking.handlingFee.toFixed(2)}` : t('bookings.free', 'FREE')}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>{t('bookings.gst', 'GST')}</span>
                        <span className="font-semibold text-[#1C1C2E]">₹{(booking.gstAmount ?? 0).toFixed(2)}</span>
                      </div>
                      <div className="border-t border-dashed border-[#E5E7EB]" />
                      <div className="flex justify-between items-center">
                        <span className="text-[12px] font-extrabold text-[#1C1C2E]">{t('bookings.totalAmount', 'Total Amount')}</span>
                        <span className="text-[14px] font-black text-[#4F46E5]">
                          ₹{(booking.totalPrice || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* ── Booking Details Button & Panel ── */}
                <div className="px-3 pb-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowBookingDetails((prev) => ({
                        ...prev,
                        [booking._id]: !prev[booking._id],
                      }))
                    }
                    className="flex w-full items-center justify-between rounded-lg bg-[#F8FAFC] border border-[#F1F5F9] px-3 py-1.5 transition-all hover:bg-[#F1F5F9] dark:bg-slate-800 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black text-[#64748B] dark:text-slate-300 uppercase tracking-wider">
                        {t('bookings.bookingDetails', 'BOOKING DETAILS')}
                      </span>
                    </div>
                    <span
                      className="text-[#64748B] text-[8px] transition-transform duration-200"
                      style={{ display: "inline-block", transform: showBookingDetails[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
                    >
                      ▼
                    </span>
                  </button>

                  {showBookingDetails[booking._id] && (
                    <div className="mt-2 rounded-2xl bg-slate-50/50 border border-slate-200 px-4 py-3.5 space-y-2.5 animate-fadeIn dark:bg-slate-800/30 dark:border-slate-700">
                      <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-[12px] text-left">
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.customerName', 'Customer Name')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.customerName || (booking as any).user?.name || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.contactNumber', 'Contact Number')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.contactNumber || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.vehicleNumber', 'Vehicle Number')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 uppercase">{booking.vehicleNumber || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.vehicleModelType', 'Vehicle Model / Type')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">
                            {booking.vehicleModel ? `${booking.vehicleModel} · ` : ''}
                            {booking.vehicleType ? formatVehicleType(booking.vehicleType) : '—'}
                          </p>
                        </div>
                        {booking.chassisNumber && (
                          <div>
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.chassisNumber', 'Chassis Number')}</p>
                            <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.chassisNumber}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.bookingMode', 'Booking Mode')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">{booking.bookingType || t('common.roleBuyer', 'Buyer')}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.paymentMode', 'Payment Mode')}</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">{booking.paymentMethod || 'Razorpay'}</p>
                        </div>
                        {booking.invoiceNumber && (
                          <div>
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('bookings.invoiceNumber', 'Invoice Number')}</p>
                            <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.invoiceNumber}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* ── Alert banners ── */}
                <div className="px-5 space-y-2 pb-2">
                  {isBookingActive && !isNaN(endTs) && now < endTs && (
                    <div className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
                      style={{ background: `${timeLeftColor}12`, border: `1px solid ${timeLeftColor}35` }}>
                      <MdTimer style={{ color: timeLeftColor }} className="shrink-0 text-base" />
                      <span className="text-[12px] font-bold" style={{ color: timeLeftColor }}>{timeLeftStr}</span>
                    </div>
                  )}
                  {(isOverdue || (hasEnded && !['completed', 'cancelled'].includes(booking.status || ''))) && overdueHours > 0 && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5">
                      <FaExclamationTriangle className="text-red-400 shrink-0 text-xs" />
                      <span className="text-[12px] font-bold text-red-600">
                        {t('bookings.overdueFineAccruing', 'Overdue by {{hours}}h — fine accruing', { hours: overdueHours })}
                      </span>
                    </div>
                  )}
                  {showPayNow && (
                    <PaymentPendingTimer
                      booking={booking}
                      onExpire={() => setExpiredBookings(prev => ({ ...prev, [booking._id]: true }))}
                    />
                  )}
                  {expiredBookings[booking._id] && booking.paymentStatus === 'pending' && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 mt-2">
                      <FaTimesCircle className="text-red-500 shrink-0 text-xs" />
                      <span className="text-[12px] font-bold text-red-700">{t('bookings.transactionExpired', 'Transaction failed — reservation expired')}</span>
                    </div>
                  )}
                  {hasRefund && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-100 px-3.5 py-2.5">
                      <FaMoneyBillWave className="text-rose-400 shrink-0 text-xs" />
                      <span className="text-[11px] font-semibold text-rose-600">
                        {booking.refund?.status === 'processed'
                          ? t('bookings.refundProcessed', 'Refunded ₹{{amount}}', { amount: (booking.refund.amount ?? 0).toFixed(2) })
                          : t('bookings.refundInitiatedDays', 'Refund initiated ₹{{amount}} — 2-3 working days', { amount: (booking.refund?.amount ?? 0).toFixed(2) })}
                        {booking.refund?.processedAt && ` · ${new Date(booking.refund.processedAt).toLocaleDateString()}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* ── OTP section ── */}
                {generated && booking.status !== "completed" && (
                  <div className="mx-5 mb-3 rounded-xl border border-dashed border-[#6366F1]/30 overflow-hidden"
                    style={{ background: 'linear-gradient(135deg, #EEEEFF 0%, #F3EEFF 100%)' }}>
                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-[8px] font-extrabold uppercase tracking-widest text-[#6366F1]/50">{t('bookings.checkoutOtp', 'Checkout OTP')}</p>
                        <p className="mt-1.5 text-[24px] font-black tracking-[8px] text-[#4F46E5]">{generated.otp}</p>
                        {generated.expiresAt && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <MdTimer className="text-[#9CA3AF] text-xs shrink-0" />
                            <p className="text-[9px] text-[#9CA3AF] font-medium">
                              {t('bookings.expiresAt', 'Expires {{time}}', { time: new Date(generated.expiresAt).toLocaleTimeString() })}
                            </p>
                          </div>
                        )}
                      </div>
                      <button type="button"
                        onClick={() => { navigator.clipboard?.writeText(generated.otp); alert(t('bookings.otpCopied', 'OTP copied')); }}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-lg shadow-indigo-200 active:scale-95 transition-transform">
                        <FaClipboard className="text-xs" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ── Action buttons ── */}
                <div className="px-3 pb-3 space-y-1.5">

                  {/* ── NEW: Pay Now → opens method chooser ── */}
                  {showPayNow && (
                    <button type="button" onClick={() => handlePayNow(booking)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white shadow-sm active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                      <MdPayment className="text-sm" /> {t('bookings.payNow', 'Pay Now — ₹{{amount}}', { amount: (booking.totalPrice || 0).toFixed(2) })}
                    </button>
                  )}

                  {isBookingActive && !isNaN(endTs) && now < endTs && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button type="button" onClick={() => handleGenerateOtpForCompletion(booking)}
                          className="flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                          {t('bookings.checkOutBtn', 'Check Out')}
                        </button>
                        <button type="button" onClick={() => handleTrackNow(booking)}
                          className="flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #4F46E5, #6366F1)' }}>
                          <MdDirectionsCar size={12} /> {t('bookings.track', 'Track')}
                        </button>
                      </div>

                      <button type="button" onClick={() => handleExtendAndPay(booking)}
                        className="flex w-full items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                        style={{ background: 'linear-gradient(135deg, #7C3AED, #A855F7)' }}>
                        {t('bookings.extendOneHour', 'Extend 1 Hour — ₹{{amount}}', { amount: extensionAmount })}
                      </button>
                    </div>
                  )}

                  {isBookingActive && !isNaN(endTs) && now >= endTs && (
                    <button disabled className="flex w-full items-center justify-center rounded-lg bg-gray-100 py-2 text-[11px] font-bold text-[#9CA3AF] border border-gray-200">
                      {t('bookings.checkOutTimeOver', 'Check-out Time Over')}
                    </button>
                  )}

                  {showPayFine && (
                    <>
                      <div className="pb-1">
                        <button
                          type="button"
                          onClick={() =>
                            setShowFineBreakdown((prev) => ({
                              ...prev,
                              [booking._id]: !prev[booking._id],
                            }))
                          }
                          className="flex w-full items-center justify-between rounded-lg bg-[#FFF5F5] border border-[#FEE2E2] px-3 py-1.5 transition-all"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black text-red-500 uppercase tracking-wider">
                              {t('bookings.fineBreakdown', 'Fine Breakdown')}
                            </span>
                            <span className="rounded-full bg-[#FEE2E2] px-1.5 py-0.2 text-[9px] font-extrabold text-red-600">
                              ₹{fine.totalFine.toFixed(2)}
                            </span>
                          </div>
                          <span
                            className="text-red-400 text-[8px] transition-transform duration-200"
                            style={{ display: "inline-block", transform: showFineBreakdown[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
                          >
                            ▼
                          </span>
                        </button>

                        {showFineBreakdown[booking._id] && (
                          <div className="mt-1.5 rounded-xl bg-[#FFF5F5] border border-[#FEE2E2] px-3 py-2 space-y-2">
                            <div className="flex justify-between text-[11px] text-gray-400">
                              <div>
                                <p>{t('bookings.fineBookingPrice', 'Booking price')}</p>
                                <p className="text-[10px]">{t('bookings.alreadyPaid', 'Already paid')}</p>
                              </div>
                              <span className="text-green-600 font-bold">{t('bookings.paid', 'PAID')}</span>
                            </div>
                            <div className="border-t border-dashed border-gray-300" />
                            <div className="flex justify-between text-[11px]">
                              <div>
                                <p className="text-red-500 font-semibold">{t('bookings.overdueCharge', 'Overdue charge')}</p>
                                <p className="text-[10px] text-gray-500">{fine.hours}h × ₹{fine.perHour}/hr</p>
                              </div>
                              <span className="text-red-600 font-bold">₹{fine.overdueCharge.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <div>
                                <p className="text-red-500 font-semibold">{t('bookings.latePenalty', 'Late penalty')}</p>
                                <p className="text-[10px] text-gray-500">{t('bookings.fixedPenaltySlot', 'Fixed penalty for exceeding slot')}</p>
                              </div>
                              <span className="text-red-600 font-bold">₹{fine.baseFine.toFixed(2)}</span>
                            </div>
                            <div className="border-t border-gray-300" />
                            <div className="flex justify-between items-center">
                              <span className="text-[12px] font-bold text-black">{t('bookings.totalFine', 'Total Fine')}</span>
                              <span className="text-[14px] font-black text-red-600">₹{fine.totalFine.toFixed(2)}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pb-1">
                        <button
                          type="button"
                          onClick={() => handlePayFine(booking)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white shadow-sm active:scale-[0.98] transition-transform"
                          style={{ background: "linear-gradient(135deg, #187fbb, #187fbb)" }}
                        >
                          {t('bookings.payFine', 'Pay Fine ₹{{amount}}', { amount: (booking.totalPrice || 0).toFixed(2) })}
                        </button>
                      </div>
                    </>
                  )}

                  {['pending', 'accepted', 'confirmed'].includes(booking.status ?? '') && booking.paymentStatus === 'paid' && canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <button type="button" onClick={() => handleCancelBooking(booking)}
                      disabled={cancellingId === booking._id}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-100 bg-red-50 py-2 text-[11px] font-bold text-red-600 transition-all ${cancellingId === booking._id ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-100 active:scale-[0.98]'}`}>
                      <FaTimesCircle className="text-xs" />
                      {cancellingId === booking._id
                        ? t('bookings.cancelling', 'Cancelling…')
                        : t('bookings.cancelGetRefund', 'Cancel — Get ₹{{refund}} ({{percent}}% − ₹{{fee}} fee)', { refund: refundAmount.toFixed(2), percent: refundPercent, fee: REFUND_FEE })}
                    </button>
                  )}

                  {booking.paymentStatus === 'pending' && ['pending', 'accepted', 'confirmed'].includes(booking.status ?? '') && !expiredBookings[booking._id] && (
                    <button type="button" onClick={() => handleCancelBooking(booking)}
                      disabled={cancellingId === booking._id}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 py-3 text-[13px] font-bold text-red-600 transition-all ${cancellingId === booking._id ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-100 active:scale-[0.98]'}`}>
                      <FaTimesCircle className="text-xs" />
                      {cancellingId === booking._id ? t('bookings.cancelling', 'Cancelling…') : t('bookings.cancelBooking', 'Cancel Booking')}
                    </button>
                  )}

                  {['pending', 'accepted', 'confirmed'].includes(booking.status ?? '') && booking.paymentStatus === 'paid' && !canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <p className="text-center text-[10px] font-semibold text-red-400 py-0.5">
                      {t('bookings.cancellationNotAvailableWithin1h', 'Cancellation not available within 1h of start')}
                    </p>
                  )}

                  {booking.paymentStatus === 'paid' && !['cancelled', 'completed'].includes(booking.status || '') && !isBookingActive && (
                    <button type="button" onClick={() => handleTrackNow(booking)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                      <MdDirectionsCar size={12} /> {t('bookings.trackNow', 'Track Now')}
                    </button>
                  )}

                  {booking.paymentStatus === 'paid' && !['cancelled', 'completed'].includes(booking.status || '') && (
                    <button
                      type="button"
                      onClick={() => setChatModalBooking(booking)}
                      className="relative flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-all shadow-sm"
                      style={{ background: 'linear-gradient(135deg, #0284C7, #0EA5E9)' }}
                    >
                      <FaComments size={12} /> {t('bookings.talkToSeller', 'Talk to Seller')}
                      {!!chatUnreadByBooking[booking._id] && (
                        <span
                          className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold leading-none text-white ring-2 ring-white"
                          aria-label={`${chatUnreadByBooking[booking._id]} unread messages`}
                        >
                          {chatUnreadByBooking[booking._id] > 9 ? '9+' : chatUnreadByBooking[booking._id]}
                        </span>
                      )}
                    </button>
                  )}

                  {booking.status === 'completed' && !booking.buyerRatedSeller && (
                    <button type="button" onClick={() => openRatingFor(booking)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white shadow-sm active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                      <FaStar className="text-yellow-300 text-xs" /> {t('bookings.rateProvider', 'Rate Provider')}
                    </button>
                  )}

                  {booking.status === 'completed' && booking.buyerRatedSeller && (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-100 py-1.5 text-[10px] font-bold text-emerald-600">
                      <FaCheckCircle className="text-xs" /> {t('bookings.youRatedProvider', 'You rated this provider')}
                    </div>
                  )}

                  {booking.paymentStatus === "paid" && (
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(booking)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg,#0f766e,#14b8a6)' }}
                    >
                      <FaFileInvoice size={11} />
                      {t('bookings.downloadInvoice', 'Download Invoice PDF')}
                    </button>
                  )}
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* ════════════════════════════════════════════════════
          ── NEW: Payment Method Chooser Modal ──
      ════════════════════════════════════════════════════ */}
      {payMethodModal.open && payMethodModal.booking && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={closePayMethodModal}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{ animation: 'slideUp 0.28s cubic-bezier(0.34,1.56,0.64,1)' }}
          >
            {/* Modal header */}
            <div className="px-6 pt-6 pb-4 border-b border-gray-100">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[17px] font-black text-[#1C1C2E]">{t('bookings.choosePaymentMethod', 'Choose Payment Method')}</h3>
                <button
                  type="button"
                  onClick={closePayMethodModal}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors"
                >
                  <FaTimesCircle className="text-xs" />
                </button>
              </div>
              <p className="text-[12px] text-[#9CA3AF]">
                {payMethodModal.booking.parkingSpace?.title || t('bookings.parkingSpace', 'Parking Space')} · ₹{(payMethodModal.booking.totalPrice || 0).toFixed(2)}
              </p>
            </div>

            {/* Options */}
            <div className="p-5 space-y-3">

              {/* Option 1: UPI / Card via Razorpay */}
              <button
                type="button"
                onClick={() => handlePayViaRazorpay(payMethodModal.booking!._id, payMethodModal.booking!.totalPrice || 0)}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-[#EEF2FF] bg-[#F8F9FF] px-5 py-4 text-left transition-all hover:border-[#6366F1]/40 hover:bg-[#EEEEFF] active:scale-[0.98]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                  <FaCreditCard className="text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-extrabold text-[#1C1C2E]">{t('bookings.upiCardNetBanking', 'UPI / Card / Net Banking')}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">{t('bookings.paySecurelyRazorpay', 'Pay securely via Razorpay')}</p>
                </div>
                <span className="text-[#6366F1] text-lg">›</span>
              </button>

              {/* Option 2: UPI / Card via Cashfree */}
              <button
                type="button"
                onClick={() => handlePayViaCashfree(payMethodModal.booking!._id, payMethodModal.booking!.totalPrice || 0)}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-[#E0F2FE] bg-[#F0F9FF] px-5 py-4 text-left transition-all hover:border-[#0284C7]/40 hover:bg-[#E0F2FE] active:scale-[0.98]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ background: 'linear-gradient(135deg, #0284C7, #2563EB)' }}>
                  <MdPayment className="text-xl" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-extrabold text-[#1C1C2E]">{t('bookings.payViaCashfree', 'Cashfree Payments')}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">{t('bookings.paySecurelyCashfree', 'Pay securely via Cashfree Gateway')}</p>
                </div>
                <span className="text-[#0284C7] text-lg">›</span>
              </button>

              {/* Option 3: QR Code */}
              <button
                type="button"
                onClick={() => handlePayViaQr(payMethodModal.booking!)}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-[#ECFDF5] bg-[#F0FDF4] px-5 py-4 text-left transition-all hover:border-[#10B981]/40 hover:bg-[#D1FAE5] active:scale-[0.98]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                  <FaQrcode className="text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-extrabold text-[#1C1C2E]">{t('bookings.payViaQrCode', 'Pay via QR Code')}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">{t('bookings.scanShareQrToPay', 'Scan or share QR to pay')}</p>
                </div>
                <span className="text-[#059669] text-lg">›</span>
              </button>
            </div>

            {/* Safe area */}
            <div className="pb-2" />
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          ── NEW: QR Code Payment Modal ──
      ════════════════════════════════════════════════════ */}
      {qrModalData.open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => {
            if (!qrPaidStatus[qrModalData.bookingId]) closeQrModal();
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{ animation: 'slideUp 0.3s cubic-bezier(0.34,1.56,0.64,1)' }}
          >
            {/* QR Modal header */}
            <div className="px-6 pt-6 pb-4" style={{ background: 'linear-gradient(135deg, #059669E0 0%, #10B981A0 100%)' }}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[17px] font-black text-white">{t('bookings.scanAndPay', 'Scan & Pay')}</h3>
                  <p className="text-[11px] text-white/70 mt-0.5">{t('bookings.upiQrCode', 'UPI QR Code')}</p>
                </div>
                {!qrPaidStatus[qrModalData.bookingId] && (
                  <button
                    type="button"
                    onClick={closeQrModal}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-white hover:bg-white/30 transition-colors"
                  >
                    <FaTimesCircle className="text-xs" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-6 flex flex-col items-center">

              {/* Loading state */}
              {qrLoading && !qrModalData.data && (
                <div className="flex flex-col items-center gap-4 py-10">
                  <div className="h-16 w-16 rounded-2xl bg-gray-100 animate-pulse" />
                  <div className="h-3 w-32 rounded bg-gray-100 animate-pulse" />
                  <p className="text-[12px] text-[#9CA3AF] font-medium">{t('bookings.generatingQrCode', 'Generating QR code...')}</p>
                </div>
              )}

              {/* QR Paid success state */}
              {qrPaidStatus[qrModalData.bookingId] && (
                <div className="flex flex-col items-center gap-4 py-8">
                  {/* Animated tick */}
                  <div
                    className="flex h-24 w-24 items-center justify-center rounded-full"
                    style={{
                      background: 'linear-gradient(135deg, #059669, #10B981)',
                      animation: 'popIn 0.5s cubic-bezier(0.34,1.56,0.64,1)',
                      boxShadow: '0 0 0 12px #D1FAE5',
                    }}
                  >
                    <svg viewBox="0 0 52 52" width="44" height="44">
                      <circle cx="26" cy="26" r="25" fill="none" stroke="white" strokeWidth="2"
                        style={{ animation: 'drawCircle 0.4s ease forwards', strokeDasharray: 166, strokeDashoffset: 166 }} />
                      <path fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
                        d="M14 27l8 8 16-16"
                        style={{ animation: 'drawCheck 0.35s 0.35s ease forwards', strokeDasharray: 48, strokeDashoffset: 48 }} />
                    </svg>
                  </div>
                  <div className="text-center">
                    <p className="text-[18px] font-black text-[#059669]">{t('bookings.paymentSuccessful', 'Payment Successful!')}</p>
                    <p className="text-[12px] text-[#9CA3AF] mt-1">{t('bookings.bookingNowConfirmed', 'Your booking is now confirmed')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={closeQrModal}
                    className="mt-2 rounded-2xl px-8 py-3 text-[13px] font-extrabold text-white shadow-md shadow-green-100 active:scale-[0.98] transition-transform"
                    style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}
                  >
                    {t('bookings.done', 'Done')}
                  </button>
                </div>
              )}

              {/* QR Image + share */}
              {qrModalData.data && !qrPaidStatus[qrModalData.bookingId] && (
                <>
                  {/* Amount pill */}
                  <div className="mb-4 flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-5 py-2">
                    <span className="text-[11px] font-bold text-[#059669] uppercase tracking-wider">{t('bookings.amount', 'Amount')}</span>
                    <span className="text-[18px] font-black text-[#059669]">₹{qrModalData.data.amount.toFixed(2)}</span>
                  </div>

                  {/* QR Image */}
                  <div className="relative rounded-3xl border-4 border-emerald-100 bg-white p-3 shadow-lg mb-4">
                    <img
                      src={qrModalData.data.qrImage}
                      alt="Payment QR Code"
                      className="h-52 w-52 object-contain rounded-2xl"
                    />
                    {/* Corner marks */}
                    <div className="absolute top-2 left-2 h-5 w-5 border-t-2 border-l-2 border-emerald-400 rounded-tl-lg" />
                    <div className="absolute top-2 right-2 h-5 w-5 border-t-2 border-r-2 border-emerald-400 rounded-tr-lg" />
                    <div className="absolute bottom-2 left-2 h-5 w-5 border-b-2 border-l-2 border-emerald-400 rounded-bl-lg" />
                    <div className="absolute bottom-2 right-2 h-5 w-5 border-b-2 border-r-2 border-emerald-400 rounded-br-lg" />
                  </div>

                  {/* Expiry countdown timer — synced with the real booking hold deadline */}
                  {qrModalData.data.expiresAt && (
                    <QrExpiryTimer
                      expiresAt={qrModalData.data.expiresAt}
                      onExpire={() => {
                        // Auto-close the modal when QR expires
                        closeQrModal();
                      }}
                    />
                  )}

                  {/* Waiting indicator */}
                  <div className="flex items-center gap-2 mb-5">
                    <span className="flex h-2 w-2 rounded-full bg-emerald-400" style={{ animation: 'pulse 1.5s infinite' }} />
                    <span className="text-[11px] font-semibold text-[#6B7280]">{t('bookings.waitingForPaymentConfirmation', 'Waiting for payment confirmation...')}</span>
                  </div>

                  {/* Share & Copy QR buttons */}
                  <div className="grid grid-cols-2 gap-3 w-full">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (navigator.share && qrModalData.data) {
                            await navigator.share({
                              title: 'Parking Payment QR',
                              text: `Pay ₹${qrModalData.data.amount.toFixed(2)} for parking via this QR`,
                              url: qrModalData.data.qrImage,
                            });
                          } else {
                            await navigator.clipboard.writeText(qrModalData.data!.qrImage);
                            alert(t('bookings.qrUrlCopied', 'QR image URL copied to clipboard'));
                          }
                        } catch (e) {
                          console.warn('Share failed', e);
                        }
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 py-3 text-[12px] font-bold text-emerald-700 hover:bg-emerald-100 active:scale-[0.98] transition-all"
                    >
                      <FaShareAlt className="text-xs" /> {t('bookings.shareQr', 'Share QR')}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (qrModalData.data) {
                          // Open QR image in new tab so user can long-press save on mobile
                          window.open(qrModalData.data.qrImage, '_blank');
                        }
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 py-3 text-[12px] font-bold text-gray-600 hover:bg-gray-100 active:scale-[0.98] transition-all"
                    >
                      <FaQrcode className="text-xs" /> {t('bookings.saveQr', 'Save QR')}
                    </button>
                  </div>

                  <p className="mt-4 text-center text-[10px] text-[#9CA3AF] leading-relaxed">
                    {t('bookings.scanWithAnyUpiApp', 'Scan with any UPI app · Payment auto-confirms via webhook')}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Rating Modal (unchanged) ── */}
      <BookingChatModal
        isOpen={!!chatModalBooking}
        bookingId={chatModalBooking?._id || null}
        bookingTitle={chatModalBooking?.parkingSpace?.title || t('bookings.parkingSpace', 'Parking Space')}
        currentUser={
          authUserId
            ? {
              id: authUserId,
              name: user.name,
              role: "buyer",
              token: localStorage.getItem("token"),
            }
            : null
        }
        onClose={() => setChatModalBooking(null)}
        onUnreadCountChange={(bookingId, unreadCount) =>
          setChatUnreadByBooking((prev) => ({ ...prev, [bookingId]: unreadCount }))
        }
      />

      {ratingModalOpen && ratingBooking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-[18px] font-black text-[#1e2f38]">{t('bookings.rateYourProvider', 'Rate your provider')}</h3>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  {ratingBooking.parkingSpace?.title || t('bookings.parkingSpace', 'Parking Space')}
                </p>
              </div>
              <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors">
                <FaTimesCircle className="text-xs" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-3 my-5">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} type="button" onClick={() => setRatingValue(s)}
                  className="text-3xl transition-transform hover:scale-110 active:scale-95">
                  <FaStar className={ratingValue >= s ? 'text-yellow-400' : 'text-gray-200'} />
                </button>
              ))}
            </div>

            <textarea
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              className="w-full rounded-2xl border border-[#E8ECFF] bg-[#F8F9FF] p-4 text-sm mb-5 outline-none resize-none focus:border-[#6366F1] focus:ring-2 focus:ring-[#6366F1]/10 transition-all"
              rows={3}
              placeholder={t('bookings.shareExperiencePlaceholder', 'Share your experience (optional)...')}
            />

            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
                className="rounded-2xl border border-gray-200 bg-gray-50 py-3.5 text-[13px] font-bold text-[#6B7280] hover:bg-gray-100 transition-colors">
                {t('common.cancel', 'Cancel')}
              </button>
              <button type="button" onClick={submitRating} disabled={ratingSubmitting}
                className="rounded-2xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-indigo-100 disabled:opacity-60 transition-all active:scale-[0.98]"
                style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                {ratingSubmitting ? t('bookings.sending', 'Sending…') : t('bookings.submitRating', 'Submit Rating')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CSS animations for modals + QR tick ── */}
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(40px) scale(0.96); }
          to   { opacity: 1; transform: translateY(0)   scale(1);    }
        }
        @keyframes popIn {
          from { opacity: 0; transform: scale(0.5); }
          to   { opacity: 1; transform: scale(1);   }
        }
        @keyframes drawCircle {
          to { stroke-dashoffset: 0; }
        }
        @keyframes drawCheck {
          to { stroke-dashoffset: 0; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
};

export default MyBookings;
