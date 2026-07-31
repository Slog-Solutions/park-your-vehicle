// // frontend/src/components/parking/MyBookings.tsx
// import React, { useState, useEffect, useRef } from "react";
// import axios from "axios";
// import { useNavigate } from "react-router-dom";
// import io from "socket.io-client";
// import {
//   FaMapMarkerAlt,
//   FaArrowLeft,
//   FaCheckCircle,
//   FaMoneyBillWave,
//   FaTimesCircle,
//   FaClipboard,
//   FaClock,
//   FaCar,
//   FaParking,
//   FaHistory,
//   FaExclamationTriangle,
//   FaStar,
//   FaFileInvoice
// } from "react-icons/fa";
// import { MdTimer, MdPayment, MdDirectionsCar } from "react-icons/md";
// import LoadingScreen from "@/pages/LoadingScreen";
// import api from "@/utils/api";

// type Refund = {
//   percent?: number;
//   amount?: number;
//   processedAt?: string | null;
// };

// type Booking = {
//   _id: string;
//   parkingSpace: any | null;
//   startTime?: string | null;
//   endTime?: string | null;
//   status?: string;
//   paymentStatus?: string;

//   totalPrice?: number;

//   // ✅ ADD THESE
//   baseAmount?: number;
//   gstAmount?: number;
//   convenienceFee?: number;
//   handlingFee?: number;
//   lateFee?: number;
//   chargesApplied?: boolean;

//   priceParking?: number;
//   pricePerHour?: number;

//   secondOtp?: string | null;
//   secondOtpExpires?: string | null;
//   otp?: string | null;
//   otpExpires?: string | null;

//   refund?: Refund | null;

//   buyerRatedSeller?: boolean;
//   sellerRatedBuyer?: boolean;
//   finePaid?: boolean;
// };

// const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? window.location.origin;
// const API_BASE = import.meta.env.VITE_BASE_URL ?? "";
// const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY;

// const MyBookings: React.FC = () => {
//   const [bookings, setBookings] = useState<Booking[]>([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState("");
//   const navigate = useNavigate();
//   const socketRef = useRef<any>(null);
//   const [activeTab, setActiveTab] = useState("all");

//   // store OTPs generated/returned by server keyed by bookingId
//   const [generatedOtps, setGeneratedOtps] = useState<Record<string, { otp: string; expiresAt?: string }>>({});

//   // ---------- Rating UI state (buyer rating seller) ----------
//   const [ratingModalOpen, setRatingModalOpen] = useState(false);
//   const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
//   const [ratingValue, setRatingValue] = useState<number>(5);
//   const [ratingComment, setRatingComment] = useState<string>("");
//   const [ratingSubmitting, setRatingSubmitting] = useState(false);
//   // Add this state near your other useState hooks:
// const [showPriceBreakdown, setShowPriceBreakdown] = useState<Record<string, boolean>>({});
// // Add this state near your other useState hooks:
// const [showFineBreakdown, setShowFineBreakdown] = useState<Record<string, boolean>>({});

// const applyChargesToBooking = async (booking: Booking) => {
//   try {
//     if (booking.chargesApplied) return booking;

//     if (!booking.parkingSpace?._id) return booking;

//     const res = await api.post('/payment/charge-fee', {
//       bookingId: booking._id,
//       parkingSpaceId: booking.parkingSpace._id,
//     });

//     const data = res.data?.data;

//     return {
//       ...booking,
//       totalPrice: data.summary.finalAmount,
//       convenienceFee: data.fees.convenienceFee.finalAmount,
//       handlingFee: data.fees.handlingFee.finalAmount,
//       lateFee: data.fees.lateFee.finalAmount,
//        gstAmount: data.summary.gstAmount,        // ✅ ADD
//   baseAmount: data.baseAmount,              // ✅ ADD
//       chargesApplied: true,
//     };
//   } catch (err) {
//     console.error("Charge fee error:", err);
//     return booking;
//   }
// };

//   useEffect(() => {
//     let mounted = true;

//     const fetchBookings = async () => {
//       try {
//         const response = await axios.get(`${API_BASE}/api/booking/my-bookings`, {
//           headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
//         });
//        const rawBookings = response.data || [];

// const updatedBookings = await Promise.all(
//   rawBookings.map((b: Booking) => applyChargesToBooking(b))
// );

// setBookings(updatedBookings);
//       } catch (err) {
//         console.error("fetchBookings error:", err);
//         if (mounted) setError("Failed to fetch bookings");
//       } finally {
//         if (mounted) setLoading(false);
//       }
//     };

//     fetchBookings();

//     // init socket.io and handlers
//     try {
//       socketRef.current = io(SOCKET_URL, { autoConnect: true });

//       socketRef.current.on("connect", () => {
//         console.log("socket connected", socketRef.current.id);
//       });

//       // booking-updated: payload { booking }
// socketRef.current.on("booking-updated", (payload: any) => {
//   const updated = payload?.booking ?? payload;

//   if (!updated?._id) return;

//   console.log("🔥 UPDATED STATUS:", updated.status);

// setBookings((prev) =>
//   prev.map((b) =>
//     b._id === updated._id
//       ? {
//           ...b,        // keep calculated data
//           ...updated,  // update status only
//           baseAmount: b.baseAmount,
//           gstAmount: b.gstAmount,
//           convenienceFee: b.convenienceFee,
//           handlingFee: b.handlingFee,
//           lateFee: b.lateFee,
//         }
//       : b
//   )
// );
// });

//       // booking-overdue: payload { bookingId }
//       socketRef.current.on("booking-overdue", (payload: any) => {
//         if (!payload) return;
//         const id = payload.bookingId ?? payload._id;
//         if (!id) return;
//         setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "overdue" } : b)));
//       });


//       socketRef.current.on("booking-completed", (payload: any) => {
//   const id = payload?.bookingId;

//   if (!id) return;

//   setBookings((prev) =>
//     prev.map((b) =>
//       b._id === id
//         ? { ...b, status: "completed" }
//         : b
//     )
//   );
// });
//     } catch (e) {
//       console.warn("socket init failed", e);
//     }

//     return () => {
//       mounted = false;
//       try {
//         if (socketRef.current) socketRef.current.disconnect();
//       } catch (e) {}
//     };
//   }, []);



//   // ---------------- helpers ----------------
//   const loadRazorpayScript = async () =>
//     new Promise((resolve, reject) => {
//       if ((window as any).Razorpay) return resolve(true);
//       const script = document.createElement("script");
//       script.src = "https://checkout.razorpay.com/v1/checkout.js";
//       script.onload = () => resolve(true);
//       script.onerror = () => reject(new Error("Failed to load Razorpay script"));
//       document.body.appendChild(script);
//     });

//   const requestOTPFromServer = async (bookingId: string) => {
//     const token = localStorage.getItem("token");
//     const response = await axios.post(
//       `${API_BASE}/api/booking/${bookingId}/generate-otp`,
//       {},
//       { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
//     );
//     return response.data;
//   };


//   const computePriceMeta = (space: any) => {
//     const baseRaw = space?.priceParking ?? space?.price ?? space?.pricePerHour ?? 0;
//     const base = Number(baseRaw) || 0;
//     let rawDiscount = space?.discount ?? space?.discountPercent ?? space?.discount_percentage ?? 0;
//     if (typeof rawDiscount === "string") rawDiscount = rawDiscount.replace?.("%", "") ?? rawDiscount;
//     if (typeof rawDiscount === "object" && rawDiscount !== null) {
//       rawDiscount = rawDiscount.percent ?? rawDiscount.value ?? rawDiscount.amount ?? 0;
//     }
//     const discountNum = Number(rawDiscount);
//     const discountPercent = Number.isFinite(discountNum) ? Math.max(0, Math.min(100, discountNum)) : 0;
//     return { basePrice: +base.toFixed(2), discountPercent, hasDiscount: discountPercent > 0 };
//   };

//   const getHoursDuration = (startISO?: string | null, endISO?: string | null) => {
//     try {
//       if (!startISO || !endISO) return 0;
//       const start = new Date(startISO).getTime();
//       const end = new Date(endISO).getTime();
//       if (isNaN(start) || isNaN(end) || end <= start) return 0;
//       const ms = end - start;
//       return ms / (1000 * 60 * 60);
//     } catch {
//       return 0;
//     }
//   };

//   const computeTotalsForBooking = (booking: Booking) => {
//     const space = booking.parkingSpace ?? {};
//     const meta = computePriceMeta(space);
//     const perHour = Number(booking.priceParking ?? booking.pricePerHour ?? meta.basePrice ?? 0) || 0;
//     const hours = getHoursDuration(booking.startTime, booking.endTime) || 0;
//     const effectiveHours = hours > 0 ? hours : 1;
//     const originalTotal = +(perHour * effectiveHours);
//     const discountedTotal = +(originalTotal * (1 - (meta.discountPercent / 100)));
//     return {
//       perHour,
//       hours: effectiveHours,
//       originalTotal: +originalTotal.toFixed(2),
//       discountedTotal: +discountedTotal.toFixed(2),
//       discountPercent: meta.discountPercent,
//       hasDiscount: meta.hasDiscount,
//     };
//   };

//   const getHoursUntilStart = (booking: Booking) => {
//     if (!booking.startTime) return -Infinity;
//     const startTs = new Date(booking.startTime).getTime();
//     if (isNaN(startTs)) return -Infinity;
//     return (startTs - Date.now()) / (1000 * 60 * 60);
//   };

//   const getCancelRefundPercent = (booking: Booking) => {
//     const hoursUntil = getHoursUntilStart(booking);
//     if (hoursUntil > 3) return 60;
//     if (hoursUntil > 2) return 40;
//     if (hoursUntil > 1) return 10;
//     return 0;
//   };

//   const formatAddress = (address: any): string => {
//     if (!address) return "Location not specified";
//     if (typeof address === "string") return address;
//     if (typeof address === "object") {
//       const parts = [
//         address.street,
//         address.city,
//         address.state,
//         address.zipCode,
//         address.country
//       ].filter(Boolean);
//       return parts.join(", ") || "Location not specified";
//     }
//     return "Location not specified";
//   };

//   // allow entering primary OTP 15 minutes before start
//   const canEnterOtp = (booking: Booking) => {
//     if (!booking.startTime) return false;
//     const startTs = new Date(booking.startTime).getTime();
//     if (isNaN(startTs)) return false;
//     return Date.now() >= startTs - 15 * 60 * 1000;
//   };

//   // whether user can cancel (only if > 1 hour until start)
//   const canCancel = (booking: Booking) => {
//     return getHoursUntilStart(booking) > 1;
//   };

//   // ---------------- actions ----------------
//   const handleCancelBooking = async (booking: Booking) => {
//     try {
//       const totals = computeTotalsForBooking(booking);
//       const paidAmount = Number(booking.totalPrice ?? booking.totalPrice ?? totals.originalTotal ?? 0);
//       const refundPercent = getCancelRefundPercent(booking);

//       if (refundPercent <= 0) {
//         alert("Cancellation not allowed within 1 hour of start time.");
//         return;
//       }

//       const refundAmount = +(paidAmount * (refundPercent / 100));
//       const retainedAmount = +(paidAmount - refundAmount);

//       const confirmMsg = `Cancel booking?\n\nPaid: ₹${paidAmount.toFixed(2)}\nRefund: ₹${refundAmount.toFixed(2)} (${refundPercent}%)\nRetained by provider: ₹${retainedAmount.toFixed(2)}\n\nProceed with cancellation?`;
//       if (!window.confirm(confirmMsg)) return;

//       const response = await axios.delete(`${API_BASE}/api/booking/${booking._id}`, {
//         data: { refundPercent },
//         headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
//       });

//       if (response?.data?.booking) {
//         const returned = response.data.booking;
//         setBookings((prev) => prev.map((b) => (b._id === returned._id ? returned : b)));
//       } else if (response?.data?.success === false) {
//         alert(response.data.message || "Cancellation failed on server");
//       } else {
//         setBookings((prev) => prev.filter((b) => b._id !== booking._id));
//       }

//       alert(`Booking cancelled. Refund: ₹${refundAmount.toFixed(2)} (${refundPercent}%).`);
//     } catch (err: any) {
//       console.error("cancel booking error:", err);
//       const msg = err?.response?.data?.message ?? "Failed to cancel booking";
//       alert(msg);
//     }
//   };

//   const handlePayNow = async (bookingId: string, amountInRupees: number) => {
//     try {
//       await loadRazorpayScript();
//       const amountInPaise = Math.round(Number(amountInRupees) * 100);

//       const { data: paymentData } = await axios.post(
//         `${API_BASE}/api/payment/initiate-payment`,
//         { bookingId, amount: amountInPaise, isPaise: true },
//         { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//       );

//       const options = {
//         key: RZP_KEY,
//         amount: paymentData.amount,
//         currency: "INR",
//         order_id: paymentData.orderId,
//         handler: async (response: any) => {
//           try {
//             const verifyResp = await axios.post(
//               `${API_BASE}/api/payment/verify-payment`,
//               {
//                 bookingId,
//                 razorpay_order_id: paymentData.orderId,
//                 razorpay_payment_id: response.razorpay_payment_id,
//                 razorpay_signature: response.razorpay_signature,
//                 extend: false,
//                 isPaise: true,
//               },
//               { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//             );

//             alert("Payment successful!");
//             setBookings((prev) => prev.map((b) => (b._id === bookingId ? { ...b, paymentStatus: "paid" } : b)));

//             const otpObj = verifyResp?.data?.otp;
//             if (otpObj?.otp) {
//               setGeneratedOtps((prev) => ({ ...prev, [bookingId]: { otp: otpObj.otp, expiresAt: otpObj.expiresAt } }));
//             }
//           } catch (e) {
//             console.error(e);
//             alert("Payment verification failed");
//           }
//         },
//         prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
//         theme: { color: "#FFC107" },
//       };

//       const razorpay = new (window as any).Razorpay(options);
//       razorpay.open();
//     } catch (err) {
//       console.error("handlePayNow error:", err);
//       alert("Failed to initiate payment");
//     }
//   };

//   const handleExtendAndPay = async (booking: Booking) => {
//     try {
//       const totals = computeTotalsForBooking(booking);
//       const amountRupees = Number(totals.perHour || 0);
//       await loadRazorpayScript();
//       const amountInPaise = Math.round(amountRupees * 100);

//       const { data: paymentData } = await axios.post(
//         `${API_BASE}/api/payment/initiate-payment`,
//         { bookingId: booking._id, amount: amountInPaise, extend: true, isPaise: true },
//         { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//       );

//       const options = {
//         key: RZP_KEY,
//         amount: paymentData.amount,
//         currency: "INR",
//         order_id: paymentData.orderId,
//         handler: async (response: any) => {
//           try {
//             const verifyResp = await axios.post(
//               `${API_BASE}/api/payment/verify-payment`,
//               {
//                 bookingId: booking._id,
//                 razorpay_order_id: paymentData.orderId,
//                 razorpay_payment_id: response.razorpay_payment_id,
//                 razorpay_signature: response.razorpay_signature,
//                 extend: true,
//                 isPaise: true,
//               },
//               { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//             );

//             const originalEndTs = booking.endTime ? new Date(booking.endTime).getTime() : Date.now();
//             const newEnd = new Date(originalEndTs + 60 * 60 * 1000);
//             setBookings((prev) =>
//               prev.map((b) =>
//                 b._id === booking._id ? { ...b, endTime: newEnd.toISOString(), paymentStatus: "paid", status: "active" } : b
//               )
//             );

//             if (verifyResp?.data?.booking) {
//               const returned = verifyResp.data.booking;
//               setBookings((prev) => prev.map((b) => (b._id === returned._id ? returned : b)));
//             }

//             alert("Extension payment successful — booking extended by 1 hour.");

//             const maybeOtp = verifyResp?.data?.otp;
//             if (maybeOtp?.otp) {
//               setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: maybeOtp.otp, expiresAt: maybeOtp.expiresAt } }));
//               navigate("/track", { state: { parkingSpace: booking.parkingSpace, otp: maybeOtp.otp, bookingId: booking._id, expiresAt: maybeOtp.expiresAt } });
//               return;
//             }
//           } catch (e) {
//             console.error("Extension payment verification failed", e);
//             alert("Extension payment verification failed");
//           }
//         },
//         prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
//         theme: { color: "#FFC107" },
//       };

//       const razorpay = new (window as any).Razorpay(options);
//       razorpay.open();
//     } catch (err) {
//       console.error("handleExtendAndPay error:", err);
//       alert("Failed to create extension payment. Please try again.");
//     }
//   };

//   const handlePayFine = async (booking: Booking) => {
//     try {
//       const now = Date.now();
//       const endTs = booking.endTime ? new Date(booking.endTime).getTime() : now;
//       // const overdueMs = Math.max(0, now - endTs);
//       // const overdueHours = Math.max(1, Math.ceil(overdueMs / (1000 * 60 * 60)));

//       const totals = computeTotalsForBooking(booking);
//       const fallbackPerHour = totals.perHour || 0;
//       const bookingTotalPrice = Number(booking.priceParking ?? 0);
//       // const fineAmount = 100 + overdueHours * (bookingTotalPrice > 0 ? bookingTotalPrice : fallbackPerHour);
//       // const fineInPaise = Math.round(fineAmount * 100);
//       const fineInPaise = Math.round((booking.totalPrice || 0) * 100);

//       await loadRazorpayScript();

//       const { data: paymentData } = await axios.post(
//         `${API_BASE}/api/payment/initiate-payment`,
//         { bookingId: booking._id, amount: fineInPaise, isPaise: true, fine: true },
//         { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//       );

//       const options = {
//         key: RZP_KEY,
//         amount: paymentData.amount,
//         currency: "INR",
//         order_id: paymentData.orderId,
//         handler: async (response: any) => {
//           try {
//             const verifyResp = await axios.post(
//               `${API_BASE}/api/payment/verify-payment`,
//               {
//                 bookingId: booking._id,
//                 razorpay_order_id: paymentData.orderId,
//                 razorpay_payment_id: response.razorpay_payment_id,
//                 razorpay_signature: response.razorpay_signature,
//                 extend: false,
//                 isPaise: true,
//                 fine: true,
//               },
//               { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
//             );

//             const returnedBooking = verifyResp?.data?.booking;
//             const returnedOtpObj = verifyResp?.data?.otp;

//             // --- FIX: update only the correct booking and mark finePaid ---
//             if (returnedBooking) {
//               setBookings((prev) =>
//                 prev.map((b) =>
//                   b._id === returnedBooking._id ? { ...returnedBooking, finePaid: true } : b
//                 )
//               );
//             } else {
//               setBookings((prev) =>
//                 prev.map((b) =>
//                   b._id === booking._id ? { ...b, paymentStatus: "paid", finePaid: true } : b
//                 )
//               );
//             }

//             if (returnedOtpObj?.otp) {
//               setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: returnedOtpObj.otp, expiresAt: returnedOtpObj.expiresAt } })); 
//               alert(`Fine paid. Checkout OTP generated: ${returnedOtpObj.otp}. Provide this to provider to checkout.`);
//               return;
//             }

//             try {
//               const otpRes = await requestOTPFromServer(booking._id);
//               setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: otpRes.otp, expiresAt: otpRes.expiresAt } }));
//               alert(`Fine paid. Checkout OTP generated: ${otpRes.otp}. Provide this to provider to checkout.`);
//             } catch (otpErr) {
//               console.error("Failed to generate OTP after fine payment", otpErr);
//               alert("Fine paid but failed to generate checkout OTP. Contact provider/admin.");
//             }
//           } catch (e) {
//             console.error("Fine payment verification failed", e);
//             alert("Fine payment verification failed");
//           }
//         },
//         prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
//         theme: { color: "#FFC107" },
//       };

//       const razorpay = new (window as any).Razorpay(options);
//       razorpay.open();
//     } catch (err) {
//       console.error("handlePayFine error:", err);
//       alert("Failed to initiate fine payment. Try again.");
//     }
//   };

//   const handleGenerateOtpForCompletion = async (booking: Booking) => {
//     try {
//       const res = await requestOTPFromServer(booking._id);
//       setGeneratedOtps((prev) => ({ ...prev, [booking._id]: { otp: res.otp, expiresAt: res.expiresAt } }));
//     } catch (err) {
//       console.error("Failed to generate OTP", err);
//       alert("Failed to generate OTP. Try again.");
//     }
//   };

//   const handleTrackNow = async (booking: Booking) => {
//     try {
//       const res = await requestOTPFromServer(booking._id);
//       navigate("/track", {
//         state: {
//           parkingSpace: booking.parkingSpace,
//           otp: res.otp,
//           bookingId: booking._id,
//           expiresAt: res.expiresAt,
//         },
//       });
//     } catch (e) {
//       console.error("handleTrackNow error:", e);
//       alert("Failed to generate OTP. Try again.");
//     }
//   };

//   // ---------------- Rating: buyer -> seller functions ----------------
//   const openRatingFor = (booking: Booking) => {
//     setRatingBooking(booking);
//     setRatingValue(5);
//     setRatingComment("");
//     setRatingModalOpen(true);
//   };

//   // replace only the submitRating function in MyBookings.tsx
// const submitRating = async () => {
//   if (!ratingBooking) return;
//   try {
//     setRatingSubmitting(true);
//     const token = localStorage.getItem("token");
//     // quick validation client side
//     if (!ratingValue || ratingValue < 1 || ratingValue > 5) {
//       alert("Please select a rating between 1 and 5.");
//       setRatingSubmitting(false);
//       return;
//     }

//     const resp = await axios.post(
//       `${API_BASE}/api/ratings`,
//       {
//         bookingId: ratingBooking._id,
//         score: ratingValue,
//         comment: ratingComment,
//       },
//       { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
//     );

//     // success path
//     setBookings((prev) => prev.map((b) => (b._id === ratingBooking._id ? { ...b, buyerRatedSeller: true } : b)));
//     setRatingModalOpen(false);
//     setRatingBooking(null);
//     alert("Thanks! Your rating was submitted.");
//   } catch (err: any) {
//     // improved diagnostics: show status + server body message if present
//     console.error("rating error", err);
//     const status = err?.response?.status;
//     const data = err?.response?.data;
//     // show as much helpful text to user (but not entire stack)
//     const serverMsg = data?.message || data?.error || JSON.stringify(data || {});
//     alert(`Failed to save rating${status ? ` (status ${status})` : ""}.\nServer: ${serverMsg}`);
//     // also log to console for deeper inspection
//     console.groupCollapsed("Rating error details");
//     console.log("Error object:", err);
//     if (err?.response) {
//       console.log("Response headers:", err.response.headers);
//       console.log("Response data:", err.response.data);
//       console.log("Response status:", err.response.status);
//     }
//     console.groupEnd();
//   } finally {
//     setRatingSubmitting(false);
//   }
// };


//   const statusLabel = (s?: string) => {
//     switch (s) {
//       case "pending":
//         return { label: "Pending", color: "text-yellow-600", bgColor: "bg-yellow-100", borderColor: "border-yellow-200", icon: FaClock };
//       case "accepted":
//         return { label: "Accepted", color: "text-blue-600", bgColor: "bg-blue-100", borderColor: "border-blue-200", icon: FaCheckCircle };
//       case "confirmed":
//         return { label: "Confirmed", color: "text-indigo-600", bgColor: "bg-indigo-100", borderColor: "border-indigo-200", icon: FaCheckCircle };
//       case "active":
//         return { label: "Active", color: "text-green-600", bgColor: "bg-green-100", borderColor: "border-green-200", icon: FaCar };
//       case "overdue":
//         return { label: "Overdue", color: "text-red-600", bgColor: "bg-red-100", borderColor: "border-red-200", icon: FaExclamationTriangle };
//       case "rejected":
//         return { label: "Rejected", color: "text-red-600", bgColor: "bg-red-100", borderColor: "border-red-200", icon: FaTimesCircle };
//       case "completed":
//         return { label: "Completed", color: "text-gray-600", bgColor: "bg-gray-100", borderColor: "border-gray-200", icon: FaHistory };
//       case "cancelled":
//         return { label: "Cancelled", color: "text-red-600", bgColor: "bg-red-50", borderColor: "border-red-200", icon: FaTimesCircle };
//       default:
//         return { label: s ?? "Unknown", color: "text-gray-600", bgColor: "bg-gray-100", borderColor: "border-gray-200", icon: FaClock };
//     }
//   };

//   const getStatusAccent = (status?: string) => {
//     switch (status) {
//       case 'active':    return '#10B981';
//       case 'overdue':   return '#EF4444';
//       case 'accepted':  return '#3B82F6';
//       case 'confirmed': return '#6366F1';
//       case 'pending':   return '#F59E0B';
//       case 'completed': return '#8B5CF6';
//       case 'cancelled': return '#9CA3AF';
//       default:          return '#6366F1';
//     }
//   };

//   const formatTime = (iso?: string | null) => {
//     if (!iso) return 'N/A';
//     const d = new Date(iso);
//     return (
//       d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) +
//       '\n' +
//       d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
//     );
//   };

//   const formatDuration = (startISO?: string | null, endISO?: string | null) => {
//     const h = getHoursDuration(startISO, endISO);
//     if (h <= 0) return '--';
//     const hrs = Math.floor(h);
//     const mins = Math.round((h - hrs) * 60);
//     if (hrs === 0) return `${mins}m`;
//     if (mins === 0) return `${hrs}h`;
//     return `${hrs}h ${mins}m`;
//   };

//   const FILTERS = [
//     { id: 'all',       label: 'All' },
//     { id: 'upcoming',  label: 'Upcoming' },
//     { id: 'active',    label: 'Active' },
//     { id: 'overdue',   label: 'Overdue' },
//     { id: 'completed', label: 'Completed' },
//     { id: 'cancelled', label: 'Cancelled' },
//   ];

//   const displayedBookings = bookings.filter((b) => {
//     if (activeTab === 'all') return true;
//     if (activeTab === 'upcoming') return ['pending', 'accepted', 'confirmed'].includes(b.status || '');
//     return b.status === activeTab;
//   });

//   const statCounts = {
//     upcoming:  bookings.filter(b => ['pending', 'accepted', 'confirmed'].includes(b.status || '')).length,
//     active:    bookings.filter(b => b.status === 'active').length,
//     overdue:   bookings.filter(b => b.status === 'overdue').length,
//     completed: bookings.filter(b => b.status === 'completed').length,
//   };

// const handleDownloadInvoice = async (
//  bookingId:string
// ) => {

// try{

// const res=await api.get(
// `payment/invoice/${bookingId}`
// );

// if(!res.data?.invoiceUrl){
//  alert("Invoice not available");
//  return;
// }

// const fileResponse=await fetch(
// res.data.invoiceUrl + "?fl_attachment"
// );

// const blob=await fileResponse.blob();

// const blobUrl=
// window.URL.createObjectURL(blob);

// const a=
// document.createElement("a");

// a.href=blobUrl;

// a.download=
// `${res.data.invoiceNumber}.pdf`;

// document.body.appendChild(a);

// a.click();

// a.remove();

// window.URL.revokeObjectURL(
// blobUrl
// );

// }catch(err){
// console.error(err);
// alert("Download failed");
// }
// };

// const getFineBreakdown = (booking: Booking) => {
//   const totalFine = Number(booking.totalPrice || 0);

//   // get per hour safely
//   const perHour =
//     Number(
//       booking.priceParking ??
//       booking.pricePerHour ??
//       0
//     );

//   const now = Date.now();
//   const end = booking.endTime ? new Date(booking.endTime).getTime() : now;

//   const overdueMs = Math.max(0, now - end);
//   const hours = Math.ceil(overdueMs / (1000 * 60 * 60));

//   if (hours <= 0) {
//     return {
//       baseFine: 0,
//       overdueCharge: 0,
//       hours: 0,
//       perHour,
//       totalFine,
//     };
//   }

//   // 🔥 reconstruct (approx, UI only)
//   const baseFine = 100;
//   const overdueCharge = hours * perHour;

//   return {
//     baseFine,
//     overdueCharge,
//     hours,
//     perHour,
//     totalFine,
//   };
// };



//   if (loading) {
//     return (
//       <div className="min-h-screen bg-[#F0F2F8]">
//         <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}>
//           <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/[0.07]" />
//           <div className="pointer-events-none absolute -bottom-6 left-20 h-24 w-24 rounded-full bg-white/[0.05]" />
//           <div className="relative px-5 pb-8 pt-12">
//             <h1 className="text-2xl font-black tracking-tight text-white">My Bookings</h1>
//             <p className="mt-0.5 text-[12px] text-white/65 font-medium">Track & manage your bookings</p>
//             <div className="mt-6 grid grid-cols-4 gap-2">
//               {['Upcoming','Active','Overdue','Done'].map((l) => (
//                 <div key={l} className="rounded-2xl bg-white/10 border border-white/20 p-3 text-center animate-pulse">
//                   <div className="h-6 w-6 rounded-full bg-white/20 mx-auto mb-1" />
//                   <div className="h-2 w-10 rounded bg-white/20 mx-auto" />
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>
//         <div className="space-y-4 p-4 pt-5">
//           {[1, 2, 3].map((k) => <div key={k} className="h-56 animate-pulse rounded-3xl bg-white shadow-sm" />)}
//         </div>
//       </div>
//     );
//   }

//   if (error) {
//     return (
//       <div className="min-h-screen bg-[#F0F2F8] flex flex-col">
//         <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)' }}>
//           <div className="relative px-5 pb-8 pt-12">
//             <button type="button" onClick={() => navigate(-1)}
//               className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 border border-white/30 text-white mb-4">
//               <FaArrowLeft size={14} />
//             </button>
//             <h1 className="text-2xl font-black tracking-tight text-white">My Bookings</h1>
//           </div>
//         </div>
//         <div className="flex flex-1 items-center justify-center p-8">
//           <div className="flex flex-col items-center gap-4 text-center">
//             <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 border border-red-100">
//               <FaExclamationTriangle className="text-red-500 text-2xl" />
//             </div>
//             <div>
//               <p className="font-black text-[#1C1C2E]">Failed to load</p>
//               <p className="text-sm text-[#9CA3AF] mt-1">{error}</p>
//             </div>
//           </div>
//         </div>
//       </div>
//     );
//   }


//   // ---------------- render ----------------
//   return (
//     <div className="min-h-screen bg-[#F0F2F8] md:pb-0 pb-24">

//       {/* ── Header with embedded stats ── */}
//       <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}>
//         <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/[0.07]" />
//         <div className="pointer-events-none absolute -bottom-8 left-20 h-28 w-28 rounded-full bg-white/[0.05]" />
//         <div className="pointer-events-none absolute right-28 top-10 h-16 w-16 rounded-full bg-white/[0.04]" />

//         <div className="relative px-5 pt-12 pb-6">
//           <div className="flex items-center gap-3 mb-6">
//             <button type="button" onClick={() => navigate(-1)}
//               className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 text-white transition-all active:scale-95">
//               <FaArrowLeft size={14} />
//             </button>
//             <div>
//               <h1 className="text-[22px] font-black tracking-tight text-white leading-tight">My Bookings</h1>
//               <p className="text-[12px] text-white/60 font-medium">Track & manage your bookings</p>
//             </div>
//           </div>

//           {/* Stats in header */}
//           <div className="grid grid-cols-4 gap-2">
//             {([
//               { label: 'Upcoming', count: statCounts.upcoming,  color: '#A5B4FC' },
//               { label: 'Active',   count: statCounts.active,    color: '#6EE7B7' },
//               { label: 'Overdue',  count: statCounts.overdue,   color: '#FCA5A5' },
//               { label: 'Done',     count: statCounts.completed, color: '#DDD6FE' },
//             ] as { label: string; count: number; color: string }[]).map((s) => (
//               <div key={s.label} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[0.12] border border-white/[0.18] py-3 px-2">
//                 <span className="text-xl font-black leading-none" style={{ color: s.color }}>{s.count}</span>
//                 <span className="text-[9px] font-bold text-white/50">{s.label}</span>
//               </div>
//             ))}
//           </div>
//         </div>
//       </div>

//       {/* ── Filter chips ── */}
//       <div className="flex gap-2 overflow-x-auto px-4 py-3.5 [&::-webkit-scrollbar]:hidden">
//         {FILTERS.map((f) => {
//           const isActive = activeTab === f.id;
//           return (
//             <button key={f.id} type="button" onClick={() => setActiveTab(f.id)}
//               className={`shrink-0 rounded-full px-4 py-2 text-[12px] font-bold transition-all duration-200 ${
//                 isActive
//                   ? 'bg-[#4F46E5] text-white shadow-md shadow-indigo-200/60'
//                   : 'bg-white text-[#6B7280] border border-gray-100 shadow-sm'
//               }`}>
//               {f.label}
//             </button>
//           );
//         })}
//       </div>

//       {/* ── Booking list ── */}
//       <div className="px-4 pb-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
//         {displayedBookings.length === 0 ? (
//           <div className="col-span-full flex flex-col items-center gap-4 rounded-3xl bg-white py-16 px-8 text-center shadow-sm border border-gray-100">
//             <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50">
//               <FaParking className="text-[#4F46E5] text-3xl" />
//             </div>
//             <div>
//               <p className="text-lg font-black text-[#1C1C2E]">No bookings found</p>
//               <p className="text-sm text-[#9CA3AF] mt-1 leading-relaxed">
//                 {activeTab === 'all' ? 'You have no bookings yet.' : `No ${activeTab} bookings here.`}
//               </p>
//             </div>
//           </div>
//         ) : (
//           displayedBookings.map((booking) => {
//             const fine = getFineBreakdown(booking);
//             const now = Date.now();
//             const endTs = booking.endTime ? new Date(booking.endTime).getTime() : NaN;
//             const isBookingActive = booking.status === 'active';
//             const isOverdue = booking.status === 'overdue';
//             const accent = getStatusAccent(booking.status);

//             const totals = computeTotalsForBooking(booking);
//             const extensionAmount = Math.ceil(totals.perHour);
//             const generated = generatedOtps[booking._id] ?? (booking.secondOtp ? { otp: booking.secondOtp, expiresAt: booking.secondOtpExpires } : undefined);

//             const payableStatuses = ['pending', 'accepted', 'confirmed'];
//             const showPayNow = booking.paymentStatus === 'pending' && payableStatuses.includes(booking.status || '');

//             const overdueMs = !isNaN(endTs) ? Math.max(0, now - endTs) : 0;
//             const overdueHours = overdueMs > 0 ? Math.ceil(overdueMs / (1000 * 60 * 60)) : 0;
//             const bookingTotalPrice = Number(booking.totalPrice ?? 0);
//             const finePerHour = bookingTotalPrice > 0 ? bookingTotalPrice : totals.perHour;
//             // const previewFine = overdueHours > 0 ? 100 + overdueHours * finePerHour : 0;

//             const hasEnded = !isNaN(endTs) && now > endTs;
//             const showPayFine =
//   hasEnded &&
//   !['completed', 'cancelled'].includes(booking.status || '') &&
//   !booking.finePaid;

//             const refundPercent = getCancelRefundPercent(booking);
//             const paidAmount = Number(booking.totalPrice ?? booking.totalPrice ?? totals.originalTotal ?? 0);
//             const refundAmount = +(paidAmount * (refundPercent / 100));
//             const hasRefund = !!(booking.refund?.amount && booking.refund.amount > 0) || booking.paymentStatus === 'refunded';

//             const msLeft = !isNaN(endTs) ? Math.max(0, endTs - now) : 0;
//             const minsLeft = Math.floor(msLeft / 60000);
//             const hrsLeft = Math.floor(minsLeft / 60);
//             const minRemainder = minsLeft % 60;
//             const timeLeftStr = hrsLeft > 0 ? `${hrsLeft}h ${minRemainder}m left` : minsLeft > 0 ? `${minsLeft}m left` : 'Ending now';
//             const timeLeftColor = minsLeft <= 15 ? '#EF4444' : minsLeft <= 30 ? '#F59E0B' : '#10B981';

//             const statusBadgeLabel = (() => {
//               switch (booking.status) {
//                 case 'pending':   return 'Pending';
//                 case 'accepted':  return 'Accepted';
//                 case 'confirmed': return 'Confirmed';
//                 case 'active':    return 'Active';
//                 case 'overdue':   return 'Overdue';
//                 case 'completed': return 'Completed';
//                 case 'cancelled': return 'Cancelled';
//                 default:          return booking.status ?? 'Unknown';
//               }
//             })();

//             return (
//               /* ── Ticket Card ── */
//               <div key={booking._id} className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_28px_rgba(0,0,0,0.09)]">

//                 {/* ── Colored header section ── */}
//                 <div className="relative overflow-hidden px-5 py-4"
//                   style={{ background: `linear-gradient(135deg, ${accent}E0 0%, ${accent}A0 100%)` }}>
//                   {/* decorative blobs */}
//                   <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/10" />
//                   <div className="pointer-events-none absolute right-12 bottom-0 h-14 w-14 rounded-full bg-black/10" />

//                   <div className="relative flex items-start justify-between gap-3">
//                     <div className="min-w-0 flex-1">
//                       <div className="flex items-center gap-2 mb-1">
//                         <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/25 backdrop-blur-sm">
//                           <FaParking className="text-white text-sm" />
//                         </div>
//                         <h3 className="font-black text-white text-[15px] leading-tight truncate">
//                           {booking.parkingSpace?.title || 'Parking Space'}
//                         </h3>
//                       </div>
//                       <div className="ml-10 flex items-center gap-1">
//                         <FaMapMarkerAlt size={9} className="text-white/55 shrink-0" />
//                         <p className="text-[11px] text-white/65 truncate">{formatAddress(booking.parkingSpace?.address)}</p>
//                       </div>
//                     </div>
//                     <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white/25 border border-white/35 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm">
//                       <span className="h-1.5 w-1.5 rounded-full bg-white" />
//                       {statusBadgeLabel}
//                     </span>
//                   </div>
//                 </div>

//                 {/* ── Ticket notch divider ── */}
//                 <div className="relative flex items-center -my-px">
//                   <div className="absolute -left-3.5 h-7 w-7 rounded-full bg-[#F0F2F8]" />
//                   <div className="flex-1 border-t-2 border-dashed border-gray-200 mx-3" />
//                   <div className="absolute -right-3.5 h-7 w-7 rounded-full bg-[#F0F2F8]" />
//                 </div>

//                 {/* ── Check-in / Check-out ── */}
//                 <div className="px-5 pt-4 pb-3">
//                   <div className="flex items-center">
//                     {/* Check-in */}
//                     <div className="flex-1">
//                       <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1.5" style={{ color: `${accent}99` }}>Check-in</p>
//                       {booking.startTime ? (
//                         <>
//                           <p className="text-[16px] font-black text-[#1C1C2E] leading-none">
//                             {new Date(booking.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
//                           </p>
//                           <p className="text-[10px] text-[#9CA3AF] font-semibold mt-1">
//                             {new Date(booking.startTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
//                           </p>
//                         </>
//                       ) : <p className="text-[16px] font-black text-[#1C1C2E]">N/A</p>}
//                     </div>

//                     {/* Duration pill */}
//                     <div className="flex flex-col items-center gap-1.5 px-3 shrink-0">
//                       <div className="h-px w-10 bg-gray-200" />
//                       <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[11px] font-extrabold text-[#6B7280] whitespace-nowrap">
//                         {formatDuration(booking.startTime, booking.endTime)}
//                       </span>
//                       <div className="h-px w-10 bg-gray-200" />
//                     </div>

//                     {/* Check-out */}
//                     <div className="flex-1 text-right">
//                       <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1.5 text-[#059669]/60">Check-out</p>
//                       {booking.endTime ? (
//                         <>
//                           <p className="text-[16px] font-black text-[#1C1C2E] leading-none">
//                             {new Date(booking.endTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
//                           </p>
//                           <p className="text-[10px] text-[#9CA3AF] font-semibold mt-1">
//                             {new Date(booking.endTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
//                           </p>
//                         </>
//                       ) : <p className="text-[16px] font-black text-[#1C1C2E]">N/A</p>}
//                     </div>
//                   </div>
//                 </div>

//                 {/* ── Thin rule ── */}
//                 <div className="mx-5 border-t border-gray-100" />

//                 {/* ── Price row ── */}

// {/* ── Price Breakdown ── */}
// <div className="px-5 pb-4">
//   <button
//     type="button"
//     onClick={() =>
//       setShowPriceBreakdown((prev) => ({
//         ...prev,
//         [booking._id]: !prev[booking._id],
//       }))
//     }
//     className="flex w-full items-center justify-between rounded-2xl bg-[#F8F9FF] border border-[#EEF2FF] px-4 py-3 transition-all"
//   >
//     <div className="flex items-center gap-2">
//       <span className="text-[12px] font-extrabold text-[#6366F1] uppercase tracking-wider">
//         Price Breakdown
//       </span>
//       <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-black text-[#4F46E5]">
//         ₹{(booking.totalPrice || 0).toFixed(2)}
//       </span>
//     </div>
//     <span
//       className="text-[#6366F1] text-xs transition-transform duration-200"
//       style={{ display: "inline-block", transform: showPriceBreakdown[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
//     >
//       ▼
//     </span>
//   </button>

//   {showPriceBreakdown[booking._id] && (
//     <div className="mt-2 rounded-2xl bg-[#F8F9FF] border border-[#EEF2FF] px-4 py-3 space-y-2.5 animate-fadeIn">
//       <div className="flex justify-between text-[13px] text-[#6B7280]">
//         <span>Parking price</span>
//         <span className="font-semibold text-[#1C1C2E]">
//           ₹{(booking.baseAmount ?? booking.totalPrice ?? 0).toFixed(2)}
//         </span>
//       </div>
//       <div className="flex justify-between text-[13px] text-[#6B7280]">
//         <span>Convenience fee</span>
//         <span className="font-bold text-green-600">
//           {booking.convenienceFee > 0 ? `₹${booking.convenienceFee.toFixed(2)}` : "FREE"}
//         </span>
//       </div>
//       <div className="flex justify-between text-[13px] text-[#6B7280]">
//         <span>Handling fee</span>
//         <span className="font-bold text-green-600">
//           {booking.handlingFee > 0 ? `₹${booking.handlingFee.toFixed(2)}` : "FREE"}
//         </span>
//       </div>
//       <div className="flex justify-between text-[13px] text-[#6B7280]">
//         <span>GST (18%)</span>
//         <span className="font-semibold text-[#1C1C2E]">₹{(booking.gstAmount ?? 0).toFixed(2)}</span>
//       </div>
//       <div className="border-t border-dashed border-[#E5E7EB]" />
//       <div className="flex justify-between items-center">
//         <span className="text-[14px] font-extrabold text-[#1C1C2E]">Total Amount</span>
//         <span className="text-[16px] font-black text-[#4F46E5]">
//           ₹{(booking.totalPrice || 0).toFixed(2)}
//         </span>
//       </div>
//     </div>
//   )}
// </div>

//                 {/* ── Alert banners ── */}
//                 <div className="px-5 space-y-2 pb-2">
//                   {isBookingActive && !isNaN(endTs) && now < endTs && (
//                     <div className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
//                       style={{ background: `${timeLeftColor}12`, border: `1px solid ${timeLeftColor}35` }}>
//                       <MdTimer style={{ color: timeLeftColor }} className="shrink-0 text-base" />
//                       <span className="text-[12px] font-bold" style={{ color: timeLeftColor }}>{timeLeftStr}</span>
//                     </div>
//                   )}
//                   {(isOverdue || (hasEnded && !['completed','cancelled'].includes(booking.status || ''))) && overdueHours > 0 && (
//                     <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5">
//                       <FaExclamationTriangle className="text-red-400 shrink-0 text-xs" />
//                       <span className="text-[12px] font-bold text-red-600">Overdue by {overdueHours}h — fine accruing</span>
//                     </div>
//                   )}
//                   {showPayNow && (
//                     <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5">
//                       <FaMoneyBillWave className="text-amber-500 shrink-0 text-xs" />
//                       <span className="text-[12px] font-bold text-amber-700">Payment pending — confirm your booking</span>
//                     </div>
//                   )}
//                   {hasRefund && (
//                     <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-100 px-3.5 py-2.5">
//                       <FaMoneyBillWave className="text-rose-400 shrink-0 text-xs" />
//                       <span className="text-[11px] font-semibold text-rose-600">
//                         Refunded ₹{(booking.refund?.amount ?? 0).toFixed(2)}
//                         {booking.refund?.processedAt && ` · ${new Date(booking.refund.processedAt).toLocaleDateString()}`}
//                       </span>
//                     </div>
//                   )}
//                 </div>

//                 {/* ── OTP section ── */}
//                 {generated && booking.status !== "completed" && (
//                   <div className="mx-5 mb-3 rounded-xl border border-dashed border-[#6366F1]/30 overflow-hidden"
//                     style={{ background: 'linear-gradient(135deg, #EEEEFF 0%, #F3EEFF 100%)' }}>
//                     <div className="flex items-center justify-between px-4 py-3">
//                       <div>
//                         <p className="text-[8px] font-extrabold uppercase tracking-widest text-[#6366F1]/50">Checkout OTP</p>
//                         <p className="mt-1.5 text-[24px] font-black tracking-[8px] text-[#4F46E5]">{generated.otp}</p>
//                         {generated.expiresAt && (
//                           <div className="flex items-center gap-1 mt-0.5">
//                             <MdTimer className="text-[#9CA3AF] text-xs shrink-0" />
//                             <p className="text-[9px] text-[#9CA3AF] font-medium">
//                               Expires {new Date(generated.expiresAt).toLocaleTimeString()}
//                             </p>
//                           </div>
//                         )}
//                       </div>
//                       <button type="button"
//                         onClick={() => { navigator.clipboard?.writeText(generated.otp); alert('OTP copied'); }}
//                         className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-lg shadow-indigo-200 active:scale-95 transition-transform">
//                         <FaClipboard className="text-xs" />
//                       </button>
//                     </div>
//                   </div>
//                 )}

//                 {/* ── Action buttons ── */}
//                 <div className="px-5 pb-5 space-y-2.5">
//                   {showPayNow && (
//                     <button type="button" onClick={() => handlePayNow(booking._id, booking.totalPrice || 0)}
//                       className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md active:scale-[0.98] transition-transform"
//                       style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
//                       <MdPayment className="text-base" /> Pay Now — ₹{(booking.totalPrice || 0).toFixed(2)}
//                     </button>
//                   )}

//                   {isBookingActive && !isNaN(endTs) && now < endTs && (
//                     <div className="space-y-2.5">
//                       <div className="grid grid-cols-2 gap-2.5">
//                         <button type="button" onClick={() => handleGenerateOtpForCompletion(booking)}
//                           className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
//                           style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
//                           Check Out
//                         </button>
//                         <button type="button" onClick={() => handleTrackNow(booking)}
//                           className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
//                           style={{ background: 'linear-gradient(135deg, #4F46E5, #6366F1)' }}>
//                           <MdDirectionsCar /> Track
//                         </button>
//                       </div>

//                       {booking.paymentStatus === "paid" && (
// <button
//  type="button"
//  onClick={()=>handleDownloadInvoice(booking._id)}
//  className="
//  flex w-full items-center justify-center gap-2
//  rounded-xl py-3.5
//  text-[13px] font-extrabold text-white
//  active:scale-[0.98] transition-transform"
//  style={{
//  background:
//  'linear-gradient(135deg,#0f766e,#14b8a6)'
// }}
// >
//   <FaFileInvoice />
//  Download Invoice PDF
// </button>
// )}
//                       <button type="button" onClick={() => handleExtendAndPay(booking)}
//                         className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
//                         style={{ background: 'linear-gradient(135deg, #7C3AED, #A855F7)' }}>
//                         Extend 1 Hour — ₹{extensionAmount}
//                       </button>
//                     </div>
//                   )}

//                   {isBookingActive && !isNaN(endTs) && now >= endTs && (
//                     <button disabled className="flex w-full items-center justify-center rounded-xl bg-gray-100 py-3.5 text-[13px] font-bold text-[#9CA3AF] border border-gray-200">
//                       Check-out Time Over
//                     </button>
//                   )}
// {showPayFine && (
//   <>
//     <div className="px-5 pb-2">
//       <button
//         type="button"
//         onClick={() =>
//           setShowFineBreakdown((prev) => ({
//             ...prev,
//             [booking._id]: !prev[booking._id],
//           }))
//         }
//         className="flex w-full items-center justify-between rounded-2xl bg-[#FFF5F5] border border-[#FEE2E2] px-4 py-3 transition-all"
//       >
//         <div className="flex items-center gap-2">
//           <span className="text-[12px] font-extrabold text-red-500 uppercase tracking-wider">
//             Fine Breakdown
//           </span>
//           <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-black text-red-600">
//             ₹{fine.totalFine.toFixed(2)}
//           </span>
//         </div>
//         <span
//           className="text-red-400 text-xs transition-transform duration-200"
//           style={{ display: "inline-block", transform: showFineBreakdown[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
//         >
//           ▼
//         </span>
//       </button>

//       {showFineBreakdown[booking._id] && (
//         <div className="mt-2 rounded-2xl bg-[#FFF5F5] border border-[#FEE2E2] px-4 py-3 space-y-2.5">
//           <div className="flex justify-between text-[13px] text-gray-400">
//             <div>
//               <p>Booking price</p>
//               <p className="text-[11px]">Already paid</p>
//             </div>
//             <span className="text-green-600 font-bold">PAID</span>
//           </div>
//           <div className="border-t border-dashed border-gray-300" />
//           <div className="flex justify-between text-[13px]">
//             <div>
//               <p className="text-red-500 font-semibold">Overdue charge</p>
//               <p className="text-[11px] text-gray-500">{fine.hours}h × ₹{fine.perHour}/hr</p>
//             </div>
//             <span className="text-red-600 font-bold">₹{fine.overdueCharge.toFixed(2)}</span>
//           </div>
//           <div className="flex justify-between text-[13px]">
//             <div>
//               <p className="text-red-500 font-semibold">Late penalty</p>
//               <p className="text-[11px] text-gray-500">Fixed penalty for exceeding slot</p>
//             </div>
//             <span className="text-red-600 font-bold">₹{fine.baseFine.toFixed(2)}</span>
//           </div>
//           <div className="border-t border-gray-300" />
//           <div className="flex justify-between items-center">
//             <span className="text-[14px] font-bold text-black">Total Fine</span>
//             <span className="text-[18px] font-black text-red-600">₹{fine.totalFine.toFixed(2)}</span>
//           </div>
//         </div>
//       )}
//     </div>

//     <div className="px-5 pb-2">
//       <button
//         type="button"
//         onClick={() => handlePayFine(booking)}
//         className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-red-100 active:scale-[0.98] transition-transform"
//         style={{ background: "linear-gradient(135deg, #187fbb, #187fbb)" }}
//       >
//         Pay Fine ₹{(booking.totalPrice || 0).toFixed(2)}
//       </button>
//     </div>
//   </>
// )}

//                   {['pending','accepted','confirmed'].includes(booking.status ?? '') && canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
//                     <button type="button" onClick={() => handleCancelBooking(booking)}
//                       className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 py-3 text-[13px] font-bold text-red-600 hover:bg-red-100 active:scale-[0.98] transition-all">
//                       <FaTimesCircle className="text-xs" />
//                       Cancel — Refund ₹{refundAmount.toFixed(2)} ({refundPercent}%)
//                     </button>
//                   )}

//                   {['pending','accepted','confirmed'].includes(booking.status ?? '') && !canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
//                     <p className="text-center text-[11px] font-semibold text-red-400 py-1">
//                       Cancellation not available within 1h of start
//                     </p>
//                   )}

//                   {booking.paymentStatus === 'paid' && !['cancelled','completed'].includes(booking.status || '') && !isBookingActive && (
//                     <button type="button" onClick={() => handleTrackNow(booking)}
//                       className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
//                       style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
//                       <MdDirectionsCar /> Track Now
//                     </button>
//                   )}

//                   {booking.status === 'completed' && !booking.buyerRatedSeller && (
//                     <button type="button" onClick={() => openRatingFor(booking)}
//                       className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-indigo-100 active:scale-[0.98] transition-transform"
//                       style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
//                       <FaStar className="text-yellow-300 text-xs" /> Rate Provider
//                     </button>
//                   )}

//                   {booking.status === 'completed' && booking.buyerRatedSeller && (
//                     <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-100 py-3 text-[12px] font-bold text-emerald-600">
//                       <FaCheckCircle className="text-xs" /> You rated this provider
//                     </div>
//                   )}
//                 </div>

//               </div>
//             );
//           })
//         )}
//       </div>

//       {/* ── Rating Modal ── */}
//       {ratingModalOpen && ratingBooking && (
//         <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
//           <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
//             <div className="flex items-start justify-between mb-4">
//               <div>
//                 <h3 className="text-[18px] font-black text-[#1e2f38]">Rate your provider</h3>
//                 <p className="text-[12px] text-[#9CA3AF] mt-0.5">
//                   {ratingBooking.parkingSpace?.title || 'Parking Space'}
//                 </p>
//               </div>
//               <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
//                 className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors">
//                 <FaTimesCircle className="text-xs" />
//               </button>
//             </div>

//             <div className="flex items-center justify-center gap-3 my-5">
//               {[1, 2, 3, 4, 5].map((s) => (
//                 <button key={s} type="button" onClick={() => setRatingValue(s)}
//                   className="text-3xl transition-transform hover:scale-110 active:scale-95">
//                   <FaStar className={ratingValue >= s ? 'text-yellow-400' : 'text-gray-200'} />
//                 </button>
//               ))}
//             </div>

//             <textarea
//               value={ratingComment}
//               onChange={(e) => setRatingComment(e.target.value)}
//               className="w-full rounded-2xl border border-[#E8ECFF] bg-[#F8F9FF] p-4 text-sm mb-5 outline-none resize-none focus:border-[#6366F1] focus:ring-2 focus:ring-[#6366F1]/10 transition-all"
//               rows={3}
//               placeholder="Share your experience (optional)..."
//             />

//             <div className="grid grid-cols-2 gap-3">
//               <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
//                 className="rounded-2xl border border-gray-200 bg-gray-50 py-3.5 text-[13px] font-bold text-[#6B7280] hover:bg-gray-100 transition-colors">
//                 Cancel
//               </button>
//               <button type="button" onClick={submitRating} disabled={ratingSubmitting}
//                 className="rounded-2xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-indigo-100 disabled:opacity-60 transition-all active:scale-[0.98]"
//                 style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
//                 {ratingSubmitting ? 'Sending…' : 'Submit Rating'}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//     </div>
//   );
// };

// export default MyBookings;


// frontend/src/components/parking/MyBookings.tsx
import React, { useState, useEffect, useRef } from "react";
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
import LoadingScreen from "@/pages/LoadingScreen";
import api from "@/utils/api";
import { useAuth } from "@/context/AuthContext";
import { BookingChatModal } from "@/features/booking-chat";
import { fetchBookingChatUnreadSummary } from "@/features/booking-chat";
import { getBookingChatSocket, onBookingChatUnread } from "@/features/booking-chat";
import { fastagMockService } from "@/services/fastagMockService";

type Refund = {
  percent?: number;
  amount?: number;
  processedAt?: string | null;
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
const API_BASE = import.meta.env.VITE_BASE_URL ?? "";
const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY;

const PaymentPendingTimer: React.FC<{ booking: Booking; onExpire: () => void }> = ({ booking, onExpire }) => {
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
        <span className="text-[12px] font-bold text-red-700">Transaction failed — reservation expired</span>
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
        Payment pending — expires in {m}:{sec.toString().padStart(2, '0')}
      </span>
    </div>
  );
};

const MyBookings: React.FC = () => {
  const { user } = useAuth();
  const authUserId = user?.id || user?._id || "";
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const socketRef = useRef<any>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null); // booking id being cancelled (disables its button)
  const cancellingRef = useRef<string | null>(null); // synchronous double-submit guard
  const [activeTab, setActiveTab] = useState("all");
  const [expiredBookings, setExpiredBookings] = useState<Record<string, boolean>>({});

  // store OTPs generated/returned by server keyed by bookingId
  const [generatedOtps, setGeneratedOtps] = useState<Record<string, { otp: string; expiresAt?: string }>>({});

  const [activeFastagSession, setActiveFastagSession] = useState<any>(null);
  const [fastagReceiptModal, setFastagReceiptModal] = useState<{ open: boolean; booking: any | null }>({
    open: false,
    booking: null,
  });

  useEffect(() => {
    const sess = fastagMockService.getActiveSession();
    setActiveFastagSession(sess);
    const interval = setInterval(() => {
      const updated = fastagMockService.getActiveSession();
      setActiveFastagSession(updated);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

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
    try {
      if (booking.chargesApplied) return booking;

      if (!booking.parkingSpace?._id) return booking;

      const res = await api.post('/payment/charge-fee', {
        bookingId: booking._id,
        parkingSpaceId: booking.parkingSpace._id,
      });

      const data = res.data?.data;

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
    } catch (err) {
      console.error("Charge fee error:", err);
      return booking;
    }
  };

  useEffect(() => {
    let mounted = true;

    const fetchBookings = async () => {
      try {
        const response = await axios.get(`${API_BASE}/api/booking/my-bookings`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        const rawBookings = response.data || [];

        const updatedBookings = await Promise.all(
          rawBookings.map((b: Booking) => applyChargesToBooking(b))
        );

        const fastagPast = fastagMockService.getPastSessions();
        const mappedFastag: any[] = fastagPast.map(p => ({
          _id: p.bookingId,
          parkingSpace: {
            title: p.parkingSpaceName,
            address: { street: 'Dehradun Road', city: 'Dehradun', state: 'Uttarakhand' }
          },
          startTime: p.startTime,
          endTime: p.endTime,
          totalPrice: p.totalPrice,
          status: 'completed',
          paymentStatus: 'paid',
          bookingType: 'fastag',
          paymentMethod: 'FASTag Auto-Debit',
          feeSplit: p.feeSplit
        }));

        setBookings([...mappedFastag, ...updatedBookings]);
      } catch (err) {
        console.error("fetchBookings error:", err);
        if (mounted) setError("Failed to fetch bookings");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchBookings();

    // init socket.io and handlers
    try {
      socketRef.current = io(SOCKET_URL, { autoConnect: true });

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
                baseAmount: b.baseAmount,
                gstAmount: b.gstAmount,
                convenienceFee: b.convenienceFee,
                handlingFee: b.handlingFee,
                lateFee: b.lateFee,
              }
              : b
          );
        });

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
      mounted = false;
      try {
        if (socketRef.current) socketRef.current.disconnect();
      } catch (e) { }
    };
  }, []);

  useEffect(() => {
    if (!authUserId) return;

    getBookingChatSocket({
      id: authUserId,
      name: user.name,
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

  // ── Existing Razorpay UPI/Card flow (unchanged) ──
  const handlePayViaRazorpay = async (bookingId: string, amountInRupees: number) => {
    closePayMethodModal();
    try {
      await loadRazorpayScript();
      const amountInPaise = Math.round(Number(amountInRupees) * 100);

      const { data: paymentData } = await axios.post(
        `${API_BASE}/api/payment/initiate-payment`,
        { bookingId, amount: amountInPaise, isPaise: true },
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
            setBookings((prev) => prev.map((b) => (b._id === bookingId ? { ...b, paymentStatus: "paid" } : b)));

            const otpObj = verifyResp?.data?.otp;
            if (otpObj?.otp) {
              setGeneratedOtps((prev) => ({ ...prev, [bookingId]: { otp: otpObj.otp, expiresAt: otpObj.expiresAt } }));
            }
          } catch (e) {
            // The Razorpay handler only fires on a SUCCESSFUL payment, so the
            // money is already captured. A failure here is only the verify call
            // (network/server); the server webhook + reconciler will confirm the
            // booking and the socket 'booking-updated' event will sync the UI.
            console.error("verify-payment client sync failed (webhook will confirm):", e);
            alert("Payment received! We're confirming your booking — it will update automatically in a few moments.");
            setBookings((prev) => prev.map((b) => (b._id === bookingId ? { ...b, paymentStatus: "paid" } : b)));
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
      if (!q.eligible) {
        alert(
          q.paid <= 30
            ? "This booking isn't eligible for a refund (paid amount is ₹30 or less)."
            : "Cancellation isn't allowed within 1 hour of the start time."
        );
        return;
      }
      const gross = +((q.paid * q.percent) / 100).toFixed(2);
      confirmMsg =
        `Cancel booking?\n\n` +
        `Paid: ₹${q.paid.toFixed(2)}\n` +
        `Refund (${q.percent}%): ₹${gross.toFixed(2)}\n` +
        `Processing fee: −₹${q.fee.toFixed(2)}\n` +
        `You will receive: ₹${q.refundAmount.toFixed(2)}\n\n` +
        `Refunds reflect within 2-3 working days. Proceed?`;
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
        alert("Please select a rating between 1 and 5.");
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
      alert("Thanks! Your rating was submitted.");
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
    if (vt === 'twoWheeler') return 'Two Wheeler';
    if (vt === 'fourWheeler') return 'Four Wheeler';
    if (vt === 'heavyWheeler') return 'Heavy Wheeler';
    return vt.charAt(0).toUpperCase() + vt.slice(1);
  };

  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'active', label: 'Active' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' },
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

  const handleDownloadInvoice = async (bookingId: string) => {
    try {
      const res = await api.get(`payment/invoice/${bookingId}`);

      if (!res.data?.invoiceUrl) {
        alert("Invoice not available");
        return;
      }

      const fileResponse = await fetch(res.data.invoiceUrl + "?fl_attachment");
      const blob = await fileResponse.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${res.data.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(err);
      alert("Download failed");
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
      <div className="min-h-screen bg-[#F0F2F8]">
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f0f0fff 0%, #3a0404ff  100%)' }}>
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/[0.07]" />
          <div className="pointer-events-none absolute -bottom-6 left-20 h-24 w-24 rounded-full bg-white/[0.05]" />
          <div className="relative px-5 pb-8 pt-12">
            <h1 className="text-2xl font-black tracking-tight text-white">My Bookings</h1>
            <p className="mt-0.5 text-[12px] text-white/65 font-medium">Track & manage your bookings</p>
            <div className="mt-6 grid grid-cols-4 gap-2">
              {['Upcoming', 'Active', 'Overdue', 'Done'].map((l) => (
                <div key={l} className="rounded-2xl bg-white/10 border border-white/20 p-3 text-center animate-pulse">
                  <div className="h-6 w-6 rounded-full bg-white/20 mx-auto mb-1" />
                  <div className="h-2 w-10 rounded bg-white/20 mx-auto" />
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
      <div className="min-h-screen bg-[#F0F2F8] flex flex-col">
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #DC2626 0%, #E11D48 100%)' }}>
          <div className="relative px-5 pb-8 pt-12">
            <button type="button" onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 border border-white/30 text-white mb-4">
              <FaArrowLeft size={14} />
            </button>
            <h1 className="text-2xl font-black tracking-tight text-white">My Bookings</h1>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 border border-red-100">
              <FaExclamationTriangle className="text-red-500 text-2xl" />
            </div>
            <div>
              <p className="font-black text-[#1C1C2E]">Failed to load</p>
              <p className="text-sm text-[#9CA3AF] mt-1">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- render ----------------
  return (
    <div className="min-h-screen bg-[#F0F2F8] dark:bg-slate-950 text-slate-800 dark:text-white md:pb-0 pb-24">

      {/* ── Header with embedded stats ── */}
      <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #5C0612 0%, #991B1B 100%)' }}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute -bottom-8 left-20 h-28 w-28 rounded-full bg-white/[0.05]" />
        <div className="pointer-events-none absolute right-28 top-10 h-16 w-16 rounded-full bg-white/[0.04]" />

        <div className="relative px-5 pt-12 pb-6">
          <div className="flex items-center gap-3 mb-6">
            <button type="button" onClick={() => navigate(-1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 text-white transition-all active:scale-95">
              <FaArrowLeft size={14} />
            </button>
            <div>
              <h1 className="text-[22px] font-black tracking-tight text-white leading-tight">My Bookings</h1>
              <p className="text-[12px] text-white/60 font-medium">Track & manage your bookings</p>
            </div>
          </div>

          {/* Stats in header */}
          <div className="grid grid-cols-4 gap-2">
            {([
              { label: 'Upcoming', count: statCounts.upcoming, color: '#FECDD3' },
              { label: 'Active', count: statCounts.active, color: '#FDA4AF' },
              { label: 'Overdue', count: statCounts.overdue, color: '#EF4444' },
              { label: 'Done', count: statCounts.completed, color: '#F43F5E' },
            ] as { label: string; count: number; color: string }[]).map((s) => (
              <div key={s.label} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[0.12] border border-white/[0.18] py-3 px-2">
                <span className="text-xl font-black leading-none" style={{ color: s.color }}>{s.count}</span>
                <span className="text-[9px] font-bold text-white/50">{s.label}</span>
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
                ? 'bg-red-600 text-white shadow-md shadow-red-200/60'
                : 'bg-white text-[#6B7280] border border-gray-100 shadow-sm'
                }`}>
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Live FASTag Session Card */}
      {activeFastagSession && (
        <div className="mx-4 mb-5 rounded-3xl border border-red-200 bg-gradient-to-r from-red-50 via-white to-orange-50 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-red-600 text-white shadow-lg animate-pulse">
                <FaParking size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-slate-900">{activeFastagSession.parkingSpaceName}</h4>
                  <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-red-600 bg-red-50 border border-red-100 rounded-full px-2 py-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" /> Live Session
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                  Vehicle: <strong className="uppercase text-slate-700">{activeFastagSession.vehicleNumber}</strong> · Tag: {activeFastagSession.fastagId}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Duration</p>
                <p className="text-sm font-extrabold text-slate-800">{Math.floor(activeFastagSession.durationMinutes / 60)}h {activeFastagSession.durationMinutes % 60}m</p>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Running Fee</p>
                <p className="text-base font-black text-red-600">₹{activeFastagSession.estimatedFee}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Booking list ── */}
      <div className="px-4 pb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
        {displayedBookings.length === 0 ? (
          <div className="col-span-full flex flex-col items-center gap-4 rounded-3xl bg-white py-16 px-8 text-center shadow-sm border border-gray-100">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-red-50">
              <FaParking className="text-red-600 text-3xl" />
            </div>
            <div>
              <p className="text-lg font-black text-[#1C1C2E]">No bookings found</p>
              <p className="text-sm text-[#9CA3AF] mt-1 leading-relaxed">
                {activeTab === 'all' ? 'You have no bookings yet.' : `No ${activeTab} bookings here.`}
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
            const hasRefund = !!(booking.refund?.amount && booking.refund.amount > 0) || booking.paymentStatus === 'refunded';

            const msLeft = !isNaN(endTs) ? Math.max(0, endTs - now) : 0;
            const minsLeft = Math.floor(msLeft / 60000);
            const hrsLeft = Math.floor(minsLeft / 60);
            const minRemainder = minsLeft % 60;
            const timeLeftStr = hrsLeft > 0 ? `${hrsLeft}h ${minRemainder}m left` : minsLeft > 0 ? `${minsLeft}m left` : 'Ending now';
            const timeLeftColor = minsLeft <= 15 ? '#EF4444' : minsLeft <= 30 ? '#F59E0B' : '#10B981';

            const statusBadgeLabel = (() => {
              switch (booking.status) {
                case 'pending': return 'Pending';
                case 'accepted': return 'Accepted';
                case 'confirmed': return 'Confirmed';
                case 'active': return 'Active';
                case 'overdue': return 'Overdue';
                case 'completed': return 'Completed';
                case 'cancelled': return 'Cancelled';
                default: return booking.status ?? 'Unknown';
              }
            })();

            return (
              /* ── Ticket Card ── */
              <div key={booking._id} className="overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_4px_28px_rgba(0,0,0,0.09)]">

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
                          {booking.parkingSpace?.title || 'Parking Space'}
                        </h3>
                      </div>
                      <div className="ml-9 flex items-center gap-1 mt-0.5">
                        <FaMapMarkerAlt size={8} className="text-white/70 shrink-0" />
                        <p className="text-[10px] text-white/75 truncate">{formatAddress(booking.parkingSpace?.address)}</p>
                      </div>
                    </div>
                    {booking.bookingType === 'fastag' ? (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-600 border border-emerald-500 px-2.5 py-0.5 text-[10px] font-black text-white backdrop-blur-sm shadow-sm animate-pulse">
                        FASTag Auto
                      </span>
                    ) : (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/20 border border-white/30 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        {statusBadgeLabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* ── Ticket notch divider ── */}
                <div className="relative flex items-center -my-px">
                  <div className="absolute -left-3 h-5 w-5 rounded-full bg-[#F0F2F8] dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800" />
                  <div className="flex-1 border-t border-dashed border-slate-200 dark:border-slate-800 mx-3" />
                  <div className="absolute -right-3 h-5 w-5 rounded-full bg-[#F0F2F8] dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800" />
                </div>

                {/* ── Check-in / Check-out ── */}
                <div className="px-4 pt-3 pb-2.5">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1" style={{ color: `${accent}99` }}>Check-in</p>
                      {booking.startTime ? (
                        <>
                          <p className="text-[14px] font-bold text-[#1C1C2E] dark:text-white leading-none">
                            {new Date(booking.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] dark:text-slate-400 font-medium mt-0.5">
                            {new Date(booking.startTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[14px] font-bold text-[#1C1C2E] dark:text-white">N/A</p>}
                    </div>

                    <div className="flex flex-col items-center gap-1 px-2 shrink-0">
                      <div className="h-px w-8 bg-slate-200 dark:bg-slate-800" />
                      <span className="rounded-full border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-extrabold text-[#6B7280] dark:text-slate-300 whitespace-nowrap">
                        {formatDuration(booking.startTime, booking.endTime)}
                      </span>
                      <div className="h-px w-8 bg-slate-200 dark:bg-slate-800" />
                    </div>

                    <div className="flex-1 text-right">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1 text-[#059669]/60">Check-out</p>
                      {booking.endTime ? (
                        <>
                          <p className="text-[14px] font-bold text-[#1C1C2E] dark:text-white leading-none">
                            {new Date(booking.endTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] dark:text-slate-400 font-medium mt-0.5">
                            {new Date(booking.endTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[14px] font-bold text-[#1C1C2E] dark:text-white">N/A</p>}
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
                      <span className="text-[10px] font-black text-red-600 uppercase tracking-wider">
                        PRICE BREAKDOWN
                      </span>
                      <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9px] font-extrabold text-red-600">
                        ₹{(booking.totalPrice || 0).toFixed(2)}
                      </span>
                    </div>
                    <span
                      className="text-red-600 text-[8px] transition-transform duration-200"
                      style={{ display: "inline-block", transform: showPriceBreakdown[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
                    >
                      ▼
                    </span>
                  </button>

                  {showPriceBreakdown[booking._id] && (
                    <div className="mt-1.5 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] px-3 py-2 space-y-2 animate-fadeIn">
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>Parking price</span>
                        <span className="font-semibold text-[#1C1C2E]">
                          ₹{(booking.baseAmount ?? booking.totalPrice ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>Convenience fee</span>
                        <span className="font-bold text-green-600">
                          {booking.convenienceFee > 0 ? `₹${booking.convenienceFee.toFixed(2)}` : "FREE"}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>Handling fee</span>
                        <span className="font-bold text-green-600">
                          {booking.handlingFee > 0 ? `₹${booking.handlingFee.toFixed(2)}` : "FREE"}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6B7280]">
                        <span>GST (18%)</span>
                        <span className="font-semibold text-[#1C1C2E]">₹{(booking.gstAmount ?? 0).toFixed(2)}</span>
                      </div>
                      <div className="border-t border-dashed border-[#E5E7EB]" />
                      <div className="flex justify-between items-center">
                        <span className="text-[12px] font-extrabold text-[#1C1C2E]">Total Amount</span>
                        <span className="text-[14px] font-black text-red-600">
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
                      <span className="text-[10px] font-black text-red-600 dark:text-red-400 uppercase tracking-wider">
                        BOOKING DETAILS
                      </span>
                    </div>
                    <span
                      className="text-red-600 dark:text-red-400 text-[8px] transition-transform duration-200"
                      style={{ display: "inline-block", transform: showBookingDetails[booking._id] ? "rotate(180deg)" : "rotate(0deg)" }}
                    >
                      ▼
                    </span>
                  </button>

                  {showBookingDetails[booking._id] && (
                    <div className="mt-2 rounded-2xl bg-slate-50/50 border border-slate-200 px-4 py-3.5 space-y-2.5 animate-fadeIn dark:bg-slate-800/30 dark:border-slate-700">
                      <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-[12px] text-left">
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Customer Name</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.customerName || (booking as any).user?.name || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Contact Number</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.contactNumber || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Vehicle Number</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 uppercase">{booking.vehicleNumber || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Vehicle Model / Type</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">
                            {booking.vehicleModel ? `${booking.vehicleModel} · ` : ''}
                            {booking.vehicleType ? formatVehicleType(booking.vehicleType) : '—'}
                          </p>
                        </div>
                        {booking.chassisNumber && (
                          <div>
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Chassis Number</p>
                            <p className="font-extrabold text-slate-800 dark:text-slate-200">{booking.chassisNumber}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Booking Mode</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">{booking.bookingType || 'Buyer'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Payment Mode</p>
                          <p className="font-extrabold text-slate-800 dark:text-slate-200 capitalize">{booking.paymentMethod || 'Razorpay'}</p>
                        </div>
                        {booking.invoiceNumber && (
                          <div>
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase">Invoice Number</p>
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
                      <span className="text-[12px] font-bold text-red-600">Overdue by {overdueHours}h — fine accruing</span>
                    </div>
                  )}
                  {showPayNow && (
                    <PaymentPendingTimer 
                      booking={booking} 
                      onExpire={() => setExpiredBookings(prev => ({...prev, [booking._id]: true}))} 
                    />
                  )}
                  {expiredBookings[booking._id] && booking.paymentStatus === 'pending' && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 mt-2">
                      <FaTimesCircle className="text-red-500 shrink-0 text-xs" />
                      <span className="text-[12px] font-bold text-red-700">Transaction failed — reservation expired</span>
                    </div>
                  )}
                  {hasRefund && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-100 px-3.5 py-2.5">
                      <FaMoneyBillWave className="text-rose-400 shrink-0 text-xs" />
                      <span className="text-[11px] font-semibold text-rose-600">
                        Refunded ₹{(booking.refund?.amount ?? 0).toFixed(2)}
                        {booking.refund?.processedAt && ` · ${new Date(booking.refund.processedAt).toLocaleDateString()}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* ── OTP section ── */}
                {generated && booking.status !== "completed" && (
                  <div className="mx-5 mb-3 rounded-xl border border-dashed border-red-500/30 overflow-hidden"
                    style={{ background: 'linear-gradient(135deg, #FEF2F2 0%, #FFF1F2 100%)' }}>
                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-[8px] font-extrabold uppercase tracking-widest text-red-500/50">Checkout OTP</p>
                        <p className="mt-1.5 text-[24px] font-black tracking-[8px] text-red-600">{generated.otp}</p>
                        {generated.expiresAt && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <MdTimer className="text-[#9CA3AF] text-xs shrink-0" />
                            <p className="text-[9px] text-[#9CA3AF] font-medium">
                              Expires {new Date(generated.expiresAt).toLocaleTimeString()}
                            </p>
                          </div>
                        )}
                      </div>
                      <button type="button"
                        onClick={() => { navigator.clipboard?.writeText(generated.otp); alert('OTP copied'); }}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white shadow-lg shadow-red-200 active:scale-95 transition-transform">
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
                      style={{ background: 'linear-gradient(135deg, #EF4444, #E11D48)' }}>
                      <MdPayment className="text-sm" /> Pay Now — ₹{(booking.totalPrice || 0).toFixed(2)}
                    </button>
                  )}

                  {isBookingActive && !isNaN(endTs) && now < endTs && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button type="button" onClick={() => handleGenerateOtpForCompletion(booking)}
                          className="flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                          Check Out
                        </button>
                        <button type="button" onClick={() => handleTrackNow(booking)}
                          className="flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #EF4444, #F87171)' }}>
                          <MdDirectionsCar size={12} /> Track
                        </button>
                      </div>

                      <button type="button" onClick={() => handleExtendAndPay(booking)}
                        className="flex w-full items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                        style={{ background: 'linear-gradient(135deg, #DC2626, #EF4444)' }}>
                        Extend 1 Hour — ₹{extensionAmount}
                      </button>
                    </div>
                  )}

                  {isBookingActive && !isNaN(endTs) && now >= endTs && (
                    <button disabled className="flex w-full items-center justify-center rounded-lg bg-gray-100 py-2 text-[11px] font-bold text-[#9CA3AF] border border-gray-200">
                      Check-out Time Over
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
                              Fine Breakdown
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
                                <p>Booking price</p>
                                <p className="text-[10px]">Already paid</p>
                              </div>
                              <span className="text-green-600 font-bold">PAID</span>
                            </div>
                            <div className="border-t border-dashed border-gray-300" />
                            <div className="flex justify-between text-[11px]">
                              <div>
                                <p className="text-red-500 font-semibold">Overdue charge</p>
                                <p className="text-[10px] text-gray-500">{fine.hours}h × ₹{fine.perHour}/hr</p>
                              </div>
                              <span className="text-red-600 font-bold">₹{fine.overdueCharge.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <div>
                                <p className="text-red-500 font-semibold">Late penalty</p>
                                <p className="text-[10px] text-gray-500">Fixed penalty for exceeding slot</p>
                              </div>
                              <span className="text-red-600 font-bold">₹{fine.baseFine.toFixed(2)}</span>
                            </div>
                            <div className="border-t border-gray-300" />
                            <div className="flex justify-between items-center">
                              <span className="text-[12px] font-bold text-black">Total Fine</span>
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
                          Pay Fine ₹{(booking.totalPrice || 0).toFixed(2)}
                        </button>
                      </div>
                    </>
                  )}

                  {['pending','accepted','confirmed'].includes(booking.status ?? '') && booking.paymentStatus === 'paid' && canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <button type="button" onClick={() => handleCancelBooking(booking)}
                      disabled={cancellingId === booking._id}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-100 bg-red-50 py-2 text-[11px] font-bold text-red-600 transition-all ${cancellingId === booking._id ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-100 active:scale-[0.98]'}`}>
                      <FaTimesCircle className="text-xs" />
                      {cancellingId === booking._id
                        ? 'Cancelling…'
                        : `Cancel — Get ₹${refundAmount.toFixed(2)} (${refundPercent}% − ₹${REFUND_FEE} fee)`}
                    </button>
                  )}

                  {booking.paymentStatus === 'pending' && ['pending','accepted','confirmed'].includes(booking.status ?? '') && !expiredBookings[booking._id] && (
                    <button type="button" onClick={() => handleCancelBooking(booking)}
                      disabled={cancellingId === booking._id}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 py-3 text-[13px] font-bold text-red-600 transition-all ${cancellingId === booking._id ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-100 active:scale-[0.98]'}`}>
                      <FaTimesCircle className="text-xs" />
                      {cancellingId === booking._id ? 'Cancelling…' : 'Cancel Booking'}
                    </button>
                  )}

                  {['pending','accepted','confirmed'].includes(booking.status ?? '') && booking.paymentStatus === 'paid' && !canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <p className="text-center text-[10px] font-semibold text-red-400 py-0.5">
                      Cancellation not available within 1h of start
                    </p>
                  )}

                  {booking.paymentStatus === 'paid' && !['cancelled', 'completed'].includes(booking.status || '') && !isBookingActive && (
                    <button type="button" onClick={() => handleTrackNow(booking)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                      <MdDirectionsCar size={12} /> Track Now
                    </button>
                  )}

                  {booking.paymentStatus === 'paid' && !['cancelled', 'completed'].includes(booking.status || '') && (
                    <button
                      type="button"
                      onClick={() => setChatModalBooking(booking)}
                      className="relative flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-all shadow-sm"
                      style={{ background: 'linear-gradient(135deg, #EF4444, #F87171)' }}
                    >
                      <FaComments size={12} /> Talk to Seller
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
                      style={{ background: 'linear-gradient(135deg, #DC2626, #EF4444)' }}>
                      <FaStar className="text-yellow-300 text-xs" /> Rate Provider
                    </button>
                  )}

                  {booking.status === 'completed' && booking.buyerRatedSeller && (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-100 py-1.5 text-[10px] font-bold text-emerald-600">
                      <FaCheckCircle className="text-xs" /> You rated this provider
                    </div>
                  )}

                  {booking.paymentStatus === "paid" && (
                    booking.bookingType === 'fastag' ? (
                      <button
                        type="button"
                        onClick={() => setFastagReceiptModal({ open: true, booking })}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                        style={{ background: 'linear-gradient(135deg, #10B981, #059669)' }}
                      >
                        <FaFileInvoice size={11} />
                        View FASTag Exit Receipt
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoice(booking._id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-extrabold text-white active:scale-[0.98] transition-transform"
                        style={{ background: 'linear-gradient(135deg, #991B1B, #DC2626)' }}
                      >
                        <FaFileInvoice size={11} />
                        Download Invoice PDF
                      </button>
                    )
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
                <h3 className="text-[17px] font-black text-[#1C1C2E]">Choose Payment Method</h3>
                <button
                  type="button"
                  onClick={closePayMethodModal}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors"
                >
                  <FaTimesCircle className="text-xs" />
                </button>
              </div>
              <p className="text-[12px] text-[#9CA3AF]">
                {payMethodModal.booking.parkingSpace?.title || 'Parking Space'} · ₹{(payMethodModal.booking.totalPrice || 0).toFixed(2)}
              </p>
            </div>

            {/* Options */}
            <div className="p-5 space-y-3">

              {/* Option 1: UPI / Card via Razorpay */}
              <button
                type="button"
                onClick={() => handlePayViaRazorpay(payMethodModal.booking!._id, payMethodModal.booking!.totalPrice || 0)}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-red-100 bg-red-50/20 px-5 py-4 text-left transition-all hover:border-red-500/40 hover:bg-red-50 active:scale-[0.98]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ background: 'linear-gradient(135deg, #DC2626, #EF4444)' }}>
                  <FaCreditCard className="text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-extrabold text-[#1C1C2E]">UPI / Card / Net Banking</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">Pay securely via Razorpay</p>
                </div>
                <span className="text-red-600 text-lg">›</span>
              </button>

              {/* Option 2: QR Code */}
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
                  <p className="text-[14px] font-extrabold text-[#1C1C2E]">Pay via QR Code</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">Scan or share QR to pay</p>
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
                  <h3 className="text-[17px] font-black text-white">Scan & Pay</h3>
                  <p className="text-[11px] text-white/70 mt-0.5">UPI QR Code · Valid for 10 mins</p>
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
                  <p className="text-[12px] text-[#9CA3AF] font-medium">Generating QR code...</p>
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
                    <p className="text-[18px] font-black text-[#059669]">Payment Successful!</p>
                    <p className="text-[12px] text-[#9CA3AF] mt-1">Your booking is now confirmed</p>
                  </div>
                  <button
                    type="button"
                    onClick={closeQrModal}
                    className="mt-2 rounded-2xl px-8 py-3 text-[13px] font-extrabold text-white shadow-md shadow-green-100 active:scale-[0.98] transition-transform"
                    style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}
                  >
                    Done
                  </button>
                </div>
              )}

              {/* QR Image + share */}
              {qrModalData.data && !qrPaidStatus[qrModalData.bookingId] && (
                <>
                  {/* Amount pill */}
                  <div className="mb-4 flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-5 py-2">
                    <span className="text-[11px] font-bold text-[#059669] uppercase tracking-wider">Amount</span>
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

                  {/* Expiry info */}
                  {qrModalData.data.expiresAt && (
                    <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
                      <MdTimer className="text-amber-500 text-sm shrink-0" />
                      <span className="text-[11px] font-semibold text-amber-700">
                        QR expires at {new Date(qrModalData.data.expiresAt * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                      </span>
                    </div>
                  )}

                  {/* Waiting indicator */}
                  <div className="flex items-center gap-2 mb-5">
                    <span className="flex h-2 w-2 rounded-full bg-emerald-400" style={{ animation: 'pulse 1.5s infinite' }} />
                    <span className="text-[11px] font-semibold text-[#6B7280]">Waiting for payment confirmation...</span>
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
                            alert('QR image URL copied to clipboard');
                          }
                        } catch (e) {
                          console.warn('Share failed', e);
                        }
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 py-3 text-[12px] font-bold text-emerald-700 hover:bg-emerald-100 active:scale-[0.98] transition-all"
                    >
                      <FaShareAlt className="text-xs" /> Share QR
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
                      <FaQrcode className="text-xs" /> Save QR
                    </button>
                  </div>

                  <p className="mt-4 text-center text-[10px] text-[#9CA3AF] leading-relaxed">
                    Scan with any UPI app · Payment auto-confirms via webhook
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
        bookingTitle={chatModalBooking?.parkingSpace?.title || "Parking Booking"}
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
                <h3 className="text-[18px] font-black text-[#1e2f38]">Rate your provider</h3>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  {ratingBooking.parkingSpace?.title || 'Parking Space'}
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
              className="w-full rounded-2xl border border-red-100 bg-red-50/10 p-4 text-sm mb-5 outline-none resize-none focus:border-red-500 focus:ring-2 focus:ring-red-500/10 transition-all"
              rows={3}
              placeholder="Share your experience (optional)..."
            />

            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
                className="rounded-2xl border border-gray-200 bg-gray-50 py-3.5 text-[13px] font-bold text-[#6B7280] hover:bg-gray-100 transition-colors">
                Cancel
              </button>
              <button type="button" onClick={submitRating} disabled={ratingSubmitting}
                className="rounded-2xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-red-100 disabled:opacity-60 transition-all active:scale-[0.98]"
                style={{ background: 'linear-gradient(135deg, #DC2626, #EF4444)' }}>
                {ratingSubmitting ? 'Sending…' : 'Submit Rating'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── FASTag Exit Receipt Modal ── */}
      {fastagReceiptModal.open && fastagReceiptModal.booking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
             onClick={() => setFastagReceiptModal({ open: false, booking: null })}>
          <div className="w-full max-w-md rounded-3xl bg-white overflow-hidden shadow-2xl"
               onClick={(e) => e.stopPropagation()}
               style={{ animation: 'slideUp 0.28s cubic-bezier(0.34,1.56,0.64,1)' }}>
            
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-gray-100 bg-emerald-50/50">
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[9px] font-black uppercase text-white tracking-wide shadow-sm">
                    NETC FASTag Receipt
                  </span>
                  <h3 className="text-lg font-black text-[#1C1C2E] mt-2">Transaction Successful</h3>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">Deducted from linked RFID wallet</p>
                </div>
                <button type="button" onClick={() => setFastagReceiptModal({ open: false, booking: null })}
                        className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-gray-400 hover:bg-gray-200 transition-colors shadow-sm">
                  <FaTimesCircle className="text-xs" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              {/* Center success circle */}
              <div className="flex flex-col items-center justify-center py-2">
                <div className="h-16 w-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center shadow-inner">
                  <FaCheckCircle className="text-3xl" />
                </div>
                <p className="text-2xl font-black text-slate-800 mt-3">₹{Number(fastagReceiptModal.booking.totalPrice).toFixed(2)}</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">Deducted via FASTag</p>
              </div>

              {/* Core session info */}
              <div className="bg-slate-50 rounded-2xl p-4 space-y-2.5 text-xs font-semibold">
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Transaction ID</span>
                  <span className="text-slate-800 font-bold">{fastagReceiptModal.booking._id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Facility</span>
                  <span className="text-slate-800">{fastagReceiptModal.booking.parkingSpace?.title}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Vehicle Number</span>
                  <span className="text-slate-800 uppercase">{fastagReceiptModal.booking.vehicleNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Payment Mode</span>
                  <span className="text-emerald-700">FASTag Auto-Debit</span>
                </div>
                <div className="border-t border-dashed border-slate-200 pt-2.5" />
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Stay Duration</span>
                  <span className="text-slate-800">
                    {formatDuration(fastagReceiptModal.booking.startTime, fastagReceiptModal.booking.endTime)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Entry Time</span>
                  <span className="text-slate-800">
                    {new Date(fastagReceiptModal.booking.startTime).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[9px] font-black">Exit Time</span>
                  <span className="text-slate-800">
                    {new Date(fastagReceiptModal.booking.endTime).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
                  </span>
                </div>
              </div>

              {/* Settlement Splitting Cut Breakdown */}
              <div className="border border-slate-100 rounded-2xl p-4 space-y-2 text-xs">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">NETC Compliance Fee Split</p>
                <div className="flex justify-between text-slate-500 font-semibold">
                  <span>Host Payout (Seller Share)</span>
                  <span className="text-slate-800 font-bold">₹{fastagReceiptModal.booking.feeSplit?.sellerPayout || 0}</span>
                </div>
                <div className="flex justify-between text-slate-500 font-medium">
                  <span>Issuer Bank Share (1.0%)</span>
                  <span>₹{fastagReceiptModal.booking.feeSplit?.issuerCut || 0}</span>
                </div>
                <div className="flex justify-between text-slate-500 font-medium">
                  <span>Acquirer Bank Commission</span>
                  <span>₹{fastagReceiptModal.booking.feeSplit?.acquirerCut || 0}</span>
                </div>
                <div className="flex justify-between text-slate-500 font-medium">
                  <span>IHMCL Platform Fee (0.2%)</span>
                  <span>₹{fastagReceiptModal.booking.feeSplit?.ihmclCut || 0}</span>
                </div>
                <div className="flex justify-between text-slate-500 font-medium">
                  <span>NPCI Clearing Fee (0.1%)</span>
                  <span>₹{fastagReceiptModal.booking.feeSplit?.npciCut || 0}</span>
                </div>
                <div className="border-t border-slate-100 pt-2 flex justify-between font-black text-slate-800">
                  <span>Total Charges Deducted</span>
                  <span className="text-emerald-700">₹{Number(fastagReceiptModal.booking.totalPrice).toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="px-6 pb-6 pt-1">
              <button type="button" onClick={() => setFastagReceiptModal({ open: false, booking: null })}
                      className="w-full h-11 rounded-2xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition">
                Close Receipt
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
