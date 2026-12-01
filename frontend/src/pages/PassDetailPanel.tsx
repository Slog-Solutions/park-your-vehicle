import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle, ArrowLeft, Car, Clock, Eye, EyeOff,
  LogIn, LogOut, QrCode, RefreshCw, ScanLine, Timer, Wallet,
} from 'lucide-react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { capitalize, fmtAddress, getStatusColor, getStatusLabel, UserPassSummary } from './passShared';
import { classifyCashfreeCheckoutResult, openCashfreeCheckout } from '../utils/cashfree';

function StatusDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold"
      style={{ color, background: `${color}1a`, border: `1px solid ${color}40` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

const API_BASE = import.meta.env.VITE_BASE_URL ?? '';
const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY ?? '';
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// ── Types ─────────────────────────────────────────────────────────────────────

interface PassUsageEntry {
  id: string;
  checkInTime: string;
  checkOutTime?: string | null;
}

interface UserPassDetail {
  bookingId: string;
  passCode: string;
  passType: string;
  validFrom: string;
  validTill: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  isActive: boolean;
  isCurrentlyParked: boolean;
  totalEntries: number;
  totalPrice: number;
  baseAmount: number;
  vehicleNumber: string;
  vehicleType: string;
  parking: {
    id: string;
    title: string;
    address: string;
    discountedPrice: number;
  };
  history: PassUsageEntry[];
}

interface PassSocketUpdate {
  bookingId: string;
  isCurrentlyParked: boolean;
  totalEntries?: number;
  lastEntry?: PassUsageEntry | null;
  type: 'checkin' | 'checkout' | 'unknown';
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDateTime(iso: string) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function prettyVehicleType(v: string) {
  switch (v) {
    case 'twoWheeler': return 'Two Wheeler';
    case 'fourWheeler': return 'Four Wheeler';
    case 'heavyWheeler': return 'Heavy Wheeler';
    default: return capitalize(v);
  }
}

function mergeSocketUpdate(pass: UserPassDetail, update: PassSocketUpdate): UserPassDetail {
  const history = [...pass.history];
  const lastEntry = update.lastEntry;

  if (lastEntry) {
    if (update.type === 'checkin') {
      const sameIdx = history.findIndex((e) => e.id === lastEntry.id);
      if (sameIdx >= 0) history[sameIdx] = lastEntry;
      else history.push(lastEntry);
    } else if (update.type === 'checkout') {
      let idx = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].id === lastEntry.id) { idx = i; break; }
      }
      if (idx >= 0) history[idx] = { ...history[idx], checkOutTime: lastEntry.checkOutTime };
      else if (history.length > 0) {
        history[history.length - 1] = { ...history[history.length - 1], checkOutTime: lastEntry.checkOutTime };
      }
    }
  }

  return {
    ...pass,
    isCurrentlyParked: update.isCurrentlyParked,
    totalEntries: update.totalEntries ?? pass.totalEntries,
    history,
  };
}

async function loadRazorpayScript() {
  return new Promise<void>((resolve, reject) => {
    if ((window as any).Razorpay) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Razorpay'));
    document.body.appendChild(s);
  });
}

// ── Section card wrapper ──────────────────────────────────────────────────────

function SectionCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] bg-white shadow-[0_3px_10px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
      <div className="flex items-center gap-2 border-b border-[#F0F0F5] bg-[#F9FAFB] px-4 py-3">
        <span className="h-3 w-0.5 rounded-full bg-[#6366F1]" />
        <p className="text-[10px] font-extrabold uppercase tracking-[1.2px] text-[#9CA3AF]">{label}</p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function DetailRow({
  icon: Icon, label, value, isLast = false,
}: {
  icon: React.ElementType; label: string; value: string; isLast?: boolean;
}) {
  return (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#6366F1]/[0.08]">
          <Icon size={15} className="text-[#6366F1]" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.7px] text-[#9CA3AF]">{label}</p>
          <p className="mt-0.5 text-[13px] font-bold leading-snug text-[#1C1C2E]">{value}</p>
        </div>
      </div>
      {!isLast && <div className="my-2.5 h-px bg-[#F4F4F8]" />}
    </>
  );
}

// ── Pass code card ────────────────────────────────────────────────────────────

function PassCodeCard({ passCode }: { passCode: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <SectionCard label="Pass Code">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#6366F1]/[0.08]">
          <ScanLine size={20} className="text-[#6366F1]" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.5px] text-[#9CA3AF]">
            Check-in / Check-out Code
          </p>
          <p className="mt-1 text-xl font-black tracking-[3px] text-[#1C1C2E]">
            {visible ? passCode : '••••••••'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="flex items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-bold text-[#6366F1] transition hover:bg-[#6366F1]/10"
        >
          {visible ? <EyeOff size={14} /> : <Eye size={14} />}
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </SectionCard>
  );
}

// ── Usage snapshot ────────────────────────────────────────────────────────────

function UsageTile({
  icon: Icon, iconColor, iconBg, value, label,
}: {
  icon: React.ElementType; iconColor: string; iconBg: string; value: string; label: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1.5">
      <span
        className="flex h-9 w-9 items-center justify-center rounded-[10px]"
        style={{ background: iconBg, color: iconColor }}
      >
        <Icon size={16} />
      </span>
      <p className="text-base font-black text-[#1C1C2E]">{value}</p>
      <p className="text-[10px] font-semibold text-[#9CA3AF]">{label}</p>
    </div>
  );
}

function UsageCard({ pass }: { pass: UserPassDetail }) {
  const daysLeft = Math.max(0, Math.ceil((new Date(pass.validTill).getTime() - Date.now()) / 86400000));
  return (
    <SectionCard label="Usage Snapshot">
      <div className="flex items-center divide-x divide-[#F0F0F5]">
        <UsageTile
          icon={LogIn} iconColor="#6366F1" iconBg="rgba(99,102,241,0.1)"
          value={String(pass.totalEntries)} label="Total Entries"
        />
        <UsageTile
          icon={Timer} iconColor="#10B981" iconBg="#ECFDF5"
          value={String(daysLeft)} label="Days Remaining"
        />
        <UsageTile
          icon={pass.isCurrentlyParked ? Car : LogOut}
          iconColor={pass.isCurrentlyParked ? '#10B981' : '#6B7280'}
          iconBg={pass.isCurrentlyParked ? '#ECFDF5' : '#F3F4F6'}
          value={pass.isCurrentlyParked ? 'In' : 'Out'}
          label="Current Status"
        />
      </div>
    </SectionCard>
  );
}

// ── Entry history ─────────────────────────────────────────────────────────────

function HistoryTile({ entry }: { entry: PassUsageEntry }) {
  const hasOut = !!entry.checkOutTime;
  return (
    <div className="flex items-center gap-3 rounded-[14px] border border-[#EEEFF2] bg-[#F6F7F9] px-3.5 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#6366F1]/[0.09]">
        <QrCode size={16} className="text-[#6366F1]" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <LogIn size={10} className="text-[#6366F1]/65 shrink-0" />
          <p className="text-xs font-bold text-[#1C1C2E]">{fmtDateTime(entry.checkInTime)}</p>
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <LogOut size={10} className="text-[#0D9488]/70 shrink-0" />
          <p className={`text-[11px] font-medium ${hasOut ? 'text-[#6B7280]' : 'text-[#F59E0B]'}`}>
            {hasOut ? fmtDateTime(entry.checkOutTime!) : 'Checkout pending'}
          </p>
        </div>
      </div>
      {!hasOut && (
        <span className="shrink-0 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[9px] font-extrabold text-[#D97706]">
          In Progress
        </span>
      )}
    </div>
  );
}

function HistoryCard({ history }: { history: PassUsageEntry[] }) {
  return (
    <SectionCard label="Entry History">
      {history.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-[#EEEFF2] bg-[#F6F7F9] py-5">
          <Clock size={26} className="text-[#D1D5DB]" />
          <p className="text-[13px] font-semibold text-[#9CA3AF]">No check-in activity yet</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {history.map((entry) => <HistoryTile key={entry.id || entry.checkInTime} entry={entry} />)}
        </div>
      )}
    </SectionCard>
  );
}

// ── Gradient detail header ────────────────────────────────────────────────────

function DetailHeader({
  pass, onBack,
}: {
  pass: UserPassDetail | null; onBack: () => void;
}) {
  const sc = pass ? getStatusColor(pass.status, pass.isActive, pass.isCurrentlyParked) : '#6366F1';
  const sl = pass ? getStatusLabel(pass.status, pass.isActive, pass.isCurrentlyParked) : '';
  const isPaid = pass ? (pass.paymentStatus || '').toLowerCase() === 'paid' : false;

  return (
    <div
      className="relative shrink-0 overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}
    >
      <div className="pointer-events-none absolute -right-6 -top-8 h-36 w-36 rounded-full bg-white/[0.06]" />
      <div className="pointer-events-none absolute -bottom-4 left-16 h-20 w-20 rounded-full bg-white/[0.04]" />
      <div className="relative px-5 pb-5 pt-12">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/25 bg-white/15 text-white transition hover:bg-white/20"
          >
            <ArrowLeft size={15} />
          </button>
          <div className="flex-1 min-w-0">
            <p className="truncate text-lg font-black leading-tight text-white">
              {pass?.parking.title ?? 'Pass Detail'}
            </p>
            {pass && (
              <p className="mt-0.5 truncate text-[11px] text-white/72">{fmtAddress(pass.parking.address)}</p>
            )}
          </div>
        </div>

        {pass && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <StatusDot color={sc} label={sl} />
            <span className="inline-flex items-center rounded-full border border-white/25 bg-white/16 px-2.5 py-1 text-[11px] font-bold text-white">
              {capitalize(pass.passType)}
            </span>
            <span
              className="inline-flex items-center rounded-full border border-white/25 px-2.5 py-1 text-[11px] font-extrabold text-white"
              style={{ background: isPaid ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.22)' }}
            >
              {isPaid ? 'Paid' : 'Unpaid'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  bookingId: string;
  summary: UserPassSummary;
  onBack: () => void;
  onPassUpdated: (bookingId: string, updates: Partial<UserPassSummary>) => void;
  onPaymentDone: () => void;
}

function normalizePassDetail(raw: any, summary: UserPassSummary): UserPassDetail {
  const payment = raw?.payment || {};
  const usage = raw?.usage || {};
  const parking = raw?.parking || raw?.parkingSpace || summary.parking || {};
  const history = usage.history || raw?.history || raw?.passUsage || [];

  return {
    bookingId: String(raw?.bookingId || raw?._id || summary.bookingId || ''),
    passCode: raw?.passCode || summary.passCode || '',
    passType: raw?.passType || summary.passType || '',
    validFrom: raw?.validFrom || raw?.passStart || summary.validFrom || '',
    validTill: raw?.validTill || raw?.passEnd || summary.validTill || '',
    status: raw?.status || summary.status || '',
    paymentStatus: raw?.paymentStatus || payment.status || summary.paymentStatus || 'unpaid',
    paymentMethod: raw?.paymentMethod || payment.method || summary.paymentMethod || '',
    isActive: Boolean(raw?.isActive ?? raw?.isCurrentlyParked ?? summary.isActive),
    isCurrentlyParked: Boolean(raw?.isCurrentlyParked ?? raw?.isActive ?? summary.isCurrentlyParked),
    totalEntries: Number(raw?.totalEntries ?? usage.totalEntries ?? history.length ?? summary.totalEntries ?? 0),
    totalPrice: Number(raw?.totalPrice ?? payment.amount ?? summary.totalPrice ?? 0),
    baseAmount: Number(raw?.baseAmount ?? payment.amount ?? summary.baseAmount ?? 0),
    vehicleNumber: raw?.vehicleNumber || summary.vehicleNumber || '',
    vehicleType: raw?.vehicleType || summary.vehicleType || '',
    parking: {
      id: String(parking?.id || parking?._id || ''),
      title: parking?.title || summary.parking?.title || 'Parking Pass',
      address: parking?.address || summary.parking?.address || '',
      discountedPrice: Number(parking?.discountedPrice ?? summary.parking?.discountedPrice ?? payment.amount ?? 0),
    },
    history,
  };
}

export default function PassDetailPanel({
  bookingId, summary, onBack, onPassUpdated, onPaymentDone,
}: Props) {
  const [pass, setPass] = useState<UserPassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const socket = useSocket();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (mounted.current) { setLoading(true); setError(null); }
    try {
      const { data } = await axios.get<UserPassDetail>(`${API_BASE}/api/booking/user-pass-details/${bookingId}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (mounted.current) setPass(normalizePassDetail(data, summary));
    } catch (err: any) {
      if (mounted.current) setError(err?.response?.data?.message ?? 'Unable to load pass details.');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [bookingId, summary]);

  useEffect(() => { load(); }, [load]);

  // Socket: real-time pass updates
  useEffect(() => {
    if (!socket) return;
    const handler = (data: PassSocketUpdate) => {
      if (!mounted.current || data.bookingId !== bookingId) return;
      setPass((prev) => prev ? mergeSocketUpdate(prev, data) : prev);
      onPassUpdated(bookingId, {
        isCurrentlyParked: data.isCurrentlyParked,
        totalEntries: data.totalEntries,
      });
    };
    socket.on('pass-update', handler);
    return () => socket.off('pass-update', handler);
  }, [socket, bookingId, onPassUpdated]);

  const processPassPayment = useCallback(async (preferredGateway: 'razorpay' | 'cashfree') => {
    if (!pass || paying) return;
    const amount = pass.totalPrice > 0
      ? pass.totalPrice
      : (pass.baseAmount > 0 ? pass.baseAmount : pass.parking.discountedPrice);
    const amountInPaise = Math.round(amount * 100);
    const tokenHeader = { Authorization: `Bearer ${localStorage.getItem('token')}` };

    const launchRazorpay = async (isFailover = false): Promise<void> => {
      const { data } = await axios.post<any>(
        `${API_BASE}/api/payment/initiate-payment`,
        { bookingId, amount: amountInPaise, isPaise: true, isFailover },
        { headers: tokenHeader },
      );

      if (data?.gatewayRedirect === 'cashfree') {
        if (!isFailover) {
          if (data?.message) alert(data.message);
          return launchCashfree(true);
        }
        throw new Error(data?.message || 'Payment gateways are temporarily unavailable.');
      }

      await loadRazorpayScript();

      const options = {
        key: RZP_KEY,
        amount: data.amount,
        currency: 'INR',
        order_id: data.orderId,
        name: pass.parking.title,
        description: `${capitalize(pass.passType)} Pass`,
        handler: async (response: any) => {
          try {
            await axios.post(
              `${API_BASE}/api/payment/verify-payment`,
              {
                bookingId,
                razorpay_order_id: data.orderId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              { headers: tokenHeader },
            );
            onPaymentDone();
          } catch {
            alert('Payment verification failed. Please contact support.');
          }
        },
        prefill: { name: 'ParkYourVehicle', email: '', contact: '' },
        theme: { color: '#6366F1' },
      };

      new (window as any).Razorpay(options).open();
    };

    const launchCashfree = async (isFailover = false): Promise<void> => {
      const { data } = await axios.post<any>(
        `${API_BASE}/api/payment/cashfree-initiate`,
        { bookingId, amount: amountInPaise, isPaise: true, isFailover },
        { headers: tokenHeader },
      );

      if (data?.gatewayRedirect === 'razorpay') {
        if (!isFailover) {
          if (data?.message) alert(data.message);
          return launchRazorpay(true);
        }
        throw new Error(data?.message || 'Payment gateways are temporarily unavailable.');
      }

      if (!data.success || !data.paymentSessionId) {
        throw new Error(data.message || 'Failed to initiate Cashfree payment');
      }

      const cfResult = await openCashfreeCheckout(data.paymentSessionId, data.cashfreeMode);
      const outcome = classifyCashfreeCheckoutResult(cfResult);

      if (outcome.status === 'redirect' || outcome.status === 'cancelled') {
        return;
      }
      if (outcome.status === 'error') {
        throw new Error(outcome.message);
      }

      await axios.post(
        `${API_BASE}/api/payment/cashfree-verify`,
        { bookingId, orderId: data.orderId },
        { headers: tokenHeader },
      );
      onPaymentDone();
    };

    setPaying(true);
    try {
      if (preferredGateway === 'cashfree') {
        await launchCashfree(false);
      } else {
        await launchRazorpay(false);
      }
    } catch (err: any) {
      alert(
        err?.response?.data?.message ??
          err?.message ??
          (preferredGateway === 'cashfree'
            ? 'Payment incomplete or verification pending.'
            : 'Failed to initiate payment. Please try again.'),
      );
    } finally {
      if (mounted.current) setPaying(false);
    }
  }, [pass, paying, bookingId, onPaymentDone]);

  const handlePayNow = useCallback(() => processPassPayment('razorpay'), [processPassPayment]);

  const handlePayViaCashfree = useCallback(() => processPassPayment('cashfree'), [processPassPayment]);

  const isPaid = pass
    ? (pass.paymentStatus || '').toLowerCase() === 'paid'
    : (summary.paymentStatus || '').toLowerCase() === 'paid';

  return (
    <motion.div
      className="absolute inset-0 z-10 flex flex-col bg-[#F2F4F8]"
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ duration: 0.36, ease: EASE }}
    >
      <DetailHeader pass={pass} onBack={onBack} />

      <div className="flex flex-1 flex-col overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-28 animate-pulse rounded-[18px] bg-[#EEEFF4]" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
                <AlertCircle size={28} className="text-red-500" />
              </span>
              <p className="text-sm font-semibold text-[#6B7280]">{error}</p>
              <button
                type="button"
                onClick={load}
                className="mt-1 flex items-center gap-2 rounded-xl bg-[#6366F1] px-6 py-2.5 text-sm font-bold text-white"
              >
                <RefreshCw size={14} /> Try Again
              </button>
            </div>
          </div>
        ) : pass ? (
          <div className="space-y-3.5 p-4 pb-8">
            {/* Overview */}
            <SectionCard label="Pass Overview">
              <DetailRow icon={LogIn} label="Valid From" value={fmtDateTime(pass.validFrom)} />
              <DetailRow icon={LogOut} label="Valid Till" value={fmtDateTime(pass.validTill)} />
              {pass.vehicleNumber && (
                <DetailRow
                  icon={Car} label="Vehicle"
                  value={`${pass.vehicleNumber} · ${prettyVehicleType(pass.vehicleType)}`}
                  isLast
                />
              )}
              {!pass.vehicleNumber && <DetailRow icon={Car} label="Vehicle" value="—" isLast />}
            </SectionCard>

            {/* Pass code */}
            <PassCodeCard passCode={pass.passCode} />

            {/* Usage snapshot */}
            <UsageCard pass={pass} />

            {/* History */}
            <HistoryCard history={pass.history} />

            {/* Pay Now Options */}
            {!isPaid && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handlePayNow}
                  disabled={paying}
                  className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#6366F1] text-[13px] font-extrabold text-white transition hover:bg-[#4F46E5] active:scale-[0.98] disabled:opacity-60"
                >
                  <Wallet size={16} />
                  {paying ? 'Processing…' : 'Pay via Razorpay'}
                </button>
                <button
                  type="button"
                  onClick={handlePayViaCashfree}
                  disabled={paying}
                  className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#0284C7] text-[13px] font-extrabold text-white transition hover:bg-[#0369A1] active:scale-[0.98] disabled:opacity-60"
                >
                  <Wallet size={16} />
                  {paying ? 'Processing…' : 'Pay via Cashfree'}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}
