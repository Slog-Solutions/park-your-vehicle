import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User, MapPin, CreditCard, AlignLeft, Building2, Map, Hash, Sparkles, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { toast } from 'react-toastify';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';

function initials(name: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function SectionHeader({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center space-x-2 mb-4">
      <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center flex-shrink-0 text-base font-bold">
        {icon}
      </div>
      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">{label}</h3>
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
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        {label}
      </label>
      <div className="relative">
        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
          {icon}
        </div>
        <input
          type={type}
          value={masked ? '••••••••••••' : value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder={placeholder}
          disabled={disabled}
          className={`w-full glass-input rounded-2xl pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none transition-all ${
            disabled ? 'opacity-60 cursor-not-allowed' : ''
          }`}
        />
      </div>
    </div>
  );
}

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

    if (!form.name.trim()) { toast.error('Full name is required.'); return; }
    if (!form.address.trim()) { toast.error('Address is required.'); return; }
    if (!form.city.trim()) { toast.error('City is required.'); return; }
    if (!form.state.trim()) { toast.error('State is required.'); return; }
    if (!form.pincode.trim()) { toast.error('Pincode is required.'); return; }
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
<<<<<<< HEAD
    <div className="space-y-6 pb-24 max-w-4xl mx-auto min-h-screen">
      
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 flex items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
=======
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
>>>>>>> origin/devops
          <button
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-2xl glass-card border border-white/50 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-500 p-0.5 shadow-lg shadow-rose-500/25 flex-shrink-0">
            <div className="w-full h-full rounded-[14px] bg-slate-900 flex items-center justify-center text-white font-black text-xl">
              {initials(displayName)}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <Badge variant="purple">Account Details</Badge>
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Edit Profile
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Update your personal credentials and home address
            </p>
          </div>
        </div>
      </div>

      {/* Form Sections */}
      <div className="space-y-6">
        {/* Personal Information */}
        <Card variant="glass">
          <CardContent className="pt-6">
            <SectionHeader icon={<User className="w-4 h-4" />} label="Personal Information" />
            <Field
              label="Full Name"
              icon={<AlignLeft className="w-4 h-4" />}
              value={form.name}
              onChange={set('name')}
              placeholder="Enter your full name"
            />
          </CardContent>
        </Card>

        {/* Location Details */}
        <Card variant="glass">
          <CardContent className="pt-6 space-y-4">
            <SectionHeader icon={<MapPin className="w-4 h-4" />} label="Location Details" />
            <Field
              label="Address"
              icon={<MapPin className="w-4 h-4" />}
              value={form.address}
              onChange={set('address')}
              placeholder="Street / area"
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field
                label="City"
                icon={<Building2 className="w-4 h-4" />}
                value={form.city}
                onChange={set('city')}
                placeholder="City"
              />
              <Field
                label="State"
                icon={<Map className="w-4 h-4" />}
                value={form.state}
                onChange={set('state')}
                placeholder="State"
              />
              <Field
                label="Pincode"
                icon={<Hash className="w-4 h-4" />}
                value={form.pincode}
                onChange={set('pincode')}
                placeholder="6-digit pincode"
                type="number"
              />
            </div>
          </CardContent>
        </Card>

        {/* Identity Verification */}
        <Card variant="glass">
          <CardContent className="pt-6">
            <SectionHeader icon={<CreditCard className="w-4 h-4" />} label="Identity Verification" />
            <Field
              label="Aadhaar Number"
              icon={<CreditCard className="w-4 h-4" />}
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
              <p className="text-[11px] text-slate-400 font-semibold mt-1.5 pl-1">
                Tap the input above to update your 12-digit Aadhaar number
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Action Footer */}
      <div className="sticky bottom-4 z-40 glass-panel rounded-3xl p-4 border border-white/60 dark:border-white/10 shadow-2xl flex items-center gap-4">
        <Button
          variant="glass"
          className="flex-1 py-3"
          onClick={() => navigate(-1)}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          className="flex-[2] py-3 justify-center"
          onClick={handleSave}
          isLoading={loading}
        >
<<<<<<< HEAD
          <Check className="w-4 h-4 mr-1.5" />
          <span>Save Changes</span>
        </Button>
=======
          {loading ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <span className="flex items-center gap-1.5">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              Save Changes
            </span>
          )}
        </button>
>>>>>>> origin/devops
      </div>

    </div>
  );
}
