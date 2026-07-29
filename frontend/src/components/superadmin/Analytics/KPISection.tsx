import React from 'react';
import {
  Users,
  TrendingUp,
  Activity,
  Calendar,
  IndianRupee,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Tv
} from 'lucide-react';

interface KPIData {
  visitorsToday: number;
  dau: number;
  wau: number;
  mau: number;
  registeredUsers: number;
  activeSessions: number;
  bookingsToday: number;
  revenueToday: number;
  occupancy: number;
  paymentSuccessRate: number;
  errorCount: number;
  threatAlerts: number;
}

interface KPISectionProps {
  kpis: KPIData | null;
}

export const KPISection: React.FC<KPISectionProps> = ({ kpis }) => {
  if (!kpis) return null;

  const cardConfig = [
    { label: 'Visitors Today', value: kpis.visitorsToday, icon: Eye, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Daily Active Users (DAU)', value: kpis.dau, icon: Users, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { label: 'Weekly Active Users (WAU)', value: kpis.wau, icon: Activity, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Monthly Active Users (MAU)', value: kpis.mau, icon: TrendingUp, color: 'text-pink-600', bg: 'bg-pink-50' },
    { label: 'Registered Users', value: kpis.registeredUsers, icon: Users, color: 'text-teal-600', bg: 'bg-teal-50' },
    { label: 'Active Sessions', value: kpis.activeSessions, icon: Activity, color: 'text-cyan-600', bg: 'bg-cyan-50' },
    { label: 'Bookings Today', value: kpis.bookingsToday, icon: Calendar, color: 'text-orange-600', bg: 'bg-orange-50' },
    {
      label: 'Revenue Today',
      value: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(kpis.revenueToday),
      icon: IndianRupee,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50'
    },
    { label: 'Slot Occupancy', value: `${kpis.occupancy}%`, icon: Tv, color: 'text-violet-600', bg: 'bg-violet-50' },
    { label: 'Payment Success Rate', value: `${kpis.paymentSuccessRate}%`, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Active Error Count', value: kpis.errorCount, icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'Threat Alerts Logged', value: kpis.threatAlerts, icon: AlertTriangle, color: 'text-rose-600', bg: 'bg-rose-50' }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {cardConfig.map((card, i) => {
        const Icon = card.icon;
        return (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{card.label}</span>
              <div className={`p-2 rounded-lg ${card.bg}`}>
                <Icon className={`w-5 h-5 ${card.color}`} />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900">{card.value}</p>
          </div>
        );
      })}
    </div>
  );
};
