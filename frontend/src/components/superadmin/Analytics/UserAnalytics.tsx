import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { Users, Eye } from 'lucide-react';

interface Cohort {
  name: string;
  count: number;
}

interface UserAnalyticsProps {
  growth: { name: string; users: number }[];
  cohorts: Cohort[];
}

export const UserAnalytics: React.FC<UserAnalyticsProps> = ({ growth, cohorts }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      {/* User Growth Line Chart */}
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Users className="w-5 h-5 mr-2 text-purple-600" />
          User Growth Trend
        </h3>
        <div className="w-full h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={growth}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                labelStyle={{ fontWeight: 'bold', color: '#1e293b' }}
              />
              <Line
                type="monotone"
                dataKey="users"
                stroke="#6366F1"
                strokeWidth={3}
                dot={{ r: 4, fill: '#6366F1' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cohorts Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Eye className="w-5 h-5 mr-2 text-purple-600" />
          PostHog Analytics Cohorts
        </h3>
        <div className="space-y-4">
          {cohorts.length === 0 ? (
            <div className="text-center py-12 text-sm font-medium text-slate-400">
              No active cohorts discovered in PostHog.
            </div>
          ) : (
            cohorts.map((cohort, index) => (
              <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-sm font-semibold text-slate-700">{cohort.name}</span>
                <span className="text-xs font-bold text-slate-500 bg-slate-200 px-2.5 py-1 rounded-full">
                  {cohort.count} users
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
