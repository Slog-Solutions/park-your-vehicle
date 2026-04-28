// // frontend/src/components/parking/MyBookings.tsx
// import React, { useState, useEffect, useRef } from "react";
// import axios from "axios";
// import { useNavigate } from "react-router-dom";
// import io from "socket.io-client";
// import {
//   FaMapMarkerAlt,
//   FaRegCalendarAlt,
//   FaCheckCircle,
//   FaMoneyBillWave,
//   FaTimesCircle,
//   FaClipboard,
//   FaClock,
//   FaCar,
//   FaParking,
//   FaHistory,
//   FaExclamationTriangle,
//   FaStar
// } from "react-icons/fa";
// import { MdTimer, MdPayment, MdDirectionsCar } from "react-icons/md";
// import LoadingScreen from "../../pages/LoadingScreen";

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
//   priceParking?: number;
//   pricePerHour?: number;
//   secondOtp?: string | null;
//   secondOtpExpires?: string | null;
//   otp?: string | null;
//   otpExpires?: string | null;
//   refund?: Refund | null;
//   // rating flags added by backend/schema
//   buyerRatedSeller?: boolean;
//   sellerRatedBuyer?: boolean;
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

//   useEffect(() => {
//     let mounted = true;

//     const fetchBookings = async () => {
//       try {
//         const response = await axios.get(`${API_BASE}/api/booking/my-bookings`, {
//           headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
//         });
//         if (mounted) setBookings(response.data || []);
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
//       socketRef.current.on("booking-updated", (payload: any) => {
//         try {
//           const updated = payload?.booking ?? payload;
//           if (!updated || !updated._id) return;
//           setBookings((prev) => prev.map((b) => (b._id === updated._id ? { ...b, ...updated } : b)));
//           // if server returned a secondOtp in broadcast, show it
//           if (updated.secondOtp) {
//             setGeneratedOtps((prev) => ({ ...prev, [updated._id]: { otp: updated.secondOtp, expiresAt: updated.secondOtpExpires } }));
//           }
//         } catch (e) {
//           console.warn("booking-updated handler error", e);
//         }
//       });

//       // booking-overdue: payload { bookingId }
//       socketRef.current.on("booking-overdue", (payload: any) => {
//         if (!payload) return;
//         const id = payload.bookingId ?? payload._id;
//         if (!id) return;
//         setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "overdue" } : b)));
//       });

//       // booking-completed
//       socketRef.current.on("booking-completed", (payload: any) => {
//         if (!payload) return;
//         const id = payload.bookingId ?? payload._id;
//         if (!id) return;
//         setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "completed" } : b)));
//       });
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
//       const paidAmount = Number(booking.totalPrice ?? totals.discountedTotal ?? totals.originalTotal ?? 0);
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
//       const overdueMs = Math.max(0, now - endTs);
//       const overdueHours = Math.max(1, Math.ceil(overdueMs / (1000 * 60 * 60)));

//       const totals = computeTotalsForBooking(booking);
//       const fallbackPerHour = totals.perHour || 0;
//       const bookingTotalPrice = Number(booking.priceParking ?? 0);
//       const fineAmount = 100 + overdueHours * (bookingTotalPrice > 0 ? bookingTotalPrice : fallbackPerHour);
//       const fineInPaise = Math.round(fineAmount * 100);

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

//             if (returnedBooking) {
//               setBookings((prev) => prev.map((b) => (b._id === returnedBooking._id ? returnedBooking : b)));
//             } else {
//               setBookings((prev) => prev.map((b) => (b._id === booking._id ? { ...b, paymentStatus: "paid", status: "active" } : b)));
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

//   // const submitRating = async () => {
//   //   if (!ratingBooking) return;
//   //   try {
//   //     setRatingSubmitting(true);
//   //     const token = localStorage.getItem("token");
//   //     await axios.post(
//   //       `${API_BASE}/api/ratings`,
//   //       {
//   //         bookingId: ratingBooking._id,
//   //         score: ratingValue,
//   //         comment: ratingComment,
//   //       },
//   //       { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
//   //     );

//   //     // Optimistic update: mark booking as buyerRatedSeller
//   //     setBookings((prev) => prev.map((b) => (b._id === ratingBooking._id ? { ...b, buyerRatedSeller: true } : b)));
//   //     setRatingModalOpen(false);
//   //     setRatingBooking(null);
//   //     alert("Thanks! Your rating was submitted.");
//   //   } catch (err: any) {
//   //     console.error("rating error", err);
//   //     alert(err?.response?.data?.message || "Failed to send rating");
//   //   } finally {
//   //     setRatingSubmitting(false);
//   //   }
//   // };
  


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

//   // Filter bookings based on active tab
//   const filteredBookings = bookings.filter(booking => {
//     if (activeTab === "all") return true;
//     if (activeTab === "active") return booking.status === "active";
//     if (activeTab === "upcoming") return ["pending", "accepted", "confirmed"].includes(booking.status || "");
//     if (activeTab === "completed") return booking.status === "completed";
//     if (activeTab === "overdue") return booking.status === "overdue";
//     return true;
//   });

//   if (loading) {
//     return (
//       <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
//         <LoadingScreen />
//       </div>
//     );
//   }
//   if (error) {
//     return (
//       <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
//         <div className="text-center p-8 bg-white rounded-3xl shadow-2xl">
//           <div className="text-red-500 text-6xl mb-4">⚠️</div>
//           <h2 className="text-2xl font-bold text-gray-800 mb-2">Error Loading Bookings</h2>
//           <p className="text-gray-600">{error}</p>
//         </div>
//       </div>
//     );
//   }

//   // ---------------- render ----------------
//   return (
//     <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 py-8 px-4">
//       {/* Animated Background Elements */}
//       <div className="fixed top-0 left-0 w-72 h-72 bg-blue-200/20 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 animate-pulse" />
//       <div className="fixed bottom-0 right-0 w-96 h-96 bg-indigo-200/20 rounded-full blur-3xl translate-x-1/3 translate-y-1/3 animate-pulse" />
      
//       <div className="max-w-7xl mx-auto relative z-10">
//         {/* Header Section */}
//         <div className="text-center mb-12">
//           <div className="inline-flex items-center gap-4 mb-6">
//             <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-4 rounded-2xl shadow-2xl">
//               <FaParking className="text-white text-3xl" />
//             </div>
//             <h1 className="text-5xl font-bold bg-gradient-to-r from-slate-800 to-indigo-600 bg-clip-text text-transparent">
//               Your Bookings
//             </h1>
//           </div>
//           <p className="text-lg text-gray-600 max-w-2xl mx-auto">
//             Manage your parking sessions, track active bookings, and view your parking history
//           </p>
//         </div>

//         {/* Stats Overview */}
//         <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8">
//           <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-6 shadow-lg border border-white/20 hover:shadow-xl transition-all duration-300">
//             <div className="flex items-center gap-3">
//               <div className="bg-blue-500/10 p-3 rounded-xl">
//                 <FaClock className="text-blue-600 text-xl" />
//               </div>
//               <div>
//                 <div className="text-2xl font-bold text-gray-800">{bookings.filter(b => ["pending", "accepted", "confirmed"].includes(b.status || "")).length}</div>
//                 <div className="text-sm text-gray-600">Upcoming</div>
//               </div>
//             </div>
//           </div>
          
//           <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-6 shadow-lg border border-white/20 hover:shadow-xl transition-all duration-300">
//             <div className="flex items-center gap-3">
//               <div className="bg-green-500/10 p-3 rounded-xl">
//                 <FaCar className="text-green-600 text-xl" />
//               </div>
//               <div>
//                 <div className="text-2xl font-bold text-gray-800">{bookings.filter(b => b.status === "active").length}</div>
//                 <div className="text-sm text-gray-600">Active</div>
//               </div>
//             </div>
//           </div>
          
//           <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-6 shadow-lg border border-white/20 hover:shadow-xl transition-all duration-300">
//             <div className="flex items-center gap-3">
//               <div className="bg-red-500/10 p-3 rounded-xl">
//                 <FaExclamationTriangle className="text-red-600 text-xl" />
//               </div>
//               <div>
//                 <div className="text-2xl font-bold text-gray-800">{bookings.filter(b => b.status === "overdue").length}</div>
//                 <div className="text-sm text-gray-600">Overdue</div>
//               </div>
//             </div>
//           </div>
          
//           <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-6 shadow-lg border border-white/20 hover:shadow-xl transition-all duration-300">
//             <div className="flex items-center gap-3">
//               <div className="bg-gray-500/10 p-3 rounded-xl">
//                 <FaHistory className="text-gray-600 text-xl" />
//               </div>
//               <div>
//                 <div className="text-2xl font-bold text-gray-800">{bookings.filter(b => b.status === "completed").length}</div>
//                 <div className="text-sm text-gray-600">Completed</div>
//               </div>
//             </div>
//           </div>
//         </div>

//         {/* Filter Tabs */}
//         <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-2 shadow-lg border border-white/20 mb-8">
//           <div className="flex flex-wrap gap-2">
//             {[
//               { id: "all", label: "All Bookings", icon: FaHistory },
//               { id: "upcoming", label: "Upcoming", icon: FaClock },
//               { id: "active", label: "Active", icon: FaCar },
//               { id: "overdue", label: "Overdue", icon: FaExclamationTriangle },
//               { id: "completed", label: "Completed", icon: FaCheckCircle }
//             ].map((tab) => {
//               const Icon = tab.icon;
//               return (
//                 <button
//                   key={tab.id}
//                   onClick={() => setActiveTab(tab.id)}
//                   className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
//                     activeTab === tab.id
//                       ? "bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-lg transform scale-105"
//                       : "text-gray-600 hover:bg-gray-100/80 hover:text-gray-800"
//                   }`}
//                 >
//                   <Icon className="text-lg" />
//                   {tab.label}
//                 </button>
//               );
//             })}
//           </div>
//         </div>

//         {/* Bookings Grid */}
//         {filteredBookings.length === 0 ? (
//           <div className="text-center py-16 bg-white/80 backdrop-blur-sm rounded-3xl shadow-2xl border border-white/20">
//             <div className="text-6xl mb-4">🚗</div>
//             <h3 className="text-2xl font-bold text-gray-800 mb-2">No bookings found</h3>
//             <p className="text-gray-600">You don't have any {activeTab !== "all" ? activeTab : ""} bookings at the moment.</p>
//           </div>
//         ) : (
//           <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-8">
//             {filteredBookings.map((booking, index) => {
//               const st = statusLabel(booking.status);
//               const StatusIcon = st.icon;
//               const now = Date.now();
//               const endTs = booking.endTime ? new Date(booking.endTime).getTime() : NaN;
//               const isActive = booking.status === "active";
//               const beforeEnd = !isNaN(endTs) ? now < endTs : false;
//               const afterOrAtEnd = !isNaN(endTs) ? now >= endTs : false;

//               const totals = computeTotalsForBooking(booking);
//               const perHour = totals.perHour;
//               const extensionAmount = Math.ceil(perHour);
//               const generated = generatedOtps[booking._id] ?? (booking.secondOtp ? { otp: booking.secondOtp, expiresAt: booking.secondOtpExpires } : undefined);

//               const payableStatuses = ["pending", "accepted", "confirmed"];
//               const showPayNow = booking.paymentStatus === "pending" && payableStatuses.includes(booking.status as string);

//               const overdueMs = Math.max(0, (isNaN(endTs) ? 0 : now - endTs));
//               const overdueHours = overdueMs > 0 ? Math.ceil(overdueMs / (1000 * 60 * 60)) : 0;
//               const bookingTotalPrice = Number(booking.totalPrice ?? 0);
//               const previewFine = overdueHours > 0 ? overdueHours * 0.5 * (bookingTotalPrice > 0 ? bookingTotalPrice : perHour) : 0;

//               const hasEnded = !isNaN(endTs) && now > endTs;
//               const showPayFine = hasEnded && booking.status !== "completed";

//               const refundPercent = getCancelRefundPercent(booking);
//               const paidAmount = Number(booking.totalPrice ?? totals.discountedTotal ?? totals.originalTotal ?? 0);
//               const refundAmount = +(paidAmount * (refundPercent / 100));

//               const hasRefund = !!(booking.refund && booking.refund.amount && booking.refund.amount > 0) || booking.paymentStatus === 'refunded';

//               return (
//                 <div 
//                   key={booking._id} 
//                   className="group bg-white/90 backdrop-blur-sm rounded-3xl shadow-2xl hover:shadow-3xl transition-all duration-500 transform hover:scale-105 border border-white/20 overflow-hidden"
//                   style={{ animationDelay: `${index * 100}ms` }}
//                 >
//                   {/* Header with Gradient */}
//                   <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-6 text-white relative overflow-hidden">
//                     <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-16 translate-x-16" />
//                     <div className="relative z-10">
//                       <div className="flex items-center justify-between mb-3">
//                         <h3 className="text-xl font-bold truncate">{booking.parkingSpace?.title || "Parking Space"}</h3>
//                         <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${st.bgColor} ${st.borderColor} border backdrop-blur-sm`}>
//                           <StatusIcon className={`text-sm ${st.color}`} />
//                           <span className={`text-sm font-semibold ${st.color}`}>{st.label}</span>
//                         </div>
//                       </div>
//                       <div className="flex items-center gap-2 text-blue-100">
//                         <FaMapMarkerAlt />
//                         <span className="text-sm">{formatAddress(booking.parkingSpace?.address)}</span>
//                       </div>
//                     </div>
//                   </div>

//                   {/* Booking Details */}
//                   <div className="p-6 space-y-4">
//                     {/* Time Information */}
//                     <div className="space-y-3">
//                       <div className="flex items-center gap-3 text-gray-700">
//                         <div className="bg-blue-100 p-2 rounded-lg">
//                           <FaRegCalendarAlt className="text-blue-600 text-sm" />
//                         </div>
//                         <div className="flex-1">
//                           <div className="text-sm font-medium text-gray-500">Start Time</div>
//                           <div className="font-semibold">{booking.startTime ? new Date(booking.startTime).toLocaleString() : "N/A"}</div>
//                         </div>
//                       </div>
                      
//                       <div className="flex items-center gap-3 text-gray-700">
//                         <div className="bg-green-100 p-2 rounded-lg">
//                           <MdTimer className="text-green-600 text-sm" />
//                         </div>
//                         <div className="flex-1">
//                           <div className="text-sm font-medium text-gray-500">End Time</div>
//                           <div className="font-semibold">{booking.endTime ? new Date(booking.endTime).toLocaleString() : "N/A"}</div>
//                         </div>
//                       </div>
//                     </div>

//                     {/* Price Information */}
//                     <div className="bg-gradient-to-r from-gray-50 to-blue-50 rounded-2xl p-4 border border-gray-200/50">
//                       <div className="flex items-center gap-3 mb-2">
//                         <div className="bg-green-100 p-2 rounded-lg">
//                           <FaMoneyBillWave className="text-green-600 text-sm" />
//                         </div>
//                         <div className="flex-1">
//                           <div className="text-sm font-medium text-gray-500">Total Price</div>
//                           {totals.hasDiscount ? (
//                             <div className="flex items-center gap-3">
//                               <div className="text-2xl font-bold text-green-700">₹{totals.discountedTotal.toFixed(2)}</div>
//                               <div className="text-sm text-gray-400 line-through">₹{totals.originalTotal.toFixed(2)}</div>
//                               <div className="bg-green-500 text-white text-xs px-2 py-1 rounded-full font-bold">
//                                 {totals.discountPercent}% OFF
//                               </div>
//                             </div>
//                           ) : (
//                             <div className="text-2xl font-bold text-gray-800">₹{totals.originalTotal.toFixed(2)}</div>
//                           )}

//                           {hasRefund && (
//                             <div className="mt-3 inline-flex items-center gap-3">
//                               <div className="text-sm font-semibold text-red-600">
//                                 Refunded: ₹{(booking.refund?.amount ?? 0).toFixed(2)}
//                                 {booking.refund?.percent ? ` (${booking.refund.percent}% )` : booking.paymentStatus === 'refunded' ? ' (refunded)' : ''}
//                               </div>
//                               {booking.refund?.processedAt && (
//                                 <div className="text-xs text-gray-500">on {new Date(booking.refund.processedAt).toLocaleString()}</div>
//                               )}
//                             </div>
//                           )}
//                         </div>
//                       </div>
//                     </div>

//                     {/* Action Buttons */}
//                     <div className="space-y-3 pt-4">
//                       { /* Show cancel when booking is upcoming (pending/accepted/confirmed) and allowed by time rules */ }
//                       {["pending","accepted","confirmed"].includes(booking.status ?? "") && canCancel(booking) &&  Number(booking.totalPrice ?? 0) > 0 &&(
//                         <button 
//                           onClick={() => handleCancelBooking(booking)} 
//                           className="w-full bg-gradient-to-r from-red-500 to-red-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-red-600 hover:to-red-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
//                         >
//                           <FaTimesCircle className="text-lg" />
//                           Cancel Booking {refundPercent > 0 ? `- Refund ₹${refundAmount.toFixed(2)} (${refundPercent}%)` : ""}
//                         </button>
//                       )}

//                       {/* If cancellation not allowed because <1 hour left, optionally show disabled button or nothing */ }
//                       {["pending","accepted","confirmed"].includes(booking.status ?? "") && !canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 &&(
//                         <div className="text-center text-sm text-red-600 font-medium">
//                           Cancellation not available within 1 hour of start time
//                         </div>
//                       )}

//                       {showPayNow && (
//                         <button 
//                           onClick={() => handlePayNow(booking._id, totals.discountedTotal)} 
//                           className="w-full bg-gradient-to-r from-yellow-500 to-amber-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-yellow-600 hover:to-amber-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
//                         >
//                           <MdPayment className="text-lg" />
//                           Pay Now - ₹{totals.discountedTotal.toFixed(2)}
//                         </button>
//                       )}

//                       {/* Active session flows */}
//                       {isActive && (
//                         <>
//                           {beforeEnd && (
//                             <div className="space-y-3">
//                               <div className="grid grid-cols-2 gap-3">
//                                 <button 
//                                   onClick={() => handleGenerateOtpForCompletion(booking)} 
//                                   className="bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-green-600 hover:to-emerald-700 transition-all duration-300 transform hover:scale-105 shadow-lg flex items-center justify-center gap-2"
//                                 >
//                                   Check Out
//                                 </button>
//                                 <button 
//                                   onClick={() => handleTrackNow(booking)} 
//                                   className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-blue-600 hover:to-indigo-700 transition-all duration-300 transform hover:scale-105 shadow-lg flex items-center justify-center gap-2"
//                                 >
//                                   <MdDirectionsCar className="text-lg" />
//                                   Track
//                                 </button>
//                               </div>

//                               <button 
//                                 onClick={() => handleExtendAndPay(booking)} 
//                                 className="w-full bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-purple-600 hover:to-pink-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
//                               >
//                                 Extend 1 Hour - ₹{extensionAmount}
//                               </button>
//                             </div>
//                           )}

//                           {afterOrAtEnd && (
//                             <div className="space-y-3">
//                               <button disabled className="w-full bg-gray-300 text-gray-700 font-semibold py-3 px-4 rounded-xl cursor-not-allowed flex items-center justify-center gap-2">
//                                 Check Out Time Over
//                               </button>
//                               {/* previously there was a duplicate pay fine inside here; removed to avoid duplicates */}
//                               <div className="text-center text-sm text-red-600 font-medium">
//                                 {overdueHours > 0 ? `Overdue: ${overdueHours} hr${overdueHours > 1 ? "s" : ""}` : "Time over"}
//                               </div>
//                               { /* If the session has passed, the centralized pay fine button (below) will show */ }
//                             </div>
//                           )}
//                         </>
//                       )}

//                       {/* Centralized Pay Fine button: only when end time has passed and not completed */}
//                       {showPayFine && (
//                         <div className="space-y-2">
//                           <button 
//                             onClick={() => handlePayFine(booking)} 
//                             className="w-full bg-gradient-to-r from-red-600 to-orange-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-red-700 hover:to-orange-700 transition-all duration-300 transform hover:scale-105 shadow-lg flex items-center justify-center gap-2"
//                           >
//                             Pay Fine - ₹{previewFine.toFixed(2)}
//                           </button>
//                           <div className="text-center text-sm text-red-600 font-medium">
//                             Overdue: {overdueHours} hr{overdueHours > 1 ? "s" : ""}
//                           </div>
//                         </div>
//                       )}

//                       {/* Track button for paid bookings */}
//                       {booking.paymentStatus === "paid" && booking.status !== "cancelled" && booking.status !== "completed" && !isActive && (
//                         <button 
//                           onClick={() => handleTrackNow(booking)} 
//                           className="w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-green-600 hover:to-emerald-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
//                         >
//                           <MdDirectionsCar className="text-lg" />
//                           Track Now
//                         </button>
//                       )}
//                     </div>

//                     {/* OTP Display */}
//                     {generated && (
//                       <div className="mt-4 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-200/60 shadow-lg">
//                         <div className="flex items-center justify-between">
//                           <div className="flex-1">
//                             <div className="text-xs font-semibold text-indigo-600/80 mb-2 uppercase tracking-wide">Checkout OTP</div>
//                             <div className="text-2xl font-mono font-bold tracking-widest bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
//                               {generated.otp}
//                             </div>
//                             {generated.expiresAt && (
//                               <div className="text-xs text-gray-500 mt-2 flex items-center gap-1">
//                                 <MdTimer className="text-amber-500" />
//                                 Expires: {new Date(generated.expiresAt).toLocaleString()}
//                               </div>
//                             )}
//                           </div>
//                           <button 
//                             onClick={() => { navigator.clipboard?.writeText(generated.otp); alert("OTP copied to clipboard"); }} 
//                             className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white p-3 rounded-xl hover:from-blue-600 hover:to-indigo-700 transition-all duration-300 transform hover:scale-110 shadow-lg"
//                             title="Copy OTP"
//                           >
//                             <FaClipboard />
//                           </button>
//                         </div>
//                       </div>
//                     )}

//                     {/* RATING UI insertion */}
//                     <div className="pt-2">
//                       {booking.status === "completed" && !booking.buyerRatedSeller && (
//                         <button
//                           onClick={() => openRatingFor(booking)}
//                           className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-semibold py-3 px-4 rounded-xl hover:from-indigo-700 hover:to-blue-700 transition-all duration-300 transform hover:scale-105 shadow-lg"
//                         >
//                           Rate Provider
//                         </button>
//                       )}

//                       {booking.status === "completed" && booking.buyerRatedSeller && (
//                         <div className="text-sm text-green-600 font-medium text-center">You rated the provider ✅</div>
//                       )}
//                     </div>
//                   </div>
//                 </div>
//               );
//             })}
//           </div>
//         )}
//       </div>

//       {/* RATING MODAL (buyer -> seller) */}
//       {ratingModalOpen && ratingBooking && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
//           <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl">
//             <h3 className="text-lg font-semibold mb-3">Rate your provider</h3>

//             <div className="flex items-center gap-2 mb-4">
//               {[1,2,3,4,5].map((s) => (
//                 <button key={s} onClick={() => setRatingValue(s)}
//                   className={`p-2 text-2xl ${ratingValue >= s ? 'text-yellow-500' : 'text-gray-300'}`}>
//                   <FaStar />
//                 </button>
//               ))}
//             </div>

//             <textarea
//               value={ratingComment}
//               onChange={(e) => setRatingComment(e.target.value)}
//               className="w-full border p-2 rounded mb-4"
//               placeholder="Write a short comment (optional)"
//             />

//             <div className="flex justify-end gap-2">
//               <button onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }} className="px-3 py-1 border rounded">Cancel</button>
//               <button onClick={submitRating} disabled={ratingSubmitting} className="px-4 py-1 bg-indigo-600 text-white rounded">
//                 {ratingSubmitting ? 'Sending...' : 'Send rating'}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Add custom animations */}
//       <style>{`
//         @keyframes fade-in {
//           from {
//             opacity: 0;
//             transform: translateY(20px);
//           }
//           to {
//             opacity: 1;
//             transform: translateY(0);
//           }
//         }
//         .animate-fade-in {
//           animation: fade-in 0.6s ease-out forwards;
//         }
//       `}</style>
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
  FaMoneyBillWave,
  FaTimesCircle,
  FaClipboard,
  FaClock,
  FaCar,
  FaParking,
  FaHistory,
  FaExclamationTriangle,
  FaStar,
  FaFileInvoice
} from "react-icons/fa";
import { MdTimer, MdPayment, MdDirectionsCar } from "react-icons/md";
import LoadingScreen from "../../pages/LoadingScreen";
import api from "../../utils/api";

type Refund = {
  percent?: number;
  amount?: number;
  processedAt?: string | null;
};

type Booking = {
  _id: string;
  parkingSpace: any | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string;
  paymentStatus?: string;
  totalPrice?: number;
  priceParking?: number;
  pricePerHour?: number;
  secondOtp?: string | null;
  secondOtpExpires?: string | null;
  otp?: string | null;
  otpExpires?: string | null;
  refund?: Refund | null;
  // rating flags added by backend/schema
  buyerRatedSeller?: boolean;
  sellerRatedBuyer?: boolean;
  // UI-only flag to track whether overdue fine was paid (not persisted unless you decide to)
  finePaid?: boolean;
};

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? window.location.origin;
const API_BASE = import.meta.env.VITE_BASE_URL ?? "";
const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY;

const MyBookings: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const socketRef = useRef<any>(null);
  const [activeTab, setActiveTab] = useState("all");

  // store OTPs generated/returned by server keyed by bookingId
  const [generatedOtps, setGeneratedOtps] = useState<Record<string, { otp: string; expiresAt?: string }>>({});

  // ---------- Rating UI state (buyer rating seller) ----------
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;

    const fetchBookings = async () => {
      try {
        const response = await axios.get(`${API_BASE}/api/booking/my-bookings`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        if (mounted) setBookings(response.data || []);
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
        try {
          const updated = payload?.booking ?? payload;
          if (!updated || !updated._id) return;
          setBookings((prev) => prev.map((b) => (b._id === updated._id ? { ...b, ...updated } : b)));
          // if server returned a secondOtp in broadcast, show it
          if (updated.secondOtp) {
            setGeneratedOtps((prev) => ({ ...prev, [updated._id]: { otp: updated.secondOtp, expiresAt: updated.secondOtpExpires } }));
          }
        } catch (e) {
          console.warn("booking-updated handler error", e);
        }
      });

      // booking-overdue: payload { bookingId }
      socketRef.current.on("booking-overdue", (payload: any) => {
        if (!payload) return;
        const id = payload.bookingId ?? payload._id;
        if (!id) return;
        setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "overdue" } : b)));
      });

      // booking-completed
      socketRef.current.on("booking-completed", (payload: any) => {
        if (!payload) return;
        const id = payload.bookingId ?? payload._id;
        if (!id) return;
        setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: "completed" } : b)));
      });
    } catch (e) {
      console.warn("socket init failed", e);
    }

    return () => {
      mounted = false;
      try {
        if (socketRef.current) socketRef.current.disconnect();
      } catch (e) {}
    };
  }, []);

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

  const getCancelRefundPercent = (booking: Booking) => {
    const hoursUntil = getHoursUntilStart(booking);
    if (hoursUntil > 3) return 60;
    if (hoursUntil > 2) return 40;
    if (hoursUntil > 1) return 10;
    return 0;
  };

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

  // allow entering primary OTP 15 minutes before start
  const canEnterOtp = (booking: Booking) => {
    if (!booking.startTime) return false;
    const startTs = new Date(booking.startTime).getTime();
    if (isNaN(startTs)) return false;
    return Date.now() >= startTs - 15 * 60 * 1000;
  };

  // whether user can cancel (only if > 1 hour until start)
  const canCancel = (booking: Booking) => {
    return getHoursUntilStart(booking) > 1;
  };

  // ---------------- actions ----------------
  const handleCancelBooking = async (booking: Booking) => {
    try {
      const totals = computeTotalsForBooking(booking);
      const paidAmount = Number(booking.totalPrice ?? totals.discountedTotal ?? totals.originalTotal ?? 0);
      const refundPercent = getCancelRefundPercent(booking);

      if (refundPercent <= 0) {
        alert("Cancellation not allowed within 1 hour of start time.");
        return;
      }

      const refundAmount = +(paidAmount * (refundPercent / 100));
      const retainedAmount = +(paidAmount - refundAmount);

      const confirmMsg = `Cancel booking?\n\nPaid: ₹${paidAmount.toFixed(2)}\nRefund: ₹${refundAmount.toFixed(2)} (${refundPercent}%)\nRetained by provider: ₹${retainedAmount.toFixed(2)}\n\nProceed with cancellation?`;
      if (!window.confirm(confirmMsg)) return;

      const response = await axios.delete(`${API_BASE}/api/booking/${booking._id}`, {
        data: { refundPercent },
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });

      if (response?.data?.booking) {
        const returned = response.data.booking;
        setBookings((prev) => prev.map((b) => (b._id === returned._id ? returned : b)));
      } else if (response?.data?.success === false) {
        alert(response.data.message || "Cancellation failed on server");
      } else {
        setBookings((prev) => prev.filter((b) => b._id !== booking._id));
      }

      alert(`Booking cancelled. Refund: ₹${refundAmount.toFixed(2)} (${refundPercent}%).`);
    } catch (err: any) {
      console.error("cancel booking error:", err);
      const msg = err?.response?.data?.message ?? "Failed to cancel booking";
      alert(msg);
    }
  };

  const handlePayNow = async (bookingId: string, amountInRupees: number) => {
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
            console.error(e);
            alert("Payment verification failed");
          }
        },
        prefill: { name: "Parking Space", email: "customer@example.com", contact: "9999999999" },
        theme: { color: "#FFC107" },
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.open();
    } catch (err) {
      console.error("handlePayNow error:", err);
      alert("Failed to initiate payment");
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
      const overdueMs = Math.max(0, now - endTs);
      const overdueHours = Math.max(1, Math.ceil(overdueMs / (1000 * 60 * 60)));

      const totals = computeTotalsForBooking(booking);
      const fallbackPerHour = totals.perHour || 0;
      const bookingTotalPrice = Number(booking.priceParking ?? 0);
      const fineAmount = 100 + overdueHours * (bookingTotalPrice > 0 ? bookingTotalPrice : fallbackPerHour);
      const fineInPaise = Math.round(fineAmount * 100);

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

            // --- FIX: update only the correct booking and mark finePaid ---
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

  // replace only the submitRating function in MyBookings.tsx
const submitRating = async () => {
  if (!ratingBooking) return;
  try {
    setRatingSubmitting(true);
    const token = localStorage.getItem("token");
    // quick validation client side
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

    // success path
    setBookings((prev) => prev.map((b) => (b._id === ratingBooking._id ? { ...b, buyerRatedSeller: true } : b)));
    setRatingModalOpen(false);
    setRatingBooking(null);
    alert("Thanks! Your rating was submitted.");
  } catch (err: any) {
    // improved diagnostics: show status + server body message if present
    console.error("rating error", err);
    const status = err?.response?.status;
    const data = err?.response?.data;
    // show as much helpful text to user (but not entire stack)
    const serverMsg = data?.message || data?.error || JSON.stringify(data || {});
    alert(`Failed to save rating${status ? ` (status ${status})` : ""}.\nServer: ${serverMsg}`);
    // also log to console for deeper inspection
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
      case 'active':    return '#10B981';
      case 'overdue':   return '#EF4444';
      case 'accepted':  return '#3B82F6';
      case 'confirmed': return '#6366F1';
      case 'pending':   return '#F59E0B';
      case 'completed': return '#8B5CF6';
      case 'cancelled': return '#9CA3AF';
      default:          return '#6366F1';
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

  const FILTERS = [
    { id: 'all',       label: 'All' },
    { id: 'upcoming',  label: 'Upcoming' },
    { id: 'active',    label: 'Active' },
    { id: 'overdue',   label: 'Overdue' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  const displayedBookings = bookings.filter((b) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'upcoming') return ['pending', 'accepted', 'confirmed'].includes(b.status || '');
    return b.status === activeTab;
  });

  const statCounts = {
    upcoming:  bookings.filter(b => ['pending', 'accepted', 'confirmed'].includes(b.status || '')).length,
    active:    bookings.filter(b => b.status === 'active').length,
    overdue:   bookings.filter(b => b.status === 'overdue').length,
    completed: bookings.filter(b => b.status === 'completed').length,
  };

const handleDownloadInvoice = async (
 bookingId:string
) => {

try{

const res=await api.get(
`payment/invoice/${bookingId}`
);

if(!res.data?.invoiceUrl){
 alert("Invoice not available");
 return;
}

const fileResponse=await fetch(
res.data.invoiceUrl + "?fl_attachment"
);

const blob=await fileResponse.blob();

const blobUrl=
window.URL.createObjectURL(blob);

const a=
document.createElement("a");

a.href=blobUrl;

a.download=
`${res.data.invoiceNumber}.pdf`;

document.body.appendChild(a);

a.click();

a.remove();

window.URL.revokeObjectURL(
blobUrl
);

}catch(err){
console.error(err);
alert("Download failed");
}
};

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0F2F8]">
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)' }}>
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/[0.07]" />
          <div className="pointer-events-none absolute -bottom-6 left-20 h-24 w-24 rounded-full bg-white/[0.05]" />
          <div className="relative px-5 pb-8 pt-12">
            <h1 className="text-2xl font-black tracking-tight text-white">My Bookings</h1>
            <p className="mt-0.5 text-[12px] text-white/65 font-medium">Track & manage your bookings</p>
            <div className="mt-6 grid grid-cols-4 gap-2">
              {['Upcoming','Active','Overdue','Done'].map((l) => (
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
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)' }}>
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
    <div className="min-h-screen bg-[#F0F2F8]">

      {/* ── Header with embedded stats ── */}
      <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}>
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
              { label: 'Upcoming', count: statCounts.upcoming,  color: '#A5B4FC' },
              { label: 'Active',   count: statCounts.active,    color: '#6EE7B7' },
              { label: 'Overdue',  count: statCounts.overdue,   color: '#FCA5A5' },
              { label: 'Done',     count: statCounts.completed, color: '#DDD6FE' },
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
              className={`shrink-0 rounded-full px-4 py-2 text-[12px] font-bold transition-all duration-200 ${
                isActive
                  ? 'bg-[#4F46E5] text-white shadow-md shadow-indigo-200/60'
                  : 'bg-white text-[#6B7280] border border-gray-100 shadow-sm'
              }`}>
              {f.label}
            </button>
          );
        })}
      </div>

      {/* ── Booking list ── */}
      <div className="px-4 pb-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {displayedBookings.length === 0 ? (
          <div className="col-span-full flex flex-col items-center gap-4 rounded-3xl bg-white py-16 px-8 text-center shadow-sm border border-gray-100">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50">
              <FaParking className="text-[#4F46E5] text-3xl" />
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
            const now = Date.now();
            const endTs = booking.endTime ? new Date(booking.endTime).getTime() : NaN;
            const isBookingActive = booking.status === 'active';
            const isOverdue = booking.status === 'overdue';
            const accent = getStatusAccent(booking.status);

            const totals = computeTotalsForBooking(booking);
            const extensionAmount = Math.ceil(totals.perHour);
            const generated = generatedOtps[booking._id] ?? (booking.secondOtp ? { otp: booking.secondOtp, expiresAt: booking.secondOtpExpires } : undefined);

            const payableStatuses = ['pending', 'accepted', 'confirmed'];
            const showPayNow = booking.paymentStatus === 'pending' && payableStatuses.includes(booking.status || '');

            const overdueMs = !isNaN(endTs) ? Math.max(0, now - endTs) : 0;
            const overdueHours = overdueMs > 0 ? Math.ceil(overdueMs / (1000 * 60 * 60)) : 0;
            const bookingTotalPrice = Number(booking.totalPrice ?? 0);
            const finePerHour = bookingTotalPrice > 0 ? bookingTotalPrice : totals.perHour;
            const previewFine = overdueHours > 0 ? 100 + overdueHours * finePerHour : 0;

            const hasEnded = !isNaN(endTs) && now > endTs;
            const showPayFine = hasEnded && booking.status !== 'completed' && !booking.finePaid;

            const refundPercent = getCancelRefundPercent(booking);
            const paidAmount = Number(booking.totalPrice ?? totals.discountedTotal ?? totals.originalTotal ?? 0);
            const refundAmount = +(paidAmount * (refundPercent / 100));
            const hasRefund = !!(booking.refund?.amount && booking.refund.amount > 0) || booking.paymentStatus === 'refunded';

            const msLeft = !isNaN(endTs) ? Math.max(0, endTs - now) : 0;
            const minsLeft = Math.floor(msLeft / 60000);
            const hrsLeft = Math.floor(minsLeft / 60);
            const minRemainder = minsLeft % 60;
            const timeLeftStr = hrsLeft > 0 ? `${hrsLeft}h ${minRemainder}m left` : minsLeft > 0 ? `${minsLeft}m left` : 'Ending now';
            const timeLeftColor = minsLeft <= 15 ? '#EF4444' : minsLeft <= 30 ? '#F59E0B' : '#10B981';

            const statusBadgeLabel = (() => {
              switch (booking.status) {
                case 'pending':   return 'Pending';
                case 'accepted':  return 'Accepted';
                case 'confirmed': return 'Confirmed';
                case 'active':    return 'Active';
                case 'overdue':   return 'Overdue';
                case 'completed': return 'Completed';
                case 'cancelled': return 'Cancelled';
                default:          return booking.status ?? 'Unknown';
              }
            })();

            return (
              /* ── Ticket Card ── */
              <div key={booking._id} className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_28px_rgba(0,0,0,0.09)]">

                {/* ── Colored header section ── */}
                <div className="relative overflow-hidden px-5 py-4"
                  style={{ background: `linear-gradient(135deg, ${accent}E0 0%, ${accent}A0 100%)` }}>
                  {/* decorative blobs */}
                  <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute right-12 bottom-0 h-14 w-14 rounded-full bg-black/10" />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/25 backdrop-blur-sm">
                          <FaParking className="text-white text-sm" />
                        </div>
                        <h3 className="font-black text-white text-[15px] leading-tight truncate">
                          {booking.parkingSpace?.title || 'Parking Space'}
                        </h3>
                      </div>
                      <div className="ml-10 flex items-center gap-1">
                        <FaMapMarkerAlt size={9} className="text-white/55 shrink-0" />
                        <p className="text-[11px] text-white/65 truncate">{formatAddress(booking.parkingSpace?.address)}</p>
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white/25 border border-white/35 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      {statusBadgeLabel}
                    </span>
                  </div>
                </div>

                {/* ── Ticket notch divider ── */}
                <div className="relative flex items-center -my-px">
                  <div className="absolute -left-3.5 h-7 w-7 rounded-full bg-[#F0F2F8]" />
                  <div className="flex-1 border-t-2 border-dashed border-gray-200 mx-3" />
                  <div className="absolute -right-3.5 h-7 w-7 rounded-full bg-[#F0F2F8]" />
                </div>

                {/* ── Check-in / Check-out ── */}
                <div className="px-5 pt-4 pb-3">
                  <div className="flex items-center">
                    {/* Check-in */}
                    <div className="flex-1">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1.5" style={{ color: `${accent}99` }}>Check-in</p>
                      {booking.startTime ? (
                        <>
                          <p className="text-[16px] font-black text-[#1C1C2E] leading-none">
                            {new Date(booking.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] font-semibold mt-1">
                            {new Date(booking.startTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[16px] font-black text-[#1C1C2E]">N/A</p>}
                    </div>

                    {/* Duration pill */}
                    <div className="flex flex-col items-center gap-1.5 px-3 shrink-0">
                      <div className="h-px w-10 bg-gray-200" />
                      <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[11px] font-extrabold text-[#6B7280] whitespace-nowrap">
                        {formatDuration(booking.startTime, booking.endTime)}
                      </span>
                      <div className="h-px w-10 bg-gray-200" />
                    </div>

                    {/* Check-out */}
                    <div className="flex-1 text-right">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest mb-1.5 text-[#059669]/60">Check-out</p>
                      {booking.endTime ? (
                        <>
                          <p className="text-[16px] font-black text-[#1C1C2E] leading-none">
                            {new Date(booking.endTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p className="text-[10px] text-[#9CA3AF] font-semibold mt-1">
                            {new Date(booking.endTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </p>
                        </>
                      ) : <p className="text-[16px] font-black text-[#1C1C2E]">N/A</p>}
                    </div>
                  </div>
                </div>

                {/* ── Thin rule ── */}
                <div className="mx-5 border-t border-gray-100" />

                {/* ── Price row ── */}
                <div className="px-5 py-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#9CA3AF]">Total Amount</span>
                  <div className="flex items-center gap-2">
                    {totals.hasDiscount && (
                      <span className="text-[11px] text-[#C4C9D4] line-through">₹{totals.originalTotal.toFixed(2)}</span>
                    )}
                    <span className="text-[17px] font-black text-[#1C1C2E]">₹{totals.discountedTotal.toFixed(2)}</span>
                    {totals.hasDiscount && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-600">
                        {totals.discountPercent}% off
                      </span>
                    )}
                  </div>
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
                  {(isOverdue || (hasEnded && !['completed','cancelled'].includes(booking.status || ''))) && overdueHours > 0 && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5">
                      <FaExclamationTriangle className="text-red-400 shrink-0 text-xs" />
                      <span className="text-[12px] font-bold text-red-600">Overdue by {overdueHours}h — fine accruing</span>
                    </div>
                  )}
                  {showPayNow && (
                    <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5">
                      <FaMoneyBillWave className="text-amber-500 shrink-0 text-xs" />
                      <span className="text-[12px] font-bold text-amber-700">Payment pending — confirm your booking</span>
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
                {generated && (
                  <div className="mx-5 mb-3 rounded-xl border border-dashed border-[#6366F1]/30 overflow-hidden"
                    style={{ background: 'linear-gradient(135deg, #EEEEFF 0%, #F3EEFF 100%)' }}>
                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-[8px] font-extrabold uppercase tracking-widest text-[#6366F1]/50">Checkout OTP</p>
                        <p className="mt-1.5 text-[24px] font-black tracking-[8px] text-[#4F46E5]">{generated.otp}</p>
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
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-lg shadow-indigo-200 active:scale-95 transition-transform">
                        <FaClipboard className="text-xs" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ── Action buttons ── */}
                <div className="px-5 pb-5 space-y-2.5">
                  {showPayNow && (
                    <button type="button" onClick={() => handlePayNow(booking._id, totals.discountedTotal)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                      <MdPayment className="text-base" /> Pay Now — ₹{totals.discountedTotal.toFixed(2)}
                    </button>
                  )}

                  {isBookingActive && !isNaN(endTs) && now < endTs && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button type="button" onClick={() => handleGenerateOtpForCompletion(booking)}
                          className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                          Check Out
                        </button>
                        <button type="button" onClick={() => handleTrackNow(booking)}
                          className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
                          style={{ background: 'linear-gradient(135deg, #4F46E5, #6366F1)' }}>
                          <MdDirectionsCar /> Track
                        </button>
                      </div>

                      {booking.paymentStatus === "paid" && (
<button
 type="button"
 onClick={()=>handleDownloadInvoice(booking._id)}
 className="
 flex w-full items-center justify-center gap-2
 rounded-xl py-3.5
 text-[13px] font-extrabold text-white
 active:scale-[0.98] transition-transform"
 style={{
 background:
 'linear-gradient(135deg,#0f766e,#14b8a6)'
}}
>
  <FaFileInvoice />
 Download Invoice PDF
</button>
)}
                      <button type="button" onClick={() => handleExtendAndPay(booking)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
                        style={{ background: 'linear-gradient(135deg, #7C3AED, #A855F7)' }}>
                        Extend 1 Hour — ₹{extensionAmount}
                      </button>
                    </div>
                  )}

                  {isBookingActive && !isNaN(endTs) && now >= endTs && (
                    <button disabled className="flex w-full items-center justify-center rounded-xl bg-gray-100 py-3.5 text-[13px] font-bold text-[#9CA3AF] border border-gray-200">
                      Check-out Time Over
                    </button>
                  )}

                  {showPayFine && (
                    <button type="button" onClick={() => handlePayFine(booking)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-red-100 active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #187fbb, #187fbb)' }}>
                      Pay Fine — ₹{previewFine.toFixed(2)}
                    </button>
                  )}

                  {['pending','accepted','confirmed'].includes(booking.status ?? '') && canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <button type="button" onClick={() => handleCancelBooking(booking)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 py-3 text-[13px] font-bold text-red-600 hover:bg-red-100 active:scale-[0.98] transition-all">
                      <FaTimesCircle className="text-xs" />
                      Cancel — Refund ₹{refundAmount.toFixed(2)} ({refundPercent}%)
                    </button>
                  )}

                  {['pending','accepted','confirmed'].includes(booking.status ?? '') && !canCancel(booking) && Number(booking.totalPrice ?? 0) > 0 && (
                    <p className="text-center text-[11px] font-semibold text-red-400 py-1">
                      Cancellation not available within 1h of start
                    </p>
                  )}

                  {booking.paymentStatus === 'paid' && !['cancelled','completed'].includes(booking.status || '') && !isBookingActive && (
                    <button type="button" onClick={() => handleTrackNow(booking)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}>
                      <MdDirectionsCar /> Track Now
                    </button>
                  )}

                  {booking.status === 'completed' && !booking.buyerRatedSeller && (
                    <button type="button" onClick={() => openRatingFor(booking)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-indigo-100 active:scale-[0.98] transition-transform"
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                      <FaStar className="text-yellow-300 text-xs" /> Rate Provider
                    </button>
                  )}

                  {booking.status === 'completed' && booking.buyerRatedSeller && (
                    <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-100 py-3 text-[12px] font-bold text-emerald-600">
                      <FaCheckCircle className="text-xs" /> You rated this provider
                    </div>
                  )}
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* ── Rating Modal ── */}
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
              className="w-full rounded-2xl border border-[#E8ECFF] bg-[#F8F9FF] p-4 text-sm mb-5 outline-none resize-none focus:border-[#6366F1] focus:ring-2 focus:ring-[#6366F1]/10 transition-all"
              rows={3}
              placeholder="Share your experience (optional)..."
            />

            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => { setRatingModalOpen(false); setRatingBooking(null); }}
                className="rounded-2xl border border-gray-200 bg-gray-50 py-3.5 text-[13px] font-bold text-[#6B7280] hover:bg-gray-100 transition-colors">
                Cancel
              </button>
              <button type="button" onClick={submitRating} disabled={ratingSubmitting}
                className="rounded-2xl py-3.5 text-[13px] font-extrabold text-white shadow-md shadow-indigo-100 disabled:opacity-60 transition-all active:scale-[0.98]"
                style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}>
                {ratingSubmitting ? 'Sending…' : 'Submit Rating'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default MyBookings;
