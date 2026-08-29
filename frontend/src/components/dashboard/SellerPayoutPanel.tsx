// frontend/src/components/dashboard/SellerPayoutPanel.tsx
//
// Deliberately minimal — reads /payouts/seller/balance
// (payoutSettlement.service.js::getSellerBalance), which returns ONLY the
// vendor's own net earning: current unsettled balance, what's currently
// processing (with an ETA), and the last confirmed settlement. No
// commission, no GST, no gross revenue breakdown, nothing the vendor has
// no way to independently verify — that recomputed complexity was the
// whole reason this panel needed replacing.
import React, { useEffect, useState, useCallback } from 'react';
import { MdAccountBalanceWallet, MdHourglassEmpty, MdCheckCircle } from 'react-icons/md';
import api from '../../utils/api';

interface SellerBalance {
  currentBalance: number;
  currentBalanceBookingCount: number;
  scheduleDays: number;
  processing: { amount: number; bookingCount: number; since: string; etaHours: number } | null;
  lastSettlement: { amount: number; date: string; reference: string } | null;
}

const fmt = (n: number) => `₹${(n || 0).toFixed(2)}`;

export default function SellerPayoutPanel() {
  const [balance, setBalance] = useState<SellerBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBalance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data }: any = await api.get('/payouts/seller/balance');
      setBalance(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load balance');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-1/3 mb-4" />
        <div className="h-10 bg-gray-200 rounded w-1/2" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 text-rose-600 text-sm">
        {error}
      </div>
    );
  }

  if (!balance) return null;

  return (
    <div className="space-y-4">
      {/* Current balance — the number that matters */}
      <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex items-center gap-2 text-emerald-100 text-xs font-semibold uppercase tracking-wide">
          <MdAccountBalanceWallet className="text-base" />
          Your Balance
        </div>
        <div className="text-4xl font-extrabold mt-2">{fmt(balance.currentBalance)}</div>
        <div className="text-emerald-100 text-xs mt-1">
          {balance.currentBalanceBookingCount} booking{balance.currentBalanceBookingCount === 1 ? '' : 's'} — your balance is cleared every {balance.scheduleDays} day{balance.scheduleDays === 1 ? '' : 's'}
        </div>
      </div>

      {/* Processing — money already committed, being sent */}
      {balance.processing && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-amber-700 text-xs font-bold uppercase tracking-wide">
            <MdHourglassEmpty className="text-base" />
            Processing
          </div>
          <div className="text-2xl font-bold text-amber-800 mt-1">{fmt(balance.processing.amount)}</div>
          <div className="text-xs text-amber-700 mt-1">
            {balance.processing.amount > 0
              ? `Your balance of ${fmt(balance.processing.amount)} is processed by us and will shortly be received within 24-48 hours.`
              : ''}
          </div>
        </div>
      )}

      {/* Last confirmed payout */}
      {balance.lastSettlement && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-gray-500 text-xs font-bold uppercase tracking-wide">
            <MdCheckCircle className="text-base text-emerald-500" />
            Last Payout Received
          </div>
          <div className="text-xl font-bold text-gray-900 mt-1">{fmt(balance.lastSettlement.amount)}</div>
          <div className="text-xs text-gray-400 mt-1">
            {new Date(balance.lastSettlement.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            {' · '}Ref: {balance.lastSettlement.reference}
          </div>
        </div>
      )}
    </div>
  );
}
