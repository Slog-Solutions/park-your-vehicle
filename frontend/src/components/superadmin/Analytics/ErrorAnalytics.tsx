import React from 'react';
import { AlertCircle, Terminal, HelpCircle } from 'lucide-react';

export const ErrorAnalytics: React.FC = () => {
  const errorLogs = [
    { type: 'TypeError', message: "Cannot read properties of null (reading 'isDeletedAccount')", route: '/api/auth/login', time: '10m ago', count: 12 },
    { type: 'NetworkError', message: 'Failed to fetch BBPS biller categories', route: '/api/bbps/sync-categories', time: '1h ago', count: 4 },
    { type: 'FirebaseError', message: 'Messaging: Missing environment keys VAPID', route: 'Firebase Messaging SDK', time: '3h ago', count: 8 },
    { type: 'ValidationError', message: 'Zod parse error: phone must be 10 digits', route: '/api/auth/send-phone-otp', time: '5h ago', count: 18 }
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <AlertCircle className="w-5 h-5 mr-2 text-rose-600" />
        Error Logs & API Exceptions (PostHog source)
      </h3>
      <div className="space-y-4">
        {errorLogs.map((log, idx) => (
          <div key={idx} className="flex flex-col md:flex-row md:items-center justify-between p-4 rounded-lg bg-rose-50/55 border border-rose-100/50">
            <div className="flex items-start">
              <Terminal className="w-4 h-4 mt-1 mr-3 text-rose-500 shrink-0" />
              <div>
                <span className="inline-block bg-rose-100 text-rose-800 text-xs font-bold px-2 py-0.5 rounded-full mr-2">
                  {log.type}
                </span>
                <span className="text-sm font-semibold text-slate-800">{log.message}</span>
                <p className="text-xs text-slate-500 mt-1">Route context: <code className="bg-slate-100 px-1 py-0.5 rounded">{log.route}</code></p>
              </div>
            </div>
            <div className="text-left md:text-right mt-2 md:mt-0 shrink-0">
              <span className="text-xs font-semibold text-slate-400 block">{log.time}</span>
              <span className="text-xs font-bold text-rose-600 bg-rose-100/60 px-2 py-0.5 rounded-full mt-1 inline-block">
                Occurred {log.count} times
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
