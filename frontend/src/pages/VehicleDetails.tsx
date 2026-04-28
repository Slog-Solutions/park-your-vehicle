import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  MdArrowBackIosNew, MdDirectionsCar, MdTwoWheeler, MdLocalShipping,
  MdAddCircle, MdCheckCircle, MdAccessTime, MdCalendarToday, MdNumbers,
  MdVerified, MdPhone, MdShield, MdChevronRight, MdChevronLeft,MdDeleteOutline
} from 'react-icons/md';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

// ── helpers ────────────────────────────────────────────────────────────────────

function getVehicleType(v: any): 'two' | 'four' | 'heavy' {
  const t = (v.vehicleType || v.model || '').toLowerCase();
  if (t.includes('two') || t.includes('2w') || t === '2-wheeler' || t.includes('bike') || t.includes('scooter') || t.includes('cycle')) return 'two';
  if (t.includes('heavy') || t.includes('hv') || t.includes('truck') || t.includes('bus')) return 'heavy';
  return 'four';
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
  if (c.length <= 8) return c;
  return `${c.slice(0, 4)}…${c.slice(-3)}`;
}

// ── sub-components ─────────────────────────────────────────────────────────────

function VehicleIcon({ vehicle, size = 36 }: { vehicle: any; size?: number }) {
  const type = getVehicleType(vehicle);
  const Icon = type === 'two' ? MdTwoWheeler : type === 'heavy' ? MdLocalShipping : MdDirectionsCar;
  return <Icon style={{ fontSize: size, color: '#CBCDD6' }} />;
}

function VehicleSelectCard({
 vehicle,
 selected,
 onSelect,
 onDelete
}:{
 vehicle:any;
 selected:boolean;
 onSelect:()=>void;
 onDelete:(e:any)=>void;
}){
  return (
    <div
      onClick={onSelect}
      className=" relative rounded-[18px] overflow-hidden flex flex-col cursor-pointer transition-all"
      style={{
        border: selected ? '2px solid #DC2626' : '1.2px solid #E9EBF0',
        boxShadow: selected ? '0 4px 16px rgba(220,38,38,0.18)' : '0 2px 8px rgba(0,0,0,0.06)',
        backgroundColor: 'white',
      }}
    >
      <button
onClick={onDelete}
className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full flex items-center justify-center"
style={{
background:"#fff",
boxShadow:"0 2px 8px rgba(0,0,0,.12)"
}}
>
<MdDeleteOutline
className="text-[18px]"
style={{color:"#DC2626"}}
/>
</button>
      {selected && (
        <div
          className="flex items-center justify-center gap-1 py-1.5"
          style={{ backgroundColor: '#DC2626' }}
        >
          <MdCheckCircle className="text-white text-[13px]" />
          <span className="text-white text-[11px] font-extrabold">Selected</span>
        </div>
      )}

      <div className="flex items-center justify-center py-4 bg-white">
        <VehicleIcon vehicle={vehicle} size={40} />
      </div>

      <p className="text-center text-[12px] font-black px-3 truncate" style={{ color: '#1C1C2E' }}>
        {vehicle.make} {vehicle.model}
      </p>

      <div className="flex justify-center mt-1.5 mb-2.5">
        <div className="rounded-[6px] px-2.5 py-1" style={{ backgroundColor: '#1C1C2E' }}>
          <span className="text-white text-[10px] font-extrabold tracking-[1.2px]">
            {vehicle.licensePlate || '—'}
          </span>
        </div>
      </div>

      <div className="mx-3 mb-3 rounded-[10px] px-2.5 py-2 flex flex-col gap-1" style={{ backgroundColor: '#F6F7F9' }}>
        {[
          { Icon: MdCalendarToday, label: 'Year', value: vehicle.year?.toString() || '—' },
          { Icon: MdNumbers, label: 'Chassis', value: shortenChassis(vehicle.chassisNumber) },
          { Icon: MdVerified, label: 'Reg.', value: fmtDate(vehicle.registrationDate) },
        ].map(({ Icon, label, value }) => (
          <div key={label} className="flex items-center gap-1">
            <Icon className="text-[10px] flex-shrink-0" style={{ color: '#B0B7C3' }} />
            <span className="text-[10px] font-medium" style={{ color: '#9CA3AF' }}>{label}</span>
            <span className="ml-auto text-[10px] font-bold truncate max-w-[70px] text-right" style={{ color: '#1C1C2E' }}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SectionCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-[20px] p-4 mb-4" style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
      <div className="flex items-center gap-2.5 mb-4">
        <div className="w-7 h-7 rounded-[8px] flex items-center justify-center" style={{ backgroundColor: 'rgba(220,38,38,0.10)' }}>
          <span style={{ color: '#DC2626', fontSize: 15 }}>{icon}</span>
        </div>
        <span className="text-[13px] font-black uppercase tracking-wide" style={{ color: '#1C1C2E' }}>{title}</span>
      </div>
      {children}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2" style={{ borderBottom: '1px solid #F6F7F9' }}>
      <span className="text-[13px] font-medium" style={{ color: '#9CA3AF' }}>{label}</span>
      <span className="text-[13px] font-bold" style={{ color: '#1C1C2E' }}>{value}</span>
    </div>
  );
}

// ── Time slot dropdown ─────────────────────────────────────────────────────────

function TimeDropdown({
  label, value, onChange, disabled, minDate, error,
}: {
  label: string;
  value: Date | null;
  onChange: (d: Date | null) => void;
  disabled?: boolean;
  minDate?: Date;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const fmtTime = (d: Date | null) => {
    if (!d) return 'Select time';
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const generateSlots = () => {
    const slots: string[] = [];
    const now = new Date();
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m += 30) {
        const slot = new Date();
        slot.setHours(h, m, 0, 0);
        if (disabled && minDate && slot <= minDate) continue;
        if (!disabled && slot < now) continue;
        slots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
      }
    }
    return slots;
  };

  return (
    <div>
      <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>{label}</span>
      <div ref={ref} className="relative">

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="w-full flex items-center justify-between rounded-[13px] px-3 py-3 transition-all"
          style={{
            backgroundColor: open ? '#FFFFFF' : '#FAFAFB',
            border: `1.5px solid ${error ? '#DC2626' : open ? '#DC2626' : '#E9EBF0'}`,
          }}
        >
          <div className="flex items-center gap-2">
            <MdAccessTime className="text-[16px]" style={{ color: '#9CA3AF' }} />
            <span className="text-[13px] font-medium" style={{ color: value ? '#1C1C2E' : '#B0B7C3' }}>
              {fmtTime(value)}
            </span>
          </div>
          <MdChevronRight
            className="text-[16px] transition-transform"
            style={{ color: '#9CA3AF', transform: open ? 'rotate(90deg)' : 'none' }}
          />
        </button>

        {open && (
          <div
            className="absolute left-0 right-0 mt-1.5 rounded-[14px] overflow-hidden z-20"
            style={{ backgroundColor: 'white', border: '1.2px solid #E9EBF0', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', maxHeight: 220, overflowY: 'auto' }}
          >
            <div className="grid grid-cols-3 gap-1 p-2">
              {generateSlots().map((t) => {
                const [hh, mm] = t.split(':').map(Number);
                const d = value ? new Date(value) : new Date();
                d.setHours(hh, mm, 0, 0);
                const isSelected = value && value.getHours() === hh && value.getMinutes() === mm;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => { onChange(d); setOpen(false); }}
                    className="rounded-[8px] py-2 text-[12px] font-bold transition-colors"
                    style={{
                      backgroundColor: isSelected ? '#DC2626' : 'transparent',
                      color: isSelected ? 'white' : '#1C1C2E',
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-[11px] mt-1 pl-1" style={{ color: '#DC2626' }}>{error}</p>}
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────────

export default function VehicleDetails() {
  const location = useLocation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<any>(null);
  const [manualStartTime, setManualStartTime] = useState<Date | null>(null);
  const [manualEndTime, setManualEndTime] = useState<Date | null>(null);
  const [contactNumber, setContactNumber] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'select' | 'book'>('select');

  const { spaceId, userId, startTime: incomingStart, endTime: incomingEnd, totalAmount: incomingTotal } = location.state || {};

  useEffect(() => {
    (async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking/data/vehicles`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error();
        setVehicles(await res.json());
      } catch { /* handled via empty array */ }
      finally { setFetchLoading(false); }
    })();
  }, []);

  useEffect(() => {
    if (incomingStart) { const d = new Date(incomingStart); if (!isNaN(d.getTime())) setManualStartTime(d); }
    if (incomingEnd)   { const d = new Date(incomingEnd);   if (!isNaN(d.getTime())) setManualEndTime(d); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectVehicle = (v: any) => {
    setSelectedVehicle(v);
    setContactNumber(v.contactNumber || '');
    setFormErrors({});
    setStep('book');
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    const now = new Date();
    if (!manualStartTime) errors.startTime = 'Start time is required.';
    else if (manualStartTime < now) errors.startTime = 'Start time cannot be in the past.';
    if (!manualEndTime) errors.endTime = 'End time is required.';
    else if (manualEndTime <= (manualStartTime || now)) errors.endTime = 'End time must be after start time.';
    const clean = contactNumber.replace(/\D/g, '');
    if (!clean) errors.phone = 'Contact number is required.';
    else if (!/^\d{10}$/.test(clean)) errors.phone = 'Enter a valid 10-digit number.';
    if (!acceptedTerms) errors.terms = 'You must accept the terms and conditions.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({
          parkingSpaceId: spaceId,
          userId,
          startTime: manualStartTime!.toISOString(),
          endTime: manualEndTime!.toISOString(),
          vehicleNumber: selectedVehicle.licensePlate,
          vehicleType: selectedVehicle.vehicleType ?? selectedVehicle.model,
          vehicleModel: selectedVehicle.model,
          contactNumber,
          chassisNumber: selectedVehicle.chassisNumber,
          status: 'confirmed',
        }),
      });
      const text = await res.text();
      let data: any;
      try { data = JSON.parse(text); } catch { data = { message: text }; }
      if (!res.ok) { alert(`Error: ${data.message || res.statusText}`); return; }
      navigate('/bookings', { state: { referenceId: data.booking?._id ?? data.referenceId } });
    } catch { alert('An error occurred. Please try again.'); }
    finally { setLoading(false); }
  };

  const handleDeleteVehicle = async (
 vehicleId:string,
 e:any
)=>{
e.stopPropagation();

const ok = window.confirm(
 "Delete this vehicle?"
);

if(!ok) return;

try{
const res = await fetch(
`${import.meta.env.VITE_BASE_URL}/api/booking/data/vehicles/${vehicleId}`,
{
 method:"DELETE",
 headers:{
   Authorization:`Bearer ${localStorage.getItem("token")}`
 }
}
);

const data = await res.json();

if(!res.ok){
 alert(data.message || "Delete failed");
 return;
}

setVehicles(prev =>
 prev.filter(v=>v._id!==vehicleId)
);

if(selectedVehicle?._id===vehicleId){
 setSelectedVehicle(null);
}

}catch(err){
alert("Failed to delete vehicle");
}
};
//dwddwedwed
  const handleBack = () => {
    if (step === 'book') {
      setStep('select');
      setSelectedVehicle(null);
      setFormErrors({});
      setAcceptedTerms(false);
    } else {
      navigate(-1);
    }
  };

  const headerSubtitle = step === 'select' ? 'Choose a vehicle to continue' : 'Set parking time & confirm';

  const duration = manualStartTime && manualEndTime
    ? Math.max(0, (manualEndTime.getTime() - manualStartTime.getTime()) / 3600000)
    : null;

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8]"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}
      >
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

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {step === 'select' ? 'Select Vehicle' : 'Complete Booking'}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {headerSubtitle}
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
      <div className="flex-1 overflow-y-auto px-4 py-5">

        {/* ── Step 1: Vehicle selection ── */}
        {step === 'select' && (
          <>
            {fetchLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-[18px] animate-pulse" style={{ height: 210, backgroundColor: '#E5E7EB' }} />
                ))}
              </div>
            ) : vehicles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8">
                <div className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
                  style={{ backgroundColor: 'white', border: '1.2px solid #F0F0F5', boxShadow: '0 4px 14px rgba(0,0,0,0.05)' }}>
                  <MdDirectionsCar className="text-[52px]" style={{ color: 'rgba(220,38,38,0.35)' }} />
                </div>
                <h3 className="text-[20px] font-black mb-2" style={{ color: '#1C1C2E' }}>No Vehicles Yet</h3>
                <p className="text-[13px] text-center font-medium mb-6 leading-relaxed" style={{ color: '#9CA3AF' }}>
                  Add your first vehicle to start parking.
                </p>
                <button
                  onClick={() => navigate('/add-vehicle')}
                  className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
                  style={{ backgroundColor: '#DC2626' }}
                >
                  <MdAddCircle className="text-[18px]" />
                  Add Vehicle
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {vehicles.map((v) => (
<VehicleSelectCard
 key={v._id}
 vehicle={v}
 selected={selectedVehicle?._id===v._id}
 onSelect={()=>handleSelectVehicle(v)}
 onDelete={(e)=>handleDeleteVehicle(v._id,e)}
/>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Step 2: Booking form ── */}
        {step === 'book' && selectedVehicle && (
          <>
            {/* Selected vehicle summary */}
            <div
              className="bg-white rounded-[18px] p-3.5 mb-4 flex items-center gap-3"
              style={{ border: '1.2px solid #E9EBF0', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            >
              <div className="w-12 h-12 rounded-[12px] flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#F6F7F9' }}>
                <VehicleIcon vehicle={selectedVehicle} size={28} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black truncate" style={{ color: '#1C1C2E' }}>
                  {selectedVehicle.make} {selectedVehicle.model}
                </p>
                <p className="text-[12px] font-medium" style={{ color: '#9CA3AF' }}>{selectedVehicle.licensePlate}</p>
              </div>
              <button
                onClick={() => { setStep('select'); setSelectedVehicle(null); }}
                className="flex items-center gap-1 rounded-[8px] px-2.5 py-1.5"
                style={{ backgroundColor: '#F6F7F9', border: '1px solid #E9EBF0' }}
              >
                <MdChevronLeft className="text-[14px]" style={{ color: '#9CA3AF' }} />
                <span className="text-[11px] font-bold" style={{ color: '#9CA3AF' }}>Change</span>
              </button>
            </div>

            {/* Time selection */}
            <SectionCard icon={<MdAccessTime />} title="Parking Time">
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
                    Start Date
                  </span>
                  <div
                    className="flex items-center gap-2 rounded-[13px] px-3 py-3"
                    style={{ backgroundColor: '#FAFAFB', border: `1.5px solid ${formErrors.startTime ? '#DC2626' : '#E9EBF0'}` }}
                  >
                    <MdCalendarToday className="text-[14px] flex-shrink-0" style={{ color: '#9CA3AF' }} />
                    <DatePicker
                      selected={manualStartTime}
                      onChange={(d) => { setManualStartTime(d); setFormErrors((p) => ({ ...p, startTime: '' })); }}
                      minDate={new Date()}
                      placeholderText="Pick date"
                      dateFormat="dd MMM yy"
                      className="bg-transparent text-[12px] font-medium outline-none w-full text-[#1C1C2E]"
                    />
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
                    End Date
                  </span>
                  <div
                    className="flex items-center gap-2 rounded-[13px] px-3 py-3"
                    style={{ backgroundColor: '#FAFAFB', border: `1.5px solid ${formErrors.endTime ? '#DC2626' : '#E9EBF0'}` }}
                  >
                    <MdCalendarToday className="text-[14px] flex-shrink-0" style={{ color: '#9CA3AF' }} />
                    <DatePicker
                      selected={manualEndTime}
                      onChange={(d) => { setManualEndTime(d); setFormErrors((p) => ({ ...p, endTime: '' })); }}
                      minDate={manualStartTime || new Date()}
                      placeholderText="Pick date"
                      dateFormat="dd MMM yy"
                      className="bg-transparent text-[12px] font-medium outline-none w-full text-[#1C1C2E]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <TimeDropdown
                  label="Start Time"
                  value={manualStartTime}
                  onChange={(d) => { setManualStartTime(d); setFormErrors((p) => ({ ...p, startTime: '' })); }}
                  error={formErrors.startTime}
                />
                <TimeDropdown
                  label="End Time"
                  value={manualEndTime}
                  onChange={(d) => { setManualEndTime(d); setFormErrors((p) => ({ ...p, endTime: '' })); }}
                  disabled
                  minDate={manualStartTime || undefined}
                  error={formErrors.endTime}
                />
              </div>

              {/* Duration / cost summary */}
              {duration !== null && duration > 0 && (
                <div className="mt-3 rounded-[12px] px-3 py-2.5" style={{ backgroundColor: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>Duration</span>
                    <span className="text-[13px] font-extrabold" style={{ color: '#DC2626' }}>
                      {duration < 1 ? `${Math.round(duration * 60)} min` : `${duration.toFixed(1)} hrs`}
                    </span>
                  </div>
                  {incomingTotal != null && (
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>Estimated Total</span>
                      <span className="text-[14px] font-black" style={{ color: '#DC2626' }}>₹{Number(incomingTotal).toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}
            </SectionCard>

            {/* Vehicle details */}
            <SectionCard icon={<MdDirectionsCar />} title="Vehicle Details">
              <InfoRow label="Make" value={selectedVehicle.make || '—'} />
              <InfoRow label="Model" value={selectedVehicle.model || '—'} />
              <InfoRow label="License Plate" value={selectedVehicle.licensePlate || '—'} />
              <InfoRow label="Year" value={selectedVehicle.year?.toString() || '—'} />
              <InfoRow label="Chassis" value={shortenChassis(selectedVehicle.chassisNumber)} />

              {/* Contact number */}
              <div className="mt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
                  Contact Number <span style={{ color: '#DC2626' }}>*</span>
                </span>
                <div
                  className="flex items-center gap-2 rounded-[13px] px-3 py-3"
                  style={{ backgroundColor: '#FAFAFB', border: `1.5px solid ${formErrors.phone ? '#DC2626' : '#E9EBF0'}` }}
                >
                  <MdPhone className="text-[16px] flex-shrink-0" style={{ color: '#9CA3AF' }} />
                  <input
                    type="tel"
                    value={contactNumber}
                    maxLength={10}
                    inputMode="numeric"
                    placeholder="10-digit mobile number"
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setContactNumber(v);
                      setFormErrors((p) => ({ ...p, phone: '' }));
                    }}
                    className="flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-[#B0B7C3]"
                    style={{ color: '#1C1C2E' }}
                  />
                </div>
                {formErrors.phone && <p className="text-[11px] mt-1 pl-1" style={{ color: '#DC2626' }}>{formErrors.phone}</p>}
              </div>
            </SectionCard>

            {/* Terms */}
            <SectionCard icon={<MdShield />} title="Terms & Conditions">
              <p className="text-[12px] leading-relaxed mb-3" style={{ color: '#6B7280' }}>
                By confirming, you agree that all vehicle details are accurate and you'll abide by the parking facility rules. Violations may result in penalties.
              </p>
              <button
                type="button"
                onClick={() => setShowTerms(true)}
                className="flex items-center gap-1 mb-3"
              >
                <span className="text-[12px] font-bold underline" style={{ color: '#DC2626' }}>View full terms</span>
                <MdChevronRight className="text-[14px]" style={{ color: '#DC2626' }} />
              </button>

              <div
                onClick={() => { setAcceptedTerms((p) => !p); setFormErrors((e) => ({ ...e, terms: '' })); }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <div
                  className="w-5 h-5 rounded-[5px] flex items-center justify-center flex-shrink-0 transition-colors"
                  style={{ backgroundColor: acceptedTerms ? '#DC2626' : 'white', border: `2px solid ${acceptedTerms ? '#DC2626' : '#D1D5DB'}` }}
                >
                  {acceptedTerms && (
                    <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                      <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <span className="text-[12px] font-medium" style={{ color: '#6B7280' }}>
                  I agree to the terms and conditions
                </span>
              </div>
              {formErrors.terms && <p className="text-[11px] mt-1.5 pl-1" style={{ color: '#DC2626' }}>{formErrors.terms}</p>}
            </SectionCard>

            {/* Submit */}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-[16px] text-white text-[15px] font-extrabold mb-8 transition-opacity disabled:opacity-60"
              style={{ height: 54, backgroundColor: '#DC2626' }}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <MdCheckCircle className="text-[20px]" />
                  Confirm Booking
                </>
              )}
            </button>
          </>
        )}
      </div>

      {/* ── Terms modal ─────────────────────────────────────────────────── */}
      {showTerms && (
        <div
          className="fixed inset-0 z-50 flex items-end"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onClick={() => setShowTerms(false)}
        >
          <div
            className="w-full rounded-t-[28px] overflow-hidden"
            style={{ backgroundColor: 'white', maxHeight: '75vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-4" style={{ borderBottom: '1px solid #F0F0F5' }}>
              <h2 className="text-[17px] font-black" style={{ color: '#1C1C2E' }}>Terms & Conditions</h2>
              <button onClick={() => setShowTerms(false)} className="text-[22px] font-bold leading-none" style={{ color: '#9CA3AF' }}>×</button>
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
                  <p className="text-[13px] font-black mb-1" style={{ color: '#1C1C2E' }}>{title}</p>
                  <p className="text-[12px] leading-relaxed" style={{ color: '#6B7280' }}>{body}</p>
                </div>
              ))}
            </div>
            <div className="px-5 pb-6 pt-3">
              <button
                onClick={() => { setShowTerms(false); setAcceptedTerms(true); }}
                className="w-full rounded-[14px] text-white text-[14px] font-extrabold"
                style={{ height: 50, backgroundColor: '#DC2626' }}
              >
                Accept & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
