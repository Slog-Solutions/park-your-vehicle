import React from 'react';
import { GitCommit, ArrowRight } from 'lucide-react';

interface PathNode {
  id: string;
  label: string;
}

interface PathLink {
  source: string;
  target: string;
  value: number;
}

interface UserPathAnalyticsProps {
  paths?: {
    nodes: PathNode[];
    links: PathLink[];
  };
}

export const UserPathAnalytics: React.FC<UserPathAnalyticsProps> = ({ paths }) => {
  if (!paths || !paths.links || paths.links.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <GitCommit className="w-5 h-5 mr-2 text-purple-600" />
          User Navigation Paths Flow
        </h3>
        <div className="flex items-center justify-center py-16 text-sm text-slate-400 font-medium">
          No page path tracking data recorded in PostHog.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <GitCommit className="w-5 h-5 mr-2 text-purple-600" />
        User Navigation Paths Flow (PostHog source)
      </h3>
      <p className="text-sm text-slate-500 mb-6">
        Real-time navigation paths taken by unique visitors across screens on the platform.
      </p>
      <div className="space-y-4">
        {paths.links.map((link, idx) => (
          <div key={idx} className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-all">
            <div className="flex items-center gap-3 md:gap-6">
              <div className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-100 font-bold text-indigo-700 text-sm">
                {link.source}
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              <div className="px-3 py-1.5 rounded-lg bg-purple-50 border border-purple-100 font-bold text-purple-700 text-sm">
                {link.target}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-xs font-bold text-slate-500 bg-slate-200/60 px-2.5 py-1 rounded-full">
                {link.value} transitions
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default UserPathAnalytics;
