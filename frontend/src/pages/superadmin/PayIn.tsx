import React, { useEffect, useState } from 'react';
import { Building2, CalendarDays, IndianRupee, Percent, RefreshCw, WalletCards } from 'lucide-react';
import api from '../../utils/api';

const money = (value: number = 0) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);

const StatCard = ({ label, value, icon: Icon }: { label: string; value: string; icon: any }) => (
  <div className="bg-white border border-slate-200 rounded-lg p-4">
    <div className="flex items-center justify-between">
      <p className="text-sm text-slate-500">{label}</p>
      <Icon className="w-5 h-5 text-purple-600" />
    </div>
    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
  </div>
);

const dateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const defaultWeek = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const day = start.getDay();
  start.setDate(start.getDate() + (day === 0 ? -6 : 1 - day));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start: dateInput(start), end: dateInput(end) };
};

export default function PayIn({ onNavigateToTab }: { onNavigateToTab?: (tab: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [selectedSellerId, setSelectedSellerId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [weekStart, setWeekStart] = useState(defaultWeek().start);
  const [weekEnd, setWeekEnd] = useState(defaultWeek().end);
  const [commissionPercent, setCommissionPercent] = useState('10');
  const [weeklyPreview, setWeeklyPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [error, setError] = useState('');

  const loadPanel = () => {
    setLoading(true);
    setError('');
    return api.get(`/payouts/super-admin/panel?weekStart=${weekStart}&weekEnd=${weekEnd}`)
      .then((res) => {
        setData(res.data);
        if (!selectedSellerId && res.data?.sellers?.[0]?.seller?._id) {
          setSelectedSellerId(res.data.sellers[0].seller._id);
        }
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load pay-in panel'))
      .finally(() => setLoading(false));
  };

  const loadWeeklyPreview = () => {
    return api.get(`/payouts/super-admin/weekly-preview?weekStart=${weekStart}&weekEnd=${weekEnd}&commissionPercent=${commissionPercent}`)
      .then((res) => setWeeklyPreview(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to compute weekly preview'));
  };

  useEffect(() => {
    loadPanel();
    loadWeeklyPreview();
  }, []);

  const selectedSeller = data?.sellers?.find((item: any) => item.seller?._id === selectedSellerId);

  const handlePaySeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSellerId || !amount) return;

    try {
      setSaving(true);
      setError('');
      await api.post('/payouts/super-admin/record', {
        sellerId: selectedSellerId,
        amount: Number(amount),
        referenceId,
        note,
      });
      setAmount('');
      setNote('');
      setReferenceId('');
      await loadPanel();
      await loadWeeklyPreview();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to record pay-in');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkApprove = async () => {
    try {
      setBulkSaving(true);
      setError('');
      await api.post('/payouts/super-admin/bulk-record-week', {
        weekStart,
        weekEnd,
        commissionPercent: Number(commissionPercent),
      });
      await loadPanel();
      await loadWeeklyPreview();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed bulk pay-in approval');
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pay-In</h1>
          <p className="text-sm text-slate-500">
            Seller revenue, weekly received payouts, and pending payout management.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onNavigateToTab && (
            <button
              onClick={() => onNavigateToTab('payment_revenue_hub')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-sm text-white font-semibold shadow-sm transition-colors"
            >
              ⚡ Revenue & Settlement Hub
            </button>
          )}
          <button
            onClick={() => { loadPanel(); loadWeeklyPreview(); }}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-700"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {loading && <div className="text-slate-500">Loading pay-in panel...</div>}

      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-semibold text-slate-900">Weekly Pay-Out Calculator</h2>
            <p className="text-sm text-slate-500">
              Select the earning period, hold commission, and review exact seller-wise payable amounts.
            </p>
          </div>
          <button
            onClick={loadWeeklyPreview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          >
            <RefreshCw className="w-4 h-4" />
            Preview
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <label className="block text-sm">
            <span className="text-slate-600">Start date</span>
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <CalendarDays className="w-4 h-4 text-slate-400" />
              <input value={weekStart} onChange={(e) => setWeekStart(e.target.value)} type="date" className="w-full outline-none" />
            </div>
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">End date</span>
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <CalendarDays className="w-4 h-4 text-slate-400" />
              <input value={weekEnd} onChange={(e) => setWeekEnd(e.target.value)} type="date" className="w-full outline-none" />
            </div>
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">Commission hold</span>
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <Percent className="w-4 h-4 text-slate-400" />
              <input
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(e.target.value)}
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="w-full outline-none"
              />
            </div>
          </label>
          <div className="rounded-lg bg-purple-50 p-3">
            <p className="text-xs text-purple-700">Amount to send this run</p>
            <p className="text-xl font-bold text-purple-900">{money(weeklyPreview?.totals?.payableNow)}</p>
            <p className="text-xs text-purple-700">{weeklyPreview?.totals?.payableSellers || 0} sellers payable</p>
          </div>
        </div>

        {weeklyPreview?.totals && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <StatCard label="Gross Revenue" value={money(weeklyPreview.totals.grossRevenue)} icon={IndianRupee} />
            <StatCard label="Commission Held" value={money(weeklyPreview.totals.commissionAmount)} icon={Percent} />
            <StatCard label="Seller Net" value={money(weeklyPreview.totals.netAfterCommission)} icon={WalletCards} />
            <StatCard label="Already Paid" value={money(weeklyPreview.totals.alreadyPaid)} icon={WalletCards} />
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Seller</th>
                <th className="text-left px-4 py-3">Gross</th>
                <th className="text-left px-4 py-3">Commission</th>
                <th className="text-left px-4 py-3">Net</th>
                <th className="text-left px-4 py-3">Already Paid</th>
                <th className="text-left px-4 py-3">Send Now</th>
              </tr>
            </thead>
            <tbody>
              {(weeklyPreview?.sellers || []).map((item: any) => (
                <tr key={item.seller?._id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.seller?.name || 'Seller'}</p>
                    <p className="text-xs text-slate-500">{item.bookings} bookings</p>
                  </td>
                  <td className="px-4 py-3">{money(item.grossRevenue)}</td>
                  <td className="px-4 py-3">{money(item.commissionAmount)}</td>
                  <td className="px-4 py-3">{money(item.netAfterCommission)}</td>
                  <td className="px-4 py-3">{money(item.alreadyPaid)}</td>
                  <td className="px-4 py-3 font-semibold text-purple-700">{money(item.payableNow)}</td>
                </tr>
              ))}
              {(!weeklyPreview?.sellers || weeklyPreview.sellers.length === 0) && (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={6}>No paid completed revenue found for this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleBulkApprove}
            disabled={bulkSaving || !weeklyPreview?.totals?.payableNow}
            className="rounded-lg bg-purple-600 text-white px-5 py-2 font-semibold disabled:opacity-60"
          >
            {bulkSaving ? 'Recording...' : 'Record Weekly Payouts'}
          </button>
        </div>
      </div>

      {data?.totals && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label="Registered Sellers" value={String(data.totals.registeredSellers)} icon={Building2} />
          <StatCard label="Registered Parkings" value={String(data.totals.registeredParkings)} icon={Building2} />
          <StatCard label="Total Generated" value={money(data.totals.totalGenerated)} icon={IndianRupee} />
          <StatCard label="Total Paid Out" value={money(data.totals.totalPaidOut)} icon={WalletCards} />
        </div>
      )}

      {data?.totals && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="This Week Generated" value={money(data.totals.thisWeekGenerated)} icon={IndianRupee} />
          <StatCard label="This Week Paid Out" value={money(data.totals.thisWeekPaidOut)} icon={WalletCards} />
          <StatCard label="Pending Amount" value={money(data.totals.pendingAmount)} icon={IndianRupee} />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Seller Revenue</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3">Seller</th>
                  <th className="text-left px-5 py-3">Parkings</th>
                  <th className="text-left px-5 py-3">Generated</th>
                  <th className="text-left px-5 py-3">Received</th>
                  <th className="text-left px-5 py-3">Pending</th>
                </tr>
              </thead>
              <tbody>
                {(data?.sellers || []).map((item: any) => (
                  <tr
                    key={item.seller?._id}
                    onClick={() => setSelectedSellerId(item.seller?._id)}
                    className={`border-t border-slate-100 cursor-pointer ${selectedSellerId === item.seller?._id ? 'bg-purple-50' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{item.seller?.name || 'Seller'}</p>
                      <p className="text-xs text-slate-500">{item.seller?.email || item.seller?.phone}</p>
                    </td>
                    <td className="px-5 py-3">{item.registeredParkings}</td>
                    <td className="px-5 py-3 font-semibold">{money(item.revenue.totalGenerated)}</td>
                    <td className="px-5 py-3">{money(item.payout.totalReceived)}</td>
                    <td className="px-5 py-3 text-orange-700 font-semibold">{money(item.payout.pendingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handlePaySeller} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">Record Weekly Payout</h2>
            <p className="text-xs text-slate-500">This amount reflects in both seller and super-admin panels.</p>
          </div>

          <label className="block text-sm">
            <span className="text-slate-600">Seller</span>
            <select
              value={selectedSellerId}
              onChange={(e) => setSelectedSellerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {(data?.sellers || []).map((item: any) => (
                <option key={item.seller?._id} value={item.seller?._id}>
                  {item.seller?.name || item.seller?.email || item.seller?._id}
                </option>
              ))}
            </select>
          </label>

          {selectedSeller && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <div className="flex justify-between"><span>This week generated</span><b>{money(selectedSeller.revenue.thisWeekGenerated)}</b></div>
              <div className="flex justify-between"><span>This week received</span><b>{money(selectedSeller.payout.thisWeekReceived)}</b></div>
              <div className="flex justify-between"><span>Total pending</span><b>{money(selectedSeller.payout.pendingAmount)}</b></div>
            </div>
          )}

          <label className="block text-sm">
            <span className="text-slate-600">Amount</span>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              min="1"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              required
            />
          </label>

          <label className="block text-sm">
            <span className="text-slate-600">Reference ID</span>
            <input
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>

          <label className="block text-sm">
            <span className="text-slate-600">Note</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              rows={3}
            />
          </label>

          <button
            disabled={saving}
            className="w-full rounded-lg bg-purple-600 text-white py-2 font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Record Payout'}
          </button>
        </form>
      </div>
    </div>
  );
}
