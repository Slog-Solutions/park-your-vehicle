import React from 'react';
import { ShieldAlert, AlertTriangle, Eye, RefreshCw } from 'lucide-react';

interface SecurityAnalyticsProps {
  latestThreats: any[];
}

export const SecurityAnalytics: React.FC<SecurityAnalyticsProps> = ({ latestThreats }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
      <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
        <ShieldAlert className="w-5 h-5 mr-2 text-rose-600" />
        FASTag & Vehicle Security Incident log
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <th className="pb-3 pl-3">Incident Type</th>
              <th className="pb-3">Vehicle Details</th>
              <th className="pb-3">Logs Info</th>
              <th className="pb-3">Status</th>
              <th className="pb-3">Triggered</th>
            </tr>
          </thead>
          <tbody>
            {latestThreats.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-400">
                  No security incidents logged in this window.
                </td>
              </tr>
            ) : (
              latestThreats.map((threat, idx) => (
                <tr key={idx} className="border-b border-slate-50 hover:bg-slate-50 transition-colors text-sm text-slate-700">
                  <td className="py-3 pl-3">
                    <span className="inline-block bg-rose-50 text-rose-700 text-xs font-bold px-2 py-0.5 rounded-full capitalize">
                      {threat.eventType?.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3">
                    <p className="font-semibold text-slate-800">No: {threat.vehicleNumber || 'N/A'}</p>
                    {threat.detectedPlate && (
                      <p className="text-xs text-rose-500">Scan: {threat.detectedPlate}</p>
                    )}
                  </td>
                  <td className="py-3 text-slate-500 max-w-xs truncate">
                    {threat.notes || 'No description notes provided.'}
                  </td>
                  <td className="py-3">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      threat.resolved ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700 animate-pulse'
                    }`}>
                      {threat.resolved ? 'Resolved' : 'Active'}
                    </span>
                  </td>
                  <td className="py-3 text-xs text-slate-400">
                    {new Date(threat.createdAt).toLocaleDateString()} {new Date(threat.createdAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
