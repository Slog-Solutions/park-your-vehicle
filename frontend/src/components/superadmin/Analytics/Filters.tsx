import React from 'react';
import { Calendar } from 'lucide-react';

interface FiltersProps {
  timeRange: string;
  setTimeRange: (range: string) => void;
}

export const Filters: React.FC<FiltersProps> = ({ timeRange, setTimeRange }) => {
  return (
    <div className="flex items-center space-x-3 bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-sm">
      <Calendar className="w-4 h-4 text-slate-500" />
      <span className="text-sm font-medium text-slate-700">Time Range:</span>
      <select
        value={timeRange}
        onChange={(e) => setTimeRange(e.target.value)}
        className="text-sm border-none bg-transparent font-medium text-purple-700 focus:ring-0 cursor-pointer"
      >
        <option value="today">Today</option>
        <option value="7d">Last 7 Days</option>
        <option value="30d">Last 30 Days</option>
        <option value="90d">Last 90 Days</option>
      </select>
    </div>
  );
};
