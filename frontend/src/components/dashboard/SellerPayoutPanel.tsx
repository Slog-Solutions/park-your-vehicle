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
import { MdAccountBalanceWallet, MdHourglassEmpty, MdCheckCircle, MdHistory, MdCancel, MdEdit, MdSave, MdClose } from 'react-icons/md';
import { toast } from 'react-toastify';
import api from '../../utils/api';

interface SettlementSummary {
  batchId: string;
  amount: number;
  bookingCount: number;
  status: 'paid' | 'processing' | 'cancelled';
  windowLabel: string | null;
  date: string;
}

interface SellerBalance {
  currentBalance: number;
  currentBalanceBookingCount: number;
  scheduleDays: number;
  processing: { amount: number; bookingCount: number; since: string; etaHours: number } | null;
  lastSettlement: { amount: number; date: string; reference: string } | null;
  // Last 10 paid/cancelled batches — the full history is GET
  // /payouts/seller/settlements if a "view all" page is ever built; this is
  // enough for "what happened lately" right on the dashboard.
  recentSettlements: SettlementSummary[];
  bankDetails: BankDetails;
}

interface BankDetails {
  accountHolderName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  bankName?: string | null;
  upiId?: string | null;
  // 'captainProfile' = your real, verified onboarding details (the normal
  // case). 'selfService' = a manual override you entered here because
  // CaptainProfile had nothing usable. 'none' = neither exists yet.
  source?: 'captainProfile' | 'selfService' | 'none';
}

const fmt = (n: number) => `₹${(n || 0).toFixed(2)}`;
const emptyBankForm: BankDetails = { accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', upiId: '' };

export default function SellerPayoutPanel() {
  const [balance, setBalance] = useState<SellerBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [bankEditing, setBankEditing] = useState(false);
  const [bankForm, setBankForm] = useState<BankDetails>(emptyBankForm);
  const [bankSaving, setBankSaving] = useState(false);

  const fetchBalance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // getSellerBalance already resolves bankDetails the same way the
      // dedicated GET /payouts/seller/bank-details endpoint does (that
      // endpoint exists for the edit form's own use, not for this initial
      // load) — no need for a second request just to display it.
      const { data }: any = await api.get('/payouts/seller/balance');
      setBalance(data);
      setBankDetails(data.bankDetails || {});
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load balance');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  const startEditingBank = () => {
    setBankForm({
      accountHolderName: bankDetails?.accountHolderName || '',
      accountNumber: bankDetails?.accountNumber || '',
      ifscCode: bankDetails?.ifscCode || '',
      bankName: bankDetails?.bankName || '',
      upiId: bankDetails?.upiId || '',
    });
    setBankEditing(true);
  };

  const saveBankDetails = async () => {
    setBankSaving(true);
    try {
      await api.put('/payouts/seller/bank-details', bankForm);
      // Re-resolve rather than trust the PUT response verbatim — if a
      // verified CaptainProfile already exists, IT still wins over this
      // override, and re-fetching is what actually shows the vendor which
      // one is really going to be used rather than optimistically
      // displaying what they just typed.
      await fetchBalance();
      setBankEditing(false);
      toast.success('Bank details saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save bank details');
    } finally {
      setBankSaving(false);
    }
  };

  const hasBankDetails = !!(bankDetails?.accountNumber || bankDetails?.upiId);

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

      {/* Past payouts — every batch, not just the most recent one, so a
          vendor can check "did I actually get paid for that period" without
          contacting support. */}
      {balance.recentSettlements.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-gray-500 text-xs font-bold uppercase tracking-wide mb-3">
            <MdHistory className="text-base" />
            Past Payouts
          </div>
          <div className="divide-y divide-gray-100">
            {balance.recentSettlements.map((s) => (
              <div key={s.batchId} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                <div>
                  <div className="flex items-center gap-1.5">
                    {s.status === 'paid' ? (
                      <MdCheckCircle className="text-emerald-500 text-sm" />
                    ) : (
                      <MdCancel className="text-gray-400 text-sm" />
                    )}
                    <span className="text-sm font-semibold text-gray-900">{fmt(s.amount)}</span>
                    {s.status === 'cancelled' && (
                      <span className="text-[10px] font-bold uppercase text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded">
                        Cancelled
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {new Date(s.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {' · '}{s.bookingCount} booking{s.bookingCount === 1 ? '' : 's'}
                  </div>
                </div>
                <span className="text-[10px] text-gray-300 font-mono truncate max-w-[90px]" title={s.batchId}>
                  {s.batchId}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payout bank details — this is exactly what the superadmin's
          settlement Excel shows for you. Normally your verified onboarding
          details (CaptainProfile); the edit here is a manual OVERRIDE, not
          a change to your real onboarding profile. */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-gray-500 text-xs font-bold uppercase tracking-wide">
            <MdAccountBalanceWallet className="text-base" />
            Payout Bank Details
          </div>
          {!bankEditing && (
            <button
              onClick={startEditingBank}
              className="flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              <MdEdit className="text-sm" />
              {hasBankDetails ? 'Override' : 'Add'}
            </button>
          )}
        </div>

        {!bankEditing && !hasBankDetails && (
          <p className="text-xs text-gray-400">
            No payout account on file yet. Add a bank account or UPI ID so we know where to send your payouts.
          </p>
        )}

        {!bankEditing && hasBankDetails && (
          <div>
            <div className="text-sm text-gray-700 space-y-1">
              {bankDetails?.accountHolderName && <div><span className="text-gray-400">Name: </span>{bankDetails.accountHolderName}</div>}
              {bankDetails?.accountNumber && <div><span className="text-gray-400">Account: </span>••••{bankDetails.accountNumber.slice(-4)}</div>}
              {bankDetails?.ifscCode && <div><span className="text-gray-400">IFSC: </span>{bankDetails.ifscCode}</div>}
              {bankDetails?.bankName && <div><span className="text-gray-400">Bank: </span>{bankDetails.bankName}</div>}
              {bankDetails?.upiId && <div><span className="text-gray-400">UPI: </span>{bankDetails.upiId}</div>}
            </div>
            <div className="text-[10px] text-gray-400 mt-2">
              {bankDetails?.source === 'captainProfile'
                ? 'From your verified onboarding profile.'
                : 'Manually entered — no verified profile found.'}
            </div>
          </div>
        )}

        {bankEditing && (
          <div className="space-y-2.5">
            <input
              type="text"
              placeholder="Account holder name"
              value={bankForm.accountHolderName || ''}
              onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="text"
              placeholder="Account number"
              value={bankForm.accountNumber || ''}
              onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="IFSC code"
                value={bankForm.ifscCode || ''}
                onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="text"
                placeholder="Bank name"
                value={bankForm.bankName || ''}
                onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="text-center text-[10px] text-gray-300 uppercase tracking-wide">or</div>
            <input
              type="text"
              placeholder="UPI ID (e.g. name@bank)"
              value={bankForm.upiId || ''}
              onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex gap-2 pt-1">
              <button
                onClick={saveBankDetails}
                disabled={bankSaving}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                <MdSave className="text-sm" />
                {bankSaving ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => setBankEditing(false)}
                disabled={bankSaving}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500 text-xs font-semibold hover:bg-gray-50"
              >
                <MdClose className="text-sm" />
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
