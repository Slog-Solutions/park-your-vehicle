// frontend/src/components/fastag/UserFastagSection.tsx
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Check, ShieldCheck, AlertCircle, AlertTriangle } from 'lucide-react';
import { fastagMockService, FastagVehicle } from '../../services/fastagMockService';

interface UserFastagSectionProps {
  vehicleNumber: string;
  onLinkUpdated?: () => void;
}

export function UserFastagSection({ vehicleNumber, onLinkUpdated }: UserFastagSectionProps) {
  const [linkedData, setLinkedData] = useState<FastagVehicle | undefined>(undefined);
  const [isLinking, setIsLinking] = useState(false);
  const [fastagId, setFastagId] = useState('');
  const [issuerBank, setIssuerBank] = useState('ICICI Bank');
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    if (vehicleNumber) {
      const data = fastagMockService.getVehicleByNumber(vehicleNumber);
      setLinkedData(data);
      if (data) {
        setFastagId(data.fastagId);
        setIssuerBank(data.issuerBank);
        setConsent(data.autoDebitConsent);
      } else {
        setFastagId('');
        setConsent(false);
      }
    }
  }, [vehicleNumber]);

  const handleLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fastagId.trim()) {
      toast.error('FASTag ID is required.');
      return;
    }
    if (!fastagId.startsWith('INF')) {
      toast.warning('Warning: Standard FASTag IDs usually start with "INF".');
    }
    if (!consent) {
      toast.error('You must accept the Auto-Debit Consent to activate FASTag.');
      return;
    }

    const saved = fastagMockService.linkVehicle(vehicleNumber, fastagId.trim().toUpperCase(), issuerBank, consent);
    setLinkedData(saved);
    setIsLinking(false);
    toast.success('FASTag linked and verified successfully!');
    if (onLinkUpdated) onLinkUpdated();
  };

  const handleUnlink = () => {
    if (window.confirm(`Are you sure you want to unlink FASTag from vehicle ${vehicleNumber}?`)) {
      fastagMockService.unlinkVehicle(vehicleNumber);
      setLinkedData(undefined);
      setFastagId('');
      setConsent(false);
      toast.info('FASTag unlinked.');
      if (onLinkUpdated) onLinkUpdated();
    }
  };

  const banks = ['ICICI Bank', 'HDFC Bank', 'SBI FASTag', 'Paytm Payments Bank', 'Axis Bank', 'Kotak Mahindra Bank'];

  if (!vehicleNumber) {
    return (
      <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-slate-500 font-semibold">
        Select a vehicle to view FASTag integration status.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm mt-3 text-slate-800 dark:text-white">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600 inline-block animate-pulse" />
            NETC FASTag Integration
          </h4>
          <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5">Automated Access & Payments</p>
        </div>

        {linkedData?.verified ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 px-2.5 py-1 rounded-full border border-emerald-100 dark:border-emerald-800/40">
            <ShieldCheck size={12} className="text-emerald-500" /> Linked & Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700">
            No FASTag Linked
          </span>
        )}
      </div>

      {linkedData?.verified ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs font-semibold">
            <div>
              <p className="text-slate-400 dark:text-slate-500 uppercase text-[9px] font-black">FASTag ID</p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">{linkedData.fastagId}</p>
            </div>
            <div>
              <p className="text-slate-400 dark:text-slate-500 uppercase text-[9px] font-black">Issuer Bank</p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5">{linkedData.issuerBank}</p>
            </div>
            <div className="col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-slate-400 dark:text-slate-500 uppercase text-[9px] font-black">Auto-Debit Consent Signed On</p>
              <p className="text-slate-800 dark:text-slate-200 mt-0.5 flex items-center gap-1">
                <Check size={12} className="text-emerald-600 stroke-[3]" />
                {linkedData.consentTimestamp || 'Active'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleUnlink}
            className="w-full h-9 rounded-xl border border-red-200 dark:border-red-900/60 text-red-650 dark:text-red-400 text-xs font-extrabold hover:bg-red-50/50 dark:hover:bg-red-950/20 transition-colors"
          >
            Unlink FASTag ID
          </button>
        </div>
      ) : isLinking ? (
        <form onSubmit={handleLink} className="space-y-3.5 border-t border-slate-100 pt-3">
          <div>
            <label className="block text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">FASTag ID (TID / EPC)</label>
            <input
              type="text"
              required
              value={fastagId}
              onChange={(e) => setFastagId(e.target.value.toUpperCase())}
              placeholder="e.g. INF189201938"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-slate-850 dark:text-white text-xs font-semibold focus:border-red-500 focus:outline-none bg-white dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">Issuer Bank</label>
            <select
              value={issuerBank}
              onChange={(e) => setIssuerBank(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-850 dark:text-white text-xs font-semibold focus:border-red-500 focus:outline-none bg-white dark:bg-slate-900"
            >
              {banks.map(b => <option key={b} value={b} className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">{b}</option>)}
            </select>
          </div>

          <div className="flex gap-2.5 items-start bg-amber-50/40 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 rounded-xl p-3">
            <input
              type="checkbox"
              id="consent"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-red-600 rounded text-white"
            />
            <label htmlFor="consent" className="text-[11px] font-semibold text-slate-600 dark:text-slate-350 leading-normal">
              I authorize <strong className="text-slate-800 dark:text-white">ParkYourVehicles</strong> to automatically debit parking charges via NETC from my linked FASTag account upon exit. I acknowledge that exit transactions are computed based on parking lot stay duration.
            </label>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsLinking(false)}
              className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-10 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-500 transition"
            >
              Link & Verify
            </button>
          </div>
        </form>
      ) : (
        <div className="text-center py-2.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3.5">
            Link your vehicle with its RFID tag to enable fully automatic check-in/check-out and cashless payments.
          </p>
          <button
            type="button"
            onClick={() => setIsLinking(true)}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-100 transition"
          >
            Link Vehicle FASTag
          </button>
        </div>
      )}
    </div>
  );
}
