import React, { useState, useEffect } from 'react';
import { X, Layers3, Plus, Minus, Loader2 } from 'lucide-react';
import parkingService from '@/services/parking.service';
import { Button } from '@/components/ui/button';

interface Location {
  _id: string;
  title: string;
  totalSpots: number;
  availableSpots: number;
}

interface SlotManagementModalProps {
  space: Location;
  onClose: () => void;
  onUpdate: (updatedSpace: Location) => void;
}

const SlotManagementModal: React.FC<SlotManagementModalProps> = ({ space, onClose, onUpdate }) => {
  const [newTotalSpots, setNewTotalSpots] = useState(space.totalSpots);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNewTotalSpots(space.totalSpots);
  }, [space.totalSpots]);

  const handleUpdateSlots = async () => {
    if (newTotalSpots < 1) {
      setError('Total slots must be at least 1.');
      return;
    }

    if (newTotalSpots === space.totalSpots) {
      onClose();
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await parkingService.updateSlots(space._id, newTotalSpots);
      const updatedSpace = response.parkingSpace || response;

      onUpdate({
        _id: updatedSpace._id,
        title: updatedSpace.title,
        totalSpots: updatedSpace.totalSpots,
        availableSpots: updatedSpace.availableSpots,
      });
      onClose();
    } catch (err) {
      const errorMessage = (err as any)?.response?.data?.message || 'Failed to update slots. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const bookedSpots = space.totalSpots - space.availableSpots;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      />

      {/* Glass Modal Box */}
      <div className="relative w-full max-w-md glass-modal rounded-3xl p-6 shadow-2xl z-10 animate-zoom-in border border-white/50 dark:border-white/10 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center font-bold">
              <Layers3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Manage Slot Capacity</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate max-w-[200px]">{space.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 space-y-2">
            <div className="flex justify-between items-center text-xs font-semibold">
              <span className="text-slate-500 dark:text-slate-400">Current Total:</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">{space.totalSpots} spots</span>
            </div>
            <div className="flex justify-between items-center text-xs font-semibold">
              <span className="text-slate-500 dark:text-slate-400">Active Bookings:</span>
              <span className="text-sm font-bold text-rose-500">{bookedSpots} booked</span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium pt-1">
              Minimum capacity cannot be less than active booked slots ({bookedSpots}).
            </p>
          </div>

          {/* Stepper Controls */}
          <div className="flex items-center justify-center space-x-4 py-2">
            <button
              onClick={() => setNewTotalSpots((prev) => Math.max(bookedSpots, prev - 1))}
              disabled={loading || newTotalSpots <= bookedSpots}
              className="w-12 h-12 rounded-2xl glass-card flex items-center justify-center text-slate-700 dark:text-white hover:text-rose-500 disabled:opacity-40 disabled:pointer-events-none transition-all active:scale-95"
            >
              <Minus className="w-5 h-5" />
            </button>

            <input
              type="number"
              value={newTotalSpots}
              onChange={(e) => {
                const value = parseInt(e.target.value);
                setNewTotalSpots(isNaN(value) ? 0 : value);
                setError(null);
              }}
              min={bookedSpots}
              className="w-24 text-center text-2xl font-black text-slate-900 dark:text-white glass-input rounded-2xl py-2.5"
            />

            <button
              onClick={() => setNewTotalSpots((prev) => prev + 1)}
              disabled={loading}
              className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 text-white shadow-md shadow-rose-500/20 flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {error && <p className="text-xs font-semibold text-rose-500 text-center">{error}</p>}

          <Button
            variant="primary"
            onClick={handleUpdateSlots}
            disabled={loading || newTotalSpots === space.totalSpots || newTotalSpots < bookedSpots}
            isLoading={loading}
            className="w-full py-3.5 text-base"
          >
            Save Slot Capacity
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SlotManagementModal;