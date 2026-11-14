// src/pages/VehicleList.tsx
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  MdArrowBackIosNew, MdAddCircle, MdDirectionsCar, MdTwoWheeler,
  MdLocalShipping, MdCalendarToday, MdNumbers, MdVerified,
  MdErrorOutline, MdDeleteOutline,
} from 'react-icons/md';

const API_BASE = import.meta.env.VITE_BASE_URL || '';

// ── helpers ───────────────────────────────────────────────────────────────────

function getVehicleType(v: any): 'two' | 'four' | 'heavy' {
  const t = (v.vehicleType || '').toLowerCase();
  if (t.includes('two') || t.includes('2w') || t === '2-wheeler') return 'two';
  if (t.includes('heavy') || t.includes('hv') || t.includes('truck')) return 'heavy';
  return 'four';
}

function shortenChassis(chassis?: string) {
  if (!chassis) return '—';
  if (chassis.length <= 8) return chassis;
  return `${chassis.slice(0, 4)}…${chassis.slice(-3)}`;
}

function fmtDate(dateStr?: string) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear().toString().slice(-2)}`;
  } catch { return '—'; }
}

// ── VehicleCard ───────────────────────────────────────────────────────────────

function VehicleCard({ vehicle, onDelete }: { vehicle: any; onDelete: (id: string) => void }) {
  const { t } = useTranslation();
  const type = getVehicleType(vehicle);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const VehicleIcon = type === 'two' ? MdTwoWheeler : type === 'heavy' ? MdLocalShipping : MdDirectionsCar;

  return (
    <div
      className="bg-white rounded-[18px] overflow-hidden flex flex-col"
      style={{
        border: '1.2px solid #E9EBF0',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      }}
    >
      {/* Icon area */}
      <div className="flex-1 flex items-center justify-center py-5 bg-black">
        <VehicleIcon className="text-[42px] text-[#CBCDD6]" />
      </div>

      {/* Make name */}
      <p className="text-center text-[13px] font-black px-3 truncate" style={{ color: '#1C1C2E' }}>
        {vehicle.make} {vehicle.model}
      </p>

      {/* License plate badge */}
      <div className="flex justify-center mt-1.5 mb-2.5">
        <div className="rounded-[6px] px-2.5 py-1" style={{ backgroundColor: '#DC2626' }}>
          <span className="text-white text-[10px] font-extrabold tracking-[1.2px]">
            {vehicle.licensePlate || '—'}
          </span>
        </div>
      </div>

      {/* Detail strip */}
      <div
        className="mx-3 mb-3 rounded-[10px] px-2.5 py-2 flex flex-col gap-1"
        style={{ backgroundColor: '#F6F7F9' }}
      >
        {[
          { Icon: MdCalendarToday, label: t('vehicles.year', 'Year'), value: vehicle.year?.toString() || '—' },
          { Icon: MdNumbers, label: t('vehicles.chassis', 'Chassis'), value: shortenChassis(vehicle.chassisNumber) },
          { Icon: MdVerified, label: t('vehicles.regDate', 'Reg.'), value: fmtDate(vehicle.registrationDate) },
        ].map(({ Icon, label, value }) => (
          <div key={label} className="flex items-center gap-1">
            <Icon className="text-[10px] flex-shrink-0" style={{ color: '#B0B7C3' }} />
            <span className="text-[10px] font-medium" style={{ color: '#9CA3AF' }}>{label}</span>
            <span className="ml-auto text-[10px] font-bold truncate max-w-[70px] text-right" style={{ color: '#1C1C2E' }}>{value}</span>
          </div>
        ))}
      </div>

      {/* Delete button */}
      {confirmDelete ? (
        <div className="mx-3 mb-3 flex gap-1.5">
          <button
            onClick={() => setConfirmDelete(false)}
            className="flex-1 h-8 rounded-[8px] text-[11px] font-bold border border-gray-200 text-gray-500"
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            onClick={() => { onDelete(vehicle._id); setConfirmDelete(false); }}
            className="flex-1 h-8 rounded-[8px] text-[11px] font-bold text-white"
            style={{ backgroundColor: '#DC2626' }}
          >
            {t('common.delete', 'Delete')}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirmDelete(true)}
          className="mx-3 mb-3 h-8 rounded-[8px] flex items-center justify-center gap-1 border border-gray-100 text-[11px] font-bold text-gray-400 hover:border-red-200 hover:text-[#DC2626] transition-colors"
        >
          <MdDeleteOutline className="text-sm" />
          {t('vehicles.removeVehicle', 'Remove')}
        </button>
      )}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-8 py-16">
      <div
        className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
        style={{
          backgroundColor: 'white',
          border: '1.2px solid #F0F0F5',
          boxShadow: '0 4px 14px rgba(0,0,0,0.05)',
        }}
      >
        <MdDirectionsCar className="text-[52px]" style={{ color: 'rgba(220,38,38,0.35)' }} />
      </div>
      <h3 className="text-[20px] font-black mb-2" style={{ color: '#1C1C2E', letterSpacing: -0.3 }}>
        {t('vehicles.noVehicles', 'No Vehicles Yet')}
      </h3>
      <p className="text-[13px] font-medium text-center leading-relaxed mb-6" style={{ color: '#9CA3AF' }}>
        {t('vehicles.addVehicleDesc', 'Add your first vehicle to start parking with ease.')}
      </p>
      <button
        onClick={onAdd}
        className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
        style={{ backgroundColor: '#DC2626' }}
      >
        <MdAddCircle className="text-[18px]" />
        {t('vehicles.addVehicle', 'Add Vehicle')}
      </button>
    </div>
  );
}

// ── Error state ───────────────────────────────────────────────────────────────

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-8 py-16">
      <div
        className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
        style={{ backgroundColor: '#FEF2F2', border: '1.2px solid #FECACA' }}
      >
        <MdErrorOutline className="text-[52px] text-[#EF4444]" />
      </div>
      <p className="text-[15px] text-center mb-6" style={{ color: '#6B7280' }}>{message}</p>
      <button
        onClick={onRetry}
        className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
        style={{ backgroundColor: '#DC2626' }}
      >
        {t('vehicles.retry', 'Retry')}
      </button>
    </div>
  );
}

// ── Shimmer ───────────────────────────────────────────────────────────────────

function ShimmerGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 p-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="rounded-[18px] animate-pulse"
          style={{ height: 220, backgroundColor: '#E5E7EB' }}
        />
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function VehicleList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchVehicles = async () => {
    setLoading(true); setError('');
    try {
      const token = localStorage.getItem('token');
      const { data } = await axios.get(`${API_BASE}/api/booking/data/vehicles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setVehicles(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch vehicles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchVehicles(); }, []);

  const handleDelete = async (vehicleId: string) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_BASE}/api/booking/data/vehicles/${vehicleId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setVehicles((prev) => prev.filter((v) => v._id !== vehicleId));
      toast.success(t('vehicles.vehicleRemoved', 'Vehicle removed.'));
    } catch (err: any) {
      toast.error(err.response?.data?.message || t('vehicles.failedDelete', 'Failed to delete vehicle.'));
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8] md:pb-0 pb-28"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}
      >
        {/* Decorative circles */}
        <div className="pointer-events-none absolute rounded-full"
          style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <div className="pointer-events-none absolute rounded-full"
          style={{ bottom: -20, left: 40, width: 90, height: 90, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          {/* Back */}
          <button
            onClick={() => navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          {/* Title */}
          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {t('vehicles.myVehicles', 'My Vehicles')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {t('vehicles.manageVehicles', 'Manage your saved vehicles')}
            </p>
          </div>

          {/* Add button */}
          <button
            onClick={() => navigate('/add-vehicle', { state: { returnTo: '/check-vehicle' } })}
            className="flex items-center gap-1.5 rounded-[20px] px-3.5 py-2.5"
            style={{
              backgroundColor: 'white',
              boxShadow: '0 4px 8px rgba(0,0,0,0.10)',
            }}
          >
            <MdAddCircle className="text-[16px]" style={{ color: '#DC2626' }} />
            <span className="text-[13px] font-extrabold" style={{ color: '#DC2626' }}>{t('vehicles.add', 'Add')}</span>
          </button>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      {loading ? (
        <ShimmerGrid />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchVehicles} />
      ) : vehicles.length === 0 ? (
        <EmptyState onAdd={() => navigate('/add-vehicle', { state: { returnTo: '/check-vehicle' } })} />
      ) : (
        <div className="grid grid-cols-2 gap-3 p-4">
          {vehicles.map((vehicle) => (
            <VehicleCard key={vehicle._id} vehicle={vehicle} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  );
}
