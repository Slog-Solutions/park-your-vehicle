import React, { useEffect, useState } from 'react';
import { Banknote, Building2, CalendarDays, IndianRupee, WalletCards, Sparkles, TrendingUp, Loader2 } from 'lucide-react';
import api from '../../utils/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';

const money = (value: number = 0) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);

const StatBox = ({ label, value, icon: Icon, gradient }: { label: string; value: string; icon: any; gradient: string }) => (
  <Card variant="glass" className="relative overflow-hidden group">
    <div className="flex items-center justify-between">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className={`w-10 h-10 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white shadow-md`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
    <p className="mt-3 text-2xl font-black text-slate-900 dark:text-white tracking-tight">{value}</p>
  </Card>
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
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <p className="text-sm font-semibold">Loading payout overview...</p>
      </div>
    );
  }

  if (error) {
    return <div className="p-6 text-rose-500 font-semibold">{error}</div>;
  }

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 flex-shrink-0">
            <Banknote className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="success">Payout Console</Badge>
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Pay-Out & Revenue
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Weekly payout settlements and revenue breakdown for your parking locations
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatBox label="Total Generated" value={money(panel?.revenue?.totalGenerated)} icon={IndianRupee} gradient="from-emerald-600 to-teal-500" />
        <StatBox label="This Week Generated" value={money(panel?.revenue?.thisWeekGenerated)} icon={CalendarDays} gradient="from-indigo-600 to-purple-500" />
        <StatBox label="Total Received" value={money(panel?.payout?.totalReceived)} icon={WalletCards} gradient="from-sky-600 to-blue-500" />
        <StatBox label="This Week Received" value={money(panel?.payout?.thisWeekReceived)} icon={Banknote} gradient="from-rose-600 to-pink-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Card */}
        <Card variant="glass" className="bg-gradient-to-br from-slate-900 to-slate-950 text-white border-white/10 shadow-2xl">
          <CardHeader>
            <CardDescription className="text-slate-400 uppercase tracking-widest text-[10px] font-bold">
              Pending Amount
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-4xl font-black tracking-tight">{money(panel?.payout?.pendingAmount)}</p>
            <div className="p-3 rounded-2xl bg-white/10 border border-white/10 text-xs text-slate-300 font-semibold">
              Pending this week: <span className="font-extrabold text-white">{money(panel?.payout?.thisWeekPending)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Revenue breakdown */}
        <Card variant="glass" className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center space-x-2">
              <Building2 className="h-5 w-5 text-rose-500" />
              <CardTitle className="text-lg">Location Revenue</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100/60 dark:bg-slate-900/60 text-slate-400 uppercase font-bold border-b border-slate-200/50 dark:border-slate-800/50">
                  <tr>
                    <th className="text-left px-5 py-3">Parking Location</th>
                    <th className="text-left px-5 py-3">Bookings</th>
                    <th className="text-left px-5 py-3">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-semibold">
                  {(panel?.parkingBreakdown || []).map((row: any) => (
                    <tr key={row.parkingSpaceId} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3.5 text-slate-900 dark:text-white font-bold">{row.title}</td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">{row.totalBookings} spots</td>
                      <td className="px-5 py-3.5 text-rose-600 dark:text-rose-400 font-black">{money(row.totalRevenue)}</td>
                    </tr>
                  ))}
                  {(!panel?.parkingBreakdown || panel.parkingBreakdown.length === 0) && (
                    <tr>
                      <td className="px-5 py-6 text-slate-400 text-center" colSpan={3}>No completed paid bookings in this period.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Received Payouts */}
      <Card variant="glass">
        <CardHeader>
          <CardTitle className="text-lg">Recent Payout Settlements</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(panel?.recentPayouts || []).map((payout: any) => (
            <div key={payout._id} className="p-4 rounded-2xl bg-white/40 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40 flex items-center justify-between">
              <div>
                <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Received {money(payout.amount)}
                </p>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  Gross {money(payout.grossRevenue || payout.amount)} · Commission {money(payout.commissionAmount || 0)} · Net {money(payout.netAmount || payout.amount)}
                </p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">{new Date(payout.paidAt).toLocaleString('en-IN')}</p>
              </div>
              <Badge variant="success">{payout.status}</Badge>
            </div>
          ))}
          {(!panel?.recentPayouts || panel.recentPayouts.length === 0) && (
            <p className="text-xs text-slate-400 text-center py-6">No payout settlements received yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
