import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { CreditCard, DollarSign, ListOrdered } from 'lucide-react';

interface RevenueTrend {
  name: string;
  revenue: number;
}

interface ChannelItem {
  name: string;
  value: number;
}

interface RevenueAnalyticsProps {
  trends?: RevenueTrend[];
  latestPayments?: any[];
  channelBreakdown?: ChannelItem[];
}

export const RevenueAnalytics: React.FC<RevenueAnalyticsProps> = ({ 
  trends = [], 
  latestPayments = [], 
  channelBreakdown = [] 
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      {/* Revenue Trend Area Chart */}
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <DollarSign className="w-5 h-5 mr-2 text-purple-600" />
          Revenue Growth Trends (Last 7d)
        </h3>
        {trends.length === 0 ? (
          <div className="flex items-center justify-center h-80 text-sm text-slate-400 font-medium">
            No transaction records in this window.
          </div>
        ) : (
          <div className="w-full h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />
                <Area type="monotone" dataKey="revenue" name="Revenue (INR)" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Payment methods break distribution */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <CreditCard className="w-5 h-5 mr-2 text-purple-600" />
          Transaction Channels
        </h3>
        {channelBreakdown.length === 0 ? (
          <div className="flex items-center justify-center h-52 text-sm text-slate-400 font-medium">
            No payment records available.
          </div>
        ) : (
          <div className="space-y-4 mt-6">
            {channelBreakdown.map((channel, i) => (
              <div key={i} className="flex justify-between items-center border-b border-slate-100 last:border-0 pb-3 last:pb-0">
                <span className="text-sm font-semibold text-slate-600">{channel.name}</span>
                <span className="text-sm font-bold text-indigo-600">{channel.value}%</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Latest Payments List */}
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <ListOrdered className="w-5 h-5 mr-2 text-purple-600" />
          Recent Transaction Records
        </h3>
        {latestPayments.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-400 font-medium bg-slate-50 border border-slate-100 rounded-xl">
            No transactions logged in the system.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                  <th className="pb-3 pl-3">Payment ID</th>
                  <th className="pb-3">Booking ID</th>
                  <th className="pb-3">Amount</th>
                  <th className="pb-3">Type</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Processed At</th>
                </tr>
              </thead>
              <tbody>
                {latestPayments.map((p, i) => (
                  <tr key={i} className="border-b border-slate-50 hover:bg-slate-50 transition-colors text-sm text-slate-700">
                    <td className="py-3 pl-3 font-mono font-semibold text-slate-800">{p.razorpayPaymentId || p._id}</td>
                    <td className="py-3 font-mono text-xs text-slate-400">{p.bookingId?._id || p.bookingId || 'N/A'}</td>
                    <td className="py-3 font-bold text-slate-900">
                      {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p.amount / 100)}
                    </td>
                    <td className="py-3 capitalize text-slate-500">{p.type}</td>
                    <td className="py-3">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                        p.status === 'captured'
                          ? 'bg-green-50 text-green-700'
                          : p.status === 'failed'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-yellow-50 text-yellow-700'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-400">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
