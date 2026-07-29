import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ArrowLeft, MapPin, RefreshCw, Tag, Ticket, Wallet } from 'lucide-react';
import axios from 'axios';
import PassDetailPanel from '@/pages/PassDetailPanel';
import { capitalize, fmtAddress, fmtDate, getStatusLabel, UserPassSummary } from '@/pages/passShared';

const API_BASE = import.meta.env.VITE_BASE_URL ?? '';
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function PayBadge({ isPaid }: { isPaid: boolean }) {
  const color  = isPaid ? '#0F9F6E' : '#DC2626';
  const bg     = isPaid ? '#EAFBF3' : '#FEF2F2';
  const border = isPaid ? '#D6F5E6' : '#FECACA';
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold"
      style={{ color, background: bg, border: `1px solid ${border}` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {isPaid ? 'Paid' : 'Unpaid'}
    </span>
  );
}

function StatusDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold"
      style={{ color, background: `${color}1a`, border: `1px solid ${color}40` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

function PassCard({ pass, onTap }: { pass: UserPassSummary; onTap: () => void }) {
  const isPaid = (pass.paymentStatus || '').toLowerCase() === 'paid';
  const sc = pass.isCurrentlyParked ? '#0F9F6E' : '#DC2637';
  const sl = getStatusLabel(pass.status, pass.isActive, pass.isCurrentlyParked);
  const passTypeLabel = pass.passType.toLowerCase().startsWith('week')
    ? 'Week'
    : pass.passType.toLowerCase().startsWith('month')
      ? 'Month'
      : capitalize(pass.passType);

  return (
    <motion.button type="button" onClick={onTap}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: EASE }}
      className="w-full overflow-hidden rounded-[18px] bg-white text-left shadow-[0_10px_26px_rgba(20,20,35,0.05)] ring-1 ring-black/[0.03] active:scale-[0.99]">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F3]">
            <Tag size={18} className="text-[#DC2637]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-black leading-tight text-[#1C1C2E]">{pass.parking.title}</p>
            <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#A1A5B3]">
              <MapPin size={9} /><span className="truncate">{fmtAddress(pass.parking.address)}</span>
            </p>
          </div>
          <PayBadge isPaid={isPaid} />
        </div>
        <div className="my-4 h-px bg-[#F4F4F8]" />
        <div className="flex items-center rounded-[14px] border border-[#F0E7EA] bg-[#FAFAFD] px-3.5 py-3">
          <div className="flex-1">
            <p className="text-[8px] font-black uppercase tracking-wider text-[#DC2637]/50">From</p>
            <p className="mt-1 text-[13px] font-black text-[#1C1C2E]">{fmtDate(pass.validFrom)}</p>
          </div>
          <span className="rounded-full bg-[#FFF1F3] px-3 py-1 text-[10px] font-extrabold text-[#DC2637]">
            {passTypeLabel}
          </span>
          <div className="flex-1 text-right">
            <p className="text-[8px] font-black uppercase tracking-wider text-[#0F9F6E]/60">To</p>
            <p className="mt-1 text-[13px] font-black text-[#1C1C2E]">{fmtDate(pass.validTill)}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <StatusDot color={sc} label={sl} />
          <span className="rounded-full bg-[#F4F5F8] px-2.5 py-1 text-[10px] font-extrabold text-[#8B90A0]">
            {pass.totalEntries} {pass.totalEntries === 1 ? 'entry' : 'entries'}
          </span>
        </div>
        {!isPaid && (
          <div className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#DC2637] text-sm font-extrabold text-white">
            <Wallet size={14} /> Pay Now
          </div>
        )}
      </div>
    </motion.button>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3.5 p-4">
      {[1, 2, 3].map((k) => <div key={k} className="h-44 animate-pulse rounded-[20px] bg-[#EEEFF4]" />)}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
          <AlertCircle size={28} className="text-red-500" />
        </span>
        <p className="text-sm font-semibold text-[#6B7280]">{message}</p>
        <button type="button" onClick={onRetry}
          className="mt-1 flex items-center gap-2 rounded-xl bg-[#DC2637] px-6 py-2.5 text-sm font-bold text-white">
          <RefreshCw size={14} /> Try Again
        </button>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#FFF1F3]">
          <Ticket size={30} className="text-[#DC2637]" />
        </span>
        <p className="text-lg font-black text-[#1C1C2E]">No passes yet</p>
        <p className="max-w-xs text-[13px] leading-relaxed text-[#9CA3AF]">
          When you book a weekly or monthly pass it will appear here with payment status and entry history.
        </p>
      </div>
    </div>
  );
}

interface Props { isOpen: boolean; onClose: () => void; }

function normalizePass(raw: any): UserPassSummary {
  const payment = raw?.payment || {};
  const parking = raw?.parking || raw?.parkingSpace || {};
  const entries = raw?.usage?.history || raw?.history || raw?.passUsage || [];

  return {
    bookingId: String(raw?.bookingId || raw?._id || ''),
    passCode: raw?.passCode || '',
    passType: raw?.passType || '',
    validFrom: raw?.validFrom || raw?.passStart || '',
    validTill: raw?.validTill || raw?.passEnd || '',
    status: raw?.status || '',
    paymentStatus: raw?.paymentStatus || payment.status || 'unpaid',
    paymentMethod: raw?.paymentMethod || payment.method || '',
    isActive: Boolean(raw?.isActive ?? raw?.isCurrentlyParked),
    isCurrentlyParked: Boolean(raw?.isCurrentlyParked ?? raw?.isActive),
    vehicleNumber: raw?.vehicleNumber || '',
    vehicleType: raw?.vehicleType || '',
    totalEntries: Number(raw?.totalEntries ?? raw?.usage?.totalEntries ?? entries.length ?? 0),
    totalPrice: Number(raw?.totalPrice ?? payment.amount ?? 0),
    baseAmount: Number(raw?.baseAmount ?? payment.amount ?? 0),
    parking: {
      id: String(parking?.id || parking?._id || ''),
      title: parking?.title || 'Parking Pass',
      address: parking?.address || '',
      discountedPrice: Number(parking?.discountedPrice ?? payment.amount ?? raw?.totalPrice ?? 0),
    },
  };
}

export default function PassesOverlay({ isOpen, onClose }: Props) {
  const [passes, setPasses] = useState<UserPassSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPass, setSelectedPass] = useState<UserPassSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await axios.get<{ passes: UserPassSummary[] }>(
        `${API_BASE}/api/booking/get-user-pass`,
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      );
      setPasses(Array.isArray(data?.passes) ? data.passes.map(normalizePass) : []);
    } catch (err: any) {
      const message = err?.response?.data?.message ?? 'Unable to load passes right now.';
      if (err?.response?.status === 404 && /no passes/i.test(message)) {
        setPasses([]);
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) { setSelectedPass(null); load(); }
  }, [isOpen, load]);

  const handlePassUpdated = useCallback((bookingId: string, updates: Partial<UserPassSummary>) => {
    setPasses((prev) => prev.map((p) => (p.bookingId === bookingId ? { ...p, ...updates } : p)));
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[999] flex flex-col bg-[#F4F5F9]">
      <div className="relative shrink-0 overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}>
        <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-white/[0.08]" />
        <div className="pointer-events-none absolute -bottom-8 left-16 h-24 w-24 rounded-full bg-white/[0.04]" />
        <div className="relative px-5 pb-6 pt-10">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/20 bg-white/12 text-white">
              <ArrowLeft size={15} />
            </button>
            <h1 className="text-[22px] font-black tracking-tight text-white">My Passes</h1>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto">
        {loading ? <LoadingSkeleton />
          : error ? <ErrorState message={error} onRetry={load} />
          : passes.length === 0 ? <EmptyState />
          : (
            <div className="p-4">
              <div className="mb-4 flex items-center gap-2 rounded-[12px] border border-[#F0CED3] bg-[#FFF1F3] px-3.5 py-3">
                <Ticket size={15} className="text-[#B91C2B]" />
                <span className="text-[13px] font-extrabold text-[#B91C2B]">
                  {passes.length} {passes.length === 1 ? 'pass' : 'passes'} found
                </span>
              </div>
              <div className="space-y-3.5">
                {passes.map((pass) => (
                  <PassCard key={pass.bookingId} pass={pass} onTap={() => setSelectedPass(pass)} />
                ))}
              </div>
            </div>
          )}
      </div>

      <AnimatePresence>
        {selectedPass && (
          <PassDetailPanel
            bookingId={selectedPass.bookingId}
            summary={selectedPass}
            onBack={() => setSelectedPass(null)}
            onPassUpdated={handlePassUpdated}
            onPaymentDone={() => { setSelectedPass(null); load(); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
