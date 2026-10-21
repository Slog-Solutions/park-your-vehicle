import React, { useState } from 'react';
import { X, Calendar, Clock, DollarSign, Loader2, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Button } from '../ui/button';

interface DatePricingModalProps {
  space: any;
  onClose: () => void;
  onUpdate: (updatedSpace: any) => void;
}

export default function DatePricingModal({ space, onClose, onUpdate }: DatePricingModalProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [twoWheelerRate, setTwoWheelerRate] = useState<string>(
    String(space.pricing?.hourly?.twoWheeler?.rate || space.priceParking || 20)
  );
  const [fourWheelerRate, setFourWheelerRate] = useState<string>(
    String(space.pricing?.hourly?.fourWheeler?.rate || space.priceParking || 50)
  );
  const [heavyWheelerRate, setHeavyWheelerRate] = useState<string>(
    String(space.pricing?.hourly?.heavyWheeler?.rate || space.priceParking || 100)
  );
  const [dayPassRate, setDayPassRate] = useState<string>(
    String(space.pricing?.day?.rate || 200)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingOverrides: any[] = Array.isArray(space.pricingOverrides)
    ? space.pricingOverrides.filter((o: any) => o.type === 'date_range' || o.startDateTime)
    : [];

  // Check if selected date already has an override
  const existingForSelectedDate = existingOverrides.find((o: any) => {
    if (!o.startDateTime) return false;
    const sDate = new Date(o.startDateTime).toISOString().split('T')[0];
    return sDate === selectedDate;
  });

  const handleSave = async () => {
    if (!selectedDate) {
      setError('Please select a valid date.');
      return;
    }

    const r2W = Number(twoWheelerRate);
    const r4W = Number(fourWheelerRate);
    const rHW = Number(heavyWheelerRate);

    if (isNaN(r2W) || isNaN(r4W) || isNaN(rHW) || r2W < 0 || r4W < 0 || rHW < 0) {
      setError('Rates must be valid non-negative numbers.');
      return;
    }

    setLoading(true);
    setError(null);

    const payload = {
      date: selectedDate,
      overridePricing: {
        hourly: {
          twoWheeler: {
            rate: r2W,
            slabs: [{ fromHour: 0, toHour: 24, price: r2W, type: 'increment' }]
          },
          fourWheeler: {
            rate: r4W,
            slabs: [{ fromHour: 0, toHour: 24, price: r4W, type: 'increment' }]
          },
          heavyWheeler: {
            rate: rHW,
            slabs: [{ fromHour: 0, toHour: 24, price: rHW, type: 'increment' }]
          },
        },
        day: {
          twoWheeler: Number(dayPassRate) || (r2W * 8),
          fourWheeler: Number(dayPassRate) || (r4W * 8),
          heavyWheeler: Number(dayPassRate) || (rHW * 8),
          rate: Number(dayPassRate) || undefined,
        },
      },
    };

    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(
        `${import.meta.env.VITE_BASE_URL}/api/parking/${space._id}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`Custom pricing saved for ${selectedDate}!`);
      onUpdate(res.data?.parkingSpace || res.data);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save date pricing.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (dateToRemove: string) => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(
        `${import.meta.env.VITE_BASE_URL}/api/parking/${space._id}`,
        { date: dateToRemove, action: 'remove' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`Custom pricing removed for ${dateToRemove}`);
      onUpdate(res.data?.parkingSpace || res.data);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to remove date pricing.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Day-Wise Price Management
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

        {/* Date Selector */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-3">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
            Select Date For Custom Pricing
          </label>
          <input
            type="date"
            min={todayStr}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full text-sm font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {existingForSelectedDate && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5" />
              This date already has custom pricing. Saving will overwrite it.
            </p>
          )}
        </div>

        {/* Vehicle Rates Configuration */}
        <div className="space-y-3">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
            Hourly Rates For Selected Day (₹/hour)
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">2-Wheeler</span>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="text-sm font-black text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  value={twoWheelerRate}
                  onChange={(e) => setTwoWheelerRate(e.target.value)}
                  className="w-full text-base font-extrabold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">4-Wheeler</span>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="text-sm font-black text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  value={fourWheelerRate}
                  onChange={(e) => setFourWheelerRate(e.target.value)}
                  className="w-full text-base font-extrabold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Heavy</span>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="text-sm font-black text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  value={heavyWheelerRate}
                  onChange={(e) => setHeavyWheelerRate(e.target.value)}
                  className="w-full text-base font-extrabold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Full Day Pass Rate</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">Optional flat rate for full day</span>
            </div>
            <div className="flex items-center gap-1 w-24">
              <span className="text-sm font-black text-slate-400">₹</span>
              <input
                type="number"
                min="0"
                value={dayPassRate}
                onChange={(e) => setDayPassRate(e.target.value)}
                className="w-full text-base font-extrabold bg-transparent text-slate-900 dark:text-white focus:outline-none text-right"
              />
            </div>
          </div>
        </div>

        {/* Existing Overrides List */}
        {existingOverrides.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Active Date Pricing Overrides ({existingOverrides.length})
            </span>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {existingOverrides.map((ov: any, idx: number) => {
                const sDate = ov.startDateTime
                  ? new Date(ov.startDateTime).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Selected Date';
                const dateKey = ov.startDateTime
                  ? new Date(ov.startDateTime).toISOString().split('T')[0]
                  : selectedDate;
                const r2 = ov.pricing?.hourly?.twoWheeler?.rate ?? '—';
                const r4 = ov.pricing?.hourly?.fourWheeler?.rate ?? '—';
                const rH = ov.pricing?.hourly?.heavyWheeler?.rate ?? '—';

                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-800 dark:text-white">{sDate}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">
                        2W: ₹{r2} · 4W: ₹{r4} · Heavy: ₹{rH}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(dateKey)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                      title="Remove override"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2">
          {existingForSelectedDate ? (
            <button
              type="button"
              onClick={() => handleRemove(selectedDate)}
              disabled={loading}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove For Selected Date
            </button>
          ) : <div />}

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={loading} className="bg-sky-600 hover:bg-sky-700 text-white font-semibold">
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Save Day Price
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
