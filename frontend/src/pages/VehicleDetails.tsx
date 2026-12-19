import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
import HoldModal from '../components/parking/HoldModal';
import SlotPicker from '../components/parking-layout/SlotPicker';
import GeneratedLayoutPreview from '../components/parking-layout/GeneratedLayoutPreview';
import parkingService from '../services/parking.service';
import { phoneSchema } from '../schemas';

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
      className="relative rounded-[18px] overflow-hidden flex flex-col cursor-pointer transition-all"
      style={{
        border: selected ? `2px solid ${RED}` : `1.2px solid ${BORDER}`,
        boxShadow: selected ? '0 4px 16px rgba(220,38,38,0.18)' : '0 2px 8px rgba(0,0,0,0.06)',
        backgroundColor: 'white',
      }}
    >
      <button
        onClick={onDelete}
        className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full flex items-center justify-center"
        style={{ background: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.12)' }}
      >
        <MdDeleteOutline className="text-[18px]" style={{ color: RED }} />
      </button>

      {selected && (
        <div className="flex items-center justify-center gap-1 py-1.5" style={{ backgroundColor: RED }}>
          <MdCheckCircle className="text-white text-[13px]" />
          <span className="text-white text-[11px] font-extrabold">Selected</span>
        </div>
      )}

      <div className="flex items-center justify-center py-4 bg-white dark:bg-slate-900">
        <VehicleIcon vehicle={vehicle} size={40} />
      </div>

      <p className="text-center text-[12px] font-black px-3 truncate text-[#1C1C2E] dark:text-white">
        {vehicle.make} {vehicle.model}
      </p>

      <div className="flex justify-center mt-1.5 mb-2.5">
        <div className="rounded-[6px] px-2.5 py-1 bg-[#1C1C2E] dark:bg-slate-800 border border-transparent dark:border-slate-700">
          <span className="text-white text-[10px] font-extrabold tracking-[1.2px]">
            {vehicle.licensePlate || '—'}
          </span>
        </div>
      </div>

      <div className="mx-3 mb-3 rounded-[10px] px-2.5 py-2 flex flex-col gap-1 bg-[#F6F7F9] dark:bg-slate-800/80">
        {[
          { Icon: MdCalendarToday, label: 'Year',    value: vehicle.year?.toString() || '—' },
          { Icon: MdNumbers,       label: 'Chassis', value: shortenChassis(vehicle.chassisNumber) },
          { Icon: MdVerified,      label: 'Reg.',    value: fmtDate(vehicle.registrationDate) },
        ].map(({ Icon, label, value }) => (
          <div key={label} className="flex items-center gap-1">
            <Icon className="text-[10px] flex-shrink-0 text-gray-400 dark:text-slate-400" />
            <span className="text-[10px] font-medium text-gray-400 dark:text-slate-400">{label}</span>
            <span className="ml-auto text-[10px] font-bold truncate max-w-[70px] text-right text-[#1C1C2E] dark:text-white">{value}</span>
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
    <div className="rounded-[16px] overflow-hidden mb-3"
         style={{ border: `1.5px solid ${error ? RED : BORDER}`, backgroundColor: 'white' }}>
      <div className="flex items-center gap-2 px-4 py-2.5"
           style={{ backgroundColor: accentColor + '14', borderBottom: `1px solid ${BORDER}` }}>
        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accentColor }} />
        <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: accentColor }}>{label}</span>
      </div>
      <div className="grid grid-cols-2 divide-x p-0" style={{ borderColor: BORDER }}>
        {/* Date */}
        <div className="flex items-center gap-2 px-3 py-3">
          <MdCalendarToday className="text-[14px] flex-shrink-0" style={{ color: MUTED }} />
          <ReactDatePicker
            selected={date}
            onChange={onDateChange}
            minDate={minDate ?? new Date()}
            placeholderText="Pick date"
            dateFormat="dd MMM yy"
            className="bg-transparent text-[13px] font-semibold outline-none w-full"
            wrapperClassName="w-full"
            customInput={<input style={{ color: date ? DARK : '#B0B7C3' }} />}
          />
        </div>
        {/* Time */}
        <div className="flex items-center gap-2 px-3 py-3">
          <MdAccessTime className="text-[14px] flex-shrink-0" style={{ color: MUTED }} />
          <select
            value={time}
            onChange={(e) => onTimeChange(e.target.value)}
            className="flex-1 bg-transparent text-[13px] font-semibold outline-none"
            style={{ color: time ? DARK : '#B0B7C3' }}
          >
            <option value="">Time</option>
            {timeSlots.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      {error && <p className="text-[11px] px-4 pb-2" style={{ color: RED }}>{error}</p>}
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
  const { t } = useTranslation();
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

  const [space, setSpace]                 = useState<any>(null);
  const [spaceLoading, setSpaceLoading]   = useState(true);

  // ── fetch vehicles ────────────────────────────────────────────────────────
  const fetchVehicles = async () => {
    setFetchLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setVehicles([]);
        return;
      }
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const res = await fetch(`${baseUrl}/api/booking/data/vehicles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setVehicles(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch vehicles:', err);
    } finally {
      setFetchLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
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

  const getNextHalfHour = (d = new Date()) => {
    const ms = 1000 * 60 * 30;
    return new Date(Math.ceil((d.getTime() + 15 * 60 * 1000) / ms) * ms);
  };

  const formatTimeSlot = (d: Date) =>
    `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;

  const applyDuration = (hours: number, baseDate?: Date | null) => {
    const start = getNextHalfHour();
    const d = baseDate || new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const s = new Date(d);
    s.setHours(start.getHours(), start.getMinutes(), 0, 0);
    const end = new Date(s.getTime() + hours * 3600 * 1000);
    setStartDate(d);
    setStartTimeStr(formatTimeSlot(s));
    setEndDate(new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    setEndTimeStr(formatTimeSlot(end));
  };

  const recalcEnd = (hours: number, baseDate?: Date | null, baseTimeStr?: string) => {
    const d = baseDate !== undefined ? baseDate : startDate;
    const t = baseTimeStr !== undefined ? baseTimeStr : startTimeStr;
    const s = combineDateTime(d, t);
    if (!s) { applyDuration(hours, d); return; }
    const end = new Date(s.getTime() + hours * 3600 * 1000);
    setEndDate(new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    setEndTimeStr(formatTimeSlot(end));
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
    if (startDate && startTimeStr) {
      recalcEnd(applyVal, startDate, startTimeStr);
    } else {
      applyDuration(applyVal, startDate);
    }
  };

  const handleExactHourChange = (val: number) => {
    setExactHours(val);
    recalcEnd(val, startDate, startTimeStr);
  };

  const handleDaySelect = (days: number) => {
    setDayAmount(days);
    if (startDate && startTimeStr) {
      recalcEnd(days * 24, startDate, startTimeStr);
    } else {
      applyDuration(days * 24, startDate);
    }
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
        errors.phone =
          phoneValResult.error?.errors?.[0]?.message ||
          phoneValResult.error?.issues?.[0]?.message ||
          'Invalid contact number.';
      }
    }
    if (!acceptedTerms) errors.terms = 'You must accept the terms.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  // Physical slot (spaces with a published layout)
  const [chosenSlot, setChosenSlot] = useState<{ id: string; label?: string } | null>(null);
  const [slotRefresh, setSlotRefresh] = useState(0);
  const [heldSlotLabel, setHeldSlotLabel] = useState<string | null>(null);
  const [holdReservationId, setHoldReservationId] = useState<string | null>(null);
  const [holdStartedAt, setHoldStartedAt] = useState<number | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const isBookingRef = useRef(false); // synchronous guard against double-submit

  // ── Fee Preview: fetch full breakdown so HoldModal & Estimated Total show the real amount ──
  const [feePreview, setFeePreview] = useState<{
    baseAmount: number;
    convenienceFee: number;
    handlingFee: number;
    gstAmount: number;
    totalAmount: number;
  } | null>(null);

  useEffect(() => {
    if (!spaceId || !startDT || !endDT || !selectedVehicle) {
      setFeePreview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/payment/preview-fee`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({
            parkingSpaceId: spaceId,
            vehicleType: normalizeVehicleType(selectedVehicle),
            durationType,
            startTime: startDT.toISOString(),
            endTime: endDT.toISOString(),
          }),
        });
        if (!cancelled && res.ok) {
          const json = await res.json();
          if (json.success && json.data) setFeePreview(json.data);
        }
      } catch {
        // Silently ignore — fallback to calculatedTotal
      }
    })();
    return () => { cancelled = true; };
  }, [spaceId, startDT?.getTime(), endDT?.getTime(), selectedVehicle?._id, durationType]);

  const handleHoldSlot = async () => {
    if (!validateForm() || !startDT || !endDT) return;
    setLoading(true);
    try {
      const normalizedVType = normalizeVehicleType(selectedVehicle);
      const res: any = await parkingService.holdSlot(
        spaceId!,
        normalizedVType,
        startDT.toISOString(),
        endDT.toISOString(),
        chosenSlot?.id
      );
      setHeldSlotLabel(res.slot ? `${res.slot.levelName} · ${res.slot.label}` : null);
      setHoldReservationId(res.reservationId);
      setHoldStartedAt(Date.now());
      setIsHoldModalOpen(true);
    } catch (err: any) {
      if (String(err?.response?.data?.code || '').startsWith('SLOT_')) {
        // The chosen slot was taken meanwhile — refresh the map and let them pick again.
        setChosenSlot(null);
        setSlotRefresh((n) => n + 1);
      }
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

      if (!res.ok) {
        // Extract error message from response or use default
        // Check data.error FIRST (detailed message), then data.message (generic fallback)
        const errorMsg = data?.error || data?.message || res.statusText || 'Failed to create booking';
        console.error('[Booking Error]', { status: res.status, errorMsg, data });
        alert(`${errorMsg}`);
        // Close hold modal on error for better UX
        setIsHoldModalOpen(false);
        return;
      }

      // Success (or idempotent duplicate) — the hold is now spent.
      setHoldReservationId(null);
      setIsHoldModalOpen(false);
      navigate('/bookings', { state: { referenceId: data.booking?._id ?? data.referenceId } });
    } catch (err) {
      console.error('[Booking Exception]', err);
      alert('An error occurred. Please try again.');
      // Close hold modal on error for better UX
      setIsHoldModalOpen(false);
    }
    finally {
      isBookingRef.current = false;
      setIsBooking(false);
    }
  };

  const cancelHoldSlot = async () => {
    setIsHoldModalOpen(false);
    setHoldStartedAt(null);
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
    <div className="md:pb-0 mb-24 min-h-screen flex flex-col bg-[#F2F4F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}>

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
              {step === 'select' ? t('vehicles.selectVehicle', 'Select Vehicle') : t('vehicles.completeBooking', 'Complete Booking')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {step === 'select' ? t('vehicles.chooseVehicleToContinue', 'Choose a vehicle to continue') : t('vehicles.reviewAndConfirm', 'Review & confirm your reservation')}
            </p>
          </div>

          {step === 'select' && (
            <button
              onClick={() => navigate('/add-vehicle', { state: { ...location.state, returnTo: '/vehicle-details' } })}
              className="flex items-center gap-1.5 rounded-[20px] px-3 py-2"
              style={{ backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.30)' }}
            >
              <MdAddCircle className="text-white text-[16px]" />
              <span className="text-white text-[12px] font-extrabold">{t('vehicles.add', 'Add')}</span>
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
              <div className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
                   style={{ backgroundColor: 'white', border: `1.2px solid #F0F0F5`, boxShadow: '0 4px 14px rgba(0,0,0,0.05)' }}>
                <MdDirectionsCar className="text-[52px]" style={{ color: 'rgba(220,38,38,0.35)' }} />
              </div>
              <h3 className="text-[20px] font-black mb-2" style={{ color: DARK }}>{t('vehicles.noVehicles', 'No Vehicles Yet')}</h3>
              <p className="text-[13px] text-center font-medium mb-6 leading-relaxed" style={{ color: MUTED }}>
                {t('vehicles.addVehicleDesc', 'Add your vehicle to quickly book parking spots')}
              </p>
              <button
                onClick={() => navigate('/add-vehicle', { state: { ...location.state, returnTo: '/vehicle-details' } })}
                className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
                style={{ backgroundColor: RED }}
              >
                <MdAddCircle className="text-[18px]" /> {t('vehicles.addVehicle', 'Add Vehicle')}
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
            <div className="bg-white rounded-[18px] p-3.5 mb-5 flex items-center gap-3"
                 style={{ border: `1.2px solid ${BORDER}`, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
              <div className="w-12 h-12 rounded-[12px] flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#F6F7F9' }}>
                <VehicleIcon vehicle={selectedVehicle} size={28} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black truncate" style={{ color: DARK }}>{selectedVehicle.make} {selectedVehicle.model}</p>
                <p className="text-[12px] font-medium" style={{ color: MUTED }}>{selectedVehicle.licensePlate}</p>
              </div>
              <button
                onClick={() => { setStep('select'); setSelectedVehicle(null); }}
                className="flex items-center gap-1 rounded-[8px] px-2.5 py-1.5"
                style={{ backgroundColor: '#F6F7F9', border: `1px solid ${BORDER}` }}
              >
                <MdChevronLeft className="text-[14px]" style={{ color: MUTED }} />
                <span className="text-[11px] font-bold" style={{ color: MUTED }}>{t('common.edit', 'Change')}</span>
              </button>
            </div>

            {/* ── Parking Duration section ── */}
            <div className="mb-5">
              <SectionHeader icon={<MdAccessTime />} label={t('vehicles.parkingDuration', 'Parking Duration')} />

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
                    const label = type === 'hourly' ? t('vehicles.hourly', 'Hourly') : t('vehicles.day', 'Day');
                    return (
                      <button
                        key={type}
                        onClick={() => handleDurationTypeChange(type)}
                        className="flex-1 py-3.5 rounded-[14px] text-[13px] font-extrabold transition-all"
                        style={{
                          backgroundColor: selected ? '#FFE4E6' : 'white',
                          border: `${selected ? 1.6 : 1.2}px solid ${selected ? RED : BORDER}`,
                          color: selected ? RED : '#6B7280',
                        }}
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
                          className="flex-shrink-0 rounded-[14px] px-3.5 py-2.5 text-[13px] font-extrabold transition-all"
                          style={{
                            backgroundColor: selected ? '#16A34A' : 'white',
                            border: `${exact ? 1.8 : 1.2}px solid ${selected ? '#16A34A' : BORDER}`,
                            color: selected ? 'white' : DARK,
                          }}
                        >
                          {slab.label}
                        </button>
                      );
                    })}
                  </div>

                  <InfoNote text={t('vehicles.durationNoteHourly', 'Prices may be reduced if you book for longer hours.')} />

                  {/* Exact hour selector */}
                  {slabIndex !== null && exactHours !== null && (
                    <div className="flex items-center justify-between rounded-[14px] px-4 py-3 mb-3"
                         style={{ backgroundColor: 'white', border: `1.2px solid ${BORDER}` }}>
                      <div className="flex items-center gap-2">
                        <MdAccessTime className="text-[17px]" style={{ color: RED }} />
                        <span className="text-[14px] font-extrabold" style={{ color: DARK }}>{t('vehicles.exactHours', 'Exact Hours')}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            const minVal = dynamicSlabs[slabIndex]?.min ?? 1;
                            if (exactHours > minVal) handleExactHourChange(exactHours - 1);
                          }}
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors"
                          style={{ backgroundColor: exactHours > (dynamicSlabs[slabIndex]?.min ?? 1) ? '#FFE4E6' : '#F6F7F9' }}
                        >
                          <FiMinus className="text-[16px]" style={{ color: exactHours > (dynamicSlabs[slabIndex]?.min ?? 1) ? RED : MUTED }} />
                        </button>
                        <span className="w-14 text-center text-[15px] font-black" style={{ color: DARK }}>
                          {exactHours} hr
                        </span>
                        <button
                          onClick={() => {
                            const maxVal = dynamicSlabs[slabIndex]?.max ?? 24;
                            if (exactHours < maxVal) handleExactHourChange(exactHours + 1);
                          }}
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors"
                          style={{ backgroundColor: exactHours < (dynamicSlabs[slabIndex]?.max ?? 24) ? '#FFE4E6' : '#F6F7F9' }}
                        >
                          <FiPlus className="text-[16px]" style={{ color: exactHours < (dynamicSlabs[slabIndex]?.max ?? 24) ? RED : MUTED }} />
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
                          className="flex-shrink-0 rounded-[14px] px-4 py-3 text-[15px] font-black transition-all"
                          style={{
                            backgroundColor: sel ? '#ECFDF5' : 'white',
                            border: `${sel ? 1.8 : 1.2}px solid ${sel ? '#16A34A' : BORDER}`,
                            color: sel ? '#16A34A' : DARK,
                          }}
                        >
                          {d}D
                        </button>
                      );
                    })}
                  </div>
                  <InfoNote text={t('vehicles.durationNoteDay', 'You will be charged the full day price whether you book for 1 hour or the entire day.')} />
                </>
              )}

              <OrDivider />

              {/* Date/time pickers */}
              <DateTimeCard
                label={t('vehicles.checkIn', 'Check-In')}
                accentColor={RED}
                date={startDate}
                time={startTimeStr}
                onDateChange={(d) => {
                  setStartDate(d);
                  if (durationType === 'day' && dayAmount && d) {
                    const newEnd = new Date(d);
                    newEnd.setDate(newEnd.getDate() + dayAmount);
                    setEndDate(newEnd);
                  } else if (exactHours && d && startTimeStr) {
                    recalcEnd(exactHours, d, startTimeStr);
                  } else if (durationType !== 'day') {
                    clearPreset();
                  }
                  setFormErrors((p) => ({ ...p, startTime: '' }));
                }}
                onTimeChange={(t) => {
                  setStartTimeStr(t);
                  if (exactHours) {
                    recalcEnd(exactHours, startDate, t);
                  } else if (dayAmount) {
                    recalcEnd(dayAmount * 24, startDate, t);
                  }
                  setFormErrors((p) => ({ ...p, startTime: '' }));
                }}
                minDate={new Date()}
                error={formErrors.startTime}
              />

              <DateTimeCard
                label={t('vehicles.checkOut', 'Check-Out')}
                accentColor="#10B981"
                date={endDate}
                time={endTimeStr}
                onDateChange={(d) => {
                  if (durationType !== 'day') clearPreset();
                  setEndDate(d);
                  setFormErrors((p) => ({ ...p, endTime: '' }));
                }}
                onTimeChange={(t) => {
                  if (durationType !== 'day') clearPreset();
                  setEndTimeStr(t);
                  setFormErrors((p) => ({ ...p, endTime: '' }));
                }}
                minDate={startDate ?? new Date()}
                error={formErrors.endTime}
              />

              {startDT && endDT && <DurationPreview startDT={startDT} endDT={endDT} />}

              {spaceId && startDT && endDT && endDT > startDT && space?.slotMode && space.slotMode !== 'none' && (
                <SlotPicker
                  spaceId={spaceId}
                  vehicleType={normalizeVehicleType(selectedVehicle)}
                  start={startDT}
                  end={endDT}
                  value={chosenSlot?.id || null}
                  onChange={(id, label) => setChosenSlot(id ? { id, label } : null)}
                  refreshKey={slotRefresh}
                />
              )}

              {space && (!space.slotMode || space.slotMode === 'none') && (
                <GeneratedLayoutPreview
                  vehicleSpots={space.vehicleSpots}
                  availableVehicleSpots={space.availableVehicleSpots}
                  vehicleType={normalizeVehicleType(selectedVehicle)}
                />
              )}

              {(feePreview || calculatedTotal != null) && (
                <div className="rounded-[12px] px-4 py-2.5"
                     style={{ backgroundColor: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>{t('vehicles.estimatedTotal', 'Estimated Total')}</span>
                    <span className="text-[14px] font-black" style={{ color: RED }}>
                      ₹{feePreview ? feePreview.totalAmount.toFixed(2) : Number(calculatedTotal).toFixed(2)}
                    </span>
                  </div>
                  {feePreview && (
                    <div className="mt-1.5 pt-1.5 space-y-0.5" style={{ borderTop: '1px dashed rgba(220,38,38,0.15)' }}>
                      <div className="flex justify-between text-[10px]" style={{ color: '#6B7280' }}>
                        <span>{t('vehicles.parkingPrice', 'Parking price')}</span>
                        <span className="font-semibold" style={{ color: DARK }}>₹{feePreview.baseAmount.toFixed(2)}</span>
                      </div>
                      {feePreview.convenienceFee > 0 && (
                        <div className="flex justify-between text-[10px]" style={{ color: '#6B7280' }}>
                          <span>{t('vehicles.convenienceFee', 'Convenience fee')}</span>
                          <span className="font-semibold" style={{ color: '#16a34a' }}>₹{feePreview.convenienceFee.toFixed(2)}</span>
                        </div>
                      )}
                      {feePreview.handlingFee > 0 && (
                        <div className="flex justify-between text-[10px]" style={{ color: '#6B7280' }}>
                          <span>{t('vehicles.handlingFee', 'Handling fee')}</span>
                          <span className="font-semibold" style={{ color: '#16a34a' }}>₹{feePreview.handlingFee.toFixed(2)}</span>
                        </div>
                      )}
                      {feePreview.gstAmount > 0 && (
                        <div className="flex justify-between text-[10px]" style={{ color: '#6B7280' }}>
                          <span>{t('vehicles.gst', 'GST')}</span>
                          <span className="font-semibold" style={{ color: DARK }}>₹{feePreview.gstAmount.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ── Vehicle Details ── */}
            <div className="bg-white rounded-[20px] p-4 mb-4"
                 style={{ border: `1.2px solid #F0F0F5`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
              <SectionHeader icon={<MdDirectionsCar />} label={t('vehicles.vehicleDetails', 'Vehicle Details')} />
              <InfoRow label={t('vehicles.make', 'Make')}                  value={selectedVehicle.make || '—'} />
              <InfoRow label={t('vehicles.model', 'Model')}                value={selectedVehicle.model || '—'} />
              <InfoRow label={t('vehicles.licensePlate', 'License Plate')} value={selectedVehicle.licensePlate || '—'} />
              <InfoRow label={t('vehicles.year', 'Year')}                  value={selectedVehicle.year?.toString() || '—'} />
              <InfoRow label={t('vehicles.chassis', 'Chassis')}            value={shortenChassis(selectedVehicle.chassisNumber)} />

              <div className="mt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: MUTED }}>
                  {t('vehicles.contactInfo', 'Contact Number')} <span style={{ color: RED }}>*</span>
                </span>
                <div className="flex items-center gap-2 rounded-[13px] px-3 py-3"
                     style={{ backgroundColor: '#FAFAFB', border: `1.5px solid ${formErrors.phone ? RED : BORDER}` }}>
                  <MdPhone className="text-[16px] flex-shrink-0" style={{ color: MUTED }} />
                  <input
                    type="tel"
                    value={contactNumber}
                    maxLength={10}
                    inputMode="numeric"
                    placeholder={t('kyc.mobilePlaceholder', '10-digit mobile number')}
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
              <SectionHeader icon={<MdShield />} label={t('common.termsAndConditions', 'Terms & Conditions')} />
              <p className="text-[12px] leading-relaxed mb-3" style={{ color: '#6B7280' }}>
                {t('vehicles.termsNotice', "By confirming, you agree that all vehicle details are accurate and you'll abide by the parking facility rules.")}
              </p>
              <button onClick={() => setShowTerms(true)} className="flex items-center gap-1 mb-3">
                <span className="text-[12px] font-bold underline" style={{ color: RED }}>{t('vehicles.viewFullTerms', 'View full terms')}</span>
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
                <span className="text-[12px] font-medium" style={{ color: '#6B7280' }}>
                  {t('vehicles.termsAgreement', 'I agree to the terms and cancellation policy')}
                </span>
              </div>
              {formErrors.terms && <p className="text-[11px] mt-1.5 pl-1" style={{ color: RED }}>{formErrors.terms}</p>}
            </div>

            {/* ── Confirm button ── */}
            <button
              type="button"
              onClick={handleHoldSlot}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-[16px] text-white text-[15px] font-extrabold transition-opacity disabled:opacity-60"
              style={{ height: 54, backgroundColor: 'black' }}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><MdCheckCircle className="text-[20px]" /> {t('vehicles.confirmSelection', 'Confirm Booking')}</>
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
                {t('vehicles.acceptAndClose', 'Accept & Close')}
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
        vehicleName={`${selectedVehicle?.make} ${selectedVehicle?.model}${heldSlotLabel ? ` · Slot ${heldSlotLabel}` : ''}`}
        amount={feePreview ? feePreview.totalAmount : Number(calculatedTotal)}
        isSubmitting={isBooking}
        holdStartedAt={holdStartedAt || undefined}
      />
    </div>
  );
}
