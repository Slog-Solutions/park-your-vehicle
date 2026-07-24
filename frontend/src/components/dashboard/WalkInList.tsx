import React, { useEffect, useState, useRef, useCallback } from "react";
import api from "../../utils/api";
import { useSocket } from "../../context/SocketContext";

/* ─────────────────────────────────────────
   Constants
───────────────────────────────────────── */
const VEHICLE_ICONS: Record<string, string> = {
  twoWheeler: "2W",
  fourWheeler: "4W",
  heavyWheeler: "HV",
};

const STATUS_FILTERS = [
  "all",
  "active",
  "accepted",
  "completed",
  "overdue",
  "cancelled",
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];
type SortKey = "checkin" | "checkout" | "created";

type ModalType = "none" | "fine-breakdown" | "fine-qr" | "otp" | "collect";
interface ActiveModal {
  type: ModalType;
  bookingId: string;
}

interface FineState {
  overdueHours: number;
  ratePerHour: number;
  lateHourCharge: number;
  lateFeeConfig: number;
  penaltyCharge: number;
  totalFineAmount: number;
  qrImage: string;
  qrId: string;
  paymentUrl?: string;
  expiresAt: number;
  qrCountdown: number;
  loadingBreakdown: boolean;
  loadingQr: boolean;
  error: string;
  finePaid: boolean;
}

const defaultFine = (): FineState => ({
  overdueHours: 0,
  ratePerHour: 0,
  lateHourCharge: 0,
  lateFeeConfig: 0,
  penaltyCharge: 0,
  totalFineAmount: 0,
  qrImage: "",
  qrId: "",
  paymentUrl: "",
  expiresAt: 0,
  qrCountdown: 0,
  loadingBreakdown: false,
  loadingQr: false,
  error: "",
  finePaid: false,
});

interface OtpState {
  sending: boolean;
  sent: boolean;          // OTP dispatched to customer's phone
  otp: string;            // what operator types in
  verifying: boolean;
  verified: boolean;
  error: string;
  resending: boolean;
}
const defaultOtp = (): OtpState => ({
  sending: false,
  sent: false,
  otp: "",
  verifying: false,
  verified: false,
  error: "",
  resending: false,
});

interface CollectState {
  loading: boolean;
  chargeData?: any;
  qrImage?: string;
  qrId?: string;
  paymentUrl?: string;
  expiresAt?: number;
  qrCountdown: number;
  loadingQr: boolean;
  error?: string;
  endTime?: string;
}

const defaultCollect = (): CollectState => ({
  loading: false,
  chargeData: undefined,
  qrImage: undefined,
  qrId: undefined,
  paymentUrl: undefined,
  expiresAt: undefined,
  qrCountdown: 0,
  loadingQr: false,
  error: undefined,
  endTime: undefined,
});

/* ═══════════════════════════════════════════════════ */
const WalkInList = () => {
  const socket = useSocket();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("checkin");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [searchQuery, setSearchQuery] = useState<string>("");

  const calendarDays = React.useMemo(() => {
    const days = [];
    const base = new Date(selectedDate);
    // Center a 31-day window on selectedDate (15 days before and 15 days after)
    for (let i = -15; i <= 15; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      days.push(d);
    }
    return days;
  }, [selectedDate]);

  const activeDayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll active day into center of scroll container smoothly
    activeDayRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedDate]);

  const [modal, setModal] = useState<ActiveModal>({ type: "none", bookingId: "" });
  const [fineMap, setFineMap] = useState<Record<string, FineState>>({});
  const [otpMap, setOtpMap] = useState<Record<string, OtpState>>({});
  const [collectMap, setCollectMap] = useState<Record<string, CollectState>>({});
  const qrTimers = useRef<Record<string, ReturnType<typeof setInterval>>>({});
  const otpInputRef = useRef<HTMLInputElement>(null);
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [editPhoneValue, setEditPhoneValue] = useState("");
  const [savingPhoneId, setSavingPhoneId] = useState<string | null>(null);

  const handleStartEditPhone = (b: any) => {
    setEditingPhoneId(b._id);
    setEditPhoneValue(b.contactNumber || "");
  };

  const handleSavePhone = async (bookingId: string) => {
    if (!editPhoneValue || editPhoneValue.trim().length < 10) {
      alert("Please enter a valid 10-digit mobile number");
      return;
    }

    try {
      setSavingPhoneId(bookingId);
      const res = await api.put(`/booking/${bookingId}/contact-number`, {
        contactNumber: editPhoneValue.trim()
      });

      if (res.data?.success || res.status === 200) {
        setBookings(prev => prev.map(b => b._id === bookingId ? { ...b, contactNumber: editPhoneValue.trim() } : b));
        setEditingPhoneId(null);
        // Automatically dispatch fresh OTP to updated contact number & display input
        sendOtp(bookingId, "checkout", true);
      }
    } catch (err: any) {
      console.error("Error updating phone:", err);
      alert(err.response?.data?.message || "Failed to update phone number");
    } finally {
      setSavingPhoneId(null);
    }
  };

  /* ── fetch ── */
  const fetchBookings = useCallback(async () => {
    try {
      const res = await api.get("/booking/provider-bookings");
      const walkins = (res.data.bookings ?? []).filter(
        (b: any) => b.bookingType === "walkin"
      );
      // setBookings(walkins);
      setBookings(walkins);

      // auto show input for walkin cash active bookings
      const initialOtpState: any = {};

      walkins.forEach((b: any) => {
        if (
          b.bookingType === "walkin" &&
          b.paymentMode !== "pay_out" &&
          b.status === "active"
        ) {
          initialOtpState[b._id] = {
            ...defaultOtp(),
            sent: true // important
          };
        }
      });

      setOtpMap(prev => ({
        ...prev,
        ...initialOtpState
      }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
    return () => { Object.values(qrTimers.current).forEach(clearInterval); };
  }, []);

  /* ── socket ── */
  useEffect(() => {
    if (!socket) return;
    const handler = (data: any) => {
      const updated = data?.booking;
      if (!updated || updated.bookingType !== "walkin") return;
      setBookings((prev) => prev.map((b) => (b._id === updated._id ? updated : b)));
      if (updated.paymentStatus === "paid") {
        setModal((m) => m.bookingId === updated._id ? { type: "none", bookingId: "" } : m);
        if (qrTimers.current[updated._id]) clearInterval(qrTimers.current[updated._id]);
      }
      if (updated.paymentMode !== "pay_out" && updated.status === "active") {
        patchOtp(updated._id, { sent: true });
      }
      if (updated.overdueFinePaid === true && updated.status === "active") {
        setFineMap((prev) => ({
          ...prev,
          [updated._id]: { ...(prev[updated._id] ?? defaultFine()), finePaid: true, loadingQr: false },
        }));
        setModal((m) => m.bookingId === updated._id ? { type: "none", bookingId: "" } : m);
        if (qrTimers.current[updated._id]) clearInterval(qrTimers.current[updated._id]);
      }
    };
    if (!socket) return;
    socket.on("booking-updated", handler);
    return () => socket.off("booking-updated", handler);
  }, [socket]);

  /* ── fine helpers ── */
  const patchFine = (id: string, patch: Partial<FineState>) =>
    setFineMap((prev) => ({ ...prev, [id]: { ...(prev[id] ?? defaultFine()), ...patch } }));

  const calcOverdueHours = (endTimeIso: string) =>
    Math.max(1, Math.ceil((Date.now() - new Date(endTimeIso).getTime()) / 3600000));

  const openFineBreakdown = async (b: any) => {
    const id = b._id;
    patchFine(id, { loadingBreakdown: true, error: "" });
    setModal({ type: "fine-breakdown", bookingId: id });
    try {
      const cr = await api.post("/payment/charge-fee", {
        bookingId: id,
        parkingSpaceId: b.parkingSpace?._id ?? b.parkingSpace,
      });
      const data = cr.data.data;
      const overdueHours = calcOverdueHours(b.endTime);
      const ratePerHour = b.pricePerHour ?? 0;
      const lateHourCharge = parseFloat((overdueHours * ratePerHour).toFixed(2));
      const penaltyCharge = data.fees?.lateFee?.finalAmount ?? 0;
      const totalFineAmount = parseFloat((lateHourCharge + penaltyCharge).toFixed(2));
      patchFine(id, { loadingBreakdown: false, overdueHours, ratePerHour, lateHourCharge, lateFeeConfig: penaltyCharge, penaltyCharge, totalFineAmount });
    } catch (err: any) {
      patchFine(id, { loadingBreakdown: false, error: err?.response?.data?.message ?? "Failed to calculate fine." });
    }
  };

  const patchCollect = (id: string, patch: Partial<CollectState>) =>
    setCollectMap((prev) => ({ ...prev, [id]: { ...(prev[id] ?? defaultCollect()), ...patch } }));

  const openCollect = async (b: any) => {
    const id = b._id;
    const nowIso = new Date().toISOString();
    patchCollect(id, { loading: true, error: undefined, endTime: nowIso });
    setModal({ type: "collect", bookingId: id });
    try {
      const cr = await api.post("/payment/charge-fee", {
        bookingId: id,
        parkingSpaceId: b.parkingSpace?._id ?? b.parkingSpace,
        endTime: nowIso,
      });
      patchCollect(id, { loading: false, chargeData: cr.data.data });
    } catch (err: any) {
      patchCollect(id, { loading: false, error: err?.response?.data?.message ?? "Failed to calculate charges." });
    }
  };

  const generateCollectQr = async (id: string) => {
    patchCollect(id, { loadingQr: true, error: undefined });
    try {
      const payload: any = { bookingId: id };
      const endTime = collectMap[id]?.endTime;
      if (endTime) payload.endTime = endTime;
      const res = await api.post('/payment/create-qr', payload);
      const expiresAt: number = res.data.expiresAt * 1000;
      if (qrTimers.current[id]) clearInterval(qrTimers.current[id]);
      const tick = () => {
        const rem = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        patchCollect(id, { qrCountdown: rem });
        if (rem <= 0 && qrTimers.current[id]) clearInterval(qrTimers.current[id]);
      };
      tick();
      qrTimers.current[id] = setInterval(tick, 1000);
      patchCollect(id, { loadingQr: false, qrImage: res.data.qrImage, qrId: res.data.qrId ?? "", paymentUrl: res.data.paymentUrl, expiresAt });
    } catch (err: any) {
      patchCollect(id, { loadingQr: false, error: err?.response?.data?.message ?? "QR generation failed." });
    }
  };

  const recordCashPayment = async (id: string) => {
    try {
      const endTime = collectMap[id]?.endTime;
      if (endTime) await api.post(`/payment/cash-payment/${id}`, { endTime });
      else await api.post(`/payment/cash-payment/${id}`);
      closeModal();
      fetchBookings();
    } catch (err: any) {
      patchCollect(id, { error: err?.response?.data?.message ?? 'Failed to record cash payment.' });
    }
  };

  const generateFineQr = async (id: string) => {
    const fs = fineMap[id];
    if (!fs || fs.totalFineAmount <= 0) return;
    patchFine(id, { loadingQr: true, error: "" });
    setModal({ type: "fine-qr", bookingId: id });
    try {
      const res = await api.post("/payment/create-fine-qr", { bookingId: id, fineAmount: fs.totalFineAmount });
      const expiresAt: number = res.data.expiresAt * 1000;
      if (qrTimers.current[id]) clearInterval(qrTimers.current[id]);
      const tick = () => {
        const rem = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        setFineMap((prev) => ({ ...prev, [id]: { ...(prev[id] ?? defaultFine()), qrCountdown: rem } }));
        if (rem <= 0 && qrTimers.current[id]) clearInterval(qrTimers.current[id]);
      };
      tick();
      qrTimers.current[id] = setInterval(tick, 1000);
      patchFine(id, { loadingQr: false, qrImage: res.data.qrImage, qrId: res.data.qrId ?? "", paymentUrl: res.data.paymentUrl, expiresAt });
    } catch (err: any) {
      patchFine(id, { loadingQr: false, error: err?.response?.data?.message ?? "QR generation failed." });
      setModal({ type: "fine-breakdown", bookingId: id });
    }
  };

  /* ── OTP helpers ── */
  const patchOtp = (id: string, patch: Partial<OtpState>) =>
    setOtpMap((prev) => ({ ...prev, [id]: { ...(prev[id] ?? defaultOtp()), ...patch } }));

  const openOtpModal = (id: string) => {
    setModal({ type: "otp", bookingId: id });
  };

  /* Send OTP — also focuses input after success */
  const sendOtp = async (id: string, type: "checkin" | "checkout", isResend = false) => {
    patchOtp(id, { sending: !isResend, resending: isResend, error: "", ...(isResend ? { otp: "" } : {}) });
    try {
      await api.post(`/booking/seller/${id}/otp/send${isResend ? '?resend=true' : ''}`);
      patchOtp(id, { sending: false, resending: false, sent: true });
      // auto-focus OTP input box
      setTimeout(() => otpInputRef.current?.focus(), 80);
    } catch (err: any) {
      patchOtp(id, { sending: false, resending: false, error: err?.response?.data?.message ?? "Failed to send OTP." });
    }
  };

  const verifyOtp = async (id: string, type: "checkin" | "checkout") => {
    const os = otpMap[id];
    if (!os?.otp || os.otp.length < 4) return;
    patchOtp(id, { verifying: true, error: "" });
    try {
      await api.post(`/booking/seller/${id}/checkout-otp/verify`, { otp: os.otp });
      patchOtp(id, { verifying: false, verified: true });
      setModal({ type: "none", bookingId: "" });
      fetchBookings();
    } catch (err: any) {
      patchOtp(id, { verifying: false, error: err?.response?.data?.message ?? "Invalid OTP." });
    }
  };

  /* ── format helpers ── */
  const fmtTime = (iso?: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return (
      d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) +
      " · " +
      d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    );
  };
  const fmtSecs = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const formatForDateTimeLocal = (iso?: string) => {
    const d = iso ? new Date(iso) : new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
  };

  const statusCls = (s: string) =>
    ({ active: "pill-active", accepted: "pill-accepted", cancelled: "pill-cancelled", completed: "pill-completed", overdue: "pill-overdue" }[s] ?? "pill-pending");

  const payInfo = (method: string | null, status: string) => {
    if (method === "cash") return { label: "Cash", cls: "pay-cash" };
    if (method === "razorpay") return { label: "Online", cls: "pay-online" };
    return { label: status === "paid" ? "Paid" : "Unpaid", cls: status === "paid" ? "pay-online" : "pay-pending" };
  };

  /* ── derived ── */
  const filtered = bookings
    .filter((b) => {
      // 1. Search Query Filter (vehicleNumber, customerName/user name, contactNumber/user phone, vehicleModel, parkingSpaceTitle)
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const vehicleNum = (b.vehicleNumber || "").toLowerCase();
        const custName = (b.customerName || b.user?.name || "").toLowerCase();
        const phone = (b.contactNumber || b.user?.phone || "").toLowerCase();
        const model = (b.vehicleModel || "").toLowerCase();
        const spaceTitle = (b.parkingSpaceTitle || b.parkingSpace?.title || "").toLowerCase();

        const matches =
          vehicleNum.includes(query) ||
          custName.includes(query) ||
          phone.includes(query) ||
          model.includes(query) ||
          spaceTitle.includes(query);

        if (!matches) return false;
      }

      // 2. Status Filter
      if (filter !== "all" && b.status !== filter) return false;

      // 3. Date Filter (enforce when search query is empty)
      if (!searchQuery.trim()) {
        const bDate = b.startTime ? new Date(b.startTime) : new Date(b.createdAt);
        const isSameDate = (
          bDate.getDate() === selectedDate.getDate() &&
          bDate.getMonth() === selectedDate.getMonth() &&
          bDate.getFullYear() === selectedDate.getFullYear()
        );
        if (!isSameDate) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (sortKey === "checkin") return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      if (sortKey === "checkout") return new Date(a.endTime).getTime() - new Date(b.endTime).getTime();
      return new Date(b.createdAt ?? b.startTime).getTime() - new Date(a.createdAt ?? a.startTime).getTime();
    });

  const counts = STATUS_FILTERS.reduce(
    (acc, f) => {
      const statusBookings = bookings.filter((b) => {
        if (searchQuery.trim()) {
          const query = searchQuery.trim().toLowerCase();
          const vehicleNum = (b.vehicleNumber || "").toLowerCase();
          const custName = (b.customerName || b.user?.name || "").toLowerCase();
          const phone = (b.contactNumber || b.user?.phone || "").toLowerCase();
          const model = (b.vehicleModel || "").toLowerCase();
          const spaceTitle = (b.parkingSpaceTitle || b.parkingSpace?.title || "").toLowerCase();

          const matches =
            vehicleNum.includes(query) ||
            custName.includes(query) ||
            phone.includes(query) ||
            model.includes(query) ||
            spaceTitle.includes(query);

          if (!matches) return false;
        } else {
          const bDate = b.startTime ? new Date(b.startTime) : new Date(b.createdAt);
          const matchesDate = (
            bDate.getDate() === selectedDate.getDate() &&
            bDate.getMonth() === selectedDate.getMonth() &&
            bDate.getFullYear() === selectedDate.getFullYear()
          );
          if (!matchesDate) return false;
        }
        return f === "all" ? true : b.status === f;
      });
      return { ...acc, [f]: statusBookings.length };
    },
    {} as Record<string, number>
  );

  const modalBooking = bookings.find((b) => b._id === modal.bookingId);
  const modalFine = fineMap[modal.bookingId] ?? defaultFine();
  const modalOtp = otpMap[modal.bookingId] ?? defaultOtp();
  const modalCollect = collectMap[modal.bookingId] ?? defaultCollect();
  const modalOtpType: "checkout" = "checkout";
  const closeModal = () => setModal({ type: "none", bookingId: "" });

  /* ═══════════════════════ RENDER ═══════════════════════ */
  if (loading)
    return (
      <div className="min-h-[300px] flex flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400">
        <div className="w-10 h-10 border-[3px] border-gray-200 dark:border-gray-700 border-t-teal-500 rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading walk-in bookings…</span>
      </div>
    );

  return (
    <div className="space-y-5">

      {/* Top bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-500/20 flex-shrink-0">
            <span className="text-white text-lg">🚶</span>
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-gray-900 dark:text-gray-100 dark:text-white flex items-center gap-2">
              Walk-in Bookings
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-900/50">{filtered.length}</span>
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-400 font-semibold">Sort:</span>
          {(["checkin", "checkout", "created"] as SortKey[]).map((k) => (
            <button
              key={k}
              onClick={() => setSortKey(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                sortKey === k
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-teal-300"
              }`}
            >
              {k === "checkin" ? "↓ Check-in" : k === "checkout" ? "↓ Check-out" : "↓ Created"}
            </button>
          ))}
        </div>
      </div>

      {/* Date Calendar Scroll & Picker */}
      <div className="flex items-center gap-3 w-full">
        <div className="flex-1 flex gap-3 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
          {calendarDays.map((d, index) => {
            const isActive = d.toDateString() === selectedDate.toDateString();
            return (
              <div
                key={index}
                ref={isActive ? activeDayRef : undefined}
                onClick={() => setSelectedDate(d)}
                className={`flex-shrink-0 w-[72px] py-3 px-1 rounded-xl border text-center cursor-pointer transition-all ${
                  isActive
                    ? "border-teal-500 bg-white dark:bg-gray-900 shadow-md shadow-teal-500/10 border-2"
                    : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/20"
                }`}
              >
                <span className={`block text-[10px] uppercase font-bold mb-1 ${ isActive ? 'text-teal-600 dark:text-teal-400' : 'text-gray-400' }`}>
                  {d.toLocaleDateString("en-US", { weekday: "short" })}
                </span>
                <span className={`block text-xl font-black leading-none ${ isActive ? 'text-teal-700 dark:text-teal-300' : 'text-gray-800 dark:text-gray-200' }`}>
                  {d.getDate()}
                </span>
                <span className="block text-[10px] text-gray-400 font-medium mt-0.5">
                  {d.toLocaleDateString("en-US", { month: "short" })}
                </span>
              </div>
            );
          })}
        </div>
        {/* Date picker trigger */}
        <div className="relative w-12 h-12 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 flex items-center justify-center cursor-pointer hover:border-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/20 transition-all flex-shrink-0" title="Select any date">
          <span className="text-xl pointer-events-none">📅</span>
          <input
            type="date"
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full rounded-xl"
            value={(() => {
              const yyyy = selectedDate.getFullYear();
              const mm = String(selectedDate.getMonth() + 1).padStart(2, "0");
              const dd = String(selectedDate.getDate()).padStart(2, "0");
              return `${yyyy}-${mm}-${dd}`;
            })()}
            onChange={(e) => {
              if (e.target.value) {
                const dateParts = e.target.value.split("-");
                if (dateParts.length === 3) {
                  setSelectedDate(new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2])));
                }
              }
            }}
          />
        </div>
      </div>

      {/* 🔍 Search Input Bar */}
      <div className="relative w-full">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 text-sm">
          🔍
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search walk-in bookings by vehicle number, customer name, mobile number..."
          className="w-full pl-10 pr-20 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 shadow-sm transition-all font-medium"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-xs font-bold text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors"
            title="Clear search"
          >
            ✕ Clear
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-all ${
              filter === f
                ? "bg-teal-600 text-white border-teal-600"
                : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-teal-300"
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)} ({counts[f]})
          </button>
        ))}
      </div>

      {/* Cards grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
            <div className="w-20 h-20 rounded-2xl bg-teal-50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/30 flex items-center justify-center mb-5 text-4xl">🔍</div>
            <h3 className="text-lg font-extrabold text-gray-800 dark:text-gray-200 mb-1.5">
              {searchQuery ? `No walk-in bookings match "${searchQuery}"` : `No Bookings on ${selectedDate.toLocaleDateString("en-US", { day: 'numeric', month: 'short' })}`}
            </h3>
            <p className="text-sm text-gray-400 max-w-xs leading-relaxed mb-3">
              {searchQuery
                ? "Try searching with a different vehicle number, customer name, or phone number."
                : selectedDate.toDateString() === new Date().toDateString()
                ? "Walk-in bookings for today will appear here once customers arrive."
                : "No walk-in bookings recorded for this date."}
            </p>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="px-4 py-2 bg-teal-600 text-white font-bold rounded-xl text-xs hover:bg-teal-700 transition-colors"
              >
                Clear Search Filter
              </button>
            )}
          </div>
        ) : (
          filtered.map((b) => {
            const isOverdue = b.status === "overdue";
            const isActive = b.status === "active";
            const isTerminal = b.status === "cancelled" || b.status === "completed";
            const finePaid = b.overdueFinePaid || (fineMap[b._id]?.finePaid ?? false);
            const otpDone = otpMap[b._id]?.verified ?? false;
            const pay = payInfo(b.paymentMethod, b.paymentStatus);
            const showCollectFine = isOverdue && !finePaid;
            const isCheckout = isActive || (isOverdue && finePaid);
            const isPayInWalkin = b.bookingType === 'walkin' && b.paymentMode !== 'pay_out';
            const showOtp =
              !isTerminal &&
              (!isOverdue || finePaid) &&
              !otpDone &&
              (b.bookingType !== 'walkin' || (isPayInWalkin && isCheckout));

            const statusColors: Record<string, string> = {
              active:    "border-l-green-500 bg-green-50/30 dark:bg-green-950/10",
              accepted:  "border-l-blue-500 bg-blue-50/30 dark:bg-blue-950/10",
              completed: "border-l-gray-400",
              overdue:   "border-l-amber-500 bg-amber-50/30 dark:bg-amber-950/10",
              cancelled: "border-l-red-500 bg-red-50/20 dark:bg-red-950/10",
            };
            const pillColors: Record<string, string> = {
              active:    "bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400",
              accepted:  "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400",
              completed: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
              overdue:   "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400",
              cancelled: "bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400",
              pending:   "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400",
            };

            return (
              <div key={b._id} className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 dark:border-gray-800 border-l-4 rounded-xl flex flex-col gap-3 p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all ${ statusColors[b.status] || "border-l-gray-300" } ${ isOverdue && !finePaid ? "ring-1 ring-red-300 dark:ring-red-900" : "" }`}>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-gray-900 dark:text-gray-100 dark:text-white truncate">{b.customerName || b.user?.name}</div>
                    <div className="text-xs text-gray-400 font-semibold tracking-wide mt-0.5">{(b.vehicleNumber ?? "").toUpperCase()} · {VEHICLE_ICONS[b.vehicleType] ?? b.vehicleType}</div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide flex-shrink-0 ${ pillColors[b.status] || pillColors.pending }`}>{b.status}</span>
                </div>

                {/* Meta info */}
                <div className="space-y-1">
                  <div className="flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400"><span className="flex-shrink-0">📍</span><span className="truncate">{b.parkingSpaceTitle}</span></div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                    <span className="flex-shrink-0">📞</span>
                    {editingPhoneId === b._id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={editPhoneValue}
                          onChange={e => setEditPhoneValue(e.target.value.replace(/\D/g, "").slice(0, 10))}
                          className="w-28 px-2 py-0.5 border border-green-400 rounded text-xs text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 outline-none font-mono"
                          placeholder="10-digit phone"
                          autoFocus
                        />
                        <button
                          onClick={() => handleSavePhone(b._id)}
                          disabled={savingPhoneId === b._id}
                          className="px-2 py-0.5 bg-green-600 hover:bg-green-700 text-white rounded text-[10px] font-bold"
                        >
                          {savingPhoneId === b._id ? "..." : "Save"}
                        </button>
                        <button
                          onClick={() => setEditingPhoneId(null)}
                          className="px-1.5 py-0.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded text-[10px] font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-gray-800 dark:text-gray-200">{b.contactNumber || '—'}</span>
                        <button
                          onClick={() => handleStartEditPhone(b)}
                          title="Edit Mobile Number"
                          className="text-xs text-gray-400 hover:text-green-600 transition-colors p-0.5"
                        >
                          ✏️ Edit
                        </button>
                        {b.contactNumber && !isTerminal && (
                          <button
                            onClick={() => sendOtp(b._id, 'checkout', true)}
                            disabled={otpMap[b._id]?.resending}
                            title="Resend OTP to this mobile number"
                            className="text-[10px] px-2 py-0.5 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400 hover:bg-teal-100 border border-teal-200 dark:border-teal-900 rounded font-bold transition-all disabled:opacity-50"
                          >
                            {otpMap[b._id]?.resending ? "Sending..." : "📲 Resend OTP"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {b.vehicleModel && <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"><span>🚘</span><span>{b.vehicleModel}</span></div>}
                  <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"><span>▶</span><span>{fmtTime(b.startTime)}</span></div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"><span>■</span><span>{fmtTime(b.endTime)}</span></div>
                  {b.startedAt && <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400"><span>✓</span><span>In: {fmtTime(b.startedAt)}</span></div>}
                </div>

                <hr className="border-gray-100 dark:border-gray-800" />

                {/* Price row */}
                <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-800/50 rounded-xl px-3 py-2">
                  <span className="text-base font-black text-gray-900 dark:text-gray-100 dark:text-white">₹{b.totalPrice?.toFixed(2)}</span>
                  <div className="flex gap-1.5 items-center flex-wrap">
                    <span className="text-[9px] text-gray-400 border border-gray-200 dark:border-gray-700 px-1.5 py-0.5 rounded uppercase tracking-wider">{b.bookingType}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-lg ${ pay.cls === 'pay-cash' ? 'bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-400' : pay.cls === 'pay-online' ? 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400' : 'bg-yellow-100 dark:bg-yellow-950/30 text-yellow-700 dark:text-yellow-400' }`}>{pay.label}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2">
                  {showCollectFine && (
                    <>
                      <div className="text-xs font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-lg px-3 py-2 text-center">⚠ Overdue — fine pending</div>
                      <button className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors" onClick={() => openFineBreakdown(b)}>Collect Fine</button>
                    </>
                  )}
                  {b.bookingType === 'walkin' && b.paymentStatus !== 'paid' && !isTerminal && (
                    <button className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors" onClick={() => openCollect(b)}>
                      Collect Payment
                    </button>
                  )}
                  {showOtp && (
                    !otpMap[b._id]?.sent ? (
                      <button
                        className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors"
                        onClick={() => sendOtp(b._id, 'checkout')}
                      >
                        Send Checkout OTP
                      </button>
                    ) : (
                      <div className="flex gap-2 flex-wrap">
                        <input
                          value={otpMap[b._id]?.otp || ""}
                          onChange={(e) => patchOtp(b._id, { otp: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                          placeholder="Enter OTP"
                          maxLength={6}
                          className="flex-1 min-w-[100px] px-3 py-2.5 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-base font-black tracking-[6px] text-center outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400/20 bg-white dark:bg-gray-900 dark:bg-gray-800 text-gray-900 dark:text-gray-100 dark:text-white font-mono transition-all"
                        />
                        <button
                          className="px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors"
                          onClick={() => verifyOtp(b._id, 'checkout')}
                        >
                          Verify
                        </button>
                        <button
                          className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-8000 hover:bg-gray-600 text-white text-xs font-bold transition-colors disabled:opacity-40"
                          disabled={otpMap[b._id]?.resending}
                          onClick={() => sendOtp(b._id, 'checkout', true)}
                        >
                          {otpMap[b._id]?.resending ? "Sending..." : "Resend"}
                        </button>
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL OVERLAY */}
      {modal.type !== "none" && modalBooking && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 backdrop-blur-sm" style={{backgroundColor:'rgba(0,0,0,0.55)'}} onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="bg-white dark:bg-gray-900 dark:bg-gray-950 rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>

            {/* ── FINE BREAKDOWN ── */}
            {modal.type === "fine-breakdown" && (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 dark:bg-gray-950 z-10">
                  <p className="text-base font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">⚠ Fine Breakdown</p>
                  <button onClick={closeModal} className="w-8 h-8 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-red-50 hover:border-red-300 hover:text-red-500 transition-colors text-sm">✕</button>
                </div>
                <div className="p-5">
                  <div className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 mb-5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">{modalBooking.customerName || modalBooking.user?.name}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{(modalBooking.vehicleNumber ?? "").toUpperCase()} · {modalBooking.vehicleModel || "—"}</div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 uppercase">overdue</span>
                  </div>

                  {modalFine.loadingBreakdown ? (
                    <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 py-6">
                      <div className="w-5 h-5 border-2 border-gray-200 dark:border-gray-700 border-t-teal-500 rounded-full animate-spin" /> Calculating fine…
                    </div>
                  ) : modalFine.error ? (
                    <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">⚠ {modalFine.error}</div>
                  ) : (
                    <>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-3">Charge breakdown</div>
                      <table className="w-full text-sm">
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {[
                            [`Overdue duration`, `${modalFine.overdueHours} hr${modalFine.overdueHours !== 1 ? "s" : ""}`],
                            [`Rate per hour`, `₹${modalFine.ratePerHour.toFixed(2)}`],
                            [`Late hours charge`, `₹${modalFine.lateHourCharge.toFixed(2)}`],
                            ...(modalFine.penaltyCharge > 0 ? [[`Penalty charge`, `₹${modalFine.penaltyCharge.toFixed(2)}`]] : []),
                          ].map(([label, val]) => (
                            <tr key={label}><td className="py-2.5 text-gray-500 dark:text-gray-400">{label}</td><td className="py-2.5 text-right font-bold text-gray-800 dark:text-gray-200">{val}</td></tr>
                          ))}
                          <tr className="border-t-2 border-red-200 dark:border-red-900">
                            <td className="pt-3 text-base font-bold text-red-600 dark:text-red-400">Total Fine</td>
                            <td className="pt-3 text-right text-xl font-black text-red-600 dark:text-red-400">₹{modalFine.totalFineAmount.toFixed(2)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </>
                  )}
                </div>
                {!modalFine.loadingBreakdown && !modalFine.error && (
                  <div className="flex gap-3 px-5 pb-5 pt-3 border-t border-gray-100 dark:border-gray-800 sticky bottom-0 bg-white dark:bg-gray-900 dark:bg-gray-950">
                    <button className="flex-1 py-3 rounded-xl border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-400 text-sm font-bold hover:bg-teal-50 dark:hover:bg-teal-950/20 transition-colors" onClick={closeModal}>Cancel</button>
                    <button
                      className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-bold transition-colors"
                      disabled={modalFine.totalFineAmount <= 0}
                      onClick={() => generateFineQr(modal.bookingId)}
                    >
                      Proceed to Payment →
                    </button>
                  </div>
                )}
              </>
            )}

            {/* ── FINE QR ── */}
            {modal.type === "fine-qr" && (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 dark:bg-gray-950 z-10">
                  <p className="text-base font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">Scan to Pay Fine</p>
                  <button onClick={closeModal} className="w-8 h-8 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-red-50 hover:border-red-300 hover:text-red-500 transition-colors text-sm">✕</button>
                </div>
                <div className="p-5">
                  {modalFine.loadingQr ? (
                    <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 py-6"><div className="w-5 h-5 border-2 border-gray-200 dark:border-gray-700 border-t-teal-500 rounded-full animate-spin" /> Generating QR…</div>
                  ) : modalFine.error ? (
                    <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">⚠ {modalFine.error}</div>
                  ) : (
                    <>
                      <div className="text-center mb-5">
                        <div className="text-xs text-gray-400 mb-1">Amount to collect</div>
                        <div className="text-4xl font-black text-gray-900 dark:text-gray-100 dark:text-white tracking-tight">₹{modalFine.totalFineAmount.toFixed(2)}</div>
                        <div className="text-xs text-gray-400 mt-1">Ask customer to scan with any UPI app</div>
                      </div>
                      {modalFine.qrCountdown > 0 ? (
                        <>
                          <div className="flex flex-col items-center gap-3">
                            <img src={modalFine.qrImage} alt="Fine QR" className="w-52 h-52 object-contain rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 mx-auto block" />
                            {modalFine.paymentUrl && (
                              <a
                                href={modalFine.paymentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-md transition-all inline-flex items-center gap-1.5"
                              >
                                <span>🌐</span> Open Payment Page
                              </a>
                            )}
                          </div>
                          <div className="text-center mb-3 mt-3">
                            <div className={`text-3xl font-black tracking-widest tabular-nums ${ modalFine.qrCountdown <= 60 ? 'text-red-600 animate-pulse' : 'text-teal-600 dark:text-teal-400' }`}>⏱ {fmtSecs(modalFine.qrCountdown)}</div>
                            <div className="text-xs text-gray-400 mt-1">{modalFine.qrCountdown <= 60 ? "⚠ QR expiring soon!" : `QR valid for ${fmtSecs(modalFine.qrCountdown)}`}</div>
                          </div>
                          <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 rounded-xl px-4 py-3 text-xs text-blue-700 dark:text-blue-400 leading-relaxed">💡 Payment is confirmed automatically via webhook. Checkout option will appear on this card once fine is paid.</div>
                        </>
                      ) : (
                        <div className="text-center py-8 text-sm font-bold text-red-600 dark:text-red-400">⛔ QR Expired — regenerate below</div>
                      )}
                    </>
                  )}
                </div>
                <div className="flex gap-3 px-5 pb-5 pt-3 border-t border-gray-100 dark:border-gray-800 sticky bottom-0 bg-white dark:bg-gray-900 dark:bg-gray-950">
                  <button className="flex-1 py-3 rounded-xl border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-400 text-sm font-bold hover:bg-teal-50 dark:hover:bg-teal-950/20 transition-colors" onClick={() => setModal({ type: "fine-breakdown", bookingId: modal.bookingId })}>← Back</button>
                  {modalFine.qrCountdown <= 0 && !modalFine.loadingQr && (
                    <button className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors" onClick={() => generateFineQr(modal.bookingId)}>🔄 New QR</button>
                  )}
                </div>
              </>
            )}

            {/* ── COLLECT PAYMENT ── */}
            {modal.type === "collect" && (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 dark:bg-gray-950 z-10">
                  <p className="text-base font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">Collect Payment</p>
                  <button onClick={closeModal} className="w-8 h-8 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-red-50 hover:border-red-300 hover:text-red-500 transition-colors text-sm">✕</button>
                </div>
                <div className="p-5 space-y-4">
                  {modalBooking.paymentMode === 'pay_out' && (
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-2">Checkout time</label>
                      <input
                        type="datetime-local"
                        value={formatForDateTimeLocal(modalCollect.endTime)}
                        onChange={(e) => {
                          const iso = new Date(e.target.value).toISOString();
                          patchCollect(modal.bookingId, { endTime: iso, loading: true });
                          api.post('/payment/charge-fee', { bookingId: modal.bookingId, parkingSpaceId: modalBooking.parkingSpace?._id ?? modalBooking.parkingSpace, endTime: iso })
                            .then(r => patchCollect(modal.bookingId, { loading: false, chargeData: r.data.data }))
                            .catch(err => patchCollect(modal.bookingId, { loading: false, error: err?.response?.data?.message ?? 'Failed to calculate charges.' }));
                        }}
                        className="w-full px-4 py-2.5 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 bg-white dark:bg-gray-900 dark:bg-gray-800 text-gray-900 dark:text-gray-100 dark:text-white transition-all"
                      />
                    </div>
                  )}
                  {modalCollect.loading ? (
                    <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 py-4"><div className="w-5 h-5 border-2 border-gray-200 dark:border-gray-700 border-t-teal-500 rounded-full animate-spin" /> Calculating amount…</div>
                  ) : modalCollect.error ? (
                    <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">⚠ {modalCollect.error}</div>
                  ) : (
                    <>
                      <div className="text-center">
                        <div className="text-xs text-gray-400 mb-1">Amount to collect</div>
                        <div className="text-4xl font-black text-gray-900 dark:text-gray-100 dark:text-white tracking-tight">₹{(modalCollect.chargeData?.summary?.finalAmount ?? 0).toFixed(2)}</div>
                        <div className="text-xs text-gray-400 mt-1">Session will start now and amount is calculated up to configured end.</div>
                      </div>
                      {modalCollect.chargeData && (
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {[
                              [`Base Price`, `₹${(modalCollect.chargeData.baseAmount ?? 0).toFixed(2)}`],
                              ...(modalCollect.chargeData.fees?.convenienceFee?.finalAmount > 0 ? [[`Convenience Fee`, `₹${modalCollect.chargeData.fees.convenienceFee.finalAmount.toFixed(2)}`]] : []),
                              ...(modalCollect.chargeData.fees?.handlingFee?.finalAmount > 0 ? [[`Handling Fee`, `₹${modalCollect.chargeData.fees.handlingFee.finalAmount.toFixed(2)}`]] : []),
                              ...(modalCollect.chargeData.fees?.lateFee?.finalAmount > 0 ? [[`Late Fee`, `₹${modalCollect.chargeData.fees.lateFee.finalAmount.toFixed(2)}`]] : []),
                              ...(modalCollect.chargeData.summary?.gstAmount > 0 ? [[`GST (${modalCollect.chargeData.summary.gstPercent}%)`, `₹${modalCollect.chargeData.summary.gstAmount.toFixed(2)}`]] : []),
                            ].map(([label, val]) => (
                              <tr key={label}><td className="py-2 text-gray-500 dark:text-gray-400">{label}</td><td className="py-2 text-right font-bold text-gray-800 dark:text-gray-200">{val}</td></tr>
                            ))}
                            <tr className="border-t-2 border-teal-200 dark:border-teal-900">
                              <td className="pt-3 font-bold text-gray-800 dark:text-gray-200">Total Payable</td>
                              <td className="pt-3 text-right text-lg font-black text-teal-700 dark:text-teal-400">₹{(modalCollect.chargeData.summary?.finalAmount ?? 0).toFixed(2)}</td>
                            </tr>
                          </tbody>
                        </table>
                      )}
                      {modalCollect.qrCountdown && modalCollect.qrCountdown > 0 ? (
                        <>
                          <div className="flex flex-col items-center gap-3">
                            <img src={modalCollect.qrImage} alt="Collect QR" className="w-52 h-52 object-contain rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 mx-auto block" />
                            {modalCollect.paymentUrl && (
                              <a
                                href={modalCollect.paymentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-md transition-all inline-flex items-center gap-1.5"
                              >
                                <span>🌐</span> Open Payment Page
                              </a>
                            )}
                          </div>
                          <div className="text-center mt-3">
                            <div className={`text-3xl font-black tracking-widest tabular-nums ${ (modalCollect.qrCountdown ?? 0) <= 60 ? 'text-red-600 animate-pulse' : 'text-teal-600 dark:text-teal-400' }`}>⏱ {fmtSecs(modalCollect.qrCountdown ?? 0)}</div>
                          </div>
                        </>
                      ) : (
                        <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 rounded-xl px-4 py-3 text-xs text-blue-700 dark:text-blue-400">You can generate a QR or mark cash collected.</div>
                      )}
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 px-5 pb-5 pt-3 border-t border-gray-100 dark:border-gray-800 sticky bottom-0 bg-white dark:bg-gray-900 dark:bg-gray-950">
                  <button className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-800 transition-colors" onClick={closeModal}>Cancel</button>
                  <button className="flex-1 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-sm font-bold transition-colors" onClick={() => generateCollectQr(modal.bookingId)} disabled={modalCollect.loading || modalCollect.loadingQr}>Generate QR</button>
                  <button className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white text-sm font-bold transition-colors" onClick={() => recordCashPayment(modal.bookingId)} disabled={modalCollect.loading}>Mark Cash Collected</button>
                </div>
              </>
            )}

            {/* ══════════════════════════════════════
                OTP MODAL
                Two sections always visible:
                1. Send OTP row (with resend)
                2. Input field + Verify button
            ══════════════════════════════════════ */}
            {modal.type === "otp" && (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 dark:bg-gray-950 z-10">
                  <p className="text-base font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">
                    {modalOtpType === "checkin" ? "✅ Check-in OTP" : "🚪 Checkout OTP"}
                  </p>
                  <button onClick={closeModal} className="w-8 h-8 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-red-50 hover:border-red-300 hover:text-red-500 transition-colors text-sm">✕</button>
                </div>

                <div className="p-5 space-y-5">
                  {/* Customer card */}
                  <div className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3">
                    <div className="text-sm font-extrabold text-gray-900 dark:text-gray-100 dark:text-white mb-1">{modalBooking.customerName || modalBooking.user?.name}</div>
                    <div className="flex gap-4 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
                      <span>📱 {modalBooking.contactNumber}</span>
                      <span>🚘 {(modalBooking.vehicleNumber ?? "").toUpperCase()}</span>
                    </div>
                  </div>

                  {/* Send OTP section */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-500 dark:text-gray-400 flex-1 leading-relaxed">
                        {!modalOtp.sent
                          ? `Send a ${modalOtpType === "checkin" ? "check-in" : "checkout"} OTP to the customer's mobile.`
                          : `OTP sent to ${modalBooking.contactNumber}.`}
                      </span>
                      {!modalOtp.sent ? (
                        <button
                          className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex-shrink-0 transition-colors disabled:opacity-50 ${ modalOtpType === "checkout" ? "bg-green-600 hover:bg-green-700" : "bg-teal-600 hover:bg-teal-700" }`}
                          disabled={modalOtp.sending}
                          onClick={() => sendOtp(modal.bookingId, modalOtpType)}
                        >
                          {modalOtp.sending ? "Sending…" : "Send OTP"}
                        </button>
                      ) : (
                        <button
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gray-50 dark:bg-gray-8000 hover:bg-gray-600 flex-shrink-0 transition-colors disabled:opacity-50"
                          disabled={modalOtp.resending}
                          onClick={() => sendOtp(modal.bookingId, modalOtpType, true)}
                        >
                          {modalOtp.resending ? "Sending…" : "Resend"}
                        </button>
                      )}
                    </div>
                    {modalOtp.sent && (
                      <div className="flex items-center gap-2 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 rounded-xl px-3 py-2 text-xs text-green-700 dark:text-green-400 font-semibold">
                        ✅ OTP sent successfully — ask the customer to share it with you.
                      </div>
                    )}
                    {!modalOtp.sent && modalOtp.error && (
                      <div className="text-xs text-red-600 dark:text-red-400">⚠ {modalOtp.error}</div>
                    )}
                  </div>

                  {/* OTP input */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-gray-600 dark:text-gray-400 dark:text-gray-300 uppercase tracking-wider">Enter OTP shared by customer</div>
                    <input
                      ref={otpInputRef}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="· · · · · ·"
                      value={modalOtp.otp}
                      disabled={modalOtp.verifying || !modalOtp.sent}
                      onChange={(e) => patchOtp(modal.bookingId, { otp: e.target.value.replace(/\D/g, "").slice(0, 6), error: "" })}
                      onKeyDown={(e) => { if (e.key === "Enter" && modalOtp.otp.length >= 4 && modalOtp.sent) verifyOtp(modal.bookingId, modalOtpType); }}
                      className={`w-full px-4 py-4 text-3xl font-black tracking-[14px] text-center border-2 rounded-xl outline-none font-mono transition-all bg-white dark:bg-gray-900 dark:bg-gray-800 text-gray-900 dark:text-gray-100 dark:text-white disabled:bg-gray-50 dark:bg-gray-800 dark:disabled:bg-gray-800/50 disabled:text-gray-400 ${ modalOtp.otp.length > 0 ? 'border-teal-400 ring-2 ring-teal-400/20' : 'border-gray-200 dark:border-gray-700 focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20' }`}
                    />
                    {!modalOtp.sent && <div className="text-xs text-gray-400 text-center">Send OTP first, then enter the code here</div>}
                    {modalOtp.sent && modalOtp.otp.length === 0 && <div className="text-xs text-gray-400 text-center">Type the 6-digit OTP the customer tells you</div>}
                    {modalOtp.error && modalOtp.sent && <div className="text-xs text-red-600 dark:text-red-400 text-center">⚠ {modalOtp.error}</div>}
                  </div>
                </div>

                <div className="flex gap-3 px-5 pb-5 pt-3 border-t border-gray-100 dark:border-gray-800 sticky bottom-0 bg-white dark:bg-gray-900 dark:bg-gray-950">
                  <button className="flex-1 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-700 transition-colors" onClick={closeModal}>Close</button>
                  <button
                    className={`flex-1 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-40 transition-colors ${ modalOtpType === "checkout" ? "bg-green-600 hover:bg-green-700" : "bg-teal-600 hover:bg-teal-700" }`}
                    disabled={!modalOtp.sent || modalOtp.otp.length < 4 || modalOtp.verifying}
                    onClick={() => verifyOtp(modal.bookingId, modalOtpType)}
                  >
                    {modalOtp.verifying ? "Verifying…" : `✅ Verify & ${modalOtpType === "checkin" ? "Check-in" : "Checkout"}`}
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  );
};

export default WalkInList;
