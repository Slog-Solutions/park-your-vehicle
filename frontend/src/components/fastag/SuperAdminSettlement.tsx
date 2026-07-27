// frontend/src/components/fastag/SuperAdminSettlement.tsx
import React, { useState, useEffect } from 'react';
import { Landmark, ArrowUpRight, Scale, ShieldAlert, Award, FileSpreadsheet } from 'lucide-react';
import { fastagMockService, PastSession, ComplianceMetrics } from '../../services/fastagMockService';

export default function SuperAdminSettlement() {
  const [ledger, setLedger] = useState<PastSession[]>([]);
  const [metrics, setMetrics] = useState<ComplianceMetrics>({
    npciUptime: 99.98,
    clearingSuccessRate: 99.78,
    averageLatencyMs: 142,
    settlementCycle: 'T+1 Cycle',
    complianceScore: 98
  });

  useEffect(() => {
    setLedger(fastagMockService.getPastSessions());
    setMetrics(fastagMockService.getComplianceMetrics());
  }, []);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="text-2xl font-black text-slate-900 tracking-tight">FASTag Settlements & Compliance</h2>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-0.5">NETC Clearing House Splits & IHMCL Auditing</p>
      </div>

      {/* Compliance Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "NPCI Gateway Uptime", value: `${metrics.npciUptime}%`, sub: "SLA target: >99.9%" },
          { label: "Clearing Success", value: `${metrics.clearingSuccessRate}%`, sub: "Auto-reconciliation active" },
          { label: "Avg Latency", value: `${metrics.averageLatencyMs}ms`, sub: "Gate loop response time" },
          { label: "Settlement Cycle", value: metrics.settlementCycle, sub: "Automated direct payouts" },
          { label: "IHMCL Audit Score", value: `${metrics.complianceScore}/100`, sub: "Level-1 compliance" },
        ].map((m, idx) => (
          <div key={idx} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{m.label}</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{m.value}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* Ledger Splits Table */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-black text-slate-950">Settlement Ledger & Fee splits</h3>
            <p className="text-xs font-semibold text-slate-400 mt-0.5">Itemized transaction shares for NPCI, IHMCL, Acquirer bank, Issuer bank, and Seller.</p>
          </div>

          <button className="h-9 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 transition">
            <FileSpreadsheet size={12} /> Export Ledger CSV
          </button>
        </div>

        {ledger.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-xs font-bold bg-slate-50 rounded-2xl border border-slate-100">
            No settlement records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3 font-black">Transaction ID</th>
                  <th className="pb-3 font-black">Facility</th>
                  <th className="pb-3 font-black">Vehicle</th>
                  <th className="pb-3 font-black text-right">Total Price</th>
                  <th className="pb-3 font-black text-right">Seller Share</th>
                  <th className="pb-3 font-black text-right">Issuer Share</th>
                  <th className="pb-3 font-black text-right">IHMCL Platform</th>
                  <th className="pb-3 font-black text-right">NPCI clearing</th>
                  <th className="pb-3 font-black text-right">Acquirer Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                {ledger.map((item) => (
                  <tr key={item.bookingId} className="hover:bg-slate-50/50 transition">
                    <td className="py-4 font-mono text-slate-950 font-bold">{item.bookingId}</td>
                    <td className="py-4">{item.parkingSpaceName}</td>
                    <td className="py-4 uppercase">{item.vehicleNumber}</td>
                    <td className="py-4 text-right text-slate-950 font-extrabold">₹{item.totalPrice.toFixed(2)}</td>
                    <td className="py-4 text-right text-emerald-700 font-bold">₹{item.feeSplit.sellerPayout.toFixed(2)}</td>
                    <td className="py-4 text-right">₹{item.feeSplit.issuerCut.toFixed(2)}</td>
                    <td className="py-4 text-right">₹{item.feeSplit.ihmclCut.toFixed(2)}</td>
                    <td className="py-4 text-right">₹{item.feeSplit.npciCut.toFixed(2)}</td>
                    <td className="py-4 text-right">₹{item.feeSplit.acquirerCut.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
