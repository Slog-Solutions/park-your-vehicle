import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { Calendar, Layers, Clock } from 'lucide-react';

interface BookingTrend {
  name: string;
  completed: number;
  cancelled: number;
}

interface FunnelStep {
  name: string;
  count: number;
  percentage: number;
}

interface BookingAnalyticsProps {
  trends: BookingTrend[];
  funnel: { steps: FunnelStep[] };
  latestBookings: any[];
}

export const BookingAnalytics: React.FC<BookingAnalyticsProps> = ({ trends, funnel, latestBookings }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
      {/* Booking Trends Bar Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Calendar className="w-5 h-5 mr-2 text-purple-600" />
          Booking Trends (Weekly)
        </h3>
        <div className="w-full h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trends}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
              <Legend verticalAlign="top" height={36} />
              <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="cancelled" name="Cancelled" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Funnel Visualization */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Layers className="w-5 h-5 mr-2 text-purple-600" />
          Booking Conversion Funnel (PostHog data)
        </h3>
        <div className="space-y-3">
          {funnel.steps?.map((step, i) => (
            <div key={i} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold text-slate-600">
                <span>{step.name}</span>
                <span>{step.count} ({step.percentage}%)</span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 transition-all duration-500"
                  style={{ width: `${step.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Latest Bookings Table */}
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Clock className="w-5 h-5 mr-2 text-purple-600" />
          Recent Bookings Log
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <th className="pb-3 pl-3">User</th>
                <th className="pb-3">Vehicle No</th>
                <th className="pb-3">Type</th>
                <th className="pb-3">Total Price</th>
                <th className="pb-3">Status</th>
                <th className="pb-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {latestBookings.map((booking, idx) => (
                <tr key={idx} className="border-b border-slate-50 hover:bg-slate-50 transition-colors text-sm text-slate-700">
                  <td className="py-3 pl-3">
                    <p className="font-semibold text-slate-800">{booking.user?.name || booking.customerName || 'Anonymous'}</p>
                    <p className="text-xs text-slate-400">{booking.user?.email || 'N/A'}</p>
                  </td>
                  <td className="py-3 font-mono">{booking.vehicleNumber || 'N/A'}</td>
                  <td className="py-3 capitalize">{booking.vehicleType || 'Car'}</td>
                  <td className="py-3 font-semibold text-slate-900">
                    {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(booking.totalPrice || 0)}
                  </td>
                  <td className="py-3">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      booking.status === 'completed' || booking.status === 'confirmed'
                        ? 'bg-green-50 text-green-700'
                        : booking.status === 'cancelled'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-yellow-50 text-yellow-700'
                    }`}>
                      {booking.status}
                    </span>
                  </td>
                  <td className="py-3 text-xs text-slate-400">
                    {new Date(booking.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
