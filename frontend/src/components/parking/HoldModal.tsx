import React, { useEffect, useState, useRef, useCallback } from 'react';
import { MdOutlineTimer, MdClose, MdCheckCircle } from 'react-icons/md';

interface HoldModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  vehicleName: string;
  amount: number;
  isSubmitting?: boolean;
  /** Epoch ms when the hold was created. Timer counts down from this. */
  holdStartedAt?: number | null;
}

const HOLD_DURATION_SEC = 180; // 3 min hold window (backend HOLD_WINDOW_MS)

export default function HoldModal({ isOpen, onClose, onConfirm, vehicleName, amount, isSubmitting = false, holdStartedAt }: HoldModalProps) {
  const [timeLeft, setTimeLeft] = useState(HOLD_DURATION_SEC);
  const startTimeRef = useRef<number | null>(null);
  const timerInitialized = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      // Modal closed — reset the guard so next open initializes fresh.
      timerInitialized.current = false;
      startTimeRef.current = null;
      return;
    }

    // Only initialize the timer ONCE per modal session.
    if (!timerInitialized.current) {
      timerInitialized.current = true;
      startTimeRef.current = holdStartedAt || Date.now();
    }

    const start = startTimeRef.current || Date.now();

    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      const remaining = Math.max(0, HOLD_DURATION_SEC - elapsed);
      setTimeLeft(remaining);
      if (remaining <= 0) {
        onCloseRef.current(); // Timeout — close the modal
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [isOpen, holdStartedAt]); // onClose intentionally excluded — we use onCloseRef

  if (!isOpen) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const isDanger = timeLeft <= 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div 
        className="bg-white rounded-3xl overflow-hidden w-full max-w-sm shadow-2xl relative"
        style={{ animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}
      >
        {/* Header */}
        <div className="bg-[#1C1C2E] p-6 text-center relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 cursor-pointer" onClick={onClose}>
            <MdClose className="text-white/60 hover:text-white text-xl" />
          </div>
          
          <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3">
            <MdOutlineTimer className={`text-3xl ${isDanger ? 'text-red-400' : 'text-[#38bdf8]'}`} />
          </div>
          <h2 className="text-white text-xl font-bold mb-1">Slot Reserved!</h2>
          <p className="text-white/70 text-sm">Complete your booking before the timer runs out.</p>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <span className="text-gray-500 font-medium">Time Remaining</span>
            <div className={`text-2xl font-black ${isDanger ? 'text-red-500 animate-pulse' : 'text-[#1C1C2E]'}`}>
              {minutes}:{seconds.toString().padStart(2, '0')}
            </div>
          </div>

          <div className="bg-gray-50 rounded-2xl p-4 mb-6 border border-gray-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 text-sm">Vehicle</span>
              <span className="text-gray-900 font-semibold text-sm">{vehicleName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500 text-sm">Amount to Pay</span>
              {amount > 0
                ? <span className="text-[#DC2626] font-bold text-lg">₹{amount.toFixed(2)}</span>
                : <span className="text-gray-400 font-medium text-sm italic">Calculated at checkout</span>
              }
            </div>
          </div>

          <button
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-white font-bold text-lg transition-transform ${isSubmitting ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}
            style={{
              background: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
              boxShadow: '0 4px 14px rgba(220, 38, 38, 0.3)'
            }}
          >
            {isSubmitting ? (
              <>
                <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Booking…
              </>
            ) : (
              <>
                <MdCheckCircle className="text-xl" />
                Confirm & Book
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
