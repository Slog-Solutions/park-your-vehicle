import React, { useEffect, useState } from 'react';
<<<<<<< HEAD
import { Banknote, Building2, CalendarDays, IndianRupee, WalletCards, Sparkles, TrendingUp, Loader2 } from 'lucide-react';
=======
import { Banknote, Building2, CalendarDays, IndianRupee, WalletCards, Filter, Info, Download } from 'lucide-react';
>>>>>>> origin/devops
import api from '../../utils/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';

const money = (value: number = 0) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);

<<<<<<< HEAD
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
=======
const StatBox = ({ label, value, icon: Icon }: { label: string; value: string; icon: any }) => (
  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-4 transition-all hover:shadow-md">
    <div className="flex items-center justify-between">
      <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">{label}</p>
      <Icon className="h-5 w-5 text-emerald-500" />
    </div>
    <p className="mt-2 text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">{value}</p>
  </div>
>>>>>>> origin/devops
);

export default function SellerPayoutPanel() {
  const [panel, setPanel] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const handleExportCSV = () => {
    if (bookings.length === 0) {
      alert("No data available to export.");
      return;
    }

    const headers = ["Date", "Space Name", "Customer Name", "Vehicle Number", "Payment Method", "Payment Status", "Company Payout Status", "Gross Price (INR)", "Commission Percent (%)", "Commission Amount (INR)", "Net Earnings (INR)"];
    
    const rows = bookings.map((b) => [
      new Date(b.createdAt).toLocaleDateString('en-IN'),
      b.parkingSpaceName,
      b.customerName,
      b.vehicleNumber,
      b.paymentMethod,
      b.paymentStatus,
      b.companyStatus,
      b.totalPrice,
      b.commissionPercent,
      b.commissionAmount,
      b.netAmount
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `earnings_report_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    
    Promise.all([
      api.get('/payouts/seller/panel'),
      api.get('/payouts/seller/bookings-payouts')
    ])
      .then(([panelRes, bookingsRes]) => {
        if (mounted) {
          setPanel(panelRes.data.panel);
          setBookings(bookingsRes.data.bookings || []);
        }
      })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.message || 'Failed to load payment details');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
<<<<<<< HEAD
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <p className="text-sm font-semibold">Loading payout overview...</p>
=======
      <div className="p-6 flex flex-col items-center justify-center min-h-[300px] text-gray-500">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-emerald-500 border-t-transparent mb-3" />
        <p className="text-sm font-medium">Loading payments & payouts reports...</p>
>>>>>>> origin/devops
      </div>
    );
  }

  if (error) {
<<<<<<< HEAD
    return <div className="p-6 text-rose-500 font-semibold">{error}</div>;
=======
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-xl p-4 text-red-600 dark:text-red-400">
          <p className="font-bold">Error loading panel</p>
          <p className="text-sm mt-1">{error}</p>
        </div>
      </div>
    );
>>>>>>> origin/devops
  }

  // Filter bookings
  const filteredBookings = bookings.filter((b) => {
    if (activeFilter === 'all') return true;
    return b.companyStatus === activeFilter;
  });

  const getCompanyStatusBadge = (status: string) => {
    switch (status) {
      case 'settled':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/30">
            Settled ✅
          </span>
        );
      case 'payout_pending':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30">
            Payout Pending ⏳
          </span>
        );
      case 'outstanding':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900/30">
            Outstanding ⚠️
          </span>
        );
      case 'cash_collected':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/30">
            Direct Cash 💵
          </span>
        );

      default:
        return null;
    }
  };

  return (
<<<<<<< HEAD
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
=======
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Payments & Earnings</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Track customer payments, company settlements, platform commission splits, and net payouts.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatBox label="Gross Revenue" value={money(panel?.revenue?.totalGenerated)} icon={IndianRupee} />
        <StatBox label="Weekly Revenue" value={money(panel?.revenue?.thisWeekGenerated)} icon={CalendarDays} />
        <StatBox label="Received Payouts" value={money(panel?.payout?.totalReceived)} icon={WalletCards} />
        <StatBox label="Weekly Received" value={money(panel?.payout?.thisWeekReceived)} icon={Banknote} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Settlement Overview Box */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 shadow-sm space-y-4">
          <div>
            <h2 className="font-bold text-gray-900 dark:text-white text-base">Settlement Summary</h2>
            <p className="text-xs text-gray-500">Unsettled online bookings will clear in the next payout cycle.</p>
          </div>
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Net Pending Payout</p>
            <p className="text-3xl font-extrabold text-gray-900 dark:text-white mt-1">
              {money(panel?.payout?.pendingAmount)}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              This week pending: <strong className="text-gray-700 dark:text-gray-300">{money(panel?.payout?.thisWeekPending)}</strong>
            </p>
          </div>
          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">Total Payouts Done</span>
              <span className="font-semibold text-gray-900 dark:text-white">{panel?.payout?.totalPayouts || 0}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">Total Registered Spaces</span>
              <span className="font-semibold text-gray-900 dark:text-white">{panel?.registeredParkings || 0}</span>
            </div>
          </div>
        </div>

        {/* Parking breakdown */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-emerald-500" />
            <h2 className="font-bold text-gray-900 dark:text-white">Parking Space Revenue</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-500 dark:text-gray-400 font-medium">
                <tr>
                  <th className="text-left px-5 py-3">Space Title</th>
                  <th className="text-center px-5 py-3">Completed Bookings</th>
                  <th className="text-right px-5 py-3">Gross Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {(panel?.parkingBreakdown || []).map((row: any) => (
                  <tr key={row.parkingSpaceId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-white">{row.title}</td>
                    <td className="px-5 py-3 text-center text-gray-600 dark:text-gray-300">{row.totalBookings}</td>
                    <td className="px-5 py-3 text-right font-semibold text-gray-900 dark:text-white">{money(row.totalRevenue)}</td>
                  </tr>
                ))}
                {(!panel?.parkingBreakdown || panel.parkingBreakdown.length === 0) && (
                  <tr>
                    <td className="px-5 py-6 text-gray-500 text-center" colSpan={3}>No space revenue data recorded yet.</td>
>>>>>>> origin/devops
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

<<<<<<< HEAD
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
=======
      {/* Bookings & Settlements Table */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 md:flex md:items-center md:justify-between space-y-3 md:space-y-0">
          <div>
            <h2 className="font-bold text-gray-900 dark:text-white text-lg">Detailed Bookings & Payouts</h2>
            <p className="text-xs text-gray-500">Realtime logs showing payments from buyers and company clearing payouts.</p>
          </div>

          {/* Filter badges & Export action */}
          <div className="flex flex-wrap gap-3 items-center justify-between w-full md:w-auto md:ml-auto">
            <div className="flex flex-wrap gap-1.5 items-center">
              <Filter className="h-4 w-4 text-gray-400 mr-1.5 hidden sm:inline" />
              <button
                onClick={() => setActiveFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === 'all' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setActiveFilter('outstanding')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === 'outstanding' ? 'bg-rose-600 text-white' : 'bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400'
                }`}
              >
                Outstanding
              </button>
              <button
                onClick={() => setActiveFilter('payout_pending')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === 'payout_pending' ? 'bg-amber-600 text-white' : 'bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400'
                }`}
              >
                Pending Payout
              </button>
              <button
                onClick={() => setActiveFilter('settled')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === 'settled' ? 'bg-green-600 text-white' : 'bg-green-50 hover:bg-green-100 text-green-700 dark:bg-green-950/20 dark:text-green-400'
                }`}
              >
                Settled
              </button>
              <button
                onClick={() => setActiveFilter('cash_collected')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === 'cash_collected' ? 'bg-blue-600 text-white' : 'bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400'
                }`}
              >
                Direct Cash
              </button>

            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-300 bg-white hover:bg-slate-50 dark:bg-gray-900 dark:hover:bg-gray-800 transition-all shadow-sm"
              title="Export Report to CSV"
            >
              <Download className="h-4 w-4 text-emerald-500" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Detailed Table */}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-500 dark:text-gray-400 font-medium">
              <tr>
                <th className="text-left px-5 py-3">Date & Space</th>
                <th className="text-left px-5 py-3">Customer details</th>
                <th className="text-center px-5 py-3">Payment details</th>
                <th className="text-center px-5 py-3">Company status</th>
                <th className="text-right px-5 py-3">Split details (Gross / Split / Net)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {filteredBookings.map((b: any) => (
                <tr key={b._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-gray-900 dark:text-white">{b.parkingSpaceName}</p>
                    <p className="text-xs text-gray-400">{new Date(b.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-gray-900 dark:text-white font-medium">{b.customerName}</p>
                    <p className="text-xs text-gray-400">Reg: {b.vehicleNumber}</p>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <span className="text-xs font-semibold uppercase tracking-wider block text-gray-500">
                      {b.paymentMethod}
                    </span>
                    <span className={`inline-block text-[10px] px-1.5 py-0.5 mt-1 rounded font-bold uppercase ${
                      b.paymentStatus === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-400' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
                    }`}>
                      {b.paymentStatus}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-center">
                    {getCompanyStatusBadge(b.companyStatus)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <p className="font-semibold text-gray-900 dark:text-white">{money(b.netAmount)} <span className="text-[10px] font-medium text-emerald-600 uppercase">Net</span></p>
                    <p className="text-xs text-gray-400">
                      Gross: {money(b.totalPrice)} | Fee ({b.commissionPercent}%): {money(b.commissionAmount)}
                    </p>
                  </td>
                </tr>
              ))}
              {filteredBookings.length === 0 && (
                <tr>
                  <td className="px-5 py-10 text-gray-400 text-center" colSpan={5}>
                    No bookings found matching your selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 dark:bg-gray-800/20 px-5 py-3 text-xs text-gray-400 flex items-center gap-1.5 border-t border-gray-100 dark:border-gray-800">
          <Info className="h-3.5 w-3.5 text-gray-400" />
          <span>Need help understanding settlements? Contact the superadmin or click on active support channels.</span>
        </div>
      </div>

      {/* Historical Payout Settlements */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="font-bold text-gray-900 dark:text-white text-lg">Payout Settlement Archives</h2>
          <p className="text-xs text-gray-500">Historical records of company transfers sent to your bank account.</p>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {(panel?.recentPayouts || []).map((payout: any) => (
            <div key={payout._id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
              <div>
                <p className="font-semibold text-gray-900 dark:text-white text-base">
                  Transferred {money(payout.amount)}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Gross Earnings: {money(payout.grossRevenue || payout.amount)}
                  {' | '}Commission Paid: {money(payout.commissionAmount || 0)} ({payout.commissionPercent || 0}%)
                  {' | '}Net Paid: {money(payout.netAmount || payout.amount)}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Transferred at {new Date(payout.paidAt).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex flex-col sm:items-end gap-1.5">
                <span className="self-start sm:self-auto text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30 capitalize">
                  {payout.status}
                </span>
                <p className="text-[10px] text-gray-400">
                  Ref ID: <code className="bg-slate-50 px-1 py-0.5 rounded text-gray-600 dark:bg-slate-800 dark:text-gray-300">{payout.referenceId || 'N/A'}</code>
                </p>
              </div>
            </div>
          ))}
          {(!panel?.recentPayouts || panel.recentPayouts.length === 0) && (
            <div className="px-5 py-6 text-gray-500 text-center">No transfer settlement records available.</div>
>>>>>>> origin/devops
          )}
        </CardContent>
      </Card>
    </div>
  );
}
