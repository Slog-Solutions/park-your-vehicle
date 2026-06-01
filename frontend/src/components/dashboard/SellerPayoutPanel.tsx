import React, { useEffect, useState } from 'react';
import { Banknote, Building2, CalendarDays, IndianRupee, WalletCards } from 'lucide-react';
import api from '../../utils/api';

const money = (value: number = 0) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);

const StatBox = ({ label, value, icon: Icon }: { label: string; value: string; icon: any }) => (
  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-4">
    <div className="flex items-center justify-between">
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <Icon className="h-5 w-5 text-primary-500" />
    </div>
    <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
  </div>
);

export default function SellerPayoutPanel() {
  const [panel, setPanel] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api.get('/payouts/seller/panel')
      .then((res) => {
        if (mounted) setPanel(res.data.panel);
      })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.message || 'Failed to load payout panel');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return <div className="p-6 text-gray-600 dark:text-gray-300">Loading payout panel...</div>;
  }

  if (error) {
    return <div className="p-6 text-red-600">{error}</div>;
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Pay-Out</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Revenue and weekly payout summary for your registered parking spaces.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatBox label="Total Generated" value={money(panel?.revenue?.totalGenerated)} icon={IndianRupee} />
        <StatBox label="This Week Generated" value={money(panel?.revenue?.thisWeekGenerated)} icon={CalendarDays} />
        <StatBox label="Total Received" value={money(panel?.payout?.totalReceived)} icon={WalletCards} />
        <StatBox label="This Week Received" value={money(panel?.payout?.thisWeekReceived)} icon={Banknote} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-5">
          <p className="text-sm text-gray-500 dark:text-gray-400">Pending Amount</p>
          <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
            {money(panel?.payout?.pendingAmount)}
          </p>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            This week pending: {money(panel?.payout?.thisWeekPending)}
          </p>
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary-500" />
            <h2 className="font-semibold text-gray-900 dark:text-white">Parking Revenue</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                <tr>
                  <th className="text-left px-5 py-3">Parking</th>
                  <th className="text-left px-5 py-3">Bookings</th>
                  <th className="text-left px-5 py-3">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {(panel?.parkingBreakdown || []).map((row: any) => (
                  <tr key={row.parkingSpaceId} className="border-t border-gray-100 dark:border-gray-800">
                    <td className="px-5 py-3 text-gray-900 dark:text-white">{row.title}</td>
                    <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{row.totalBookings}</td>
                    <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">{money(row.totalRevenue)}</td>
                  </tr>
                ))}
                {(!panel?.parkingBreakdown || panel.parkingBreakdown.length === 0) && (
                  <tr>
                    <td className="px-5 py-6 text-gray-500" colSpan={3}>No completed paid bookings in this period.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <h2 className="font-semibold text-gray-900 dark:text-white">Recent Received Payouts</h2>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {(panel?.recentPayouts || []).map((payout: any) => (
            <div key={payout._id} className="px-5 py-3 flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900 dark:text-white">
                  Received {money(payout.amount)}
                </p>
                <p className="text-xs text-gray-500">
                  Gross {money(payout.grossRevenue || payout.amount)}
                  {' | '}Commission {money(payout.commissionAmount || 0)}
                  {' | '}Net {money(payout.netAmount || payout.amount)}
                </p>
                <p className="text-xs text-gray-500">{new Date(payout.paidAt).toLocaleString('en-IN')}</p>
              </div>
              <span className="text-xs px-2 py-1 rounded bg-green-50 text-green-700">{payout.status}</span>
            </div>
          ))}
          {(!panel?.recentPayouts || panel.recentPayouts.length === 0) && (
            <div className="px-5 py-6 text-gray-500">No payout received yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
