import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User, MapPin, CreditCard, AlignLeft, Building2, Map, Hash, Sparkles, Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { editProfileSchema, ProfileInput } from '@/schemas/index';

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

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon: React.ReactNode;
  masked?: boolean;
}

const Field = React.forwardRef<HTMLInputElement, FieldProps>(
  ({ label, icon, masked, className, disabled, type = 'text', ...rest }, ref) => {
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
            ref={ref}
            disabled={disabled}
            {...rest}
            value={masked ? '••••••••••••' : rest.value}
            className={`w-full glass-input rounded-2xl pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none transition-all ${
              disabled ? 'opacity-60 cursor-not-allowed' : ''
            } ${className || ''}`}
          />
        </div>
      </div>
    );
  }
);
Field.displayName = 'Field';

export default function EditProfile() {
  const { user, refreshUser } = useAuth() as any;
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [adharMasked, setAdharMasked] = useState(false);

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<ProfileInput>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: {
      name: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      adhar: '',
    }
  });

  useEffect(() => {
    if (!user) return;
    const u = user as any;
    const isSeller = u.role === 'seller';
    setValue('name', u.name || '');
    if (isSeller) {
      setValue('address', u.userAddress?.fullAddress || u.kycData?.address || u.address || '');
      setValue('city', u.userAddress?.city || u.kycData?.city || u.city || '');
      setValue('state', u.userAddress?.state || u.kycData?.state || u.state || '');
      setValue('pincode', u.userAddress?.pincode || u.kycData?.pincode || u.pincode || '');
    } else {
      setValue('address', u.kycData?.address || u.address || '');
      setValue('city', u.kycData?.city || u.city || '');
      setValue('state', u.kycData?.state || u.state || '');
      setValue('pincode', u.kycData?.pincode || u.pincode || '');
    }
    setValue('adhar', '');
    setAdharMasked(u.isAdharNumberGiven === true);
  }, [user, setValue]);

  const onSubmit = async (data: ProfileInput) => {
    if (loading) return;

    if (!adharMasked && !data.adhar?.trim()) {
      toast.error('Aadhaar number is required.');
      return;
    }

    setLoading(true);
    try {
      const isSeller = user?.role === 'seller';
      let payload: Record<string, any>;
      if (isSeller) {
        payload = {
          name: data.name.trim(),
          userAddress: {
            fullAddress: data.address.trim(),
            city: data.city.trim(),
            state: data.state.trim(),
            pincode: data.pincode.trim(),
          },
        };
        if (!adharMasked && data.adhar?.trim()) {
          payload.adharNumber = data.adhar.trim();
        }
      } else {
        payload = {
          name: data.name.trim(),
          kycData: {
            address: data.address.trim(),
            city: data.city.trim(),
            state: data.state.trim(),
            pincode: data.pincode.trim(),
          },
        };
        if (!adharMasked && data.adhar?.trim()) {
          payload.adharNumber = data.adhar.trim();
        }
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
    <div className="min-h-screen bg-[#F2F4F8] dark:bg-slate-950 text-slate-800 dark:text-white px-4 py-8">
      <div className="space-y-6 pb-24 max-w-4xl mx-auto">
      
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 flex items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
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
              {...register('name')}
              placeholder="Enter your full name"
            />
            {errors.name && (
              <p className="mt-1 text-xs font-semibold text-rose-500">{errors.name.message}</p>
            )}
          </CardContent>
        </Card>

        {/* Location Details */}
        <Card variant="glass">
          <CardContent className="pt-6 space-y-4">
            <SectionHeader icon={<MapPin className="w-4 h-4" />} label="Location Details" />
            <Field
              label="Address"
              icon={<MapPin className="w-4 h-4" />}
              {...register('address')}
              placeholder="Street / area"
            />
            {errors.address && (
              <p className="mt-1 text-xs font-semibold text-rose-500">{errors.address.message}</p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Field
                  label="City"
                  icon={<Building2 className="w-4 h-4" />}
                  {...register('city')}
                  placeholder="City"
                />
                {errors.city && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.city.message}</p>
                )}
              </div>
              <div>
                <Field
                  label="State"
                  icon={<Map className="w-4 h-4" />}
                  {...register('state')}
                  placeholder="State"
                />
                {errors.state && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.state.message}</p>
                )}
              </div>
              <div>
                <Field
                  label="Pincode"
                  icon={<Hash className="w-4 h-4" />}
                  {...register('pincode')}
                  placeholder="6-digit pincode"
                  type="number"
                />
                {errors.pincode && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.pincode.message}</p>
                )}
              </div>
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
              placeholder="12-digit Aadhaar number"
              type="number"
              masked={adharMasked}
              {...register('adhar')}
              onFocus={() => {
                if (adharMasked) {
                  setAdharMasked(false);
                  setValue('adhar', '');
                }
              }}
            />
            {errors.adhar && (
              <p className="mt-1 text-xs font-semibold text-rose-500">{errors.adhar.message}</p>
            )}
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
          onClick={handleSubmit(onSubmit)}
          isLoading={loading}
        >
          <Check className="w-4 h-4 mr-1.5" />
          <span>Save Changes</span>
        </Button>
      </div>

      </div>
    </div>
  );
}
