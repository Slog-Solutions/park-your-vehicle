import React from 'react';
import { Calendar } from 'lucide-react';

interface RetentionData {
  weeks: string[];
  buyers: number[];
}

interface RetentionAnalyticsProps {
  retention?: RetentionData;
}

export const RetentionAnalytics: React.FC<RetentionAnalyticsProps> = ({ retention }) => {
  if (!retention || !retention.weeks || retention.weeks.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Calendar className="w-5 h-5 mr-2 text-purple-600" />
          User Cohorts Retention Grid
        </h3>
        <div className="flex items-center justify-center py-16 text-sm text-slate-400 font-medium">
          No retention query logs recorded in PostHog.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <Calendar className="w-5 h-5 mr-2 text-purple-600" />
        User Cohorts Retention Grid (PostHog source)
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <th className="pb-3 text-left pl-3">Cohort Segment</th>
              {retention.weeks.map((w, idx) => (
                <th key={idx} className="pb-3 text-center">{w}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100 text-sm text-slate-700">
              <td className="py-4 pl-3 font-semibold text-slate-800">All Unique Active Profiles</td>
              {retention.buyers.map((pct, idx) => (
                <td key={idx} className="py-4 text-center">
                  <div className="mx-auto w-16 py-2 rounded-lg font-bold transition-all shadow-sm" style={{
                    backgroundColor: `rgba(99, 102, 241, ${Math.max(0.1, pct / 100)})`,
                    color: pct > 45 ? '#ffffff' : '#4f46e5'
                  }}>
                    {pct}%
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default RetentionAnalytics;
