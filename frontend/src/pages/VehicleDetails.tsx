import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  MdArrowBackIosNew, MdDirectionsCar, MdTwoWheeler, MdLocalShipping,
  MdAddCircle, MdCheckCircle, MdAccessTime, MdCalendarToday, MdNumbers,
  MdVerified, MdPhone, MdShield, MdChevronRight, MdChevronLeft, MdDeleteOutline,
  MdConfirmationNumber,
} from 'react-icons/md';
import { FiMinus, FiPlus, FiInfo } from 'react-icons/fi';
import DatePicker from 'react-datepicker';
const ReactDatePicker = (DatePicker as any).default || DatePicker;
import 'react-datepicker/dist/react-datepicker.css';
import HoldModal from '@/components/parking/HoldModal';
import parkingService from '@/services/parking.service';
import { phoneSchema } from '@/schemas/index';
import { fastagMockService } from '@/services/fastagMockService';
import { toast } from 'react-toastify';

// ─── constants ────────────────────────────────────────────────────────────────

const RED       = '#DC2626';
const DARK      = '#1C1C2E';
const BG        = '#F2F4F8';
const BORDER    = '#E9EBF0';
const MUTED     = '#9CA3AF';

const SLAB_LABELS = ['0–2 hr', '2–5 hr', '5–12 hr', '12–24 hr', '> 24 hr'];
const SLAB_APPLY  = [2, 5, 12, 24, 25];          // hours to apply for each slab
const SLAB_MIN    = [2, 3, 6, 13, 25];            // exact-hour min
const SLAB_MAX    = [2, 5, 12, 24, 720];           // exact-hour max

// ─── helpers ──────────────────────────────────────────────────────────────────

function getVehicleType(v: any): 'two' | 'four' | 'heavy' {
  if (!v) return 'four'; // default when vehicle not yet selected
  const t = (v.vehicleType || v.model || '').toLowerCase();
  if (t.includes('two') || t.includes('2w') || t === '2-wheeler' || t.includes('bike') || t.includes('scooter') || t.includes('cycle')) return 'two';
  if (t.includes('heavy') || t.includes('hv') || t.includes('truck') || t.includes('bus')) return 'heavy';
  return 'four';
}

/** Maps any vehicle type string → the DB key used in pricing/vehicleSpots */
function normalizeVehicleType(v: any): 'twoWheeler' | 'fourWheeler' | 'heavyWheeler' {
  const raw = getVehicleType(v);
  if (raw === 'two') return 'twoWheeler';
  if (raw === 'heavy') return 'heavyWheeler';
  return 'fourWheeler';
}

function fmtDate(dateStr?: string) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear().toString().slice(-2)}`;
  } catch { return '—'; }
}

function shortenChassis(c?: string) {
  if (!c) return '—';
  return c.length <= 8 ? c : `${c.slice(0, 4)}…${c.slice(-3)}`;
}

function fmtDuration(ms: number) {
  const totalMins = Math.round(ms / 60000);
  if (totalMins < 60) return `${totalMins} min`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h} hr${h > 1 ? 's' : ''}`;
}

// ─── sub-components ───────────────────────────────────────────────────────────

function VehicleIcon({ vehicle, size = 36 }: { vehicle: any; size?: number }) {
  const type = getVehicleType(vehicle);
  const Icon = type === 'two' ? MdTwoWheeler : type === 'heavy' ? MdLocalShipping : MdDirectionsCar;
  return <Icon style={{ fontSize: size, color: '#CBCDD6' }} />;
}

function VehicleSelectCard({ vehicle, selected, onSelect, onDelete }: {
  vehicle: any; selected: boolean; onSelect: () => void; onDelete: (e: any) => void;
}) {
  return (
    <div
      onClick={onSelect}
      className={`relative rounded-[18px] overflow-hidden flex flex-col cursor-pointer transition-all bg-white dark:bg-slate-900 border ${
        selected ? 'border-red-600 shadow-[0_4px_16px_rgba(220,38,38,0.18)]' : 'border-slate-200 dark:border-slate-800 shadow-sm'
      }`}
    >
      <button
        onClick={onDelete}
        className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full flex items-center justify-center bg-white dark:bg-slate-800 shadow-md border border-slate-200 dark:border-slate-700"
      >
        <MdDeleteOutline className="text-[18px] text-red-600" />
      </button>

      {selected && (
        <div className="flex items-center justify-center gap-1 py-1.5 bg-red-600">
          <MdCheckCircle className="text-white text-[13px]" />
          <span className="text-white text-[11px] font-extrabold">Selected</span>
        </div>
      )}

      <div className="flex items-center justify-center py-4 bg-white dark:bg-slate-900">
        <VehicleIcon vehicle={vehicle} size={40} />
      </div>

      <p className="text-center text-[12px] font-black px-3 truncate text-slate-800 dark:text-white">
        {vehicle.make} {vehicle.model}
      </p>

      <div className="flex justify-center mt-1.5 mb-2.5">
        <div className="rounded-[6px] px-2.5 py-1 bg-slate-900 dark:bg-slate-850">
          <span className="text-white text-[10px] font-extrabold tracking-[1.2px]">
            {vehicle.licensePlate || '—'}
          </span>
        </div>
      </div>

      <div className="mx-3 mb-3 rounded-[10px] px-2.5 py-2 flex flex-col gap-1 bg-slate-50 dark:bg-slate-850">
        {[
          { Icon: MdCalendarToday, label: 'Year',    value: vehicle.year?.toString() || '—' },
          { Icon: MdNumbers,       label: 'Chassis', value: shortenChassis(vehicle.chassisNumber) },
          { Icon: MdVerified,      label: 'Reg.',    value: fmtDate(vehicle.registrationDate) },
        ].map(({ Icon, label, value }) => (
          <div key={label} className="flex items-center gap-1">
            <Icon className="text-[10px] flex-shrink-0 text-slate-400" />
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</span>
            <span className="ml-auto text-[10px] font-bold truncate max-w-[70px] text-right text-slate-800 dark:text-slate-200">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SectionHeader({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2.5 mb-3.5">
      <div className="w-7 h-7 rounded-[9px] flex items-center justify-center flex-shrink-0"
           style={{ backgroundColor: 'rgba(220,38,38,0.09)' }}>
        <span style={{ color: RED, fontSize: 15 }}>{icon}</span>
      </div>
      <span className="text-[15px] font-black" style={{ color: DARK, letterSpacing: -0.2 }}>{label}</span>
    </div>
  );
}

function InfoNote({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-[12px] px-3.5 py-2.5 mb-3"
         style={{ backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
      <FiInfo className="text-[15px] flex-shrink-0 mt-0.5" style={{ color: '#3B82F6' }} />
      <p className="text-[12px] leading-relaxed" style={{ color: '#1E3A8A', fontWeight: 500 }}>{text}</p>
    </div>
  );
}

function OrDivider() {
  return (
    <div className="flex items-center gap-3 my-4">
      <div className="flex-1 h-px" style={{ backgroundColor: BORDER }} />
      <span className="text-[11px] font-semibold" style={{ color: MUTED }}>or pick manually</span>
      <div className="flex-1 h-px" style={{ backgroundColor: BORDER }} />
    </div>
  );
}

function DateTimeCard({
  label, accentColor, date, time, onDateChange, onTimeChange, minDate, error,
}: {
  label: string; accentColor: string;
  date: Date | null; time: string;
  onDateChange: (d: Date | null) => void;
  onTimeChange: (t: string) => void;
  minDate?: Date; error?: string;
}) {
  const timeSlots: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      timeSlots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
    }
  }

  return (
    <div className={`rounded-[16px] overflow-hidden mb-3 border bg-white dark:bg-slate-900 ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-800'}`}>
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800"
           style={{ backgroundColor: accentColor + '14' }}>
        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accentColor }} />
        <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: accentColor }}>{label}</span>
      </div>
      <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 p-0">
        {/* Date */}
        <div className="flex items-center gap-2 px-3 py-3">
          <MdCalendarToday className="text-[14px] flex-shrink-0 text-slate-400" />
          <ReactDatePicker
            selected={date}
            onChange={onDateChange}
            minDate={minDate ?? new Date()}
            placeholderText="Pick date"
            dateFormat="dd MMM yy"
            className="bg-transparent text-[13px] font-semibold outline-none w-full text-slate-850 dark:text-white"
            wrapperClassName="w-full"
            customInput={<input className="text-slate-850 dark:text-white bg-transparent" />}
          />
        </div>
        {/* Time */}
        <div className="flex items-center gap-2 px-3 py-3">
          <MdAccessTime className="text-[14px] flex-shrink-0 text-slate-400" />
          <select
            value={time}
            onChange={(e) => onTimeChange(e.target.value)}
            className="flex-1 bg-transparent text-[13px] font-semibold outline-none text-slate-850 dark:text-white"
          >
            <option value="" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Time</option>
            {timeSlots.map((t) => <option key={t} value={t} className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">{t}</option>)}
          </select>
        </div>
      </div>
      {error && <p className="text-[11px] px-4 pb-2 text-red-500">{error}</p>}
    </div>
  );
}

function DurationPreview({ startDT, endDT }: { startDT: Date; endDT: Date }) {
  const ms   = endDT.getTime() - startDT.getTime();
  if (ms <= 0) return null;
  return (
    <div className="rounded-[12px] px-4 py-3 mb-3"
         style={{ backgroundColor: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)' }}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>Duration</span>
        <span className="text-[13px] font-extrabold" style={{ color: RED }}>{fmtDuration(ms)}</span>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2" style={{ borderBottom: `1px solid #F6F7F9` }}>
      <span className="text-[13px] font-medium" style={{ color: MUTED }}>{label}</span>
      <span className="text-[13px] font-bold" style={{ color: DARK }}>{value}</span>
    </div>
  );
}

// ─── main ─────────────────────────────────────────────────────────────────────

export default function VehicleDetails() {
  const location = useLocation();
  const navigate  = useNavigate();

  const { spaceId, userId, startTime: incomingStart, endTime: incomingEnd, totalAmount: incomingTotal } = location.state || {};

  // ── vehicle list state ────────────────────────────────────────────────────
  const [fetchLoading, setFetchLoading]   = useState(true);
  const [vehicles, setVehicles]           = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<any>(null);
  const [step, setStep]                   = useState<'select' | 'book'>('select');

  // ── booking form state ───────────────────────────────────────────────────
  const [durationType, setDurationType]   = useState<'hourly' | 'day'>('hourly');
  const [slabIndex, setSlabIndex]         = useState<number | null>(null);
  const [exactHours, setExactHours]       = useState<number | null>(null);
  const [dayAmount, setDayAmount]         = useState<number | null>(null);

  const [startDate, setStartDate]         = useState<Date | null>(null);
  const [startTimeStr, setStartTimeStr]   = useState('');
  const [endDate, setEndDate]             = useState<Date | null>(null);
  const [endTimeStr, setEndTimeStr]       = useState('');

  const [contactNumber, setContactNumber] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms]         = useState(false);
  const [formErrors, setFormErrors]       = useState<Record<string, string>>({});
  const [loading, setLoading]             = useState(false);
  const [accessMode, setAccessMode]       = useState<'online' | 'fastag'>('online');

  const [space, setSpace]                 = useState<any>(null);
  const [spaceLoading, setSpaceLoading]   = useState(true);

  const [showFastagLinkModal, setShowFastagLinkModal] = useState(false);

  // Load state if returning from FASTag verification redirect
  useEffect(() => {
    if (location.state) {
      const s = location.state as any;
      if (s.durationType) setDurationType(s.durationType);
      if (s.slabIndex !== undefined) setSlabIndex(s.slabIndex);
      if (s.exactHours !== undefined) setExactHours(s.exactHours);
      if (s.dayAmount !== undefined) setDayAmount(s.dayAmount);
      if (s.startDate) setStartDate(new Date(s.startDate));
      if (s.startTimeStr) setStartTimeStr(s.startTimeStr);
      if (s.endDate) setEndDate(new Date(s.endDate));
      if (s.endTimeStr) setEndTimeStr(s.endTimeStr);
      if (s.contactNumber) setContactNumber(s.contactNumber);
      if (s.acceptedTerms !== undefined) setAcceptedTerms(s.acceptedTerms);
      if (s.step) setStep(s.step);
    }
  }, [location.state]);

  // Auto-default accessMode if vehicle has verified FASTag & consent
  useEffect(() => {
    if (selectedVehicle) {
      const tag = fastagMockService.getVehicleByNumber(selectedVehicle.licensePlate);
      if (tag && tag.verified && tag.autoDebitConsent) {
        setAccessMode('fastag');
      } else {
        setAccessMode('online');
      }
    }
  }, [selectedVehicle, step]);

  // ── fetch vehicles ────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking/data/vehicles`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        });
        if (!res.ok) throw new Error();
        const list = await res.json();
        setVehicles(list);

        // Check if returning from a successful verification redirect
        const queryParams = new URLSearchParams(location.search);
        const verifiedParam = queryParams.get('verified') === 'true';
        const vehicleNumberParam = queryParams.get('vehicleNumber');

        if (verifiedParam && vehicleNumberParam) {
          const match = list.find((v: any) => v.licensePlate === vehicleNumberParam);
          if (match) {
            setSelectedVehicle(match);
            setStep('book');
            setAccessMode('fastag');
          }
        }
      } catch { /* empty */ }
      finally { setFetchLoading(false); }
    })();
  }, []);

  // ── fetch parking space details ────────────────────────────────────────────
  useEffect(() => {
    if (!spaceId) {
      setSpaceLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/parking/${spaceId}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        });
        if (res.ok) {
          const data = await res.json();
          setSpace(data);
        }
      } catch (err) {
        console.error("Error fetching parking space:", err);
      } finally {
        setSpaceLoading(false);
      }
    })();
  }, [spaceId]);

  // Selected vehicle normalized key
  const vehicleKey = (() => {
    if (!selectedVehicle) return 'fourWheeler';
    const vType = getVehicleType(selectedVehicle);
    return vType === 'two' ? 'twoWheeler' : vType === 'heavy' ? 'heavyWheeler' : 'fourWheeler';
  })();

  const isHourlySupported = (() => {
    if (spaceLoading) return true;
    if (!space || !selectedVehicle) return true;
    const slabs = space.pricing?.hourly?.[vehicleKey]?.slabs;
    return Array.isArray(slabs) && slabs.length > 0;
  })();

  const isDaySupported = (() => {
    if (spaceLoading) return true;
    if (!space || !selectedVehicle) return true;
    const dayPrice = space.pricing?.day?.[vehicleKey];
    return typeof dayPrice === 'number' && dayPrice > 0;
  })();

  const hasAnyPricingConfigured = isHourlySupported || isDaySupported;
  const showHourlyTab = !hasAnyPricingConfigured || isHourlySupported;
  const showDayTab = !hasAnyPricingConfigured || isDaySupported;

  const dynamicSlabs = (() => {
    if (!space || !space.pricing?.hourly?.[vehicleKey]?.slabs || space.pricing.hourly[vehicleKey].slabs.length === 0) {
      return [
        { label: '0–2 hr', apply: 2, min: 2, max: 2 },
        { label: '2–5 hr', apply: 5, min: 3, max: 5 },
        { label: '5–12 hr', apply: 12, min: 6, max: 12 },
        { label: '12–24 hr', apply: 24, min: 13, max: 24 },
        { label: '> 24 hr', apply: 25, min: 25, max: 720 },
      ];
    }

    const dbSlabs = space.pricing.hourly[vehicleKey].slabs;
    const sorted = [...dbSlabs].sort((a: any, b: any) => a.fromHour - b.fromHour);

    return sorted.map((slab: any) => {
      const from = slab.fromHour;
      const to = slab.toHour;
      
      let label = '';
      let apply = to;
      let min = from === 0 ? to : from + 1;
      let max = to;

      if (to >= 720 || to === 999 || to === 1000) {
        label = `> ${from} hr`;
        apply = from + 1;
        min = from + 1;
        max = 720;
      } else {
        label = `${from}–${to} hr`;
      }

      return { label, apply, min, max };
    });
  })();

  // ── Auto-adjust durationType based on supported pricing ──────────────────
  useEffect(() => {
    if (!selectedVehicle || !space) return;
    const slabs = space.pricing?.hourly?.[vehicleKey]?.slabs;
    const hasHourly = Array.isArray(slabs) && slabs.length > 0;
    
    const dayPrice = space.pricing?.day?.[vehicleKey];
    const hasDay = typeof dayPrice === 'number' && dayPrice > 0;
    
    if (hasHourly && !hasDay) {
      setDurationType('hourly');
    } else if (!hasHourly && hasDay) {
      setDurationType('day');
    }
  }, [selectedVehicle, space, vehicleKey]);

  // ── prefill from incoming state ───────────────────────────────────────────
  useEffect(() => {
    if (incomingStart) {
      const d = new Date(incomingStart);
      if (!isNaN(d.getTime())) {
        setStartDate(d);
        setStartTimeStr(`${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`);
      }
    }
    if (incomingEnd) {
      const d = new Date(incomingEnd);
      if (!isNaN(d.getTime())) {
        setEndDate(d);
        setEndTimeStr(`${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── preset helpers ────────────────────────────────────────────────────────
  const combineDateTime = (date: Date | null, timeStr: string): Date | null => {
    if (!date || !timeStr) return null;
    const [h, m] = timeStr.split(':').map(Number);
    const d = new Date(date);
    d.setHours(h, m, 0, 0);
    return d;
  };

  const applyDuration = (hours: number) => {
    const now   = new Date();
    const start = new Date(now.getTime() + 15 * 60 * 1000);
    const end   = new Date(start.getTime() + hours * 3600 * 1000);
    setStartDate(new Date(start.getFullYear(), start.getMonth(), start.getDate()));
    setStartTimeStr(`${start.getHours().toString().padStart(2,'0')}:${start.getMinutes().toString().padStart(2,'0')}`);
    setEndDate(new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    setEndTimeStr(`${end.getHours().toString().padStart(2,'0')}:${end.getMinutes().toString().padStart(2,'0')}`);
  };

  const recalcEnd = (hours: number) => {
    const s = combineDateTime(startDate, startTimeStr);
    if (!s) { applyDuration(hours); return; }
    const end = new Date(s.getTime() + hours * 3600 * 1000);
    setEndDate(new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    setEndTimeStr(`${end.getHours().toString().padStart(2,'0')}:${end.getMinutes().toString().padStart(2,'0')}`);
  };

  const clearPreset = () => {
    setSlabIndex(null);
    setExactHours(null);
    setDayAmount(null);
  };

  const handleSlabSelect = (i: number) => {
    setSlabIndex(i);
    const applyVal = dynamicSlabs[i]?.apply ?? 2;
    setExactHours(applyVal);
    applyDuration(applyVal);
  };

  const handleExactHourChange = (val: number) => {
    setExactHours(val);
    recalcEnd(val);
  };

  const handleDaySelect = (days: number) => {
    setDayAmount(days);
    applyDuration(days * 24);
  };

  const handleDurationTypeChange = (type: 'hourly' | 'day') => {
    setDurationType(type);
    clearPreset();
    setStartDate(null); setStartTimeStr('');
    setEndDate(null);   setEndTimeStr('');
  };

  // ── vehicle actions ───────────────────────────────────────────────────────
  const handleSelectVehicle = (v: any) => {
    setSelectedVehicle(v);
    setContactNumber(v.contactNumber || '');
    setFormErrors({});
    setStep('book');
  };

  const handleDeleteVehicle = async (vehicleId: string, e: any) => {
    e.stopPropagation();
    if (!window.confirm('Delete this vehicle?')) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking/data/vehicles/${vehicleId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      const data = await res.json();
      if (!res.ok) { alert(data.message || 'Delete failed'); return; }
      setVehicles((prev) => prev.filter((v) => v._id !== vehicleId));
      if (selectedVehicle?._id === vehicleId) setSelectedVehicle(null);
    } catch { alert('Failed to delete vehicle'); }
  };

  const handleBack = () => {
    if (step === 'book') { setStep('select'); setSelectedVehicle(null); setFormErrors({}); setAcceptedTerms(false); }
    else navigate(-1);
  };

  // ── computed datetimes & total ────────────────────────────────────────────
  const startDT = combineDateTime(startDate, startTimeStr);
  const endDT   = combineDateTime(endDate,   endTimeStr);

  let calculatedTotal = incomingTotal != null ? Number(incomingTotal) : null;
  if (calculatedTotal == null && space && startDT && endDT && selectedVehicle) {
    const ms = endDT.getTime() - startDT.getTime();
    if (ms > 0) {
      const hours = Math.max(1, Math.ceil(ms / (1000 * 60 * 60)));
      const days = Math.ceil(hours / 24);
      
      // Use the same normalized key that we send to the backend
      const vType = normalizeVehicleType(selectedVehicle);
      
      // Check if pricingOverrides apply for the selected start time
      // Deep-merge override so missing fields fall back to base pricing
      const basePricing = space.pricing || {};
      let activePricing: any = { ...basePricing };
      if (space.pricingOverrides && space.pricingOverrides.length > 0 && startDT) {
        const startDay = startDT.getDay(); // 0=Sun, 6=Sat
        for (const override of space.pricingOverrides) {
          let matched = false;
          if (override.type === 'day_of_week' && override.daysOfWeek?.includes(startDay)) matched = true;
          if (override.type === 'date_range' && override.startDateTime && override.endDateTime) {
            const from = new Date(override.startDateTime);
            const to = new Date(override.endDateTime);
            if (startDT >= from && startDT <= to) matched = true;
          }
          if (matched && override.pricing) {
            // Merge: override only replaces what it defines; keeps base for everything else
            activePricing = {
              hourly: override.pricing.hourly ?? basePricing.hourly,
              day:    override.pricing.day    ?? basePricing.day,
              pass:   override.pricing.pass   ?? basePricing.pass,
            };
            break;
          }
        }
      }
      
      if (durationType === 'hourly') {
        const slabs = activePricing?.hourly?.[vType]?.slabs;
        if (slabs && slabs.length > 0) {
          let total = 0;
          for (const slab of slabs) {
            if (hours > slab.fromHour) {
              const applicable = Math.min(hours, slab.toHour) - slab.fromHour;
              if (slab.type === 'fixed') {
                total += slab.price;
              } else {
                // 'increment' = per-hour within this band
                total += applicable * slab.price;
              }
            }
          }
          if (total > 0) calculatedTotal = total;
        }
      } else if (durationType === 'day') {
        const dayPrice = activePricing?.day?.[vType];
        if (dayPrice) calculatedTotal = days * dayPrice;
      }
      
      // Apply discount if any (matches backend math.round logic exactly)
      if (calculatedTotal != null && space.discount && space.discount > 0) {
        const discountAmount = Math.round((calculatedTotal * space.discount) / 100);
        calculatedTotal = calculatedTotal - discountAmount;
      }
    }
  }

  // ── validation & submit ───────────────────────────────────────────────────
  const validateForm = () => {
    const errors: Record<string, string> = {};
    const now = new Date();
    if (!startDT) errors.startTime = 'Check-in date & time required.';
    else if (startDT < now) errors.startTime = 'Check-in cannot be in the past.';
    if (!endDT) errors.endTime = 'Check-out date & time required.';
    else if (endDT <= (startDT ?? now)) errors.endTime = 'Check-out must be after check-in.';
    const clean = contactNumber.replace(/\D/g, '');
    if (!clean) errors.phone = 'Contact number is required.';
    else {
      const phoneValResult = phoneSchema.safeParse(clean);
      if (!phoneValResult.success) {
        errors.phone = phoneValResult.error.errors[0].message;
      }
    }
    if (!acceptedTerms) errors.terms = 'You must accept the terms.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdReservationId, setHoldReservationId] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const isBookingRef = useRef(false); // synchronous guard against double-submit

  const executeFastagBooking = async () => {
    if (!validateForm() || !startDT || !endDT) return;
    setLoading(true);
    try {
      const normalizedVType = normalizeVehicleType(selectedVehicle);
      // Background slot hold to consume slot
      const holdRes = await parkingService.holdSlot(
        spaceId!,
        normalizedVType,
        startDT.toISOString(),
        endDT.toISOString()
      );
      const holdResId = holdRes.reservationId;

      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({
          parkingSpaceId: spaceId,
          userId,
          startTime: startDT.toISOString(),
          endTime:   endDT.toISOString(),
          vehicleNumber: selectedVehicle.licensePlate,
          vehicleType:   normalizedVType,
          vehicleModel:  selectedVehicle.model,
          contactNumber,
          chassisNumber: selectedVehicle.chassisNumber,
          durationType,
          status: 'confirmed',
          reservationId: holdResId,
          bookingType: 'fastag',
        }),
      });
      const text = await res.text();
      let data: any;
      try { data = JSON.parse(text); } catch { data = { message: text }; }
      if (!res.ok) { alert(`Error: ${data.message || res.statusText}`); return; }

      // Also record this session in the local mock ledger for transaction history splits
      const baseAmt = calculatedTotal || 100;
      const split = {
        baseAmount: baseAmt,
        issuerCut: Number((baseAmt * 0.01).toFixed(2)),
        npciCut: Number((baseAmt * 0.001).toFixed(2)),
        ihmclCut: Number((baseAmt * 0.002).toFixed(2)),
        acquirerCut: Number((baseAmt * 0.015).toFixed(2)),
        sellerPayout: Number((baseAmt * 0.972).toFixed(2)),
      };
      
      const newPastSession = {
        bookingId: data.booking?._id ?? `FT-BOOK-${Math.floor(100 + Math.random() * 900)}`,
        parkingSpaceName: space?.title || 'Parking Space',
        vehicleNumber: selectedVehicle.licensePlate,
        startTime: startDT.toISOString(),
        endTime: endDT.toISOString(),
        totalPrice: baseAmt,
        paymentStatus: 'paid' as const,
        bookingType: 'fastag' as const,
        feeSplit: split,
      };

      const pastList = fastagMockService.getPastSessions();
      pastList.unshift(newPastSession);
      localStorage.setItem('fastag_past_sessions', JSON.stringify(pastList));

      // Trigger exit session simulation setup
      fastagMockService.createActiveSession(selectedVehicle.licensePlate, space?.title || 'Parking Space', spaceId!);

      toast.success('FASTag Auto Booking confirmed successfully!');
      navigate('/bookings', { state: { referenceId: data.booking?._id ?? data.referenceId } });
    } catch (err: any) {
      alert(`Error holding/booking FASTag: ${err?.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleHoldSlot = async () => {
    if (!validateForm() || !startDT || !endDT) return;
    setLoading(true);
    try {
      const normalizedVType = normalizeVehicleType(selectedVehicle);
      const res = await parkingService.holdSlot(
        spaceId!,
        normalizedVType,
        startDT.toISOString(),
        endDT.toISOString()
      );
      setHoldReservationId(res.reservationId);
      setIsHoldModalOpen(true);
    } catch (err: any) {
      alert(`Error holding slot: ${err?.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const executeBooking = async () => {
    // Synchronous guard: block any second click before React re-renders/disables.
    if (isBookingRef.current) return;
    if (!holdReservationId) { alert('Your slot hold has expired. Please reserve the slot again.'); setIsHoldModalOpen(false); return; }
    isBookingRef.current = true;
    setIsBooking(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({
          parkingSpaceId: spaceId,
          userId,
          startTime: startDT!.toISOString(),
          endTime:   endDT!.toISOString(),
          vehicleNumber: selectedVehicle.licensePlate,
          vehicleType:   normalizeVehicleType(selectedVehicle), // normalize to twoWheeler/fourWheeler/heavyWheeler
          vehicleModel:  selectedVehicle.model,
          contactNumber,
          chassisNumber: selectedVehicle.chassisNumber,
          durationType,
          status: 'confirmed',
          reservationId: holdReservationId, // hold is consumed atomically by the backend
        }),
      });
      const text = await res.text();
      let data: any;
      try { data = JSON.parse(text); } catch { data = { message: text }; }
      if (!res.ok) { alert(`Error: ${data.message || res.statusText}`); return; }

      // Success (or idempotent duplicate) — the hold is now spent.
      setHoldReservationId(null);
      setIsHoldModalOpen(false);
      navigate('/bookings', { state: { referenceId: data.booking?._id ?? data.referenceId } });
    } catch { alert('An error occurred. Please try again.'); }
    finally {
      isBookingRef.current = false;
      setIsBooking(false);
    }
  };

  const cancelHoldSlot = async () => {
    setIsHoldModalOpen(false);
    if (holdReservationId) {
      try {
        await parkingService.releaseSlot(holdReservationId);
      } catch (e) {
        console.error('Failed to release hold:', e);
      }
      setHoldReservationId(null);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="md:pb-0 mb-24 min-h-screen flex flex-col bg-[#F2F4F8] dark:bg-slate-950 text-slate-800 dark:text-white" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}>

      {/* ── Red gradient header ─────────────────────────────────────────── */}
      <div className="relative overflow-hidden flex-shrink-0"
           style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}>
        <div className="pointer-events-none absolute rounded-full"
             style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <div className="pointer-events-none absolute rounded-full"
             style={{ bottom: -20, left: 40, width: 90, height: 90, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          <button
            onClick={handleBack}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          {step === 'book' && (
            <div className="flex-shrink-0 w-11 h-11 flex items-center justify-center rounded-[14px]"
                 style={{ backgroundColor: 'rgba(255,255,255,0.18)', border: '1px solid rgba(255,255,255,0.25)' }}>
              <MdConfirmationNumber className="text-white text-[22px]" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {step === 'select' ? 'Select Vehicle' : 'Complete Booking'}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {step === 'select' ? 'Choose a vehicle to continue' : 'Review & confirm your reservation'}
            </p>
          </div>

          {step === 'select' && (
            <button
              onClick={() => navigate('/add-vehicle')}
              className="flex items-center gap-1.5 rounded-[20px] px-3 py-2"
              style={{ backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.30)' }}
            >
              <MdAddCircle className="text-white text-[16px]" />
              <span className="text-white text-[12px] font-extrabold">Add</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-5 pb-8">

        {/* ── Step 1: Vehicle selection ── */}
        {step === 'select' && (
          fetchLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-[18px] animate-pulse" style={{ height: 210, backgroundColor: '#E5E7EB' }} />
              ))}
            </div>
          ) : vehicles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-8">
              <div className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <MdDirectionsCar className="text-[52px]" style={{ color: 'rgba(220,38,38,0.35)' }} />
              </div>
              <h3 className="text-[20px] font-black mb-2 text-slate-800 dark:text-white">No Vehicles Yet</h3>
              <p className="text-[13px] text-center font-medium mb-6 leading-relaxed text-slate-500 dark:text-slate-400">
                Add your first vehicle to start parking.
              </p>
              <button
                onClick={() => navigate('/add-vehicle')}
                className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
                style={{ backgroundColor: RED }}
              >
                <MdAddCircle className="text-[18px]" /> Add Vehicle
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {vehicles.map((v) => (
                <VehicleSelectCard
                  key={v._id}
                  vehicle={v}
                  selected={selectedVehicle?._id === v._id}
                  onSelect={() => handleSelectVehicle(v)}
                  onDelete={(e) => handleDeleteVehicle(v._id, e)}
                />
              ))}
            </div>
          )
        )}

        {/* ── Step 2: Booking form ── */}
        {step === 'book' && selectedVehicle && (
          <>
            {/* Vehicle summary */}
            <div className="bg-white dark:bg-slate-900 rounded-[18px] p-3.5 mb-5 flex items-center gap-3 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="w-12 h-12 rounded-[12px] flex items-center justify-center flex-shrink-0 bg-[#F6F7F9] dark:bg-slate-800">
                <VehicleIcon vehicle={selectedVehicle} size={28} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black truncate text-slate-800 dark:text-white">{selectedVehicle.make} {selectedVehicle.model}</p>
                <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{selectedVehicle.licensePlate}</p>
              </div>
              <button
                onClick={() => { setStep('select'); setSelectedVehicle(null); }}
                className="flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 bg-[#F6F7F9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <MdChevronLeft className="text-[14px] text-slate-500 dark:text-slate-400" />
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Change</span>
              </button>
            </div>

            {/* ── Parking Duration section ── */}
            <div className="mb-5">
              <SectionHeader icon={<MdAccessTime />} label="Parking Duration" />

              {/* Duration type tabs */}
              <div className="flex gap-2.5 mb-4">
                {(['hourly', 'day'] as const)
                  .filter((type) => {
                    if (type === 'hourly') return showHourlyTab;
                    if (type === 'day') return showDayTab;
                    return true;
                  })
                  .map((type) => {
                    const selected = durationType === type;
                    const label = type === 'hourly' ? 'Hourly' : 'Day';
                    return (
                      <button
                        key={type}
                        onClick={() => handleDurationTypeChange(type)}
                        className={`flex-1 py-3.5 rounded-[14px] text-[13px] font-extrabold transition-all border ${
                          selected
                            ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-500 text-rose-600 dark:text-rose-400'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
              </div>

              {/* ── Hourly slabs ── */}
              {durationType === 'hourly' && (
                <>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 mb-3 no-scrollbar">
                    {dynamicSlabs.map((slab, i) => {
                      const selected = slabIndex !== null && i <= slabIndex;
                      const exact    = slabIndex === i;
                      return (
                        <button
                          key={slab.label}
                          onClick={() => handleSlabSelect(i)}
                          className={`flex-shrink-0 rounded-[14px] px-3.5 py-2.5 text-[13px] font-extrabold transition-all border ${
                            selected
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {slab.label}
                        </button>
                      );
                    })}
                  </div>

                  <InfoNote text="Prices may be reduced if you book for longer hours." />

                  {/* Exact hour selector */}
                  {slabIndex !== null && exactHours !== null && (
                    <div className="flex items-center justify-between rounded-[14px] px-4 py-3 mb-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <div className="flex items-center gap-2">
                        <MdAccessTime className="text-[17px]" style={{ color: RED }} />
                        <span className="text-[14px] font-extrabold text-slate-800 dark:text-white">Exact Hours</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            const minVal = dynamicSlabs[slabIndex]?.min ?? 1;
                            if (exactHours > minVal) handleExactHourChange(exactHours - 1);
                          }}
                          className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors ${
                            exactHours > (dynamicSlabs[slabIndex]?.min ?? 1)
                              ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-600'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          <FiMinus className="text-[16px]" />
                        </button>
                        <span className="w-14 text-center text-[15px] font-black text-slate-800 dark:text-white">
                          {exactHours} hr
                        </span>
                        <button
                          onClick={() => {
                            const maxVal = dynamicSlabs[slabIndex]?.max ?? 24;
                            if (exactHours < maxVal) handleExactHourChange(exactHours + 1);
                          }}
                          className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors ${
                            exactHours < (dynamicSlabs[slabIndex]?.max ?? 24)
                              ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-600'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          <FiPlus className="text-[16px]" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ── Day chips ── */}
              {durationType === 'day' && (
                <>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 mb-3 no-scrollbar">
                    {[1, 2, 3, 4, 5, 6].map((d) => {
                      const sel = dayAmount === d;
                      return (
                        <button
                          key={d}
                          onClick={() => handleDaySelect(d)}
                          className={`flex-shrink-0 rounded-[14px] px-4 py-3 text-[15px] font-black transition-all border ${
                            sel
                              ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-250'
                          }`}
                        >
                          {d}D
                        </button>
                      );
                    })}
                  </div>
                  <InfoNote text="You will be charged the full day price whether you book for 1 hour or the entire day." />
                </>
              )}

              <OrDivider />

              {/* Date/time pickers */}
              <DateTimeCard
                label="Check-In"
                accentColor={RED}
                date={startDate}
                time={startTimeStr}
                onDateChange={(d) => {
                  setStartDate(d);
                  clearPreset();
                  setFormErrors((p) => ({ ...p, startTime: '' }));
                }}
                onTimeChange={(t) => {
                  setStartTimeStr(t);
                  if (exactHours) recalcEnd(exactHours);
                  else if (dayAmount) recalcEnd(dayAmount * 24);
                  setFormErrors((p) => ({ ...p, startTime: '' }));
                }}
                minDate={new Date()}
                error={formErrors.startTime}
              />

              <DateTimeCard
                label="Check-Out"
                accentColor="#10B981"
                date={endDate}
                time={endTimeStr}
                onDateChange={(d) => { clearPreset(); setEndDate(d); setFormErrors((p) => ({ ...p, endTime: '' })); }}
                onTimeChange={(t) => { clearPreset(); setEndTimeStr(t); setFormErrors((p) => ({ ...p, endTime: '' })); }}
                minDate={startDate ?? new Date()}
                error={formErrors.endTime}
              />

              {startDT && endDT && <DurationPreview startDT={startDT} endDT={endDT} />}

              {calculatedTotal != null && (
                <div className="flex items-center justify-between rounded-[12px] px-4 py-2.5 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40">
                  <span className="text-[12px] font-medium text-red-700 dark:text-red-400">Estimated Total</span>
                  <span className="text-[14px] font-black text-red-600 dark:text-red-400">₹{Number(calculatedTotal).toFixed(2)}</span>
                </div>
              )}
            </div>

            {/* Parking Access Mode Selector */}
            <div className="bg-white dark:bg-slate-900 rounded-[20px] p-4 mb-4 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="block text-[11px] font-bold uppercase tracking-wider mb-2.5 text-slate-500 dark:text-slate-400">
                Parking Access Mode
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setAccessMode('online')}
                  className={`flex-1 py-3 px-1 rounded-[14px] text-[12px] font-extrabold transition-all border ${
                    accessMode === 'online'
                      ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-500 text-rose-600 dark:text-rose-400'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Online Booking (Razorpay)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tag = fastagMockService.getVehicleByNumber(selectedVehicle.licensePlate);
                    if (!tag || !tag.verified || !tag.autoDebitConsent) {
                      setShowFastagLinkModal(true);
                      return;
                    }
                    setAccessMode('fastag');
                  }}
                  className={`flex-1 py-3 px-1 rounded-[14px] text-[12px] font-extrabold transition-all flex flex-col items-center justify-center border ${
                    accessMode === 'fastag'
                      ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-500 text-rose-600 dark:text-rose-400'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>FASTag Auto-Debit</span>
                  <span className="text-[8px] text-emerald-600 dark:text-emerald-400 font-black tracking-wide">AUTO-DEBIT AT EXIT</span>
                </button>
              </div>

              {accessMode === 'fastag' && (
                <div className="mt-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-800/40 rounded-xl p-3 text-[11px] font-semibold text-emerald-800 dark:text-emerald-350">
                  <p className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
                    Verified FASTag active for {selectedVehicle.licensePlate}
                  </p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                    Bypassing payment portal. The booking is confirmed instantly. Total fee will be automatically debited from your linked FASTag upon exit.
                  </p>
                </div>
              )}
            </div>

            {/* ── Vehicle Details ── */}
            <div className="bg-white rounded-[20px] p-4 mb-4"
                 style={{ border: `1.2px solid #F0F0F5`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
              <SectionHeader icon={<MdDirectionsCar />} label="Vehicle Details" />
              <InfoRow label="Make"          value={selectedVehicle.make || '—'} />
              <InfoRow label="Model"         value={selectedVehicle.model || '—'} />
              <InfoRow label="License Plate" value={selectedVehicle.licensePlate || '—'} />
              <InfoRow label="Year"          value={selectedVehicle.year?.toString() || '—'} />
              <InfoRow label="Chassis"       value={shortenChassis(selectedVehicle.chassisNumber)} />

              <div className="mt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: MUTED }}>
                  Contact Number <span style={{ color: RED }}>*</span>
                </span>
                <div className="flex items-center gap-2 rounded-[13px] px-3 py-3"
                     style={{ backgroundColor: '#FAFAFB', border: `1.5px solid ${formErrors.phone ? RED : BORDER}` }}>
                  <MdPhone className="text-[16px] flex-shrink-0" style={{ color: MUTED }} />
                  <input
                    type="tel"
                    value={contactNumber}
                    maxLength={10}
                    inputMode="numeric"
                    placeholder="10-digit mobile number"
                    onChange={(e) => {
                      setContactNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setFormErrors((p) => ({ ...p, phone: '' }));
                    }}
                    className="flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-[#B0B7C3]"
                    style={{ color: DARK }}
                  />
                </div>
                {formErrors.phone && <p className="text-[11px] mt-1 pl-1" style={{ color: RED }}>{formErrors.phone}</p>}
              </div>
            </div>

            {/* ── Terms ── */}
            <div className="bg-white rounded-[20px] p-4 mb-5"
                 style={{ border: `1.2px solid #F0F0F5`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
              <SectionHeader icon={<MdShield />} label="Terms & Conditions" />
              <p className="text-[12px] leading-relaxed mb-3" style={{ color: '#6B7280' }}>
                By confirming, you agree that all vehicle details are accurate and you'll abide by the parking facility rules.
              </p>
              <button onClick={() => setShowTerms(true)} className="flex items-center gap-1 mb-3">
                <span className="text-[12px] font-bold underline" style={{ color: RED }}>View full terms</span>
                <MdChevronRight className="text-[14px]" style={{ color: RED }} />
              </button>
              <div
                onClick={() => { setAcceptedTerms((p) => !p); setFormErrors((e) => ({ ...e, terms: '' })); }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <div className="w-5 h-5 rounded-[5px] flex items-center justify-center flex-shrink-0 transition-colors"
                     style={{ backgroundColor: acceptedTerms ? RED : 'white', border: `2px solid ${acceptedTerms ? RED : '#D1D5DB'}` }}>
                  {acceptedTerms && (
                    <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                      <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <span className="text-[12px] font-medium" style={{ color: '#6B7280' }}>I agree to the terms and conditions</span>
              </div>
              {formErrors.terms && <p className="text-[11px] mt-1.5 pl-1" style={{ color: RED }}>{formErrors.terms}</p>}
            </div>

            {/* ── Confirm button ── */}
            <button
              type="button"
              onClick={accessMode === 'fastag' ? executeFastagBooking : handleHoldSlot}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-[16px] text-white text-[15px] font-extrabold transition-opacity disabled:opacity-60"
              style={{ height: 54, backgroundColor: 'black' }}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><MdCheckCircle className="text-[20px]" /> Confirm Booking</>
              )}
            </button>
          </>
        )}
      </div>

      {/* ── Terms modal ────────────────────────────────────────────────── */}
      {showTerms && (
        <div className="fixed inset-0 z-50 flex items-end"
             style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
             onClick={() => setShowTerms(false)}>
          <div className="w-full rounded-t-[28px] overflow-hidden"
               style={{ backgroundColor: 'white', maxHeight: '75vh' }}
               onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 pt-5 pb-4" style={{ borderBottom: `1px solid #F0F0F5` }}>
              <h2 className="text-[17px] font-black" style={{ color: DARK }}>Terms & Conditions</h2>
              <button onClick={() => setShowTerms(false)} className="text-[22px] font-bold leading-none" style={{ color: MUTED }}>×</button>
            </div>
            <div className="overflow-y-auto p-5" style={{ maxHeight: 'calc(75vh - 72px)' }}>
              {[
                ['1. Vehicle Accuracy', 'All vehicle details provided must be accurate. Discrepancies may result in denied access or additional charges.'],
                ['2. Parking Rules', 'You agree to abide by all parking facility rules including designated areas, speed limits, and proper use of facilities.'],
                ['3. Liability', 'We take reasonable security measures but are not liable for damage to vehicles or loss of personal property.'],
                ['4. Cancellations', 'Cancellations made more than 2 hours before start time receive a full refund. Late cancellations may incur charges.'],
                ['5. Payment', 'Payment is required at booking. All prices include applicable taxes. Receipts are provided electronically.'],
              ].map(([title, body]) => (
                <div key={title} className="mb-4">
                  <p className="text-[13px] font-black mb-1" style={{ color: DARK }}>{title}</p>
                  <p className="text-[12px] leading-relaxed" style={{ color: '#6B7280' }}>{body}</p>
                </div>
              ))}
            </div>
            <div className="px-5 pb-6 pt-3">
              <button
                onClick={() => { setShowTerms(false); setAcceptedTerms(true); }}
                className="w-full rounded-[14px] text-white text-[14px] font-extrabold"
                style={{ height: 50, backgroundColor: RED }}
              >
                Accept & Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Hold Modal ────────────────────────────────────────────────── */}
      <HoldModal
        isOpen={isHoldModalOpen}
        onClose={cancelHoldSlot}
        onConfirm={executeBooking}
        vehicleName={`${selectedVehicle?.make} ${selectedVehicle?.model}`}
        amount={Number(calculatedTotal)}
        isSubmitting={isBooking}
      />

      {showFastagLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[28px] max-w-sm w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-center">
            <div className="mx-auto w-12 h-12 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mb-4">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-[16px] font-black text-slate-900 dark:text-white mb-2">FASTag Link Required</h3>
            <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              Selected vehicle does not have verified FASTag or Consent. Link it now for automatic gate entry and exit, or continue paying online.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => {
                  setShowFastagLinkModal(false);
                  navigate(`/check-vehicle?verify=true&vehicleNumber=${selectedVehicle.licensePlate}&redirectBack=true`, {
                    state: {
                      spaceId,
                      userId,
                      incomingStart,
                      incomingEnd,
                      incomingTotal,
                      durationType,
                      slabIndex,
                      exactHours,
                      dayAmount,
                      startDate: startDate?.toISOString(),
                      startTimeStr,
                      endDate: endDate?.toISOString(),
                      endTimeStr,
                      contactNumber,
                      acceptedTerms,
                      calculatedTotal,
                      step: 'book'
                    }
                  });
                }}
                className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[12px] font-black uppercase tracking-wider transition active:scale-95"
              >
                Link with FASTag
              </button>
              <button
                onClick={() => {
                  setShowFastagLinkModal(false);
                  setAccessMode('online');
                }}
                className="w-full h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-350 text-[12px] font-black uppercase tracking-wider transition active:scale-95"
              >
                Continue with Razorpay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
