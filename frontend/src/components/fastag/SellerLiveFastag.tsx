// frontend/src/components/fastag/SellerLiveFastag.tsx
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Play, ClipboardList, ShieldAlert, CheckCircle } from 'lucide-react';
import { fastagMockService, ActiveSession } from '../../services/fastagMockService';

export default function SellerLiveFastag() {
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);

  const fetchSession = () => {
    const s = fastagMockService.getActiveSession();
    setActiveSession(s);
  };

  useEffect(() => {
    fetchSession();
    const interval = setInterval(fetchSession, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleSimulateExit = () => {
    if (!activeSession) return;
    /* Phase 1 simulation only — remove once Phase 2 connects real gate events */
    const past = fastagMockService.endActiveSession();
    if (past) {
      toast.success(`Exit simulated successfully! Charged ₹${past.totalPrice} to linked FASTag ID ${past.feeSplit.issuerCut > 0 ? activeSession.fastagId : 'Mock'}`);
      setActiveSession(null);
    }
  };

  const handleSimulateEntry = () => {
    /* Phase 1 simulation only — create a new active session for testing */
    const plates = ['UK07AB1234', 'DL01CA9999', 'MH12XX5678', 'HR26BC0001'];
    const randomPlate = plates[Math.floor(Math.random() * plates.length)];
    fastagMockService.createActiveSession(randomPlate, 'Mall of Dehradun Parking', 'mock-space-01');
    fetchSession();
    toast.success(`Entry simulated successfully! Vehicle ${randomPlate} recognized at gate.`);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">FASTag Gate Monitor</h2>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-0.5">Live RFID & ANPR Sensor Logs</p>
        </div>

        <div className="flex gap-2">
          {!activeSession && (
            <button
              onClick={handleSimulateEntry}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              <Play size={14} /> Simulate Entry Scan
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Active Session Card */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
          <h3 className="text-base font-black text-slate-950 mb-4 flex items-center gap-1.5">
            <ClipboardList size={18} className="text-red-500" />
            Vehicles Currently Parked (FASTag Access)
          </h3>

          {activeSession ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                    <th className="pb-3 font-black">Vehicle VRN</th>
                    <th className="pb-3 font-black">FASTag ID</th>
                    <th className="pb-3 font-black">Entry Time</th>
                    <th className="pb-3 font-black text-center">Duration</th>
                    <th className="pb-3 font-black text-right">Est. Fee</th>
                    <th className="pb-3 font-black text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="text-slate-700 font-semibold">
                    <td className="py-4 uppercase text-slate-900 font-bold">{activeSession.vehicleNumber}</td>
                    <td className="py-4 font-mono">{activeSession.fastagId}</td>
                    <td className="py-4">{new Date(activeSession.entryTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="py-4 text-center">{Math.floor(activeSession.durationMinutes / 60)}h {activeSession.durationMinutes % 60}m</td>
                    <td className="py-4 text-right text-red-600 font-black">₹{activeSession.estimatedFee}</td>
                    <td className="py-4 text-right">
                      {/* Phase 1 simulation only — remove once Phase 2 connects real gate events */}
                      <button
                        onClick={handleSimulateExit}
                        className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-red-600 text-white text-[11px] font-black tracking-wide hover:bg-red-500 transition active:scale-95"
                      >
                        Simulate Exit
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-16 text-slate-400 font-semibold text-xs bg-slate-50 rounded-2xl border border-slate-100">
              No vehicles currently parked in your lot via FASTag.
            </div>
          )}
        </div>

        {/* Info panel */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(220,38,38,0.2),transparent_75%)] pointer-events-none" />
          <div className="relative">
            <h3 className="text-base font-black text-white flex items-center gap-1.5">
              <ShieldAlert size={18} className="text-red-400" />
              Sensor Access Operations
            </h3>
            <p className="text-slate-400 text-xs mt-3 leading-relaxed">
              FASTag entries and exits are processed completely automatically by the gate RFID controllers and ANPR cameras.
            </p>
            <div className="mt-6 space-y-3.5 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle size={14} className="text-emerald-400" />
                <span>Fixed Gate Antennas Active</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle size={14} className="text-emerald-400" />
                <span>Real-Time NPCI Sync Operational</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle size={14} className="text-emerald-400" />
                <span>Automatic Cashless Deductions Enabled</span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-4 mt-8 flex items-center gap-2 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Sensors Connected
          </div>
        </div>
      </div>
    </div>
  );
}
