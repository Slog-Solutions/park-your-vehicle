// frontend/src/pages/superadmin/RefundPolicy.tsx
//
// Admin page for the "Refund Policy" sidebar entry — previously dangling
// (no matching case in SuperAdminDashboard.tsx, so it silently fell
// through to PaymentDetail). Lets a super admin see and edit exactly what
// the revenue engine (backend/services/revenue.service.js,
// calculateCancellationBreakdown()) will do on a cancellation: which
// refund-percentage tier applies, which parts of what the customer paid
// are refundable, whether a flat fee is retained, and what the vendor
// ends up earning on a refunded booking.
//
// This replaces the old hardcoded "Cancellation & Refund Policy" card in
// PaymentManagementHub.tsx, which claimed 100/80/50/0% tiers against an
// engine actually running different numbers — this page is the single
// source of truth going forward, backed by the same RevenueConfig
// documents PaymentManagementHub's other tabs edit.
import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  MdOutlineAttachMoney,
  MdAdd,
  MdDeleteOutline,
  MdSave,
  MdRefresh,
  MdInfoOutline,
  MdWarningAmber,
} from 'react-icons/md';
import api from '../../utils/api';
import PageHeader from '../../components/superadmin/common/PageHeader';

// ── Types ────────────────────────────────────────────────────────────

type Scope = 'global' | 'vendor_type' | 'vendor' | 'parking_space';

interface Tier {
  hoursBeforeStart: number;
  refundPercent: number;
  platformRetainFee: number;
}

interface RefundableComponents {
  parkingRevenue: boolean;
  convenienceFee: boolean;
  handlingFee: boolean;
  bookingFee: boolean;
  gstOnParkingRevenue: boolean;
  gstOnPlatformFees: boolean;
}

interface CancellationRules {
  enabled: boolean;
  tiers: Tier[];
  noShowRefundPercent: number;
  refundableComponents: RefundableComponents;
  vendorEarningOnRefund: 'zero' | 'proportional';
}

interface Seller {
  _id: string;
  name: string;
  email: string;
}

interface Parking {
  _id: string;
  title: string;
  ownerName: string;
}

const DEFAULT_REFUNDABLE: RefundableComponents = {
  parkingRevenue: true,
  convenienceFee: false,
  handlingFee: false,
  bookingFee: false,
  gstOnParkingRevenue: true,
  gstOnPlatformFees: false,
};

const DEFAULT_RULES: CancellationRules = {
  enabled: true,
  tiers: [],
  noShowRefundPercent: 0,
  refundableComponents: DEFAULT_REFUNDABLE,
  vendorEarningOnRefund: 'zero',
};

const COMPONENT_LABELS: { key: keyof RefundableComponents; label: string }[] = [
  { key: 'parkingRevenue', label: 'Parking price' },
  { key: 'gstOnParkingRevenue', label: 'GST on parking price' },
  { key: 'convenienceFee', label: 'Convenience fee' },
  { key: 'handlingFee', label: 'Handling fee' },
  { key: 'bookingFee', label: 'Booking fee' },
  { key: 'gstOnPlatformFees', label: 'GST on platform fees' },
];

const emptyTier = (): Tier => ({ hoursBeforeStart: 24, refundPercent: 50, platformRetainFee: 0 });

export default function RefundPolicy() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [scope, setScope] = useState<Scope>('global');
  const [vendorType, setVendorType] = useState<'government' | 'private' | 'home'>('private');
  const [vendorId, setVendorId] = useState('');
  const [parkingSpaceId, setParkingSpaceId] = useState('');

  const [sellers, setSellers] = useState<Seller[]>([]);
  const [parkings, setParkings] = useState<Parking[]>([]);

  const [rules, setRules] = useState<CancellationRules>(DEFAULT_RULES);
  const [docExists, setDocExists] = useState(false);

  // Live preview inputs
  const [previewAmount, setPreviewAmount] = useState(1000);
  const [previewHours, setPreviewHours] = useState(30);
  const [previewNoShow, setPreviewNoShow] = useState(false);

  // ── Load dropdown targets once ──────────────────────────────────
  useEffect(() => {
    api.get('/admin/revenue-config/targets')
      .then((res: any) => {
        setSellers(res.data?.sellers || []);
        setParkings(res.data?.parkings || []);
      })
      .catch(() => {
        // Non-fatal — only the vendor/parking-space scope selectors need this.
      });
  }, []);

  // ── Load the config for the currently selected scope ────────────
  // Deliberately loads the EXACT document at this scope (not the merged
  //4-tier resolved config) — saving must only ever patch this scope's own
  // cancellationRules. Loading the merged/inherited view here would let an
  // admin "accidentally pin" values that were only ever inherited from a
  // lower tier the moment they hit Save without changing anything.
  const loadConfig = useCallback(async () => {
    if (scope === 'vendor_type' && !vendorType) return;
    if (scope === 'vendor' && !vendorId) return;
    if (scope === 'parking_space' && !parkingSpaceId) return;

    setLoading(true);
    try {
      const query: Record<string, string> = { scope };
      if (scope === 'vendor_type') query.vendorType = vendorType;
      if (scope === 'vendor') query.vendorId = vendorId;
      if (scope === 'parking_space') query.parkingSpaceId = parkingSpaceId;

      const res: any = await api.get('/admin/revenue-config', { params: query });
      const configs = res.data?.configs || [];
      const doc = configs.find((c: any) => c.scope === scope);

      if (doc?.cancellationRules) {
        const cr = doc.cancellationRules;
        setRules({
          enabled: cr.enabled ?? true,
          tiers: Array.isArray(cr.tiers) ? cr.tiers.map((t: any) => ({
            hoursBeforeStart: Number(t.hoursBeforeStart) || 0,
            refundPercent: Number(t.refundPercent) || 0,
            platformRetainFee: Number(t.platformRetainFee) || 0,
          })) : [],
          noShowRefundPercent: Number(cr.noShowRefundPercent) || 0,
          refundableComponents: { ...DEFAULT_REFUNDABLE, ...(cr.refundableComponents || {}) },
          vendorEarningOnRefund: cr.vendorEarningOnRefund === 'proportional' ? 'proportional' : 'zero',
        });
        setDocExists(true);
      } else {
        // No document (or no cancellationRules) at this exact scope yet —
        // this scope currently inherits from the tier below it. Start the
        // form blank rather than pre-filling with the inherited values.
        setRules(scope === 'global' ? { ...DEFAULT_RULES, tiers: [emptyTier()] } : { ...DEFAULT_RULES, tiers: [] });
        setDocExists(false);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load refund policy');
    } finally {
      setLoading(false);
    }
  }, [scope, vendorType, vendorId, parkingSpaceId]);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  // ── Save ──────────────────────────────────────────────────────────
  // Narrow payload — only scope selector fields + cancellationRules.
  // upsertRevenueConfig does a $set, so this patches ONLY refund policy on
  // the target document without touching commission/GST/fee settings that
  // PaymentManagementHub's other tabs own on the same document.
  const handleSave = async () => {
    // Basic sanity checks before hitting the server.
    for (const t of rules.tiers) {
      if (t.refundPercent < 0 || t.refundPercent > 100) {
        toast.error('Refund % must be between 0 and 100 on every tier');
        return;
      }
      if (t.hoursBeforeStart < 0) {
        toast.error('Hours-before-start cannot be negative');
        return;
      }
    }
    const hoursSeen = new Set<number>();
    for (const t of rules.tiers) {
      if (hoursSeen.has(t.hoursBeforeStart)) {
        toast.error(`Duplicate tier boundary: ${t.hoursBeforeStart}h — each tier needs a distinct hours-before-start value`);
        return;
      }
      hoursSeen.add(t.hoursBeforeStart);
    }

    setSaving(true);
    try {
      const payload: any = {
        scope,
        cancellationRules: {
          enabled: rules.enabled,
          // Sort ascending by hoursBeforeStart to match exactly how
          // calculateCancellationBreakdown() resolves tiers (it re-sorts
          // defensively too, but keeping storage order consistent with
          // resolution order makes the table read top-to-bottom correctly).
          tiers: [...rules.tiers].sort((a, b) => a.hoursBeforeStart - b.hoursBeforeStart),
          noShowRefundPercent: rules.noShowRefundPercent,
          refundableComponents: rules.refundableComponents,
          vendorEarningOnRefund: rules.vendorEarningOnRefund,
        },
      };
      if (scope === 'vendor_type') payload.vendorType = vendorType;
      if (scope === 'vendor') payload.vendorId = vendorId;
      if (scope === 'parking_space') payload.parkingSpaceId = parkingSpaceId;

      const res: any = await api.post('/admin/revenue-config', payload);
      toast.success(res.data?.message || 'Refund policy saved');
      setDocExists(true);
      loadConfig();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save refund policy');
    } finally {
      setSaving(false);
    }
  };

  // ── Tier editing helpers ─────────────────────────────────────────
  const updateTier = (idx: number, patch: Partial<Tier>) => {
    setRules((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t, i) => (i === idx ? { ...t, ...patch } : t)),
    }));
  };
  const removeTier = (idx: number) => {
    setRules((prev) => ({ ...prev, tiers: prev.tiers.filter((_, i) => i !== idx) }));
  };
  const addTier = () => {
    setRules((prev) => {
      const maxHours = prev.tiers.reduce((m, t) => Math.max(m, t.hoursBeforeStart), 0);
      return { ...prev, tiers: [...prev.tiers, { ...emptyTier(), hoursBeforeStart: maxHours + 24 }] };
    });
  };

  // ── Live preview — mirrors calculateCancellationBreakdown()'s tier
  //    resolution + refundable-base math client-side against the
  //    UNSAVED form state, so an admin can experiment before saving. ──
  const sortedTiers = [...rules.tiers].sort((a, b) => a.hoursBeforeStart - b.hoursBeforeStart);
  let resolvedPercent = 0;
  let resolvedRetainFee = 0;
  let matchedTierLabel = 'No tier matched — 0% refund';
  if (!rules.enabled) {
    matchedTierLabel = 'Cancellation policy disabled — no refund';
  } else if (previewNoShow) {
    resolvedPercent = rules.noShowRefundPercent;
    matchedTierLabel = `No-show rule — ${rules.noShowRefundPercent}% refund`;
  } else {
    for (const t of sortedTiers) {
      if (previewHours <= t.hoursBeforeStart) {
        resolvedPercent = t.refundPercent;
        resolvedRetainFee = t.platformRetainFee || 0;
        matchedTierLabel = `Cancelled ${previewHours}h before start → matches "${t.hoursBeforeStart}h" tier`;
        break;
      }
    }
    if (sortedTiers.length > 0 && previewHours > sortedTiers[sortedTiers.length - 1].hoursBeforeStart) {
      const last = sortedTiers[sortedTiers.length - 1];
      resolvedPercent = last.refundPercent;
      resolvedRetainFee = last.platformRetainFee || 0;
      matchedTierLabel = `Cancelled ${previewHours}h before start → beyond all tiers, uses most generous ("${last.hoursBeforeStart}h") tier`;
    }
  }

  // Refundable base assumes, for this illustrative preview, that the
  // whole preview amount is "parking price" (there's no real booking to
  // read a financialBreakdown component split from) — it demonstrates the
  // refundable-components toggle's effect on the refund %, not an exact
  // reproduction of a real booking's math.
  const refundableBase = rules.refundableComponents.parkingRevenue ? previewAmount : 0;
  let previewRefund = Math.round((refundableBase * resolvedPercent) / 100 * 100) / 100;
  previewRefund = Math.max(0, previewRefund - resolvedRetainFee);
  previewRefund = Math.min(previewRefund, previewAmount);
  const previewRetained = Math.round((previewAmount - previewRefund) * 100) / 100;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refund Policy"
        subtitle="Configure cancellation refund tiers, what's refundable, and vendor earning on refund"
        icon={<MdOutlineAttachMoney className="text-2xl" />}
        badge={docExists ? 'CUSTOM' : 'INHERITED DEFAULT'}
        badgeColor={docExists ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-amber-100 text-amber-700 border-amber-200'}
      />

      {/* ── Scope selector ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">Scope</h3>
        <p className="mt-1 text-xs text-slate-500">
          Global is the platform-wide fallback. Overrides apply only to the specific vendor type,
          vendor, or parking space selected — they replace the whole refund policy group for that
          scope rather than merging field-by-field with the tier below it.
        </p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(['global', 'vendor_type', 'vendor', 'parking_space'] as Scope[]).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={`px-3 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                scope === s
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {s === 'global' ? 'Global Default'
                : s === 'vendor_type' ? 'Vendor Type'
                : s === 'vendor' ? 'Specific Vendor'
                : 'Specific Parking Space'}
            </button>
          ))}
        </div>

        {scope === 'vendor_type' && (
          <div className="mt-4">
            <label className="text-xs font-semibold text-slate-600">Vendor Type</label>
            <select
              value={vendorType}
              onChange={(e) => setVendorType(e.target.value as any)}
              className="mt-1 block w-full max-w-xs border rounded-lg px-3 py-2 text-sm"
            >
              <option value="government">Government</option>
              <option value="private">Private</option>
              <option value="home">Home Owner</option>
            </select>
          </div>
        )}
        {scope === 'vendor' && (
          <div className="mt-4">
            <label className="text-xs font-semibold text-slate-600">Vendor</label>
            <select
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="mt-1 block w-full max-w-md border rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Select a vendor…</option>
              {sellers.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.email})</option>
              ))}
            </select>
          </div>
        )}
        {scope === 'parking_space' && (
          <div className="mt-4">
            <label className="text-xs font-semibold text-slate-600">Parking Space</label>
            <select
              value={parkingSpaceId}
              onChange={(e) => setParkingSpaceId(e.target.value)}
              className="mt-1 block w-full max-w-md border rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Select a parking space…</option>
              {parkings.map((p) => (
                <option key={p._id} value={p._id}>{p.title} — {p.ownerName}</option>
              ))}
            </select>
          </div>
        )}

        {!docExists && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5">
            <MdInfoOutline className="text-amber-600 text-base flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800">
              {scope === 'global'
                ? 'No global refund policy saved yet — showing engine defaults. Edit and save to make it explicit.'
                : 'No override exists at this scope yet. It currently inherits the refund policy from the tier below it. Editing and saving here will create an override.'}
            </p>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading refund policy…
        </div>
      ) : (
        <>
          {/* ── Enabled + no-show ── */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Cancellation Refunds</h3>
                <p className="mt-1 text-xs text-slate-500">Turn off to make every cancellation at this scope non-refundable.</p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules.enabled}
                  onChange={(e) => setRules((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="w-4 h-4 rounded accent-purple-600"
                />
                <span className="text-sm font-semibold text-slate-700">{rules.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            <div className="mt-4 max-w-xs">
              <label className="text-xs font-semibold text-slate-600">No-Show Refund %</label>
              <p className="text-[11px] text-slate-400 mb-1">Applied instead of the time-based tiers when a booking is cancelled with reason "no_show".</p>
              <input
                type="number"
                min={0}
                max={100}
                value={rules.noShowRefundPercent}
                onChange={(e) => setRules((prev) => ({ ...prev, noShowRefundPercent: Number(e.target.value) }))}
                className="border rounded-lg px-3 py-2 text-sm w-full"
              />
            </div>
          </div>

          {/* ── Tiers ── */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Refund Tiers</h3>
                <p className="mt-1 text-xs text-slate-500">
                  "Hours before start" is how long before the booking's start time the customer cancels.
                  The first tier whose hours-before-start is ≥ the actual notice given applies; a cancellation
                  further out than every tier uses the most generous (highest hours) tier.
                </p>
              </div>
              <button
                onClick={addTier}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-purple-50 text-purple-700 text-xs font-semibold hover:bg-purple-100"
              >
                <MdAdd /> Add Tier
              </button>
            </div>

            {rules.tiers.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400 italic">No tiers configured — every cancellation refunds 0%.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-4">Hours Before Start (≤)</th>
                      <th className="py-2 pr-4">Refund %</th>
                      <th className="py-2 pr-4">Flat Retain Fee ₹</th>
                      <th className="py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...rules.tiers]
                      .map((t, originalIdx) => ({ t, originalIdx }))
                      .sort((a, b) => a.t.hoursBeforeStart - b.t.hoursBeforeStart)
                      .map(({ t, originalIdx }) => (
                        <tr key={originalIdx} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-4">
                            <input
                              type="number"
                              min={0}
                              value={t.hoursBeforeStart}
                              onChange={(e) => updateTier(originalIdx, { hoursBeforeStart: Number(e.target.value) })}
                              className="border rounded-lg px-2.5 py-1.5 text-sm w-28"
                            />
                          </td>
                          <td className="py-2 pr-4">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={t.refundPercent}
                              onChange={(e) => updateTier(originalIdx, { refundPercent: Number(e.target.value) })}
                              className="border rounded-lg px-2.5 py-1.5 text-sm w-24"
                            />
                          </td>
                          <td className="py-2 pr-4">
                            <input
                              type="number"
                              min={0}
                              value={t.platformRetainFee}
                              onChange={(e) => updateTier(originalIdx, { platformRetainFee: Number(e.target.value) })}
                              className="border rounded-lg px-2.5 py-1.5 text-sm w-28"
                            />
                          </td>
                          <td className="py-2">
                            <button
                              onClick={() => removeTier(originalIdx)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                              title="Remove tier"
                            >
                              <MdDeleteOutline />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── Refundable components ── */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900">What's Refundable</h3>
            <p className="mt-1 text-xs text-slate-500">
              The tier's refund % is applied only to the components checked below — not the full amount
              the customer paid. Unchecked components (typically convenience/handling fees) are always
              retained by the platform, regardless of tier.
            </p>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {COMPONENT_LABELS.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-100 cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={rules.refundableComponents[key]}
                    onChange={(e) => setRules((prev) => ({
                      ...prev,
                      refundableComponents: { ...prev.refundableComponents, [key]: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded accent-purple-600"
                  />
                  <span className="text-sm font-medium text-slate-700">{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* ── Vendor earning on refund ── */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900">Vendor Earning on Refund</h3>
            <p className="mt-1 text-xs text-slate-500">
              What the vendor (and platform commission) end up with on a booking that gets refunded.
            </p>
            <div className="mt-4 space-y-2">
              <label className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl border border-slate-100 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  checked={rules.vendorEarningOnRefund === 'zero'}
                  onChange={() => setRules((prev) => ({ ...prev, vendorEarningOnRefund: 'zero' }))}
                  className="mt-0.5 accent-purple-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Zero (recommended)</span>
                  <span className="block text-xs text-slate-500">Commission and vendor earning both become ₹0 on any refund, full or partial. Everything retained stays with the platform.</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl border border-slate-100 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  checked={rules.vendorEarningOnRefund === 'proportional'}
                  onChange={() => setRules((prev) => ({ ...prev, vendorEarningOnRefund: 'proportional' }))}
                  className="mt-0.5 accent-purple-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Proportional</span>
                  <span className="block text-xs text-slate-500">Commission and vendor earning are scaled down by whatever fraction of the original total ended up retained (not refunded).</span>
                </span>
              </label>
            </div>
          </div>

          {/* ── Live preview ── */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900">Preview</h3>
            <p className="mt-1 text-xs text-slate-500">
              Simulates the unsaved policy above against a hypothetical booking — save to apply it to real cancellations.
            </p>
            <div className="mt-4 flex flex-wrap gap-4 items-end">
              <div>
                <label className="text-xs font-semibold text-slate-600 block">Booking amount ₹</label>
                <input
                  type="number"
                  min={0}
                  value={previewAmount}
                  onChange={(e) => setPreviewAmount(Number(e.target.value))}
                  className="mt-1 border rounded-lg px-3 py-2 text-sm w-36"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block">Hours before start</label>
                <input
                  type="number"
                  min={0}
                  value={previewHours}
                  onChange={(e) => setPreviewHours(Number(e.target.value))}
                  disabled={previewNoShow}
                  className="mt-1 border rounded-lg px-3 py-2 text-sm w-36 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
              <label className="flex items-center gap-2 pb-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewNoShow}
                  onChange={(e) => setPreviewNoShow(e.target.checked)}
                  className="w-4 h-4 rounded accent-purple-600"
                />
                <span className="text-sm text-slate-700">Simulate as no-show instead</span>
              </label>
            </div>

            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600">
              {matchedTierLabel}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 text-xs font-medium">Refund %</div>
                <div className="font-bold text-slate-900">{resolvedPercent}%</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500 text-xs font-medium">Retain Fee</div>
                <div className="font-bold text-slate-900">₹{resolvedRetainFee.toFixed(2)}</div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                <div className="text-emerald-700 text-xs font-medium">Customer Gets Back</div>
                <div className="font-bold text-emerald-700">₹{previewRefund.toFixed(2)}</div>
              </div>
              <div className="bg-rose-50 p-3 rounded-xl border border-rose-200">
                <div className="text-rose-700 text-xs font-medium">Platform Retains</div>
                <div className="font-bold text-rose-700">₹{previewRetained.toFixed(2)}</div>
              </div>
            </div>
            <div className="mt-3 flex items-start gap-2 text-[11px] text-slate-400">
              <MdWarningAmber className="flex-shrink-0 mt-0.5" />
              <span>Illustrative only — assumes the full amount is parking price. A real booking's refundable base is computed from its own stored fee/GST breakdown.</span>
            </div>
          </div>

          {/* ── Save bar ── */}
          <div className="flex items-center justify-end gap-3 pb-6">
            <button
              onClick={loadConfig}
              disabled={loading || saving}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <MdRefresh /> Reload
            </button>
            <button
              onClick={handleSave}
              disabled={saving || (scope === 'vendor' && !vendorId) || (scope === 'parking_space' && !parkingSpaceId)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 disabled:opacity-50"
            >
              <MdSave /> {saving ? 'Saving…' : 'Save Refund Policy'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
