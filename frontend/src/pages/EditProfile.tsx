import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User, MapPin, CreditCard, AlignLeft, Building2, Map, Hash } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { toast } from 'react-toastify';

// ─── helpers ─────────────────────────────────────────────────────────────────

function initials(name: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ─── sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <div className="w-7 h-7 rounded-[8px] bg-[#DC2626]/[0.1] flex items-center justify-center flex-shrink-0">
        <span className="text-[#DC2626] [&>svg]:w-[15px] [&>svg]:h-[15px]">{icon}</span>
      </div>
      <span className="text-[13px] font-black text-[#1C1C2E] tracking-wide uppercase">{label}</span>
    </div>
  );
}

interface FieldProps {
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  masked?: boolean;
  onFocus?: () => void;
}

function Field({ label, icon, value, onChange, placeholder, type = 'text', disabled, masked, onFocus }: FieldProps) {
  return (
    <div className="mb-3.5">
      <span className="block text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider mb-1.5">
        {label}
      </span>
      <div className="relative">
        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] [&>svg]:w-[18px] [&>svg]:h-[18px]">
          {icon}
        </div>
        <input
          type={type}
          value={masked ? '••••••••••••' : value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder={placeholder}
          disabled={disabled}
          className={`w-full bg-[#F2F4F8] rounded-[12px] pl-[42px] pr-4 py-3.5 text-[14px] font-medium text-[#1C1C2E] placeholder:text-[#B0B7C3] border border-transparent focus:outline-none focus:border-[#DC2626] focus:bg-white transition-colors ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        />
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function EditProfile() {
  const { user, refreshUser } = useAuth() as any;
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    adhar: '',
  });

  const [adharMasked, setAdharMasked] = useState(false);

  useEffect(() => {
    if (!user) return;
    const u = user as any;
    setForm({
      name: u.name || '',
      address: u.kycData?.address || u.address || '',
      city: u.kycData?.city || u.city || '',
      state: u.kycData?.state || u.state || '',
      pincode: u.kycData?.pincode || u.pincode || '',
      adhar: '',
    });
    setAdharMasked(u.isAdharNumberGiven === true);
  }, [user]);

  const set = (field: keyof typeof form) => (v: string) =>
    setForm((prev) => ({ ...prev, [field]: v }));

  const handleSave = async () => {
    if (loading) return;

    // Validate all required fields
    if (!form.name.trim()) { toast.error('Full name is required.'); return; }
    if (!form.address.trim()) { toast.error('Address is required.'); return; }
    if (!form.city.trim()) { toast.error('City is required.'); return; }
    if (!form.state.trim()) { toast.error('State is required.'); return; }
    if (!form.pincode.trim()) { toast.error('Pincode is required.'); return; }
    // Aadhaar: required if not already provided; if already provided, masked=true is fine
    if (!adharMasked && !form.adhar.trim()) { toast.error('Aadhaar number is required.'); return; }

    setLoading(true);
    try {
      const payload: Record<string, any> = {
        name: form.name.trim(),
        kycData: {
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
        },
      };
      // Only send adhar if the user actually typed something
      if (!adharMasked && form.adhar.trim()) {
        payload.adharNumber = form.adhar.trim();
      }

      await api.patch('/auth/me', payload);
      await refreshUser();
      toast.success('Profile updated!');
      navigate(-1);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update profile.');
    } finally {
      setLoading(false);
    }
  };

  const displayName = (user as any)?.name || '';

  return (
    <div className="min-h-screen bg-[#F2F4F8] flex flex-col">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg,  #0f0f0fff 0%, #3a0404ff   100%)' }}
      >
        {/* Decorative circle — top right */}
        <div className="pointer-events-none absolute rounded-full"
          style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        {/* Decorative circle — bottom left */}
        <div className="pointer-events-none absolute rounded-full"
          style={{ bottom: -18, left: 50, width: 80, height: 80, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative px-5 pt-14 pb-[22px] flex items-center gap-3.5">
          {/* Back button */}
          <button
            onClick={() => navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <ArrowLeft size={15} className="text-white" />
          </button>

          {/* Avatar with initials */}
          <div
            className="flex-shrink-0 flex items-center justify-center rounded-[13px]"
            style={{ width: 46, height: 46, backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.35)' }}
          >
            <span className="text-white font-black text-base">{initials(displayName)}</span>
          </div>

          {/* Title + subtitle */}
          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              Edit Profile
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              Update your personal details
            </p>
          </div>
        </div>
      </div>

      {/* ── Scrollable form ───────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-5">

        {/* Personal Information */}
        <div className="bg-white rounded-[18px] border border-[#F0F0F5] shadow-sm p-4 mb-4">
          <SectionHeader icon={<User />} label="Personal Information" />
          <Field
            label="Full Name"
            icon={<AlignLeft />}
            value={form.name}
            onChange={set('name')}
            placeholder="Enter your full name"
          />
        </div>

        {/* Location Details */}
        <div className="bg-white rounded-[18px] border border-[#F0F0F5] shadow-sm p-4 mb-4">
          <SectionHeader icon={<MapPin />} label="Location Details" />
          <Field
            label="Address"
            icon={<MapPin />}
            value={form.address}
            onChange={set('address')}
            placeholder="Street / area"
          />
          <Field
            label="City"
            icon={<Building2 />}
            value={form.city}
            onChange={set('city')}
            placeholder="City"
          />
          <Field
            label="State"
            icon={<Map />}
            value={form.state}
            onChange={set('state')}
            placeholder="State"
          />
          <Field
            label="Pincode"
            icon={<Hash />}
            value={form.pincode}
            onChange={set('pincode')}
            placeholder="6-digit pincode"
            type="number"
          />
        </div>

        {/* Identity Verification */}
        <div className="bg-white rounded-[18px] border border-[#F0F0F5] shadow-sm p-4 mb-4">
          <SectionHeader icon={<CreditCard />} label="Identity Verification" />
          <Field
            label="Aadhaar Number"
            icon={<CreditCard />}
            value={form.adhar}
            onChange={set('adhar')}
            placeholder="12-digit Aadhaar number"
            type="number"
            masked={adharMasked}
            onFocus={() => {
              if (adharMasked) {
                setAdharMasked(false);
                setForm((prev) => ({ ...prev, adhar: '' }));
              }
            }}
          />
          {(user as any)?.isAdharNumberGiven && adharMasked && (
            <p className="text-[11px] text-[#9CA3AF] font-medium -mt-2 mb-1 pl-1">
              Tap to update your Aadhaar number
            </p>
          )}
        </div>

        <div className="h-4" />
      </div>

      {/* ── Action row ────────────────────────────────────────────────────── */}
      <div className="bg-white border-t border-[#F0F0F5] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] px-5 pt-4 pb-6 flex gap-3 flex-shrink-0">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex-1 h-[52px] rounded-[14px] border border-[#E9EBF0] text-[#6B7280] font-bold text-[14px] hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={loading}
          className="flex-[2] h-[52px] rounded-[14px] bg-[#10082b] text-white font-extrabold text-[15px] hover:bg-[#b91c1c] disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <span className="flex items-center gap-1.5">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              Save Changes
            </span>
          )}
        </button>
      </div>

    </div>
  );
}
