import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { Clock } from 'lucide-react';

interface OccupancyTrend {
  hour: string;
  occupancy: number;
}

interface OccupancyAnalyticsProps {
  occupancyTrend: OccupancyTrend[];
}

export const OccupancyAnalytics: React.FC<OccupancyAnalyticsProps> = ({ occupancyTrend }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <Clock className="w-5 h-5 mr-2 text-purple-600" />
        Peak Utilization & Occupancy Hours
      </h3>
      <div className="w-full h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={occupancyTrend}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} tickLine={false} />
            <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} unit="%" />
            <Tooltip
              contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <Bar dataKey="occupancy" name="Occupancy (%)" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
