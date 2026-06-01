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
  expiresAt: undefined,
  qrCountdown: 0,
  loadingQr: false,
  error: undefined,
  endTime: undefined,
});

/* ═══════════════════════════════════════════════════ */
const WalkInList = () => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("checkin");
  const [modal, setModal] = useState<ActiveModal>({ type: "none", bookingId: "" });
  const [fineMap, setFineMap] = useState<Record<string, FineState>>({});
  const [otpMap, setOtpMap] = useState<Record<string, OtpState>>({});
  const [collectMap, setCollectMap] = useState<Record<string, CollectState>>({});
  const qrTimers = useRef<Record<string, ReturnType<typeof setInterval>>>({});
  const otpInputRef = useRef<HTMLInputElement>(null);
  const socket = useSocket();

  /* ── fetch ── */
  const fetchBookings = useCallback(async () => {
    try {
      const res = await api.get("/booking//provider-bookings");
      const walkins = (res.data.bookings ?? []).filter(
        (b: any) => b.bookingType === "walkin"
      );
      // setBookings(walkins);
      setBookings(walkins);

// auto show input for walkin cash active bookings
const initialOtpState:any = {};

walkins.forEach((b:any)=>{
 if(
   b.bookingType==="walkin" &&
   b.paymentMode !== "pay_out" &&
   b.status==="active"
 ){
   initialOtpState[b._id]={
      ...defaultOtp(),
      sent:true // important
   };
 }
});

setOtpMap(prev=>({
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
      patchCollect(id, { loadingQr: false, qrImage: res.data.qrImage, qrId: res.data.qrId ?? "", expiresAt });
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
      patchFine(id, { loadingQr: false, qrImage: res.data.qrImage, qrId: res.data.qrId ?? "", expiresAt });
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
      await api.post(`/booking/seller/${id}/otp/send`);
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
    .filter((b) => filter === "all" || b.status === filter)
    .sort((a, b) => {
      if (sortKey === "checkin") return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      if (sortKey === "checkout") return new Date(a.endTime).getTime() - new Date(b.endTime).getTime();
      return new Date(b.createdAt ?? b.startTime).getTime() - new Date(a.createdAt ?? a.startTime).getTime();
    });

  const counts = STATUS_FILTERS.reduce(
    (acc, f) => ({ ...acc, [f]: f === "all" ? bookings.length : bookings.filter((b) => b.status === f).length }),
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
      <div className="wl-root">
        <div className="wl-spinner-wrap"><div className="wl-spinner" /><span>Loading walk-in bookings…</span></div>
      </div>
    );

  return (
    <div className="wl-root">
      <style>{`
        *{box-sizing:border-box;}
        .wl-root{font-family:'Segoe UI',system-ui,sans-serif;padding:20px 24px 40px;max-width:1280px;margin:0 auto;color:#111827;}
        .wl-spinner-wrap{display:flex;align-items:center;gap:10px;padding:48px;color:#6b7280;font-size:14px;}
        .wl-spinner{width:18px;height:18px;border:2.5px solid #e5e7eb;border-top-color:#4f46e5;border-radius:50%;animation:wl-spin .7s linear infinite;flex-shrink:0;display:inline-block;}
        @keyframes wl-spin{to{transform:rotate(360deg);}}

        /* topbar */
        .wl-topbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;}
        .wl-heading{font-size:22px;font-weight:800;margin:0;display:flex;align-items:center;gap:10px;color:#111827;}
        .wl-cnt{font-size:12px;padding:3px 10px;border-radius:20px;background:#eff6ff;color:#4f46e5;border:1px solid #c7d2fe;font-weight:700;}
        .wl-sort{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
        .wl-sort-lbl{font-size:12px;color:#9ca3af;font-weight:600;}
        .wl-sort-btn{padding:6px 12px;border-radius:8px;border:1.5px solid #e5e7eb;background:#fff;color:#6b7280;font-size:12px;cursor:pointer;font-family:inherit;transition:all .12s;font-weight:500;}
        .wl-sort-btn:hover{border-color:#c7d2fe;color:#4f46e5;background:#f5f3ff;}
        .wl-sort-btn.on{border-color:#4f46e5;color:#fff;background:#4f46e5;font-weight:700;}

        /* filter tabs */
        .wl-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:20px;}
        .wl-tab{padding:6px 16px;border-radius:20px;border:1.5px solid #e5e7eb;background:#fff;color:#6b7280;font-size:13px;cursor:pointer;font-family:inherit;transition:all .12s;font-weight:500;}
        .wl-tab:hover{border-color:#a5b4fc;color:#4f46e5;}
        .wl-tab.on{background:#4f46e5;color:#fff;border-color:#4f46e5;font-weight:700;}

        /* grid */
        .wl-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;}
        @media(max-width:1100px){.wl-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
        @media(max-width:780px){.wl-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
        @media(max-width:480px){.wl-grid{grid-template-columns:1fr;}}
        .wl-empty{grid-column:1/-1;text-align:center;padding:3rem;color:#9ca3af;font-size:14px;}

        /* card */
        .wl-card{background:#fff;border:1.5px solid #e5e7eb;border-left:4px solid #e5e7eb;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;transition:box-shadow .15s,transform .15s;}
        .wl-card:hover{box-shadow:0 4px 18px rgba(0,0,0,.08);transform:translateY(-1px);}
        .wl-card.card-overdue{border-color:#fca5a5;border-left-color:#dc2626;}
        .card-s-active{border-left-color:#16a34a !important;}
        .card-s-accepted{border-left-color:#3b82f6 !important;}
        .card-s-completed{border-left-color:#9ca3af !important;}
        .card-s-overdue{border-left-color:#f59e0b !important;}
        .card-s-cancelled{border-left-color:#ef4444 !important;}
        .wl-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:6px;}
        .wl-name{font-size:15px;font-weight:800;color:#111827;line-height:1.2;}
        .wl-veh{font-size:11px;color:#9ca3af;margin-top:3px;font-weight:600;letter-spacing:.3px;}
        .wl-divider{border:none;border-top:1px solid #f3f4f6;margin:2px 0;}
        .status-pill{font-size:10px;padding:3px 9px;border-radius:10px;white-space:nowrap;font-weight:800;letter-spacing:.3px;}
        .pill-active{background:#dcfce7;color:#15803d;}
        .pill-accepted{background:#dbeafe;color:#1d4ed8;}
        .pill-cancelled{background:#fee2e2;color:#b91c1c;}
        .pill-completed{background:#f3f4f6;color:#4b5563;}
        .pill-overdue{background:#fef9c3;color:#92400e;}
        .pill-pending{background:#dbeafe;color:#1d4ed8;}
        .wl-meta{display:flex;flex-direction:column;gap:4px;}
        .wl-meta-row{font-size:11px;color:#6b7280;display:flex;align-items:flex-start;gap:6px;line-height:1.4;}
        .wl-meta-icon{flex-shrink:0;width:14px;text-align:center;font-size:11px;margin-top:1px;}
        .wl-price-row{display:flex;align-items:center;justify-content:space-between;gap:6px;background:#f9fafb;border-radius:9px;padding:8px 10px;}
        .wl-price{font-size:16px;font-weight:800;color:#111827;}
        .wl-badges{display:flex;gap:4px;align-items:center;flex-wrap:wrap;}
        .wl-type-tag{font-size:9px;color:#6b7280;border:1px solid #e5e7eb;padding:2px 6px;border-radius:5px;text-transform:uppercase;letter-spacing:.4px;background:#fff;}
        .pay-badge{font-size:9px;padding:2px 8px;border-radius:8px;font-weight:800;}
        .pay-cash{background:#dcfce7;color:#15803d;}
        .pay-pending{background:#fef9c3;color:#92400e;}
        .pay-online{background:#dbeafe;color:#1d4ed8;}
        .wl-card-actions{display:flex;flex-direction:column;gap:6px;margin-top:2px;}
        .wl-act-btn{width:100%;padding:9px 10px;border-radius:9px;border:none;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;transition:all .12s;letter-spacing:.2px;}
        .wl-act-btn:disabled{opacity:.4;cursor:not-allowed;}
        .wl-act-btn-red{background:#dc2626;color:#fff;}
        .wl-act-btn-red:hover:not(:disabled){background:#b91c1c;}
        .wl-act-btn-indigo{background:#4f46e5;color:#fff;}
        .wl-act-btn-indigo:hover:not(:disabled){background:#4338ca;}
        .wl-act-btn-green{background:#16a34a;color:#fff;}
        .wl-act-btn-green:hover:not(:disabled){background:#15803d;}
        .wl-verified-tag{font-size:11px;color:#16a34a;font-weight:700;text-align:center;padding:4px 0;display:flex;align-items:center;justify-content:center;gap:4px;}
        .wl-overdue-warn{font-size:11px;color:#92400e;background:#fef9c3;border:1px solid #fde047;border-radius:8px;padding:6px 10px;text-align:center;font-weight:700;}

        /* otp inline (inside card) */
        .otp-inline{flex:1;padding:9px 10px;border:1.5px solid #e5e7eb;border-radius:8px;font-size:17px;font-weight:800;letter-spacing:6px;text-align:center;outline:none;font-family:monospace;transition:border .15s;background:#fff;color:#111827;}
        .otp-inline:focus{border-color:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.08);}
        .otp-inline-wrap{display:flex;gap:8px;align-items:center;flex-wrap:wrap;width:100%;min-width:0;}
        .otp-inline-wrap .otp-inline{min-width:150px;}
        .otp-inline-action{width:auto!important;min-width:82px;padding:8px 12px!important;flex:0 0 auto;}

        /* ═══ MODAL ═══ */
        .wl-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px);}
        .wl-modal{background:#fff;border-radius:18px;width:100%;max-width:440px;max-height:92vh;overflow-y:auto;box-shadow:0 24px 64px rgba(0,0,0,.22);}
        .wl-modal-header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px 14px;border-bottom:1px solid #f3f4f6;position:sticky;top:0;background:#fff;z-index:1;}
        .wl-modal-title{font-size:16px;font-weight:800;color:#111827;margin:0;}
        .wl-modal-close{width:30px;height:30px;border-radius:50%;border:1.5px solid #e5e7eb;background:#f9fafb;color:#6b7280;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;font-family:inherit;flex-shrink:0;transition:all .12s;}
        .wl-modal-close:hover{background:#fee2e2;border-color:#fca5a5;color:#dc2626;}
        .wl-modal-body{padding:20px;}
        .wl-modal-footer{padding:14px 20px 18px;border-top:1px solid #f3f4f6;display:flex;gap:8px;position:sticky;bottom:0;background:#fff;}
        .wl-mf-btn{flex:1;padding:12px;border-radius:10px;border:none;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;transition:all .12s;}
        .wl-mf-btn:disabled{opacity:.45;cursor:not-allowed;}
        .wl-mf-red{background:#dc2626;color:#fff;}
        .wl-mf-red:hover:not(:disabled){background:#b91c1c;}
        .wl-mf-indigo{background:#4f46e5;color:#fff;}
        .wl-mf-indigo:hover:not(:disabled){background:#4338ca;}
        .wl-mf-green{background:#16a34a;color:#fff;}
        .wl-mf-green:hover:not(:disabled){background:#15803d;}
        .wl-mf-outline{background:#fff;color:#4f46e5;border:1.5px solid #c7d2fe;}
        .wl-mf-outline:hover:not(:disabled){background:#eef2ff;}
        .wl-mf-gray{background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;}
        .wl-mf-gray:hover:not(:disabled){background:#e5e7eb;}

        /* fine modal */
        .fine-customer-card{background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:8px;}
        .fine-cname{font-size:14px;font-weight:800;color:#111827;}
        .fine-cveh{font-size:11px;color:#6b7280;margin-top:3px;}
        .fine-section-lbl{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.8px;color:#9ca3af;margin-bottom:12px;}
        .fine-table{width:100%;border-collapse:collapse;}
        .fine-table td{padding:9px 0;font-size:13px;color:#374151;border-bottom:1px solid #f3f4f6;vertical-align:middle;}
        .fine-table td:last-child{text-align:right;font-weight:700;color:#111827;white-space:nowrap;}
        .fine-table tr:last-child td{border-bottom:none;}
        .fine-total-row td{font-size:16px;font-weight:900;color:#dc2626;border-top:2px solid #fecaca !important;border-bottom:none !important;padding-top:12px !important;}
        .fine-loading{display:flex;align-items:center;gap:10px;font-size:13px;color:#6b7280;padding:24px 0;}
        .fine-err-box{background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px 14px;font-size:13px;color:#b91c1c;margin-bottom:4px;}

        /* QR modal */
        .qr-top{text-align:center;margin-bottom:18px;}
        .qr-amount-lbl{font-size:12px;color:#6b7280;margin-bottom:4px;}
        .qr-amount{font-size:34px;font-weight:900;color:#111827;letter-spacing:-1px;}
        .qr-sub{font-size:12px;color:#9ca3af;margin-top:4px;}
        .qr-img{width:214px;height:214px;object-fit:contain;border-radius:12px;border:1.5px solid #e5e7eb;background:#fff;display:block;margin:0 auto 16px;}
        .qr-timer-wrap{text-align:center;margin-bottom:8px;}
        .qr-countdown{font-size:32px;font-weight:900;color:#4f46e5;letter-spacing:3px;font-variant-numeric:tabular-nums;}
        .qr-countdown.urgent{color:#dc2626;animation:wl-blink 1s step-start infinite;}
        @keyframes wl-blink{50%{opacity:.25;}}
        .qr-timer-lbl{font-size:11px;color:#9ca3af;margin-top:3px;}
        .qr-expired{font-size:14px;font-weight:800;color:#dc2626;text-align:center;padding:24px 0;}
        .qr-info-box{font-size:11px;color:#1e40af;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px 14px;line-height:1.6;margin-top:14px;}

        /* ═══ OTP MODAL ═══ */
        .otp-customer-card{background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin-bottom:18px;}
        .otp-cname{font-size:15px;font-weight:800;color:#111827;margin-bottom:4px;}
        .otp-cmeta{font-size:12px;color:#6b7280;display:flex;gap:10px;flex-wrap:wrap;}

        /* Send OTP section */
        .otp-send-section{margin-bottom:20px;}
        .otp-send-row{display:flex;align-items:center;gap:10px;}
        .otp-send-desc{font-size:13px;color:#6b7280;flex:1;line-height:1.4;}
        .otp-send-btn{padding:9px 16px;border-radius:9px;border:none;background:#4f46e5;color:#fff;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;flex-shrink:0;transition:all .12s;}
        .otp-send-btn:disabled{opacity:.5;cursor:not-allowed;}
        .otp-send-btn:hover:not(:disabled){background:#4338ca;}
        .otp-send-btn.green{background:#16a34a;}
        .otp-send-btn.green:hover:not(:disabled){background:#15803d;}
        .otp-sent-notice{display:flex;align-items:center;gap:7px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:8px 12px;margin-top:8px;font-size:12px;color:#15803d;font-weight:700;}

        /* OTP input section */
        .otp-input-section{}
        .otp-input-lbl{font-size:11px;font-weight:800;color:#374151;text-transform:uppercase;letter-spacing:.7px;margin-bottom:8px;}
        .otp-input-row{display:flex;gap:8px;align-items:stretch;}
        .otp-input{flex:1;padding:14px 12px;font-size:28px;letter-spacing:14px;text-align:center;border:2px solid #e5e7eb;border-radius:12px;font-weight:800;outline:none;font-variant-numeric:tabular-nums;color:#111827;font-family:monospace;background:#fff;transition:border .15s;}
        .otp-input:focus{border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.08);}
        .otp-input.has-value{border-color:#4f46e5;}
        .otp-input:disabled{background:#f9fafb;color:#9ca3af;}
        .otp-verify-btn{padding:14px 18px;border-radius:12px;border:none;background:#16a34a;color:#fff;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;flex-shrink:0;transition:all .12s;min-width:90px;}
        .otp-verify-btn:disabled{opacity:.45;cursor:not-allowed;background:#9ca3af;}
        .otp-verify-btn:hover:not(:disabled){background:#15803d;}
        .otp-verify-btn.indigo{background:#4f46e5;}
        .otp-verify-btn.indigo:hover:not(:disabled){background:#4338ca;}
        .otp-err-row{margin-top:8px;font-size:12px;color:#b91c1c;display:flex;align-items:center;gap:5px;}
        .otp-hint{font-size:11px;color:#9ca3af;margin-top:6px;text-align:center;}

        /* resend row */
        .otp-resend-row{display:flex;align-items:center;justify-content:flex-end;margin-top:10px;}
        .otp-resend-btn{background:none;border:none;color:#4f46e5;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;padding:2px 0;text-decoration:underline;text-underline-offset:2px;}
        .otp-resend-btn:disabled{color:#9ca3af;cursor:not-allowed;text-decoration:none;}
      `}</style>

      {/* Top bar */}
      <div className="wl-topbar">
        <h2 className="wl-heading">
          Walk-in bookings
          <span className="wl-cnt">{filtered.length}</span>
        </h2>
        <div className="wl-sort">
          <span className="wl-sort-lbl">Sort:</span>
          {(["checkin", "checkout", "created"] as SortKey[]).map((k) => (
            <button key={k} className={`wl-sort-btn ${sortKey === k ? "on" : ""}`} onClick={() => setSortKey(k)}>
              {k === "checkin" ? "↓ Check-in" : k === "checkout" ? "↓ Check-out" : "↓ Created"}
            </button>
          ))}
        </div>
      </div>

      {/* Filter tabs */}
      <div className="wl-tabs">
        {STATUS_FILTERS.map((f) => (
          <button key={f} className={`wl-tab ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
            {f.charAt(0).toUpperCase() + f.slice(1)} ({counts[f]})
          </button>
        ))}
      </div>

      {/* Cards grid */}
      <div className="wl-grid">
        {filtered.length === 0 ? (
          <div className="wl-empty">No bookings for this filter.</div>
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

            return (
              <div key={b._id} className={`wl-card card-s-${b.status}${isOverdue && !finePaid ? " card-overdue" : ""}`}>
                <div className="wl-card-head">
                  <div>
                    <div className="wl-name">{b.customerName || b.user?.name}</div>
                    <div className="wl-veh">{(b.vehicleNumber ?? "").toUpperCase()} · {VEHICLE_ICONS[b.vehicleType] ?? b.vehicleType}</div>
                  </div>
                  <span className={`status-pill ${statusCls(b.status)}`}>{b.status}</span>
                </div>

                <div className="wl-meta">
                  <div className="wl-meta-row"><span className="wl-meta-icon">📍</span><span>{b.parkingSpaceTitle}</span></div>
                  <div className="wl-meta-row"><span className="wl-meta-icon">📞</span><span>{b.contactNumber}</span></div>
                  {b.vehicleModel && <div className="wl-meta-row"><span className="wl-meta-icon">🚘</span><span>{b.vehicleModel}</span></div>}
                  <div className="wl-meta-row"><span className="wl-meta-icon">▶</span><span>{fmtTime(b.startTime)}</span></div>
                  <div className="wl-meta-row"><span className="wl-meta-icon">■</span><span>{fmtTime(b.endTime)}</span></div>
                  {b.startedAt && <div className="wl-meta-row"><span className="wl-meta-icon">✓</span><span>In: {fmtTime(b.startedAt)}</span></div>}
                </div>

                <div className="wl-divider" />

                <div className="wl-price-row">
                  <span className="wl-price">₹{b.totalPrice?.toFixed(2)}</span>
                  <div className="wl-badges">
                    <span className="wl-type-tag">{b.bookingType}</span>
                    <span className={`pay-badge ${pay.cls}`}>{pay.label}</span>
                  </div>
                </div>

                <div className="wl-card-actions">
                  {showCollectFine && (
                    <>
                      <div className="wl-overdue-warn">⚠ Overdue — fine pending</div>
                      <button className="wl-act-btn wl-act-btn-red" onClick={() => openFineBreakdown(b)}>Collect Fine</button>
                    </>
                  )}
                  {b.bookingType === 'walkin' && b.paymentStatus !== 'paid' && !isTerminal && (
                    <>
                      <button className="wl-act-btn wl-act-btn-green" onClick={() => openCollect(b)}>
                        Collect Payment
                      </button>
                    </>
                  )}
{showOtp && (
<>
{!otpMap[b._id]?.sent ? (
<button
 className="wl-act-btn wl-act-btn-green"
 onClick={()=>sendOtp(b._id, 'checkout')}
>
Send Checkout OTP
</button>
) : (
<div className="otp-inline-wrap">
<input
 value={otpMap[b._id]?.otp || ""}
 onChange={(e)=>
   patchOtp(b._id,{otp:e.target.value.replace(/\D/g, "").slice(0, 6)})
 }
 placeholder="Enter OTP"
 maxLength={6}
className="otp-inline"
/>

<button
className="wl-act-btn wl-act-btn-green otp-inline-action"
onClick={()=>verifyOtp(b._id, 'checkout')}
>
Verify
</button>
<button
className="wl-act-btn otp-inline-action"
style={{background:"#6b7280",color:"#fff"}}
disabled={otpMap[b._id]?.resending}
onClick={()=>sendOtp(b._id, 'checkout', true)}
>
{otpMap[b._id]?.resending ? "Sending..." : "Resend"}
</button>
</div>
)}
</>
)}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ══════════════════════════
          MODAL OVERLAY
      ══════════════════════════ */}
      {modal.type !== "none" && modalBooking && (
        <div className="wl-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="wl-modal" onClick={(e) => e.stopPropagation()}>

            {/* ── FINE BREAKDOWN ── */}
            {modal.type === "fine-breakdown" && (
              <>
                <div className="wl-modal-header">
                  <p className="wl-modal-title">⚠ Fine Breakdown</p>
                  <button className="wl-modal-close" onClick={closeModal}>✕</button>
                </div>
                <div className="wl-modal-body">
                  <div className="fine-customer-card">
                    <div>
                      <div className="fine-cname">{modalBooking.customerName || modalBooking.user?.name}</div>
                      <div className="fine-cveh">{(modalBooking.vehicleNumber ?? "").toUpperCase()} · {modalBooking.vehicleModel || "—"}</div>
                    </div>
                    <span className="status-pill pill-overdue">overdue</span>
                  </div>

                  {modalFine.loadingBreakdown ? (
                    <div className="fine-loading"><div className="wl-spinner" /> Calculating fine…</div>
                  ) : modalFine.error ? (
                    <div className="fine-err-box">⚠ {modalFine.error}</div>
                  ) : (
                    <>
                      <div className="fine-section-lbl">Charge breakdown</div>
                      <table className="fine-table">
                        <tbody>
                          <tr>
                            <td>Overdue duration</td>
                            <td>{modalFine.overdueHours} hr{modalFine.overdueHours !== 1 ? "s" : ""}</td>
                          </tr>
                          <tr>
                            <td>Rate per hour</td>
                            <td>₹{modalFine.ratePerHour.toFixed(2)}</td>
                          </tr>
                          <tr>
                            <td>Late hours charge</td>
                            <td>₹{modalFine.lateHourCharge.toFixed(2)}</td>
                          </tr>
                          {modalFine.penaltyCharge > 0 && (
                            <tr>
                              <td>Penalty charge</td>
                              <td>₹{modalFine.penaltyCharge.toFixed(2)}</td>
                            </tr>
                          )}
                          <tr className="fine-total-row">
                            <td>Total Fine</td>
                            <td>₹{modalFine.totalFineAmount.toFixed(2)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </>
                  )}
                </div>
                {!modalFine.loadingBreakdown && !modalFine.error && (
                  <div className="wl-modal-footer">
                    <button className="wl-mf-btn wl-mf-outline" onClick={closeModal}>Cancel</button>
                    <button
                      className="wl-mf-btn wl-mf-red"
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
                <div className="wl-modal-header">
                  <p className="wl-modal-title">Scan to Pay Fine</p>
                  <button className="wl-modal-close" onClick={closeModal}>✕</button>
                </div>
                <div className="wl-modal-body">
                  {modalFine.loadingQr ? (
                    <div className="fine-loading"><div className="wl-spinner" /> Generating QR…</div>
                  ) : modalFine.error ? (
                    <div className="fine-err-box">⚠ {modalFine.error}</div>
                  ) : (
                    <>
                      <div className="qr-top">
                        <div className="qr-amount-lbl">Amount to collect</div>
                        <div className="qr-amount">₹{modalFine.totalFineAmount.toFixed(2)}</div>
                        <div className="qr-sub">Ask customer to scan with any UPI app</div>
                      </div>
                      {modalFine.qrCountdown > 0 ? (
                        <>
                          <img src={modalFine.qrImage} alt="Fine QR" className="qr-img" />
                          <div className="qr-timer-wrap">
                            <div className={`qr-countdown ${modalFine.qrCountdown <= 60 ? "urgent" : ""}`}>
                              ⏱ {fmtSecs(modalFine.qrCountdown)}
                            </div>
                            <div className="qr-timer-lbl">
                              {modalFine.qrCountdown <= 60 ? "⚠ QR expiring soon!" : `QR valid for ${fmtSecs(modalFine.qrCountdown)}`}
                            </div>
                          </div>
                          <div className="qr-info-box">
                            💡 Payment is confirmed automatically via webhook. Checkout option will appear on this card once fine is paid.
                          </div>
                        </>
                      ) : (
                        <div className="qr-expired">⛔ QR Expired — regenerate below</div>
                      )}
                    </>
                  )}
                </div>
                <div className="wl-modal-footer">
                  <button className="wl-mf-btn wl-mf-outline" onClick={() => setModal({ type: "fine-breakdown", bookingId: modal.bookingId })}>
                    ← Back
                  </button>
                  {modalFine.qrCountdown <= 0 && !modalFine.loadingQr && (
                    <button className="wl-mf-btn wl-mf-red" onClick={() => generateFineQr(modal.bookingId)}>
                      🔄 New QR
                    </button>
                  )}
                </div>
              </>
            )}

            {/* ── COLLECT PAYMENT ── */}
            {modal.type === "collect" && (
              <>
                <div className="wl-modal-header">
                  <p className="wl-modal-title">Collect Payment</p>
                  <button className="wl-modal-close" onClick={closeModal}>✕</button>
                </div>
                <div className="wl-modal-body">
                  {modalBooking.paymentMode === 'pay_out' && (
                    <div style={{marginBottom:12}}>
                      <label style={{display:'block',fontWeight:700,marginBottom:6}}>Checkout time</label>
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
                        className="wib-input"
                      />
                    </div>
                  )}
                  {modalCollect.loading ? (
                    <div className="fine-loading"><div className="wl-spinner" /> Calculating amount…</div>
                  ) : modalCollect.error ? (
                    <div className="fine-err-box">⚠ {modalCollect.error}</div>
                  ) : (
                    <>
                      {modalCollect.chargeData ? (
                        <div className="qr-top">
                          <div className="qr-amount-lbl">Amount to collect</div>
                          <div className="qr-amount">₹{(modalCollect.chargeData.summary?.finalAmount ?? 0).toFixed(2)}</div>
                          <div className="qr-sub">Session will start now and amount is calculated up to configured end.</div>
                          <div style={{ marginTop: 12 }}>
                            <table className="fine-table" style={{ width: '100%', marginTop: 8 }}>
                              <tbody>
                                <tr>
                                  <td>Base Price</td>
                                  <td>₹{(modalCollect.chargeData.baseAmount ?? 0).toFixed(2)}</td>
                                </tr>
                                {modalCollect.chargeData.fees?.convenienceFee?.finalAmount > 0 && (
                                  <tr>
                                    <td>Convenience Fee</td>
                                    <td>₹{modalCollect.chargeData.fees.convenienceFee.finalAmount.toFixed(2)}</td>
                                  </tr>
                                )}
                                {modalCollect.chargeData.fees?.handlingFee?.finalAmount > 0 && (
                                  <tr>
                                    <td>Handling Fee</td>
                                    <td>₹{modalCollect.chargeData.fees.handlingFee.finalAmount.toFixed(2)}</td>
                                  </tr>
                                )}
                                {modalCollect.chargeData.fees?.lateFee?.finalAmount > 0 && (
                                  <tr>
                                    <td>Late Fee</td>
                                    <td>₹{modalCollect.chargeData.fees.lateFee.finalAmount.toFixed(2)}</td>
                                  </tr>
                                )}
                                {modalCollect.chargeData.summary?.gstAmount > 0 && (
                                  <tr>
                                    <td>GST ({modalCollect.chargeData.summary.gstPercent}%)</td>
                                    <td>₹{modalCollect.chargeData.summary.gstAmount.toFixed(2)}</td>
                                  </tr>
                                )}
                                <tr className="fine-total-row">
                                  <td><strong>Total Payable</strong></td>
                                  <td><strong>₹{(modalCollect.chargeData.summary?.finalAmount ?? 0).toFixed(2)}</strong></td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : (
                        <div className="qr-top">
                          <div className="qr-amount-lbl">Amount to collect</div>
                          <div className="qr-amount">₹0.00</div>
                          <div className="qr-sub">Session will start now and amount is calculated up to configured end.</div>
                        </div>
                      )}
                      {modalCollect.qrCountdown && modalCollect.qrCountdown > 0 ? (
                        <>
                          <img src={modalCollect.qrImage} alt="Collect QR" className="qr-img" />
                          <div className="qr-timer-wrap">
                            <div className={`qr-countdown ${modalCollect.qrCountdown <= 60 ? "urgent" : ""}`}>
                              ⏱ {fmtSecs(modalCollect.qrCountdown)}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="qr-info-box">You can generate a QR or mark cash collected.</div>
                      )}
                    </>
                  )}
                </div>
                <div className="wl-modal-footer">
                  <button className="wl-mf-btn wl-mf-outline" onClick={closeModal}>Cancel</button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="wl-mf-btn" onClick={() => generateCollectQr(modal.bookingId)} disabled={modalCollect.loading || modalCollect.loadingQr}>
                      Generate QR
                    </button>
                    <button className="wl-mf-btn wl-mf-red" onClick={() => recordCashPayment(modal.bookingId)} disabled={modalCollect.loading}>
                      Mark Cash Collected
                    </button>
                  </div>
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
                <div className="wl-modal-header">
                  <p className="wl-modal-title">
                    {modalOtpType === "checkin" ? "✅ Check-in OTP" : "🚪 Checkout OTP"}
                  </p>
                  <button className="wl-modal-close" onClick={closeModal}>✕</button>
                </div>

                <div className="wl-modal-body">
                  {/* Customer card */}
                  <div className="otp-customer-card">
                    <div className="otp-cname">{modalBooking.customerName || modalBooking.user?.name}</div>
                    <div className="otp-cmeta">
                      <span>📱 {modalBooking.contactNumber}</span>
                      <span>🚘 {(modalBooking.vehicleNumber ?? "").toUpperCase()}</span>
                    </div>
                  </div>

                  {/* ── Section 1: Send OTP ── */}
                  <div className="otp-send-section">
                    <div className="otp-send-row">
                      <span className="otp-send-desc">
                        {!modalOtp.sent
                          ? `Send a ${modalOtpType === "checkin" ? "check-in" : "checkout"} OTP to the customer's mobile.`
                          : `OTP sent to ${modalBooking.contactNumber}.`}
                      </span>
                      {!modalOtp.sent ? (
                        <button
                          className={`otp-send-btn ${modalOtpType === "checkout" ? "green" : ""}`}
                          disabled={modalOtp.sending}
                          onClick={() => sendOtp(modal.bookingId, modalOtpType)}
                        >
                          {modalOtp.sending ? "Sending…" : "Send OTP"}
                        </button>
                      ) : (
                        <button
                          className="otp-send-btn"
                          style={{ background: "#6b7280" }}
                          disabled={modalOtp.resending}
                          onClick={() => sendOtp(modal.bookingId, modalOtpType, true)}
                        >
                          {modalOtp.resending ? "Sending…" : "Resend"}
                        </button>
                      )}
                    </div>

                    {/* Sent confirmation notice */}
                    {modalOtp.sent && (
                      <div className="otp-sent-notice">
                        <span>✅</span>
                        OTP sent successfully — ask the customer to share it with you.
                      </div>
                    )}

                    {/* Send error */}
                    {!modalOtp.sent && modalOtp.error && (
                      <div className="otp-err-row">⚠ {modalOtp.error}</div>
                    )}
                  </div>

                  {/* ── Section 2: OTP Input + Verify ── */}
                  <div className="otp-input-section">
                    <div className="otp-input-lbl">Enter OTP shared by customer</div>
                    <div className="otp-input-row">
                      <input
                        ref={otpInputRef}
                        className={`otp-input${modalOtp.otp.length > 0 ? " has-value" : ""}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="· · · · · ·"
                        value={modalOtp.otp}
                        disabled={modalOtp.verifying || !modalOtp.sent}
                        onChange={(e) =>
                          patchOtp(modal.bookingId, { otp: e.target.value.replace(/\D/g, "").slice(0, 6), error: "" })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && modalOtp.otp.length >= 4 && modalOtp.sent) {
                            verifyOtp(modal.bookingId, modalOtpType);
                          }
                        }}
                      />
                      {/* <button
                        className={`otp-verify-btn ${modalOtpType === "checkin" ? "indigo" : ""}`}
                        disabled={!modalOtp.sent || modalOtp.otp.length < 4 || modalOtp.verifying}
                        onClick={() => verifyOtp(modal.bookingId, modalOtpType)}
                      >
                        {modalOtp.verifying ? "…" : "Verify"}
                      </button> */}
                    </div>

                    {!modalOtp.sent && (
                      <div className="otp-hint">Send OTP first, then enter the code here</div>
                    )}

                    {modalOtp.sent && modalOtp.otp.length === 0 && (
                      <div className="otp-hint">Type the 6-digit OTP the customer tells you</div>
                    )}

                    {/* Verify error */}
                    {modalOtp.error && modalOtp.sent && (
                      <div className="otp-err-row">⚠ {modalOtp.error}</div>
                    )}
                  </div>
                </div>

                <div className="wl-modal-footer">
                  <button className="wl-mf-btn wl-mf-gray" onClick={closeModal}>Close</button>
                  <button
                    className={`wl-mf-btn ${modalOtpType === "checkout" ? "wl-mf-green" : "wl-mf-indigo"}`}
                    disabled={!modalOtp.sent || modalOtp.otp.length < 4 || modalOtp.verifying}
                    onClick={() => verifyOtp(modal.bookingId, modalOtpType)}
                  >
                    {modalOtp.verifying
                      ? "Verifying…"
                      : `✅ Verify & ${modalOtpType === "checkin" ? "Check-in" : "Checkout"}`}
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
