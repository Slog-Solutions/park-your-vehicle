import React, { useEffect, useState, useRef } from "react";
import api from "@/utils/api";
import { useSocket } from "@/context/SocketContext";
import { captureEvent } from '@/analytics/events';
import { 
  MapPin, Car, Clock, ShieldCheck, QrCode, Banknote, CheckCircle, 
  ArrowLeft, ArrowRight, RefreshCw, AlertCircle, Scan, Sparkles, Check
} from "lucide-react";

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
  const socket = useSocket();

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
  const [isScanning, setIsScanning] = useState(false);

  const handleScanVehicleNumber = () => {
    setIsScanning(true);
    setTimeout(() => {
      const mockPlates = ["DL3CAY5588", "UK07TA1122", "HR26BC4321", "MH02BY9900", "UP16AT9009"];
      const randomPlate = mockPlates[Math.floor(Math.random() * mockPlates.length)];
      setVehicleNumber(randomPlate);
      setIsScanning(false);
    }, 1500);
  };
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

  /* ── OTP ── */
  const [otpSending, setOtpSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpResending, setOtpResending] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState("");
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

  /* ── socket listener for payment success ── */
  useEffect(() => {
    if (!socket) return;

    const handleBookingUpdated = (data: any) => {
      console.log("WalkInSlotBooking socket event received (booking-updated):", data);
      const updatedBooking = data?.booking;
      if (updatedBooking && bookingData?.booking?._id && updatedBooking._id === bookingData.booking._id) {
        if (updatedBooking.paymentStatus === "paid") {
          setQrData((prev: any) => (prev ? { ...prev, paid: true } : prev));
          setTimeout(() => {
            setStep("done");
          }, 1500);
        }
      }
    };

    socket.on("booking-updated", handleBookingUpdated);
    return () => {
      socket.off("booking-updated", handleBookingUpdated);
    };
  }, [socket, bookingData?.booking?._id]);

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
      return `₹${slabs[0].rate}/hr`;
    }
    const rate = pricing?.day?.[vehicleType]?.rate;
    return rate ? `₹${rate}/day` : "N/A";
  };

  const handleBooking = async () => {
    setErrorMsg("");
    if (!contactNumber.trim() || contactNumber.length < 10) return setErrorMsg("Valid 10-digit mobile number required.");
    if (!vehicleNumber.trim()) return setErrorMsg("Vehicle number required.");
    if (selectedSlot === null) return setErrorMsg("Please select an available parking slot.");

    setSubmitting(true);
    try {
      const isPayOut = paymentMode === "pay_out";
      const startTime = isPayOut ? undefined : new Date().toISOString();
      let endTime = undefined;
      if (!isPayOut) {
        if (pricingType === "hourly") {
          endTime = new Date(Date.now() + duration * 60 * 60 * 1000).toISOString();
        } else if (pricingType === "day") {
          endTime = new Date(Date.now() + duration * 24 * 60 * 60 * 1000).toISOString();
        }
      }

      const res = await api.post("/booking/seller/walk-in", {
        parkingSpaceId: id,
        vehicleType,
        durationType: pricingType,
        paymentMode,
        startTime,
        endTime,
        mobileNumber: contactNumber,
        vehicleNumber: vehicleNumber.toUpperCase(),
        slotNumber: selectedSlot + 1,
      });

      setBookingData(res.data);
      try {
        captureEvent('booking_started', {
          parking_id: id,
          vehicle_type: vehicleType,
          booking_amount: res.data?.booking?.totalPrice || 0
        });
      } catch (ae) {
        console.warn('[PostHog] Failed to track booking_started:', ae);
      }
      if (paymentMode === "pay_out") {
        setStep("done");
      } else {
        await loadCharges(res.data.booking._id);
        setStep("charges");
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to create booking.");
    } finally {
      setSubmitting(false);
    }
  };

  const loadCharges = async (bookingId: string) => {
    setLoadingCharges(true);
    try {
      const res = await api.post("/payment/charge-fee", { bookingId, parkingSpaceId: id });
      setChargeData(res.data.data);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to load charge breakdown.");
    } finally {
      setLoadingCharges(false);
    }
  };

  const totalPayable = chargeData?.summary?.finalAmount ?? 0;

  const handleQrPay = async () => {
    if (!bookingData?.booking?._id) return;
    setErrorMsg("");
    try {
      const res = await api.post("/payment/create-qr", { bookingId: bookingData.booking._id });
      setQrData(res.data);
      try {
        captureEvent('payment_started', {
          booking_id: bookingData.booking._id,
          amount: totalPayable,
          payment_method: 'upi'
        });
      } catch (ae) {}
      const expiresAt = res.data.expiresAt * 1000;
      setStep("qr");

      if (qrTimerRef.current) clearInterval(qrTimerRef.current);
      const tick = () => {
        const rem = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        setQrCountdown(rem);
        if (rem <= 0 && qrTimerRef.current) clearInterval(qrTimerRef.current);
      };
      tick();
      qrTimerRef.current = setInterval(tick, 1000);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to generate QR code.");
    }
  };

  const handleCashPay = async () => {
    if (!bookingData?.booking?._id) return;
    setErrorMsg("");
    setCashLoading(true);
    try {
      await api.post(`/payment/cash-payment/${bookingData.booking._id}`);
      try {
        captureEvent('payment_success', {
          booking_id: bookingData.booking._id,
          amount: totalPayable,
          payment_method: 'cash'
        });
      } catch (ae) {}
      setStep("cash-otp");
      await handleSendOtp();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to record cash payment.");
      try {
        captureEvent('payment_failed', {
          booking_id: bookingData.booking._id,
          amount: totalPayable,
          payment_method: 'cash',
          error_message: err?.response?.data?.message || err?.message || String(err)
        });
      } catch (ae) {}
    } finally {
      setCashLoading(false);
    }
  };

  const handleSendOtp = async () => {
    const bookingId = bookingData?.booking?._id;
    if (!bookingId) return;
    setOtpSending(true); setOtpError("");
    try {
      await api.post(`/booking/seller/${bookingId}/otp/send`);
      setOtpSent(true);
      setTimeout(() => otpInputRef.current?.focus(), 100);
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Failed to send OTP.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleResendOtp = async () => {
    const bookingId = bookingData?.booking?._id;
    if (!bookingId) return;
    setOtpResending(true); setOtpError(""); setOtpInput("");
    try {
      await api.post(`/booking/seller/${bookingId}/otp/send`);
      setOtpSent(true);
      setTimeout(() => otpInputRef.current?.focus(), 100);
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Failed to resend OTP.");
    } finally {
      setOtpResending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const bookingId = bookingData?.booking?._id;
    if (!bookingId || !otpInput || otpInput.length < 4) return;
    setOtpVerifying(true); setOtpError("");
    try {
      await api.post(`/booking/seller/${bookingId}/otp/verify`, { otp: otpInput });
      try {
        captureEvent('booking_completed', {
          booking_id: bookingId,
          parking_id: id,
          vehicle_type: vehicleType,
          booking_amount: totalPayable
        });
        captureEvent('vehicle_entered', {
          booking_id: bookingId,
          parking_id: id,
          vehicle_number: vehicleNumber.toUpperCase(),
          entry_time: new Date().toISOString()
        });
      } catch (ae) {}
      setStep("done");
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || "Invalid OTP code.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const resetAll = () => {
    setStep("form"); setSelectedSlot(null); setContactNumber(""); setVehicleNumber("");
    setBookingData(null); setChargeData(null); setQrData(null); setOtpSent(false); setOtpInput("");
    setErrorMsg("");
  };

  const fmtSecs = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  if (loading) {
    return (
      <div className="min-h-[350px] flex flex-col items-center justify-center gap-3 text-gray-500">
        <div className="w-10 h-10 border-[3px] border-gray-200 border-t-teal-500 rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading space configuration…</span>
      </div>
    );
  }

  if (!space) {
    return (
      <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-2xl p-8 text-center text-red-600 dark:text-red-400">
        <AlertCircle className="w-10 h-10 mx-auto mb-3" />
        <h3 className="text-lg font-bold">Space not found</h3>
        <p className="text-sm mt-1">{errorMsg || "Unable to load parking space details."}</p>
      </div>
    );
  }

  const bookingName = bookingData?.booking?.customerName || "Walk-in Customer";
  const bookingPhone = bookingData?.booking?.contactNumber || contactNumber;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-500/20 flex-shrink-0 text-white font-black text-xl">
            P
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white truncate">{space.title}</h2>
            <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mt-1">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-teal-600" />
              <span className="truncate">{space.address?.street}, {space.address?.city}, {space.address?.state}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Step Indicator */}
      {step !== "done" && (() => {
        const steps = [
          { key: "form", label: "Booking" },
          { key: "charges", label: "Charges" },
          { key: "payment", label: "Payment" },
        ];
        const orderMap: Record<string, number> = { form: 0, charges: 1, payment: 2, qr: 2, "cash-otp": 2, done: 3 };
        const cur = orderMap[step] ?? 0;
        return (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex items-center justify-between">
            {steps.map((s, i) => {
              const isDone = cur > i;
              const isActive = cur === i;
              return (
                <React.Fragment key={s.key}>
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold transition-all ${
                      isDone
                        ? "bg-green-600 text-white"
                        : isActive
                        ? "bg-teal-600 text-white shadow-md shadow-teal-500/30 ring-4 ring-teal-100 dark:ring-teal-950"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-400"
                    }`}>
                      {isDone ? <Check className="w-4 h-4" /> : i + 1}
                    </div>
                    <span className={`text-xs font-bold hidden sm:inline ${
                      isDone ? "text-green-600 dark:text-green-400" : isActive ? "text-teal-600 dark:text-teal-400" : "text-gray-400"
                    }`}>{s.label}</span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className={`flex-1 h-1 mx-3 rounded-full transition-all ${ cur > i ? "bg-green-500" : "bg-gray-100 dark:bg-gray-800" }`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        );
      })()}

      {/* Main Container */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm">

        {/* ════ DONE ════ */}
        {step === "done" && (
          <div className="py-12 text-center space-y-4">
            <div className="w-20 h-20 mx-auto rounded-full bg-green-50 dark:bg-green-950/30 text-green-600 flex items-center justify-center text-4xl">
              🎉
            </div>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white">
              {bookingData?.booking?.paymentMode === 'pay_out' ? 'Slot Reserved!' : 'Check-in Complete!'}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              {bookingData?.booking?.paymentMode === 'pay_out'
                ? 'Parking slot reserved. Collect payment when the customer checks out.'
                : 'Booking is now active. Customer is successfully checked in.'}
            </p>
            <button
              onClick={resetAll}
              className="px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-teal-500/20 transition-all inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              + Create New Walk-in Booking
            </button>
          </div>
        )}

        {/* ════ FORM ════ */}
        {step === "form" && (
          <div className="space-y-6">
            {/* Vehicle Type */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">1. Select Vehicle Type</label>
              <div className="flex gap-3 flex-wrap">
                {Object.keys(VEHICLE_LABELS).map((type) => {
                  const has = (space.vehicleSpots?.[type] ?? 0) > 0;
                  return (
                    <button
                      key={type}
                      onClick={() => has && setVehicleType(type)}
                      disabled={!has}
                      className={`px-5 py-3 rounded-xl text-sm font-bold border flex items-center gap-2.5 transition-all ${
                        !has
                          ? "opacity-40 border-gray-200 cursor-not-allowed bg-gray-50 dark:bg-gray-800"
                          : vehicleType === type
                          ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-500/20"
                          : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-teal-300"
                      }`}
                    >
                      <span className="text-lg">{VEHICLE_ICONS[type]}</span>
                      <span>{VEHICLE_LABELS[type]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Capacity Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 rounded-xl p-3 text-center">
                <span className="text-2xl font-black text-green-700 dark:text-green-400 block leading-none">{availableSlots}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-500 mt-1 block">Available</span>
              </div>
              <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl p-3 text-center">
                <span className="text-2xl font-black text-red-700 dark:text-red-400 block leading-none">{bookedSlots}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-500 mt-1 block">Booked</span>
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/40 rounded-xl p-3 text-center">
                <span className="text-2xl font-black text-indigo-700 dark:text-indigo-400 block leading-none">{totalSlots}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-500 mt-1 block">Total</span>
              </div>
            </div>

            {/* Slot Picker */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">2. Select Parking Slot</label>
              {totalSlots === 0 ? (
                <p className="text-sm text-red-500 font-semibold">No slots configured for {VEHICLE_LABELS[vehicleType]}.</p>
              ) : (
                <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-2">
                  {Array.from({ length: totalSlots }, (_, i) => {
                    const taken = i < bookedSlots;
                    const isSel = selectedSlot === i;
                    return (
                      <button
                        key={i}
                        disabled={taken}
                        onClick={() => setSelectedSlot(i)}
                        className={`h-12 rounded-xl text-xs font-black transition-all flex items-center justify-center border-2 ${
                          taken
                            ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-400 cursor-not-allowed"
                            : isSel
                            ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-500/30 scale-105"
                            : "bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900/40 text-green-700 dark:text-green-400 hover:border-green-400 hover:bg-green-100"
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <hr className="border-gray-100 dark:border-gray-800" />

            {/* Pricing Type */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">3. Pricing Plan</label>
              {availablePricingTypes.length === 0 ? (
                <p className="text-sm text-red-500 font-semibold">No pricing configured for {VEHICLE_LABELS[vehicleType]}.</p>
              ) : (
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex gap-2">
                    {availablePricingTypes.map((t) => (
                      <button
                        key={t}
                        onClick={() => setPricingType(t)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                          pricingType === t
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {t === "hourly" ? "⏱ Hourly" : "📅 Per Day"}
                      </button>
                    ))}
                  </div>
                  <div className="bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/40 rounded-xl px-4 py-2 text-xs font-bold text-yellow-700 dark:text-yellow-400">
                    Rate: {getPricePreview()} {space.discount > 0 && `· ${space.discount}% OFF`}
                  </div>
                </div>
              )}
            </div>

            {/* Duration */}
            {paymentMode === 'pay_in' && (
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-2">Duration</label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setDuration(Math.max(1, duration - 1))}
                    className="w-10 h-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xl font-bold text-teal-600 hover:bg-teal-50 transition-colors"
                  >
                    −
                  </button>
                  <span className="text-2xl font-black text-gray-900 dark:text-white w-12 text-center">{duration}</span>
                  <button
                    onClick={() => setDuration(duration + 1)}
                    className="w-10 h-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xl font-bold text-teal-600 hover:bg-teal-50 transition-colors"
                  >
                    +
                  </button>
                  <span className="text-sm text-gray-500 font-semibold">{pricingType === "hourly" ? "hour" : "day"}{duration > 1 ? "s" : ""}</span>
                </div>
              </div>
            )}

            <hr className="border-gray-100 dark:border-gray-800" />

            {/* Customer Inputs */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">4. Customer Information</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Mobile Number *</label>
                  <input
                    className="w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 bg-white dark:bg-gray-800 text-gray-900 dark:text-white transition-all"
                    placeholder="e.g. 9876543210"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Vehicle Number *</label>
                  <div className="relative">
                    <input
                      className="w-full px-4 py-3 pr-12 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold tracking-wider uppercase outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 bg-white dark:bg-gray-800 text-gray-900 dark:text-white transition-all"
                      placeholder="e.g. UK07AB1234"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={handleScanVehicleNumber}
                      title="Scan License Plate with OCR"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-teal-600 hover:text-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg transition-all"
                    >
                      <Scan className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Mode */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">5. Payment Timing</label>
              <div className="flex gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setPaymentMode("pay_in")}
                  className={`flex-1 min-w-[140px] px-5 py-3 rounded-xl text-sm font-bold border transition-all ${
                    paymentMode === "pay_in"
                      ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-500/20"
                      : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                  }`}
                >
                  💳 Pay in now
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode("pay_out")}
                  className={`flex-1 min-w-[140px] px-5 py-3 rounded-xl text-sm font-bold border transition-all ${
                    paymentMode === "pay_out"
                      ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-500/20"
                      : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                  }`}
                >
                  💵 Pay at checkout
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {errorMsg}
              </div>
            )}

            <button
              onClick={handleBooking}
              disabled={submitting || totalSlots === 0 || availablePricingTypes.length === 0}
              className="w-full py-4 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-base font-extrabold rounded-xl shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2"
            >
              {submitting ? "Creating Booking…" : paymentMode === "pay_in" ? "Continue to Charges →" : "Reserve Slot & Finish →"}
            </button>
          </div>
        )}

        {/* ════ CHARGES ════ */}
        {step === "charges" && (
          <div className="space-y-5">
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">Price Breakdown</h3>
            {loadingCharges ? (
              <div className="flex items-center gap-3 text-sm text-gray-500 py-8">
                <div className="w-5 h-5 border-2 border-gray-200 border-t-teal-500 rounded-full animate-spin" /> Calculating charges…
              </div>
            ) : chargeData ? (
              <div className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 space-y-3">
                <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>Base Price</span><strong className="text-gray-900 dark:text-white">₹{chargeData.baseAmount}</strong></div>
                {chargeData.fees.convenienceFee.finalAmount > 0 && (
                  <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>Convenience Fee</span><span>₹{chargeData.fees.convenienceFee.finalAmount}</span></div>
                )}
                {chargeData.fees.handlingFee.finalAmount > 0 && (
                  <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>Handling Fee</span><span>₹{chargeData.fees.handlingFee.finalAmount}</span></div>
                )}
                {chargeData.fees.lateFee.finalAmount > 0 && (
                  <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>Late Fee</span><span>₹{chargeData.fees.lateFee.finalAmount}</span></div>
                )}
                {chargeData.summary.gstAmount > 0 && (
                  <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400"><span>GST ({chargeData.summary.gstPercent}%)</span><span>₹{chargeData.summary.gstAmount}</span></div>
                )}
                <div className="border-t-2 border-teal-200 dark:border-teal-900 pt-3 flex justify-between items-center">
                  <span className="text-base font-bold text-gray-900 dark:text-white">Total Payable</span>
                  <span className="text-2xl font-black text-teal-600 dark:text-teal-400">₹{chargeData.summary.finalAmount}</span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-red-500 font-semibold">Could not load charges. {errorMsg}</div>
            )}

            {errorMsg && chargeData && (
              <div className="text-sm text-red-600 dark:text-red-400">⚠ {errorMsg}</div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setStep("form")}
                className="px-5 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-50 transition-colors"
              >
                ← Back
              </button>
              <button
                disabled={!chargeData}
                onClick={() => setStep(paymentMode === "pay_out" ? "done" : "payment")}
                className="flex-1 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-sm font-extrabold rounded-xl shadow-lg shadow-teal-500/20 transition-all"
              >
                {paymentMode === "pay_out" ? "Finish Booking →" : "Choose Payment Method →"}
              </button>
            </div>
          </div>
        )}

        {/* ════ PAYMENT ════ */}
        {step === "payment" && (
          <div className="space-y-6">
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">Select Payment Method</h3>

            <div className="bg-teal-50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900/40 rounded-xl px-5 py-4 flex items-center justify-between">
              <span className="text-sm font-bold text-teal-800 dark:text-teal-300">Amount to Collect</span>
              <span className="text-2xl font-black text-teal-700 dark:text-teal-400">₹{totalPayable}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                onClick={handleQrPay}
                className="bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 hover:border-teal-400 rounded-2xl p-6 text-center cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg group"
              >
                <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-teal-50 dark:bg-teal-950/30 flex items-center justify-center text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform">
                  <QrCode className="w-7 h-7" />
                </div>
                <div className="font-extrabold text-gray-900 dark:text-white text-base">UPI / QR Pay</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Scan QR code with any UPI app. Auto-confirmed on payment.</div>
              </div>

              <div
                onClick={!cashLoading ? handleCashPay : undefined}
                className={`bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 hover:border-green-400 rounded-2xl p-6 text-center cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg group ${
                  cashLoading ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-green-50 dark:bg-green-950/30 flex items-center justify-center text-green-600 dark:text-green-400 group-hover:scale-110 transition-transform">
                  <Banknote className="w-7 h-7" />
                </div>
                <div className="font-extrabold text-gray-900 dark:text-white text-base">Cash</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {cashLoading ? "Recording payment…" : "Collect cash, then verify check-in OTP."}
                </div>
              </div>
            </div>

            {errorMsg && <div className="text-sm text-red-600 dark:text-red-400">⚠ {errorMsg}</div>}

            <button
              onClick={() => setStep("charges")}
              className="px-5 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-50 transition-colors"
            >
              ← Back
            </button>
          </div>
        )}

        {/* ════ QR ════ */}
        {step === "qr" && qrData && (
          <div className="space-y-5 text-center">
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">UPI QR Payment</h3>

            <div className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-2xl p-6">
              <div className="text-3xl font-black text-gray-900 dark:text-white mb-1">₹{totalPayable}</div>
              <div className="text-xs text-gray-500 mb-4">Ask customer to scan with PhonePe, GPay, Paytm, etc.</div>

              {qrData?.paid ? (
                <div className="py-6 text-green-600">
                  <CheckCircle className="w-16 h-16 mx-auto mb-2" />
                  <p className="font-extrabold text-lg">Payment Successful!</p>
                </div>
              ) : qrCountdown > 0 ? (
                <div className="space-y-4 flex flex-col items-center">
                  <img src={qrData.qrImage} alt="UPI QR" className="w-56 h-56 object-contain rounded-2xl border-2 border-gray-200 dark:border-gray-700 bg-white mx-auto shadow-sm" />
                  
                  {qrData.paymentUrl && (
                    <a
                      href={qrData.paymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-md transition-all inline-flex items-center gap-1.5"
                    >
                      <span>🌐</span> Open Payment Page
                    </a>
                  )}

                  <div className={`text-3xl font-black font-mono tabular-nums ${ qrCountdown <= 60 ? 'text-red-600 animate-pulse' : 'text-teal-600 dark:text-teal-400' }`}>
                    ⏱ {fmtSecs(qrCountdown)}
                  </div>
                  <div className="text-xs text-gray-400">
                    {qrCountdown <= 60 ? "⚠ QR expiring soon!" : `QR valid for ${fmtSecs(qrCountdown)}`}
                  </div>
                </div>
              ) : (
                <div className="py-6 space-y-3">
                  <p className="text-red-600 font-extrabold text-base">⛔ QR Expired</p>
                  <button onClick={handleQrPay} className="px-5 py-2.5 bg-teal-600 text-white text-xs font-bold rounded-xl hover:bg-teal-700 transition-colors">
                    🔄 Generate New QR
                  </button>
                </div>
              )}
            </div>

            <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 rounded-xl p-4 text-xs text-blue-700 dark:text-blue-400 leading-relaxed text-left">
              💡 Payment confirmation is automatic via webhook.
            </div>

            {errorMsg && <div className="text-sm text-red-600 dark:text-red-400">⚠ {errorMsg}</div>}

            <button
              onClick={() => { if (qrTimerRef.current) clearInterval(qrTimerRef.current); setStep("payment"); }}
              className="px-5 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-50 transition-colors"
            >
              ← Back
            </button>
          </div>
        )}

        {/* ════ CASH OTP ════ */}
        {step === "cash-otp" && (
          <div className="space-y-6">
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">Check-in OTP Verification</h3>

            <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 rounded-xl p-4 text-xs font-bold text-green-700 dark:text-green-400 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              💵 Cash payment recorded. Send check-in OTP to customer to complete entry.
            </div>

            {/* Customer Card */}
            <div className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-4 flex justify-between items-center">
              <div>
                <div className="text-sm font-extrabold text-gray-900 dark:text-white">{bookingName}</div>
                <div className="text-xs text-gray-500 mt-0.5">📱 {bookingPhone}</div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400">
                {(vehicleNumber || "").toUpperCase()}
              </span>
            </div>

            {/* Send OTP */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-gray-500 dark:text-gray-400 flex-1">
                  {!otpSent ? "Send a check-in OTP to customer's mobile." : `OTP sent to ${bookingPhone}.`}
                </span>
                {!otpSent ? (
                  <button
                    disabled={otpSending}
                    onClick={handleSendOtp}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                  >
                    {otpSending ? "Sending…" : "Send OTP"}
                  </button>
                ) : (
                  <button
                    disabled={otpResending}
                    onClick={handleResendOtp}
                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                  >
                    {otpResending ? "Sending…" : "Resend"}
                  </button>
                )}
              </div>
              {otpSent && (
                <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 rounded-xl px-3 py-2 text-xs text-green-700 dark:text-green-400 font-semibold">
                  ✅ OTP sent — ask customer to share the 6-digit code.
                </div>
              )}
            </div>

            {/* OTP Input */}
            <div className="space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-400">Enter 6-Digit OTP</label>
              <div className="flex gap-3">
                <input
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="· · · · · ·"
                  value={otpInput}
                  disabled={!otpSent || otpVerifying}
                  onChange={(e) => { setOtpError(""); setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6)); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && otpSent && otpInput.length >= 4) handleVerifyOtp(); }}
                  className={`flex-1 px-4 py-4 text-3xl font-black tracking-[14px] text-center border-2 rounded-2xl outline-none font-mono transition-all bg-white dark:bg-gray-800 text-gray-900 dark:text-white ${
                    otpInput.length > 0 ? "border-teal-400 ring-2 ring-teal-400/20" : "border-gray-200 dark:border-gray-700"
                  }`}
                />
                <button
                  disabled={!otpSent || otpInput.length < 4 || otpVerifying}
                  onClick={handleVerifyOtp}
                  className="px-6 py-4 bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white text-sm font-extrabold rounded-2xl transition-colors flex-shrink-0"
                >
                  {otpVerifying ? "…" : "Verify"}
                </button>
              </div>
              {otpError && <div className="text-xs text-red-600 dark:text-red-400 font-semibold">⚠ {otpError}</div>}
            </div>

            <button
              disabled={!otpSent || otpInput.length < 4 || otpVerifying}
              onClick={handleVerifyOtp}
              className="w-full py-4 bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white text-base font-extrabold rounded-xl shadow-lg shadow-green-500/20 transition-all"
            >
              {otpVerifying ? "Verifying…" : "✅ Verify & Complete Check-in"}
            </button>

            <button
              onClick={() => setStep("payment")}
              className="px-5 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 text-sm font-bold hover:bg-gray-50 transition-colors"
            >
              ← Back
            </button>
          </div>
        )}
      </div>

      {/* OCR Scanner Overlay */}
      {isScanning && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="relative w-80 h-44 rounded-2xl border-2 border-dashed border-teal-400/40 bg-black/40 overflow-hidden shadow-2xl flex items-center justify-center">
            {/* Laser line */}
            <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-teal-400 to-transparent shadow-[0_0_15px_#2dd4bf] animate-[bounce_2s_infinite]" />
            {/* Corners */}
            <div className="absolute top-0 left-0 w-5 h-5 border-t-4 border-l-4 border-teal-400 rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-5 h-5 border-t-4 border-r-4 border-teal-400 rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-5 h-5 border-b-4 border-l-4 border-teal-400 rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-5 h-5 border-b-4 border-r-4 border-teal-400 rounded-br-xl" />
            <Scan className="w-12 h-12 text-teal-400/40 animate-pulse" />
          </div>
          <p className="text-white text-sm font-extrabold tracking-wider mt-6 animate-pulse">Scanning Vehicle License Plate...</p>
        </div>
      )}
    </div>
  );
};

export default WalkInSlotBooking;