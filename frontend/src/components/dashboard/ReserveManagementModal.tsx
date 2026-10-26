import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, Loader2, Sparkles } from 'lucide-react';
import parkingService from '../../services/parking.service';
import { Button } from '../ui/button';

interface Location {
  _id: string;
  title: string;
  totalSpots: number;
  availableSpots: number;
  walkInReservePercent?: number;
  effectiveReservePercent?: number;
  reservedSpots?: number;
  vehicleSpots?: {
    twoWheeler?: number;
    fourWheeler?: number;
    heavyWheeler?: number;
  };
}

interface ReserveManagementModalProps {
  space: Location;
  onClose: () => void;
  onUpdate: (updatedSpace: any) => void;
}

const ReserveManagementModal: React.FC<ReserveManagementModalProps> = ({ space, onClose, onUpdate }) => {
  const initialPercent = space.walkInReservePercent ?? space.effectiveReservePercent ?? 10;
  const [percent, setPercent] = useState<number>(initialPercent);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPercent(space.walkInReservePercent ?? space.effectiveReservePercent ?? 10);
  }, [space]);

  const total = space.totalSpots || 0;
  const twoWheelerCap = Number(space.vehicleSpots?.twoWheeler || 0);
  const fourWheelerCap = Number(space.vehicleSpots?.fourWheeler || 0);
  const heavyWheelerCap = Number(space.vehicleSpots?.heavyWheeler || 0);
  const hasVehicleSpots = (twoWheelerCap + fourWheelerCap + heavyWheelerCap) > 0;

  const calcVehicleReserve = (cap: number) => {
    if (!cap || cap <= 1) return 0;
    return Math.max(1, Math.ceil(cap * (percent / 100)));
  };

  const res2W = calcVehicleReserve(twoWheelerCap);
  const res4W = calcVehicleReserve(fourWheelerCap);
  const resHW = calcVehicleReserve(heavyWheelerCap);
  const calculatedReserve = hasVehicleSpots
    ? (res2W + res4W + resHW)
    : Math.max(1, Math.ceil(total * (percent / 100)));

  const handleSave = async () => {
    if (percent < 10 || percent > 100) {
      setError('Reserve percentage must be between 10% and 100%.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await parkingService.updateReservePercent(space._id, percent);
      const updatedSpace = response.parkingSpace || response;

      onUpdate({
        ...space,
        ...updatedSpace,
        walkInReservePercent: percent,
        effectiveReservePercent: percent,
        reservedSpots: calculatedReserve,
        availableSpots: total,
      });
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to update reserve percentage. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-6">
        
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Reserve Quota Settings
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {space.title}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Info notice */}
        <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-800/40 text-xs text-indigo-700 dark:text-indigo-300 leading-relaxed flex items-start gap-2.5">
          <Sparkles className="h-4 w-4 flex-shrink-0 mt-0.5 text-indigo-500" />
          <span>
            Configure the internal reserve percentage held for this space. Both Walk-In and Online parking share live available slots as decided by the space owner.
          </span>
        </div>

        {/* Percentage Selector */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Reserve Percentage (Min 10%)
            </label>
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-xl">
              <input
                type="number"
                min={10}
                max={100}
                value={percent}
                onChange={(e) => setPercent(Math.max(10, Math.min(100, Number(e.target.value) || 10)))}
                className="w-12 bg-transparent text-right font-black text-slate-900 dark:text-white focus:outline-none"
              />
              <span className="text-xs font-bold text-slate-400">%</span>
            </div>
          </div>

          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={percent}
            onChange={(e) => setPercent(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
          />

          <div className="flex justify-between text-[11px] font-semibold text-slate-400">
            <span>10% (Default)</span>
            <span>25%</span>
            <span>50%</span>
            <span>75%</span>
            <span>100%</span>
          </div>
        </div>

        {/* Live Slot Breakdown Preview */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Live Slot Allocation Preview
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-700/50 text-center">
              <p className="text-[10px] text-slate-400 font-medium">Total Capacity</p>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-1">{total}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200/50 dark:border-emerald-800/50 text-center">
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Available Slots</p>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{total}</p>
              <span className="text-[9px] text-emerald-500 font-medium block mt-0.5">Online & Walk-In</span>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200/50 dark:border-indigo-800/50 text-center">
              <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">Reserved Quota</p>
              <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{calculatedReserve}</p>
              <span className="text-[9px] text-indigo-500 font-medium block mt-0.5">{percent}% Held</span>
            </div>
          </div>

          {/* Vehicle type breakdown if vehicleSpots exists */}
          {hasVehicleSpots && (
            <div className="pt-2 border-t border-slate-200/40 dark:border-slate-700/40 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-semibold">2-Wheeler ({twoWheelerCap})</span>
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  {twoWheelerCap} Available
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                  {res2W} Reserved
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-semibold">4-Wheeler ({fourWheelerCap})</span>
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  {fourWheelerCap} Available
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                  {res4W} Reserved
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-semibold">Heavy ({heavyWheelerCap})</span>
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  {heavyWheelerCap} Available
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                  {resHW} Reserved
                </span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs text-rose-500 font-medium">{error}</p>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={loading} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
            Save Reserve Quota
          </Button>
        </div>

      </div>
    </div>
  );
};

export default ReserveManagementModal;
