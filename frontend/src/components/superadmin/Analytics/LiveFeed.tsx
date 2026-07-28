import React from 'react';
import { Activity, Bell, Shield, CreditCard, LogIn } from 'lucide-react';

interface FeedItem {
  type: 'login' | 'booking_created' | 'booking_cancelled' | 'vehicle_entered' | 'vehicle_exited' | 'payment_success' | 'payment_failed' | 'threat_alert';
  message: string;
  time: string;
}

export const LiveFeed: React.FC = () => {
  const liveEvents: FeedItem[] = [
    { type: 'threat_alert', message: 'License Plate Mismatch Registered at ISBT Lot - Gate A', time: 'Just now' },
    { type: 'payment_success', message: 'FASTag automatic debit successful for UK07DT2024 - INR 150', time: '2m ago' },
    { type: 'vehicle_entered', message: 'Vehicle UK07AX1234 checked-in at Dehradun Station lot', time: '5m ago' },
    { type: 'booking_created', message: 'New booking created for Pacific Mall lot by rahul.n@test.com', time: '8m ago' },
    { type: 'login', message: 'Captain Vikram logged in to Captain panel (Lot B)', time: '12m ago' },
    { type: 'booking_cancelled', message: 'Booking ID 65d7ae21 cancelled by buyer', time: '20m ago' }
  ];

  const getIcon = (type: string) => {
    switch (type) {
      case 'threat_alert': return <Shield className="w-4 h-4 text-red-500" />;
      case 'payment_success': return <CreditCard className="w-4 h-4 text-green-500" />;
      case 'login': return <LogIn className="w-4 h-4 text-blue-500" />;
      default: return <Bell className="w-4 h-4 text-purple-500" />;
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <Activity className="w-5 h-5 mr-2 text-purple-600 animate-pulse" />
        Live Operations Activity Ticker
      </h3>
      <div className="space-y-4">
        {liveEvents.map((evt, idx) => (
          <div key={idx} className="flex items-start justify-between py-2 border-b border-slate-50 last:border-0">
            <div className="flex items-start space-x-3">
              <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100">
                {getIcon(evt.type)}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-700">{evt.message}</p>
                <span className="text-xs text-slate-400">{evt.time}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
