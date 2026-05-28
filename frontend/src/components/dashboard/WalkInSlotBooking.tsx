import React, { useEffect, useState, useRef } from "react";
import api from "../../utils/api";
import { useSocket } from "../../context/SocketContext";

const VEHICLE_LABELS: Record<string, string> = {
  twoWheeler: "2-Wheeler",
  fourWheeler: "4-Wheeler",
  heavyWheeler: "Heavy",
};
const VEHICLE_ICONS: Record<string, string> = {
  twoWheeler: "🛵",
  fourWheeler: "🚗",
  heavyWheeler: "🚛",
};

type Step = "form" | "charges" | "payment" | "qr" | "cash-otp" | "done";

const WalkInSlotBooking = ({ id }: { id: string }) => {
  /* ── space ── */
  const [space, setSpace] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  /* ── form ── */
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [vehicleType, setVehicleType] = useState("twoWheeler");
  const [pricingType, setPricingType] = useState("hourly");
  const [paymentMode, setPaymentMode] = useState<"pay_in" | "pay_out">("pay_in");
  const [contactNumber, setContactNumber] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [duration, setDuration] = useState(1);

  /* ── flow ── */
  const [step, setStep] = useState<Step>("form");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [bookingData, setBookingData] = useState<any>(null);
  const [chargeData, setChargeData] = useState<any>(null);
  const [loadingCharges, setLoadingCharges] = useState(false);

  /* ── QR ── */
  const [qrData, setQrData] = useState<any>(null);
  const [qrCountdown, setQrCountdown] = useState(0);
  const qrTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* ── Cash payment ── */
  const [cashLoading, setCashLoading] = useState(false);

  /* ── OTP — split into clear independent states ── */
  const [otpSending, setOtpSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);     // true = API call succeeded, SMS dispatched
  const [otpResending, setOtpResending] = useState(false);
  const [otpInput, setOtpInput] = useState("");       // what the operator types
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState("");       // send or verify error
  const otpInputRef = useRef<HTMLInputElement>(null);

  /* ── init ── */
  useEffect(() => { fetchSpace(); }, []);
  useEffect(() => {
    setSelectedSlot(null);
    const p = space?.pricing || {};
    const hasH = (p?.hourly?.[vehicleType]?.slabs?.length ?? 0) > 0;
    const hasD = !!p?.day?.[vehicleType];
    if (!hasH && hasD) setPricingType("day");
    else if (hasH) setPricingType("hourly");
  }, [vehicleType, space]);
  useEffect(() => () => { if (qrTimerRef.current) clearInterval(qrTimerRef.current); }, []);

  /* ── helpers ── */
  const fetchSpace = async () => {
    try {
      const res = await api.get(`/parking/${id}`);
      setSpace(res.data);
    } catch { setErrorMsg("Failed to load parking space."); }
    finally { setLoading(false); }
  };

  const totalSlots: number = space?.vehicleSpots?.[vehicleType] ?? 0;
  const availableSlots: number = space?.availableVehicleSpots?.[vehicleType] ?? 0;
  const bookedSlots = Math.max(0, totalSlots - availableSlots);
  const pricing = space?.pricing || {};
  const hasHourly = (pricing?.hourly?.[vehicleType]?.slabs?.length ?? 0) > 0;
  const hasDay = !!pricing?.day?.[vehicleType];
  const availablePricingTypes = [hasHourly && "hourly", hasDay && "day"].filter(Boolean) as string[];

  const getPricePreview = () => {
    if (pricingType === "hourly") {
      const slabs = pricing?.hourly?.[vehicleType]?.slabs ?? [];
      if (!slabs.length) return "N/A";
      const s = slabs[0];
      return s.type === "fixed" ? `₹${s.price} (first ${s.toHour}h)` : `₹${s.price}/hr`;
    }
    if (pricingType === "day") {
      const p = pricing?.day?.[vehicleType];
      return p ? `₹${p}/day` : "N/A";
    }
    return "N/A";
  };

  const getStartEndTime = () => {
    const start = new Date(Date.now() + 10 * 60 * 1000);
    const end = new Date(start);
    // For pay-out (collect at checkout) we only ask for start time; set end equal to start
    if (paymentMode === 'pay_out') {
      // end remains equal to start (charges will be recalculated at collection time)
    } else {
      if (pricingType === "hourly") end.setHours(start.getHours() + Number(duration));
      else end.setDate(start.getDate() + Number(duration));
    }
    return { startTime: start.toISOString(), endTime: end.toISOString() };
  };

  const fmtSecs = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  /* ── STEP 1: create booking ── */
  const handleBooking = async () => {
    setErrorMsg("");
    if (selectedSlot === null) return setErrorMsg("Please select a slot.");
    if (!contactNumber.trim()) return setErrorMsg("Mobile number is required.");
    if (!vehicleNumber.trim()) return setErrorMsg("Vehicle number is required.");
    if (duration < 1) return setErrorMsg("Duration must be at least 1.");
    if (!availablePricingTypes.includes(pricingType))
      return setErrorMsg(`${pricingType} pricing not available for ${VEHICLE_LABELS[vehicleType]}.`);

    const { startTime, endTime } = getStartEndTime();
    setSubmitting(true);
    try {
      const payload: any = {
        parkingSpaceId: id,
        mobileNumber: contactNumber.trim(),
        vehicleNumber: vehicleNumber.trim(),
        vehicleType,
        durationType: pricingType,
        paymentMode,
      };
      // For pay_out bookings we only send startTime (check-in); do not send hourly duration/endTime
      if (paymentMode === 'pay_out') payload.startTime = startTime;
      else { payload.startTime = startTime; payload.endTime = endTime; }

      const res = await api.post("/booking/seller/walk-in", payload);
      setBookingData(res.data);
      // For pay_in bookings calculate charges now; for pay_out defer calculation to provider collect flow
      if (paymentMode === 'pay_in') {
        setLoadingCharges(true);
        setStep("charges");
        try {
          const cr = await api.post("/payment/charge-fee", {
            bookingId: res.data.booking._id,
            parkingSpaceId: id,
          });
          setChargeData(cr.data.data);
        } catch (ce: any) {
          setErrorMsg(ce?.response?.data?.message || "Failed to calculate charges.");
        } finally { setLoadingCharges(false); }
      } else {
        // pay_out: reserved now, calculation happens at collection
        setChargeData(null);
        setLoadingCharges(false);
        setStep("charges");
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Booking failed. Try again.");
    } finally { setSubmitting(false); }
  };

  /* ── STEP 3a: QR ── */
  const handleQrPay = async () => {
    setErrorMsg("");
    const bookingId = bookingData?.booking?._id;
    if (!bookingId) return;
    try {
      const res = await api.post("/payment/create-qr", { bookingId });
      setQrData(res.data);
      if (qrTimerRef.current) clearInterval(qrTimerRef.current);
      const expiresAt: number = res.data.expiresAt * 1000;
      const tick = () => {
        const rem = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        setQrCountdown(rem);
        if (rem <= 0 && qrTimerRef.current) clearInterval(qrTimerRef.current);
      };
      tick();
      qrTimerRef.current = setInterval(tick, 1000);
      setStep("qr");
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "QR generation failed.");
    }
  };

  /* ── STEP 3b: Cash — navigate first, then OTP state is fresh ── */
  const handleCashPay = async () => {
    setErrorMsg("");
    setCashLoading(true);
    const bookingId = bookingData?.booking?._id;
    try {
      await api.post(`/payment/cash-payment/${bookingId}`);
      /* Reset all OTP state cleanly before entering the step */
      setOtpSent(true);
      setOtpSending(false);
      setOtpResending(false);
      setOtpInput("");
      setOtpError("");
      setStep("cash-otp");
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Cash payment failed.");
    } finally { setCashLoading(false); }
  };

  /* ── Send OTP (first time) ── */
  const handleSendOtp = async () => {
    setOtpError("");
    setOtpSending(true);
    const bookingId = bookingData?.booking?._id;
    try {
      await api.post(
 `/booking/seller/${bookingId}/checkout-otp/send`
);
      setOtpSent(true);
      /* auto-focus input so operator can type immediately */
      setTimeout(() => otpInputRef.current?.focus(), 80);
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Failed to send OTP.");
    } finally { setOtpSending(false); }
  };

  /* ── Resend OTP ── */
  const handleResendOtp = async () => {
    setOtpError("");
    setOtpResending(true);
    setOtpInput(""); // clear old value
    const bookingId = bookingData?.booking?._id;
    try {
      await api.post(`/booking/seller/${bookingId}/checkin-otp/send`);
      setOtpSent(true);
      setTimeout(() => otpInputRef.current?.focus(), 80);
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Failed to resend OTP.");
    } finally { setOtpResending(false); }
  };

  /* ── Verify OTP ── */
  const handleVerifyOtp = async () => {
    setOtpError("");
    if (!otpInput.trim()) return setOtpError("Enter OTP.");
    setOtpVerifying(true);
    const bookingId = bookingData?.booking?._id;
    try {
      await api.post(`/booking/seller/${bookingId}/checkout-otp/verify`, { otp: otpInput.trim() });
      setStep("done");
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Invalid OTP. Please try again.");
    } finally { setOtpVerifying(false); }
  };

  const resetAll = () => {
    setStep("form"); setBookingData(null); setChargeData(null); setQrData(null);
    setOtpSent(false); setOtpSending(false); setOtpResending(false);
    setOtpInput(""); setOtpError(""); setErrorMsg("");
    setSelectedSlot(null); setContactNumber("");
    setVehicleNumber(""); setPaymentMode("pay_in"); setDuration(1);
    fetchSpace();
  };

  /* ── Socket: QR payment auto-confirm ── */
  const socket = useSocket();
  useEffect(() => {
    if (!socket) return;
    if (!bookingData?.booking?._id) return;
    const bookingId = bookingData.booking._id;
    const handler = (data: any) => {
      const updated = data.booking;
      if (updated._id === bookingId && updated.paymentStatus === "paid") {
        if (qrTimerRef.current) clearInterval(qrTimerRef.current);
        setQrData((prev: any) => ({ ...prev, paid: true }));
        setStep("done");
      }
    };
    socket.on("booking-updated", handler);
    return () => socket.off("booking-updated", handler);
  }, [socket, bookingData]);

  /* ── guards ── */
  if (loading) return (
    <div className="wib-loading"><div className="wib-spinner" /><span>Loading space…</span></div>
  );
  if (!space) return <div className="wib-err-page">Parking space not found.</div>;

  const totalPayable = chargeData?.summary?.finalAmount ?? bookingData?.booking?.totalPrice;
  const bookingName = bookingData?.booking?.customerName || "Walk-in Customer";
  const bookingPhone = bookingData?.booking?.contactNumber || contactNumber;

  /* ════════════════════════════════════════════════════════ */
  return (
    <div className="wib-root">
      <style>{`
        *{box-sizing:border-box;}
        .wib-root{font-family:'Segoe UI',system-ui,sans-serif;padding:24px;max-width:780px;margin:0 auto;color:#1a1a2e;}
        .wib-loading{display:flex;align-items:center;gap:12px;padding:40px;color:#6b7280;}
        .wib-err-page{padding:40px;color:#991b1b;}
        .wib-spinner{width:20px;height:20px;border:3px solid #e5e7eb;border-top-color:#4f46e5;border-radius:50%;animation:spin .8s linear infinite;}
        @keyframes spin{to{transform:rotate(360deg);}}

        /* header */
        .wib-title{font-size:24px;font-weight:800;margin:0 0 4px;color:#111827;}
        .wib-addr{color:#6b7280;font-size:14px;margin:0 0 24px;display:flex;align-items:flex-start;gap:5px;}
        .wib-section-title{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:#9ca3af;margin:0 0 12px;}
        .wib-divider{border:none;border-top:1px solid #f3f4f6;margin:22px 0;}

        /* steps */
        .wib-steps{display:flex;align-items:center;gap:0;margin-bottom:30px;background:#f9fafb;border-radius:14px;padding:14px 20px;border:1px solid #f3f4f6;}
        .wib-step{display:flex;align-items:center;gap:8px;}
        .wib-step-circle{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;border:2px solid #e5e7eb;background:#fff;color:#9ca3af;transition:all .2s;}
        .wib-step-circle.active{background:#4f46e5;border-color:#4f46e5;color:#fff;box-shadow:0 0 0 4px rgba(79,70,229,.15);}
        .wib-step-circle.done{background:#16a34a;border-color:#16a34a;color:#fff;}
        .wib-step-label{font-size:12px;color:#9ca3af;font-weight:600;}
        .wib-step-label.active{color:#4f46e5;font-weight:800;}
        .wib-step-label.done{color:#16a34a;font-weight:700;}
        .wib-step-line{flex:1;height:3px;background:#e5e7eb;margin:0 8px;border-radius:2px;}
        .wib-step-line.done{background:linear-gradient(90deg,#16a34a,#4f46e5);}

        /* pills */
        .wib-pills{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:20px;}
        .wib-pill{padding:9px 18px;border-radius:20px;border:2px solid #e5e7eb;background:#fff;cursor:pointer;font-size:14px;font-weight:600;transition:all .15s;display:flex;align-items:center;gap:7px;box-shadow:0 1px 3px rgba(0,0,0,.04);}
        .wib-pill:hover{border-color:#a5b4fc;background:#f5f3ff;}
        .wib-pill.active{background:#4f46e5;color:#fff;border-color:#4f46e5;box-shadow:0 3px 8px rgba(79,70,229,.25);}
        .wib-pill.active-green{background:#16a34a;color:#fff;border-color:#16a34a;box-shadow:0 3px 8px rgba(22,163,74,.25);}
        .wib-pill.inactive{opacity:.4;cursor:not-allowed;pointer-events:none;}

        /* stats */
        .wib-stats{display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap;}
        .wib-stat{flex:1;min-width:90px;padding:14px 16px;border-radius:12px;text-align:center;font-weight:600;border:1px solid transparent;}
        .wib-stat-val{font-size:26px;display:block;font-weight:800;line-height:1.1;}
        .wib-stat-lbl{font-size:10px;text-transform:uppercase;letter-spacing:.5px;opacity:.75;font-weight:700;margin-top:2px;display:block;}
        .wib-stat.avail{background:#f0fdf4;color:#166534;border-color:#bbf7d0;}
        .wib-stat.booked{background:#fef2f2;color:#991b1b;border-color:#fca5a5;}
        .wib-stat.total{background:#eff6ff;color:#3730a3;border-color:#c7d2fe;}

        /* slot grid */
        .wib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:8px;margin-bottom:24px;}
        .wib-slot{height:46px;display:flex;align-items:center;justify-content:center;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid transparent;transition:all .15s;user-select:none;}
        .wib-slot.free{background:#f0fdf4;color:#166534;border-color:#bbf7d0;}
        .wib-slot.free:hover{background:#dcfce7;border-color:#4ade80;transform:scale(1.06);}
        .wib-slot.selected{background:#4f46e5;color:#fff;border-color:#4f46e5;box-shadow:0 3px 8px rgba(79,70,229,.3);}
        .wib-slot.taken{background:#fef2f2;color:#991b1b;border-color:#fca5a5;cursor:not-allowed;}

        /* price badge */
        .wib-price-badge{display:inline-flex;align-items:center;gap:6px;background:#fef9c3;color:#854d0e;border:1.5px solid #fde047;border-radius:10px;padding:6px 14px;font-size:13px;font-weight:700;margin-bottom:20px;}

        /* duration */
        .wib-duration{display:flex;align-items:center;gap:12px;margin-bottom:24px;}
        .wib-dur-btn{width:36px;height:36px;border-radius:10px;border:2px solid #e5e7eb;background:#fff;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;font-weight:800;color:#4f46e5;transition:all .15s;}
        .wib-dur-btn:hover{background:#eff6ff;border-color:#a5b4fc;}
        .wib-dur-val{font-size:20px;font-weight:800;min-width:32px;text-align:center;color:#111827;}
        .wib-dur-unit{font-size:14px;color:#6b7280;font-weight:500;}

        /* form */
        .wib-form{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:20px;}
        @media(max-width:500px){.wib-form{grid-template-columns:1fr;}}
        .wib-field{display:flex;flex-direction:column;gap:5px;}
        .wib-label{font-size:12px;font-weight:700;color:#374151;letter-spacing:.2px;}
        .wib-input{padding:11px 13px;border:1.5px solid #e5e7eb;border-radius:9px;font-size:14px;outline:none;transition:border .15s;width:100%;background:#fff;color:#111827;}
        .wib-input:focus{border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.07);}

        /* alerts */
        .wib-err{background:#fef2f2;color:#991b1b;border:1.5px solid #fca5a5;padding:12px 16px;border-radius:10px;font-size:13px;margin-bottom:16px;}
        .wib-ok{background:#f0fdf4;color:#166534;border:1.5px solid #bbf7d0;padding:12px 16px;border-radius:10px;font-size:13px;margin-bottom:16px;}
        .wib-info{background:#eff6ff;color:#1e40af;border:1.5px solid #bfdbfe;padding:12px 16px;border-radius:10px;font-size:13px;margin-bottom:16px;}

        /* buttons */
        .wib-btn{width:100%;padding:14px;border-radius:10px;border:none;font-size:15px;font-weight:800;cursor:pointer;transition:all .15s;letter-spacing:.2px;}
        .wib-btn:disabled{opacity:.5;cursor:not-allowed;}
        .wib-btn-indigo{background:linear-gradient(135deg,#4f46e5,#6d28d9);color:#fff;}
        .wib-btn-indigo:hover:not(:disabled){opacity:.9;}
        .wib-btn-green{background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;}
        .wib-btn-green:hover:not(:disabled){opacity:.9;}
        .wib-btn-gray{background:#6b7280;color:#fff;}
        .wib-btn-gray:hover:not(:disabled){background:#4b5563;}
        .wib-btn-outline{background:#fff;color:#4f46e5;border:2px solid #4f46e5;width:auto;padding:11px 22px;font-weight:700;}
        .wib-btn-outline:hover:not(:disabled){background:#eff6ff;}
        .wib-btn-sm{padding:10px 20px;border-radius:8px;border:none;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;}

        /* charge card */
        .wib-charge-card{background:#f9fafb;border:1.5px solid #e5e7eb;border-radius:14px;padding:20px;margin-bottom:20px;}
        .wib-charge-row{display:flex;justify-content:space-between;font-size:14px;padding:7px 0;color:#374151;border-bottom:1px solid #f3f4f6;}
        .wib-charge-row:last-of-type{border-bottom:none;}
        .wib-charge-total{display:flex;justify-content:space-between;font-size:18px;font-weight:900;color:#111827;border-top:2px solid #e5e7eb;margin-top:10px;padding-top:14px;}

        /* payment cards */
        .wib-pay-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:20px;}
        @media(max-width:480px){.wib-pay-grid{grid-template-columns:1fr;}}
        .wib-pay-card{padding:26px 18px;border-radius:16px;border:2px solid #e5e7eb;cursor:pointer;text-align:center;transition:all .2s;background:#fff;}
        .wib-pay-card:hover{border-color:#a5b4fc;background:#f5f3ff;transform:translateY(-3px);box-shadow:0 6px 18px rgba(79,70,229,.12);}
        .wib-pay-card.card-green:hover{border-color:#6ee7b7;background:#f0fdf4;box-shadow:0 6px 18px rgba(22,163,74,.12);}
        .wib-pay-card.inactive{opacity:.55;pointer-events:none;}
        .wib-pay-icon{font-size:38px;display:block;margin-bottom:10px;}
        .wib-pay-label{font-weight:800;font-size:16px;margin-bottom:5px;color:#111827;}
        .wib-pay-desc{font-size:12px;color:#6b7280;line-height:1.5;}

        /* QR */
        .wib-qr-box{text-align:center;padding:28px 20px;background:#f9fafb;border:1.5px solid #e5e7eb;border-radius:16px;margin-bottom:20px;}
        .wib-qr-amount{font-size:28px;font-weight:900;color:#111827;margin-bottom:5px;}
        .wib-qr-hint{font-size:13px;color:#6b7280;margin-bottom:20px;}
        .wib-qr-img{width:220px;height:220px;object-fit:contain;border-radius:12px;margin:0 auto 18px;display:block;border:2px solid #e5e7eb;background:#fff;}
        .wib-countdown{font-size:34px;font-weight:900;color:#4f46e5;letter-spacing:3px;font-variant-numeric:tabular-nums;}
        .wib-countdown.urgent{color:#dc2626;animation:blink 1s step-start infinite;}
        @keyframes blink{50%{opacity:.3;}}
        .wib-qr-expired{color:#dc2626;font-weight:800;font-size:16px;margin:12px 0;}

        /* amount pill */
        .wib-amount-pill{background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:12px;padding:14px 18px;font-size:16px;font-weight:800;color:#166534;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;}

        /* done */
        .wib-done{text-align:center;padding:52px 20px;}
        .wib-done-icon{font-size:72px;margin-bottom:18px;}
        .wib-done-title{font-size:28px;font-weight:900;margin-bottom:10px;color:#111827;}
        .wib-done-sub{color:#6b7280;font-size:15px;margin-bottom:32px;line-height:1.5;}

        /* ═══ OTP card (cash-otp step) ═══ */
        .wib-otp-card{background:#f9fafb;border:1.5px solid #e5e7eb;border-radius:16px;padding:22px;margin-bottom:20px;display:flex;flex-direction:column;gap:18px;}

        /* customer info row */
        .wib-otp-customer{background:#fff;border:1.5px solid #e5e7eb;border-radius:12px;padding:14px 18px;}
        .wib-otp-cname{font-size:15px;font-weight:800;color:#111827;margin-bottom:4px;}
        .wib-otp-cmeta{font-size:13px;color:#6b7280;}

        /* section: send otp */
        .wib-otp-send-section{display:flex;flex-direction:column;gap:10px;}
        .wib-otp-send-row{display:flex;align-items:center;gap:12px;}
        .wib-otp-send-desc{flex:1;font-size:13px;color:#6b7280;line-height:1.4;}
        .wib-otp-send-btn{padding:10px 20px;border-radius:9px;border:none;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;flex-shrink:0;transition:all .12s;}
        .wib-otp-send-btn:disabled{opacity:.5;cursor:not-allowed;}
        .wib-otp-send-btn-primary{background:#4f46e5;color:#fff;}
        .wib-otp-send-btn-primary:hover:not(:disabled){background:#4338ca;}
        .wib-otp-send-btn-gray{background:#6b7280;color:#fff;}
        .wib-otp-send-btn-gray:hover:not(:disabled){background:#4b5563;}
        .wib-otp-sent-notice{display:flex;align-items:center;gap:7px;background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:9px;padding:9px 14px;font-size:13px;color:#15803d;font-weight:700;}

        /* section: enter otp */
        .wib-otp-enter-section{display:flex;flex-direction:column;gap:8px;}
        .wib-otp-enter-label{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.7px;color:#374151;}
        .wib-otp-enter-row{display:flex;gap:10px;align-items:stretch;}
        .wib-otp-input{flex:1;padding:14px 10px;font-size:28px;letter-spacing:12px;text-align:center;border:2px solid #e5e7eb;border-radius:12px;font-weight:800;outline:none;font-variant-numeric:tabular-nums;color:#111827;background:#fff;font-family:monospace;transition:border .15s;}
        .wib-otp-input:focus{border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.07);}
        .wib-otp-input.active-border{border-color:#4f46e5;}
        .wib-otp-input:disabled{background:#f3f4f6;color:#9ca3af;cursor:not-allowed;}
        .wib-otp-verify-btn{padding:14px 20px;border-radius:12px;border:none;background:#16a34a;color:#fff;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;flex-shrink:0;transition:all .12s;min-width:96px;}
        .wib-otp-verify-btn:disabled{opacity:.45;cursor:not-allowed;background:#9ca3af;}
        .wib-otp-verify-btn:hover:not(:disabled){background:#15803d;}
        .wib-otp-hint{font-size:11px;color:#9ca3af;text-align:center;}
        .wib-otp-err{font-size:13px;color:#b91c1c;background:#fef2f2;border:1.5px solid #fecaca;border-radius:9px;padding:9px 14px;}
      `}</style>

      {/* Header */}
      <h2 className="wib-title">{space.title}</h2>
      <p className="wib-addr"><span>📍</span><span>{space.address?.street}, {space.address?.city}, {space.address?.state}</span></p>

      {/* Step indicator */}
      {step !== "done" && (() => {
        const steps = [
          { key: "form", label: "Booking" },
          { key: "charges", label: "Charges" },
          { key: "payment", label: "Payment" },
        ];
        const orderMap: Record<string, number> = { form: 0, charges: 1, payment: 2, qr: 2, "cash-otp": 2, done: 3 };
        const cur = orderMap[step] ?? 0;
        return (
          <div className="wib-steps">
            {steps.map((s, i) => {
              const isDone = cur > i;
              const isActive = cur === i;
              return (
                <React.Fragment key={s.key}>
                  <div className="wib-step">
                    <div className={`wib-step-circle ${isDone ? "done" : isActive ? "active" : ""}`}>
                      {isDone ? "✓" : i + 1}
                    </div>
                    <span className={`wib-step-label ${isDone ? "done" : isActive ? "active" : ""}`}>{s.label}</span>
                  </div>
                  {i < steps.length - 1 && <div className={`wib-step-line ${cur > i ? "done" : ""}`} />}
                </React.Fragment>
              );
            })}
          </div>
        );
      })()}

      {/* ════ DONE ════ */}
      {step === "done" && (
        <div className="wib-done">
          <div className="wib-done-icon">🎉</div>
          <div className="wib-done-title">{bookingData?.booking?.paymentMode === 'pay_out' ? 'Booking Confirmed' : 'Check-in Complete!'}</div>
          <div className="wib-done-sub">
            {bookingData?.booking?.paymentMode === 'pay_out'
              ? 'Parking slot reserved. Collect payment when the customer checks out.'
              : 'Booking is now active. Customer is successfully checked in.'}
          </div>
          <button className="wib-btn wib-btn-indigo" style={{ maxWidth: 260, margin: "0 auto" }} onClick={resetAll}>
            + New Walk-in Booking
          </button>
        </div>
      )}

      {/* ════ FORM ════ */}
      {step === "form" && (
        <>
          <p className="wib-section-title">Vehicle Type</p>
          <div className="wib-pills">
            {Object.keys(VEHICLE_LABELS).map((type) => {
              const has = (space.vehicleSpots?.[type] ?? 0) > 0;
              return (
                <button key={type} onClick={() => has && setVehicleType(type)}
                  className={`wib-pill ${!has ? "inactive" : vehicleType === type ? "active" : ""}`}>
                  {VEHICLE_ICONS[type]} {VEHICLE_LABELS[type]}
                </button>
              );
            })}
          </div>

          <div className="wib-stats">
            <div className="wib-stat avail"><span className="wib-stat-val">{availableSlots}</span><span className="wib-stat-lbl">Available</span></div>
            <div className="wib-stat booked"><span className="wib-stat-val">{bookedSlots}</span><span className="wib-stat-lbl">Booked</span></div>
            <div className="wib-stat total"><span className="wib-stat-val">{totalSlots}</span><span className="wib-stat-lbl">Total</span></div>
          </div>

          <p className="wib-section-title">Select Slot</p>
          {totalSlots === 0 ? (
            <p style={{ color: "#f87171", marginBottom: 20 }}>No slots configured for {VEHICLE_LABELS[vehicleType]}.</p>
          ) : (
            <div className="wib-grid">
              {Array.from({ length: totalSlots }, (_, i) => {
                const taken = i < bookedSlots;
                return (
                  <div key={i} onClick={() => !taken && setSelectedSlot(i)}
                    className={`wib-slot ${taken ? "taken" : selectedSlot === i ? "selected" : "free"}`}>
                    {i + 1}
                  </div>
                );
              })}
            </div>
          )}

          <hr className="wib-divider" />

          <p className="wib-section-title">Pricing Type</p>
          {availablePricingTypes.length === 0 ? (
            <p style={{ color: "#f87171", marginBottom: 20 }}>No pricing configured for {VEHICLE_LABELS[vehicleType]}.</p>
          ) : (
            <div className="wib-pills" style={{ marginBottom: 10 }}>
              {availablePricingTypes.map((t) => (
                <button key={t} onClick={() => setPricingType(t)}
                  className={`wib-pill ${pricingType === t ? "active-green" : ""}`}>
                  {t === "hourly" ? "⏱ Hourly" : "📅 Per Day"}
                </button>
              ))}
            </div>
          )}
          <div className="wib-price-badge">
            Rate: {getPricePreview()}
            {space.discount > 0 && ` · ${space.discount}% discount`}
          </div>

          {paymentMode === 'pay_in' && (
            <>
              <p className="wib-section-title">{pricingType === "hourly" ? "Duration (Hours)" : "Duration (Days)"}</p>
              <div className="wib-duration">
                <button className="wib-dur-btn" onClick={() => setDuration(Math.max(1, duration - 1))}>−</button>
                <span className="wib-dur-val">{duration}</span>
                <button className="wib-dur-btn" onClick={() => setDuration(duration + 1)}>+</button>
                <span className="wib-dur-unit">{pricingType === "hourly" ? "hr" : "day"}{duration > 1 ? "s" : ""}</span>
              </div>
            </>
          )}

          <hr className="wib-divider" />

          <p className="wib-section-title">Customer Details</p>
          <div className="wib-form">
            {[
              { label: "Mobile Number *", ph: "e.g. 9876543210", val: contactNumber, set: setContactNumber },
              { label: "Vehicle Number *", ph: "e.g. UK07AB1234", val: vehicleNumber, set: setVehicleNumber },
            ].map(({ label, ph, val, set }) => (
              <div className="wib-field" key={label}>
                <label className="wib-label">{label}</label>
                <input className="wib-input" placeholder={ph} value={val} onChange={(e) => set(e.target.value)} />
              </div>
            ))}
          </div>

          <p className="wib-section-title">Payment Mode</p>
          <div className="wib-pills" style={{ marginBottom: 20 }}>
            <button type="button" onClick={() => setPaymentMode("pay_in")}
              className={`wib-pill ${paymentMode === "pay_in" ? "active" : ""}`}>
              💳 Pay in now
            </button>
            <button type="button" onClick={() => setPaymentMode("pay_out")}
              className={`wib-pill ${paymentMode === "pay_out" ? "active" : ""}`}>
              💵 Pay at checkout
            </button>
          </div>
          <div className="wib-info">
            {paymentMode === "pay_in"
              ? "Collect payment now using QR or cash before allowing the customer entry."
              : "Reserve the parking slot now and collect payment when the customer checks out."}
          </div>

          {errorMsg && <div className="wib-err">⚠ {errorMsg}</div>}

          <button className="wib-btn wib-btn-indigo" onClick={handleBooking}
            disabled={submitting || totalSlots === 0 || availablePricingTypes.length === 0}>
            {submitting ? "Creating Booking…" : paymentMode === "pay_in" ? "Continue to Charges →" : "Reserve slot and finish →"}
          </button>
        </>
      )}

      {/* ════ CHARGES ════ */}
      {step === "charges" && (
        <>
          <p className="wib-section-title">Price Breakdown</p>
          {loadingCharges ? (
            <div className="wib-loading"><div className="wib-spinner" /><span>Calculating charges…</span></div>
          ) : chargeData ? (
            <div className="wib-charge-card">
              <div className="wib-charge-row"><span>Base Price</span><strong>₹{chargeData.baseAmount}</strong></div>
              {chargeData.fees.convenienceFee.finalAmount > 0 && (
                <div className="wib-charge-row"><span>Convenience Fee</span><span>₹{chargeData.fees.convenienceFee.finalAmount}</span></div>
              )}
              {chargeData.fees.handlingFee.finalAmount > 0 && (
                <div className="wib-charge-row"><span>Handling Fee</span><span>₹{chargeData.fees.handlingFee.finalAmount}</span></div>
              )}
              {chargeData.fees.lateFee.finalAmount > 0 && (
                <div className="wib-charge-row"><span>Late Fee</span><span>₹{chargeData.fees.lateFee.finalAmount}</span></div>
              )}
              {chargeData.summary.gstAmount > 0 && (
                <div className="wib-charge-row">
                  <span>GST ({chargeData.summary.gstPercent}%)</span>
                  <span>₹{chargeData.summary.gstAmount}</span>
                </div>
              )}
              <div className="wib-charge-total">
                <span>Total Payable</span>
                <span>₹{chargeData.summary.finalAmount}</span>
              </div>
            </div>
          ) : (
            <div className="wib-err">Could not load charges. {errorMsg}</div>
          )}
          {errorMsg && chargeData && <div className="wib-err">⚠ {errorMsg}</div>}
          {paymentMode === "pay_out" ? (
            <>
              <div className="wib-info">This booking is reserved now and payment will be collected at checkout.</div>
              <button className="wib-btn wib-btn-indigo" style={{ marginBottom: 10 }}
                disabled={!chargeData} onClick={() => setStep("done")}>
                Finish Booking →
              </button>
            </>
          ) : (
            <button className="wib-btn wib-btn-indigo" style={{ marginBottom: 10 }}
              disabled={!chargeData} onClick={() => setStep("payment")}>
              Choose Payment Method →
            </button>
          )}
          <button className="wib-btn wib-btn-outline" onClick={() => setStep("form")}>← Back</button>
        </>
      )}

      {/* ════ PAYMENT ════ */}
      {step === "payment" && (
        <>
          <p className="wib-section-title">Select Payment Method</p>
          <div className="wib-amount-pill">
            <span>Amount to Collect</span>
            <span>₹{totalPayable}</span>
          </div>
          <div className="wib-pay-grid">
            <div className="wib-pay-card" onClick={handleQrPay}>
              <span className="wib-pay-icon">📱</span>
              <div className="wib-pay-label">UPI / QR Pay</div>
              <div className="wib-pay-desc">Customer scans QR code.<br />Auto-confirmed on payment.</div>
            </div>
            <div className={`wib-pay-card card-green ${cashLoading ? "inactive" : ""}`}
              onClick={!cashLoading ? handleCashPay : undefined}>
              <span className="wib-pay-icon">💵</span>
              <div className="wib-pay-label">Cash</div>
              <div className="wib-pay-desc">
                {cashLoading ? "Recording payment…" : "Collect cash, then send check-in OTP to customer."}
              </div>
            </div>
          </div>
          {errorMsg && <div className="wib-err">⚠ {errorMsg}</div>}
          <button className="wib-btn wib-btn-outline" onClick={() => setStep("charges")}>← Back</button>
        </>
      )}

      {/* ════ QR ════ */}
      {step === "qr" && qrData && (
        <>
          <p className="wib-section-title">UPI QR Payment</p>
          <div className="wib-qr-box">
            <div className="wib-qr-amount">₹{totalPayable}</div>
            <div className="wib-qr-hint">Ask the customer to scan this QR code with any UPI app</div>
            {qrData?.paid ? (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 56, marginBottom: 8 }}>✅</div>
                <p style={{ fontWeight: 700, color: "#16a34a", fontSize: 16 }}>Payment Successful</p>
              </div>
            ) : qrCountdown > 0 ? (
              <>
                <img src={qrData.qrImage} alt="UPI QR Code" className="wib-qr-img" />
                <div className={`wib-countdown ${qrCountdown <= 60 ? "urgent" : ""}`}>
                  ⏱ {fmtSecs(qrCountdown)}
                </div>
                <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 6 }}>
                  {qrCountdown <= 60 ? "⚠ QR expiring soon!" : "QR valid for " + fmtSecs(qrCountdown)}
                </div>
              </>
            ) : (
              <>
                <div className="wib-qr-expired">⛔ QR Expired</div>
                <button className="wib-btn-sm wib-btn-indigo" onClick={handleQrPay} style={{ marginTop: 12 }}>
                  🔄 Generate New QR
                </button>
              </>
            )}
          </div>
          <div className="wib-info">
            💡 Payment confirmation is automatic. Once the customer pays, the booking will be marked as paid via webhook.
          </div>
          {errorMsg && <div className="wib-err">⚠ {errorMsg}</div>}
          <button className="wib-btn wib-btn-outline"
            onClick={() => { if (qrTimerRef.current) clearInterval(qrTimerRef.current); setStep("payment"); }}>
            ← Back
          </button>
        </>
      )}

      {/* ════ CASH OTP ════
          Two sections always rendered simultaneously:
          1. Send OTP row — with Send / Resend button
          2. OTP input + Verify button — always visible, disabled until OTP is sent
      ════════════════════ */}
      {step === "cash-otp" && (
        <>
          <p className="wib-section-title">Checkout OTP Verification</p>

          <div className="wib-ok">
            💵 Cash payment recorded. Checkout OTP sent to customer. Enter it below.
          </div>

          <div className="wib-otp-card">

            {/* Customer info */}
            <div className="wib-otp-customer">
              <div className="wib-otp-cname">{bookingName}</div>
              <div className="wib-otp-cmeta">📱 {bookingPhone}</div>
            </div>

            {/* ── Section 1: Send OTP ── */}
            <div className="wib-otp-send-section">
              <div className="wib-otp-send-row">
                <span className="wib-otp-send-desc">
                  {!otpSent
                    ? "Send a check-in OTP to the customer's mobile number."
                    : `OTP sent to ${bookingPhone}.`}
                </span>
                {!otpSent ? (
                  <button
                    className="wib-otp-send-btn wib-otp-send-btn-primary"
                    disabled={otpSending}
                    onClick={handleSendOtp}
                  >
                    {otpSending ? "Sending…" : "Send OTP"}
                  </button>
                ) : (
                  <button
                    className="wib-otp-send-btn wib-otp-send-btn-gray"
                    disabled={otpResending}
                    onClick={handleResendOtp}
                  >
                    {otpResending ? "Sending…" : "Resend"}
                  </button>
                )}
              </div>

              {/* Sent confirmation */}
              {otpSent && (
                <div className="wib-otp-sent-notice">
                  <span>✅</span>
                  OTP sent — ask the customer to share it with you.
                </div>
              )}

              {/* Send/resend error */}
              {otpError && !otpSent && (
                <div className="wib-otp-err">⚠ {otpError}</div>
              )}
            </div>

            {/* ── Section 2: OTP Input + Verify button — ALWAYS visible ── */}
            <div className="wib-otp-enter-section">
              <div className="wib-otp-enter-label">Enter OTP shared by customer</div>
              <div className="wib-otp-enter-row">
                <input
                  ref={otpInputRef}
                  className={`wib-otp-input${otpInput.length > 0 ? " active-border" : ""}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="· · · · · ·"
                  value={otpInput}
                  disabled={!otpSent || otpVerifying}
                  onChange={(e) => {
                    setOtpError("");
                    setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && otpSent && otpInput.length >= 4) {
                      handleVerifyOtp();
                    }
                  }}
                />
                <button
                  className="wib-otp-verify-btn"
                  disabled={!otpSent || otpInput.length < 4 || otpVerifying}
                  onClick={handleVerifyOtp}
                >
                  {otpVerifying ? "…" : "Verify"}
                </button>
              </div>

              {/* Contextual hint */}
              {!otpSent && (
                <div className="wib-otp-hint">Send OTP first, then enter the code here</div>
              )}
              {otpSent && otpInput.length === 0 && (
                <div className="wib-otp-hint">Type the 6-digit OTP the customer tells you</div>
              )}

              {/* Verify error */}
              {otpError && otpSent && (
                <div className="wib-otp-err">⚠ {otpError}</div>
              )}
            </div>

            {/* Full-width verify button for easy tap on mobile */}
            <button
              className="wib-btn wib-btn-green"
              disabled={!otpSent || otpInput.length < 4 || otpVerifying}
              onClick={handleVerifyOtp}
            >
              {otpVerifying ? "Verifying…" : "✅ Verify & Complete Check-in"}
            </button>

          </div>

          <button className="wib-btn wib-btn-outline" onClick={() => setStep("payment")}>← Back</button>
        </>
      )}
    </div>
  );
};

export default WalkInSlotBooking;