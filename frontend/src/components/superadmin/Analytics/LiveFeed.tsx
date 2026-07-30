import React from 'react';
import { Activity, Bell, Shield, CreditCard, LogIn } from 'lucide-react';

interface FeedItem {
  type: string;
  message: string;
  time: string;
  user?: string;
}

interface LiveFeedProps {
  liveEvents?: FeedItem[];
}

export const LiveFeed: React.FC<LiveFeedProps> = ({ liveEvents = [] }) => {
  const getIcon = (type: string) => {
    switch (type) {
      case 'threat_alert':
      case 'plate_mismatch':
        return <Shield className="w-4 h-4 text-red-500" />;
      case 'payment_success':
      case 'fastag_payment':
        return <CreditCard className="w-4 h-4 text-green-500" />;
      case 'user_logged_in':
      case 'admin_login':
        return <LogIn className="w-4 h-4 text-blue-500" />;
      default:
        return <Bell className="w-4 h-4 text-purple-500" />;
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <Activity className="w-5 h-5 mr-2 text-purple-600 animate-pulse" />
        Live Operations Activity Ticker
      </h3>
      {liveEvents.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-400 font-medium">
          No operations ticker activity recorded.
        </div>
      ) : (
        <div className="space-y-4">
          {liveEvents.map((evt, idx) => (
            <div key={idx} className="flex items-start justify-between py-2 border-b border-slate-50 last:border-0">
              <div className="flex items-start space-x-3">
                <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100">
                  {getIcon(evt.type)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700">{evt.message}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-slate-400">{evt.time}</span>
                    {evt.user && (
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-mono">
                        {evt.user}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
