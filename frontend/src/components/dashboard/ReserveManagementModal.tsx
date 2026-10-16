import React, { useState, useEffect } from 'react';
import { X, Shield, Info, Check, Loader2, Sparkles, Bike, Car, Truck } from 'lucide-react';
import parkingService from '../../services/parking.service';
import { Button } from '../ui/button';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';

interface VehicleSpots {
  twoWheeler?: number;
  fourWheeler?: number;
  heavyWheeler?: number;
}

interface Location {
  _id: string;
  title: string;
  totalSpots: number;
  availableSpots: number;
  walkInReservePercent?: number;
  vehicleSpots?: VehicleSpots;
}

interface ReserveManagementModalProps {
  space: Location;
  onClose: () => void;
  onUpdate: (updatedSpace: Location) => void;
}

const VEHICLE_CONFIGS = [
  { key: 'twoWheeler' as const, label: 'Two Wheeler', icon: Bike, color: 'text-blue-500' },
  { key: 'fourWheeler' as const, label: 'Four Wheeler', icon: Car, color: 'text-emerald-500' },
  { key: 'heavyWheeler' as const, label: 'Heavy Wheeler', icon: Truck, color: 'text-amber-500' },
];

const PRESETS = [10, 15, 20, 25, 30];

const ReserveManagementModal: React.FC<ReserveManagementModalProps> = ({ space, onClose, onUpdate }) => {
  const { t } = useTranslation();
  const initialPercent = Math.max(10, Math.min(100, Number(space.walkInReservePercent) || 10));
  const [percent, setPercent] = useState<number>(initialPercent);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const p = Math.max(10, Math.min(100, Number(space.walkInReservePercent) || 10));
    setPercent(p);
  }, [space.walkInReservePercent]);

  const vehicleSpots: VehicleSpots = space.vehicleSpots || {
    twoWheeler: 0,
    fourWheeler: space.totalSpots || 0,
    heavyWheeler: 0,
  };

  // Ceil rounding rule per vehicle type:
  // Math.max(1, Math.ceil(capacity * (percent / 100))) if capacity > 1, else 0
  const calculateReserved = (capacity: number) => {
    if (capacity <= 1) return 0;
    return Math.max(1, Math.ceil(capacity * (percent / 100)));
  };

  const handlePercentChange = (val: number) => {
    const clamped = Math.max(10, Math.min(100, val));
    setPercent(clamped);
    setError(null);
  };

  const handleSave = async () => {
    if (percent < 10) {
      setError('Minimum reserve percentage is 10%.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await parkingService.updateReservePercent(space._id, percent);
      const updated = response.parkingSpace || response;
      toast.success(t('reserveManagement.saveSuccess', 'Reserve percentage updated successfully!'));

      onUpdate({
        ...space,
        walkInReservePercent: percent,
        ...updated,
      });
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update reserve settings.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // Summaries across all vehicle types
  let totalCap = 0;
  let totalRes = 0;
  let totalOnline = 0;

  VEHICLE_CONFIGS.forEach(({ key }) => {
    const cap = vehicleSpots[key] || 0;
    const res = calculateReserved(cap);
    const online = Math.max(0, cap - res);
    totalCap += cap;
    totalRes += res;
    totalOnline += online;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      />

      {/* Glass Modal Box */}
      <div className="relative w-full max-w-lg glass-modal rounded-3xl p-6 shadow-2xl z-10 animate-zoom-in border border-white/50 dark:border-white/10 space-y-5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-inner">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {t('reserveManagement.title', 'Reserved Parking Slots')}
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Seller Only
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate max-w-[260px]">{space.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Reserved slots are held for offline, drive-in, or walk-in customers.
            <strong> Buyers never see this reserved count</strong> — it is automatically subtracted from online listings.
            Minimum is <strong>10%</strong>.
          </p>
        </div>

        {/* Percentage Selector */}
        <div className="space-y-3 p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60">
          <div className="flex justify-between items-center">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {t('reserveManagement.reservePercent', 'Reserve Percentage')}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="10"
                max="100"
                value={percent}
                onChange={(e) => handlePercentChange(Number(e.target.value))}
                className="w-16 px-2 py-1 text-right text-base font-black text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="font-bold text-sm text-slate-500">%</span>
            </div>
          </div>

          {/* Slider */}
          <input
            type="range"
            min="10"
            max="50"
            step="1"
            value={Math.min(50, percent)}
            onChange={(e) => handlePercentChange(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
          />

          {/* Presets */}
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Quick set:</span>
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePercentChange(p)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  percent === p
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {p}%
              </button>
            ))}
          </div>
        </div>

        {/* Per-Vehicle-Type Breakdown Table / Cards */}
        <div className="space-y-2.5">
          <div className="flex justify-between items-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            <span>Per Vehicle Type Breakdown</span>
            <span>Ceil Rounding</span>
          </div>

          <div className="space-y-2">
            {VEHICLE_CONFIGS.map(({ key, label, icon: Icon, color }) => {
              const cap = vehicleSpots[key] || 0;
              const res = calculateReserved(cap);
              const online = Math.max(0, cap - res);

              return (
                <div
                  key={key}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl bg-white dark:bg-slate-900 shadow-sm ${color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Total Capacity: <span className="font-semibold text-slate-700 dark:text-slate-200">{cap}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-right">
                    <div className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/50 dark:border-emerald-800/50">
                      <div className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">Reserved</div>
                      <div className="text-sm font-black text-emerald-700 dark:text-emerald-300">{res}</div>
                    </div>
                    <div className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/50 dark:border-indigo-800/50">
                      <div className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400">Online</div>
                      <div className="text-sm font-black text-indigo-700 dark:text-indigo-300">{online}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Overall Summary Row */}
          <div className="p-3 rounded-2xl bg-gradient-to-r from-slate-100 to-emerald-50/40 dark:from-slate-800/60 dark:to-emerald-950/20 border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">Total Across All Types:</span>
            <div className="flex items-center gap-3">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">{totalRes} Reserved</span>
              <span className="text-slate-400">|</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">{totalOnline} Online Open</span>
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs font-semibold text-rose-500 text-center bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-xl border border-rose-200 dark:border-rose-800">
            {error}
          </p>
        )}

        {/* Action Button */}
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={loading || percent < 10}
          isLoading={loading}
          className="w-full py-3.5 text-base font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-2xl shadow-lg shadow-emerald-600/20"
        >
          {t('reserveManagement.saveBtn', 'Save Reserve Settings')}
        </Button>
      </div>
    </div>
  );
};

export default ReserveManagementModal;
