// Check the draft, show problems / booking conflicts, pick slot mode, publish.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { Modal, btnPrimary, btnSecondary } from '../../dashboard/operators/Modal';
import { errMsg, layoutService, type CapacityCheck, type PublishPreview } from '../../../services/layout.service';
import { mismatchText } from '../CapacityBar';
import { VEHICLE_COLORS } from '../Shapes';
import type { SlotMode } from '../types';
import { VEHICLE_LABEL } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  currentMode: SlotMode;
  beforePublish: () => Promise<void>; // flush the autosave first
  onPublished: (result: { total: number; slotMode: SlotMode }) => void;
}

export default function PublishModal({ open, onClose, spaceId, currentMode, beforePublish, onPublished }: Props) {
  const [confirmCapacity, setConfirmCapacity] = useState(false);
  const [preview, setPreview] = useState<PublishPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'manual' | 'auto'>(currentMode === 'manual' ? 'manual' : 'auto');

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    setError('');
    setMode(currentMode === 'manual' ? 'manual' : 'auto');
    setConfirmCapacity(false);
    setLoading(true);
    (async () => {
      try {
        await beforePublish();
        setPreview(await layoutService.preview(spaceId));
      } catch (e) {
        setError(errMsg(e, 'Could not check the layout'));
      } finally {
        setLoading(false);
      }
    })();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const capacityMismatch = !!preview?.capacity?.mismatches?.length;
  const blocked =
    !preview || preview.problems.length > 0 || preview.conflicts.length > 0 || preview.total === 0 ||
    (capacityMismatch && !confirmCapacity);

  const publish = async () => {
    setPublishing(true);
    setError('');
    try {
      const r = await layoutService.publish(spaceId, mode, capacityMismatch && confirmCapacity);
      onPublished({ total: r.total, slotMode: r.slotMode });
    } catch (e: any) {
      const details = e?.response?.data?.details;
      if (details?.conflicts || details?.problems) {
        setPreview((p) => (p ? { ...p, conflicts: details.conflicts || [], problems: details.problems || [] } : p));
      }
      if (details?.capacity) {
        setPreview((p) => (p ? { ...p, capacity: details.capacity as CapacityCheck } : p));
        setConfirmCapacity(false);
      }
      setError(errMsg(e, 'Publishing failed'));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Publish layout"
      subtitle="Publishing makes these slots live for bookings."
      footer={
        <>
          <button className={btnSecondary} onClick={onClose} disabled={publishing}>Keep editing</button>
          <button className={btnPrimary} onClick={publish} disabled={blocked || publishing || loading}>
            {publishing && <Loader2 className="h-4 w-4 animate-spin" />} Publish {preview ? `${preview.total} slots` : ''}
          </button>
        </>
      }
    >
      {loading && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-teal-600" /></div>}
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">{error}</div>}

      {preview && (
        <div className="space-y-5">
          {preview.problems.length > 0 && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <p className="font-bold text-red-800 dark:text-red-300 flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Fix these first</p>
              <ul className="mt-2 list-disc pl-5 text-sm text-red-700 dark:text-red-300 space-y-1">
                {preview.problems.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          )}

          {preview.conflicts.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> These slots still have bookings
              </p>
              <p className="text-sm text-amber-800 dark:text-amber-300 mt-1">
                You removed them or changed their vehicle type. Move these bookings to other slots in <b>Slot Control</b> (or wait until they finish), then publish again.
              </p>
              <ul className="mt-3 space-y-2">
                {preview.conflicts.map((c) => (
                  <li key={c.slotId} className="p-3 rounded-lg bg-white dark:bg-gray-900 text-sm">
                    <p className="font-bold text-gray-900 dark:text-white">
                      {c.code} <span className="font-normal text-gray-500">— {c.reason === 'removed' ? 'removed' : 'vehicle type changed'}</span>
                    </p>
                    {c.bookings.map((b) => (
                      <p key={b.bookingId} className="text-gray-600 dark:text-gray-300">
                        {b.vehicleNumber || 'Vehicle'} {b.customerName ? `· ${b.customerName}` : ''} · {b.status} ·{' '}
                        {new Date(b.startTime).toLocaleString()} → {b.endTime ? new Date(b.endTime).toLocaleString() : 'open'}
                      </p>
                    ))}
                    {c.activeHolds > 0 && <p className="text-gray-500">{c.activeHolds} customer(s) are booking it right now — try again in a few minutes.</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.capacity && <CapacityTable check={preview.capacity} />}

          {capacityMismatch && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <p className="font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Your layout doesn't match the slots you registered
              </p>
              <ul className="mt-2 list-disc pl-5 text-sm text-red-700 dark:text-red-300 space-y-1">
                {preview.capacity.mismatches.map((m) => <li key={m.vehicleType}>{mismatchText(m)}</li>)}
              </ul>
              <p className="text-sm text-red-700 dark:text-red-300 mt-2">
                If this was a mistake, press <b>Keep editing</b> and fix the slot counts. If your parking really has changed, confirm below.
              </p>
              <label className="mt-3 flex items-start gap-2 text-sm font-semibold text-gray-900 dark:text-white cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-teal-600" checked={confirmCapacity} onChange={(e) => setConfirmCapacity(e.target.checked)} />
                <span>
                  Yes, change my registered capacity to match this layout
                  ({preview.capacity.mismatches.map((m) => `${m.vehicleType === 'all' ? 'total' : VEHICLE_LABEL[m.vehicleType as keyof typeof VEHICLE_LABEL]} ${m.registered} → ${m.designed}`).join(', ')})
                </span>
              </label>
            </div>
          )}

          {!preview.problems.length && !preview.conflicts.length && !capacityMismatch && (
            <div className="p-4 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
              <p className="font-bold text-green-800 dark:text-green-300 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Ready to publish</p>
              <p className="text-sm text-green-800 dark:text-green-300 mt-1">
                {preview.total} slots · {preview.added} new · {preview.removed} removed
              </p>
              <p className="text-sm text-green-800 dark:text-green-300">
                {Object.entries(preview.totals).filter(([, n]) => n > 0).map(([k, n]) => `${n} × ${VEHICLE_LABEL[k as keyof typeof VEHICLE_LABEL]}`).join(' · ')}
              </p>
              <p className="text-xs text-green-700 dark:text-green-400 mt-2">Your parking capacity will be updated to match these slots.</p>
            </div>
          )}

          <div>
            <p className="font-bold text-gray-900 dark:text-white mb-2">How should slots be given to customers?</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {([
                ['manual', 'Customers choose', 'Buyers see the map and pick a free slot. If they skip it, we pick one.'],
                ['auto', 'Assign automatically', 'We give every booking the nearest free slot.'],
              ] as const).map(([v, t, d]) => (
                <button key={v} onClick={() => setMode(v)}
                  className={`text-left p-3 rounded-xl border-2 ${mode === v ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
                  <span className="block font-bold text-gray-900 dark:text-white">{t}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">{d}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function CapacityTable({ check }: { check: CapacityCheck }) {
  const types = (['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const).filter(
    (t) => check.designed[t] || check.registered[t]
  );
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
          <tr>
            <th className="text-left font-semibold px-3 py-2">Vehicle type</th>
            <th className="text-right font-semibold px-3 py-2">Registered</th>
            <th className="text-right font-semibold px-3 py-2">In layout</th>
            <th className="text-right font-semibold px-3 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {check.registered.perType ? types.map((t) => {
            const reg = check.registered[t];
            const d = check.designed[t];
            const ok = reg === d;
            return (
              <tr key={t} className="border-t border-gray-100 dark:border-gray-800">
                <td className="px-3 py-2 font-semibold text-gray-900 dark:text-white">
                  <span className="inline-block h-3 w-3 rounded mr-2 align-middle" style={{ background: VEHICLE_COLORS[t].fill, border: `2px solid ${VEHICLE_COLORS[t].stroke}` }} />
                  {VEHICLE_LABEL[t]}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{reg}</td>
                <td className={`px-3 py-2 text-right tabular-nums font-bold ${ok ? 'text-green-700 dark:text-green-400' : 'text-red-600'}`}>{d}</td>
                <td className="px-3 py-2 text-right text-xs font-semibold">{ok ? '✓' : d > reg ? `+${d - reg}` : `${d - reg}`}</td>
              </tr>
            );
          }) : (
            <tr className="border-t border-gray-100 dark:border-gray-800">
              <td className="px-3 py-2 font-semibold">All vehicles</td>
              <td className="px-3 py-2 text-right tabular-nums">{check.registered.total}</td>
              <td className={`px-3 py-2 text-right tabular-nums font-bold ${check.registered.total === check.designed.total ? 'text-green-700' : 'text-red-600'}`}>{check.designed.total}</td>
              <td className="px-3 py-2 text-right text-xs font-semibold">{check.registered.total === check.designed.total ? '✓' : check.designed.total - check.registered.total}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
