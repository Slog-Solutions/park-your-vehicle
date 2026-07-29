import React from 'react';
import { useNavigate } from 'react-router-dom';
import { UserCheck, AlertCircle, CreditCard, MapPin, ArrowRight, X, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Props {
  user: any;
  onClose: () => void;
}

export default function ProfileCompletionSheet({ user, onClose }: Props) {
  const navigate = useNavigate();

  const missingAadhar = user?.isAdharNumberGiven === false;
  const missingAddress = user?.userAddressStatus === false;
  const missingCount = (missingAadhar ? 1 : 0) + (missingAddress ? 1 : 0);

  const headline =
    missingAadhar && missingAddress
      ? 'Profile Setup Incomplete'
      : missingAadhar
      ? 'Aadhaar Verification'
      : 'Address Required';

  const subtitle =
    missingAadhar && missingAddress
      ? 'Verify your identity and home location to enable instant parking reservations.'
      : missingAadhar
      ? 'Add your Aadhaar number for verified identity and security.'
      : 'Add your home address to find nearest available spots.';

  const ctaLabel =
    missingAadhar && missingAddress
      ? 'Complete Profile Now'
      : missingAadhar
      ? 'Add Aadhaar Number'
      : 'Add Address';

  const handleComplete = () => {
    onClose();
    navigate('/edit-profile');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Glass Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      />

      {/* Glass Modal Shell */}
      <div className="relative w-full max-w-md glass-modal rounded-3xl p-6 shadow-2xl z-10 animate-zoom-in border border-white/60 dark:border-white/10 space-y-5">
        
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/25 flex-shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <Badge variant="purple" className="text-[10px] px-2 py-0.5">Account Setup</Badge>
                <Sparkles className="w-3 h-3 text-rose-500 animate-pulse" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
                {headline}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
          {subtitle}
        </p>

        {/* Alert Banner */}
        <div className="flex items-center space-x-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0" />
          <p className="text-xs font-bold leading-tight">
            {missingCount} item{missingCount > 1 ? 's' : ''} require your attention for account verification.
          </p>
        </div>

        {/* Missing Item Tiles */}
        <div className="space-y-3">
          {missingAadhar && (
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">Aadhaar Number</p>
                  <p className="text-[10px] text-slate-400 font-medium">Required for identity verification</p>
                </div>
              </div>
              <Badge variant="danger" className="text-[10px]">Action Needed</Badge>
            </div>
          )}

          {missingAddress && (
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">Home Address</p>
                  <p className="text-[10px] text-slate-400 font-medium">Required for nearby parking search</p>
                </div>
              </div>
              <Badge variant="danger" className="text-[10px]">Action Needed</Badge>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="pt-2 space-y-2">
          <Button
            variant="primary"
            onClick={handleComplete}
            className="w-full py-3.5 text-sm justify-between shadow-rose-500/20"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </Button>

          <button
            onClick={onClose}
            className="w-full py-2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors text-center"
          >
            Remind me later
          </button>
        </div>

      </div>
    </div>
  );
}
