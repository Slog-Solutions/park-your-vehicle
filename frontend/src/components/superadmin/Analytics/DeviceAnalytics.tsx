import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend
} from 'recharts';
import { Monitor } from 'lucide-react';

interface DataItem {
  name: string;
  value: number;
}

interface DeviceAnalyticsProps {
  browserData?: DataItem[];
  deviceData?: DataItem[];
}

export const DeviceAnalytics: React.FC<DeviceAnalyticsProps> = ({ browserData = [], deviceData = [] }) => {
  const COLORS = ['#6366F1', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6'];

  const renderEmptyState = (title: string) => (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <Monitor className="w-5 h-5 mr-2 text-purple-600" />
        {title}
      </h3>
      <div className="flex items-center justify-center h-72 text-sm text-slate-400 font-medium">
        No active tracking data recorded.
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
      {/* Browser Usage */}
      {browserData.length === 0 ? renderEmptyState("Browser Usage Distribution") : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
            <Monitor className="w-5 h-5 mr-2 text-purple-600" />
            Browser Usage Distribution
          </h3>
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={browserData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {browserData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Device Usage */}
      {deviceData.length === 0 ? renderEmptyState("Device Distribution") : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
            <Monitor className="w-5 h-5 mr-2 text-purple-600" />
            Device Distribution
          </h3>
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={deviceData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {deviceData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
