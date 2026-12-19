import React, { useState } from "react";
import { classifyCashfreeCheckoutResult, openCashfreeCheckout } from "../utils/cashfree";

const PaymentPage = ({ booking }) => {
  const [loading, setLoading] = useState(false);
  const API_BASE = (import.meta.env.VITE_BASE_URL ? `${import.meta.env.VITE_BASE_URL}/api` : null) || import.meta.env.VITE_API_BASE || "http://localhost:5000/api";
  const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY;

  const getAuthHeaders = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
  });

  const handlePaymentRazorpay = async (isFailover = false) => {
    const isFailoverRedirect = isFailover === true;
    setLoading(true);
    try {
      // 1) Create Razorpay order on backend
      const initRes = await fetch(`${API_BASE}/payment/initiate-payment`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          bookingId: booking._id,
          amount: booking.totalPrice,
          isPaise: false,
          isFailover: isFailoverRedirect,
        }),
      });

      if (!initRes.ok) {
        const e = await initRes.json().catch(() => ({}));
        alert(`Failed to initiate payment: ${e.error || e.message || initRes.statusText}`);
        return;
      }

      const initPayload = await initRes.json();
      if (initPayload?.gatewayRedirect === "cashfree") {
        if (!isFailoverRedirect) {
          if (initPayload?.message) alert(initPayload.message);
          return handlePaymentCashfree(true);
        }
        alert(initPayload?.message || "Payment gateways are temporarily unavailable.");
        return;
      }

      if (!RZP_KEY) {
        alert("VITE_RAZORPAY_KEY is not configured.");
        return;
      }

      const { orderId, amount, currency } = initPayload;

      const options = {
        key: RZP_KEY,
        amount,
        currency: currency || "INR",
        name: "Parking Booking Payment",
        description: `Payment for booking ID: ${booking._id}`,
        order_id: orderId,
        handler: async function (response) {
          try {
            const verifyRes = await fetch(`${API_BASE}/payment/verify-payment`, {
              method: "POST",
              headers: getAuthHeaders(),
              body: JSON.stringify({
                bookingId: booking._id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            if (!verifyRes.ok) {
              const data = await verifyRes.json().catch(() => ({}));
              alert(data.error || "Payment verification failed. Please contact support.");
              return;
            }

            alert("Payment verified successfully! Your spot is reserved.");
          } catch (err) {
            console.error("Error verifying payment:", err);
            alert("An error occurred while verifying payment.");
          }
        },
        prefill: {
          name: "User Name",
          email: "user@example.com",
          contact: "1234567890",
        },
        theme: { color: "#4F46E5" },
      };

      if (!window.Razorpay) {
        alert("Razorpay SDK not loaded.");
        return;
      }

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error("Payment init/open error:", err);
      alert("Failed to start payment. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentCashfree = async (isFailover = false) => {
    const isFailoverRedirect = isFailover === true;
    setLoading(true);
    try {
      const initRes = await fetch(`${API_BASE}/payment/cashfree-initiate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          bookingId: booking._id,
          amount: booking.totalPrice,
          isPaise: false,
          isFailover: isFailoverRedirect,
        }),
      });

      if (!initRes.ok) {
        const e = await initRes.json().catch(() => ({}));
        alert(`Failed to initiate Cashfree payment: ${e.message || initRes.statusText}`);
        return;
      }

      const initPayload = await initRes.json();
      if (initPayload?.gatewayRedirect === "razorpay") {
        if (!isFailoverRedirect) {
          if (initPayload?.message) alert(initPayload.message);
          return handlePaymentRazorpay(true);
        }
        alert(initPayload?.message || "Payment gateways are temporarily unavailable.");
        return;
      }

      const { orderId, paymentSessionId, cashfreeMode } = initPayload;
      if (!paymentSessionId) {
        throw new Error(initPayload?.message || "No payment session ID returned by Cashfree");
      }

      const cfResult = await openCashfreeCheckout(paymentSessionId, cashfreeMode);
      const outcome = classifyCashfreeCheckoutResult(cfResult);

      if (outcome.status === "redirect" || outcome.status === "cancelled") {
        return;
      }
      if (outcome.status === "error") {
        throw new Error(outcome.message);
      }

      // Verify payment with backend
      const verifyRes = await fetch(`${API_BASE}/payment/cashfree-verify`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          bookingId: booking._id,
          orderId,
        }),
      });

      if (verifyRes.ok) {
        alert("Payment verified successfully via Cashfree! Your spot is reserved.");
      } else {
        const errData = await verifyRes.json().catch(() => ({}));
        alert(errData?.message || "Payment verification pending or failed. Support is checking.");
      }
    } catch (err) {
      console.error("Cashfree error:", err);
      alert(err.message || "Failed to start Cashfree checkout");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-6 space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Checkout</h2>
          <p className="text-gray-500 text-sm mt-1">
            Booking ID: <span className="font-mono font-medium text-gray-700">{booking._id}</span>
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <span className="text-gray-600 font-medium">Total Amount:</span>
          <span className="text-2xl font-black text-emerald-600">₹{booking.totalPrice}</span>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Select Gateway</p>
          
          <button
            onClick={() => handlePaymentRazorpay(false)}
            disabled={loading}
            className="w-full flex items-center justify-between p-4 rounded-xl border-2 border-indigo-100 hover:border-indigo-500 bg-indigo-50/50 hover:bg-indigo-50 transition-all text-left font-semibold text-indigo-950 disabled:opacity-50"
          >
            <div>
              <p className="text-sm font-bold">Pay via Razorpay</p>
              <p className="text-xs text-gray-500 font-normal">Cards, UPI, Netbanking</p>
            </div>
            <span className="text-indigo-600 font-bold">›</span>
          </button>

          <button
            onClick={() => handlePaymentCashfree(false)}
            disabled={loading}
            className="w-full flex items-center justify-between p-4 rounded-xl border-2 border-sky-100 hover:border-sky-500 bg-sky-50/50 hover:bg-sky-50 transition-all text-left font-semibold text-sky-950 disabled:opacity-50"
          >
            <div>
              <p className="text-sm font-bold">Pay via Cashfree</p>
              <p className="text-xs text-gray-500 font-normal">Cards, UPI, Netbanking, Wallets</p>
            </div>
            <span className="text-sky-600 font-bold">›</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentPage;
