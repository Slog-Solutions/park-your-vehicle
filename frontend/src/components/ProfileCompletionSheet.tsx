import { useNavigate } from 'react-router-dom';
import { UserCircle, AlertTriangle, CreditCard, MapPin, Pencil, X } from 'lucide-react';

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
      ? 'Profile Incomplete'
      : missingAadhar
      ? 'Aadhaar Required'
      : 'Address Required';

  const subtitle =
    missingAadhar && missingAddress
      ? 'Your Aadhaar number and address are missing. Complete your profile to unlock all features.'
      : missingAadhar
      ? 'Your Aadhaar number is required for identity verification and to unlock all features.'
      : 'Your address is required to complete your profile and enable nearby parking.';

  const ctaLabel =
    missingAadhar && missingAddress
      ? 'Complete Profile'
      : missingAadhar
      ? 'Add Aadhaar Number'
      : 'Add Address';

  const handleComplete = () => {
    onClose();
    navigate('/edit-profile');
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-50"
        onClick={onClose}
      />

      {/* Dialog */}
      <div className="fixed inset-0 z-50 flex items-center justify-center px-4 pointer-events-none">
        <div className="w-full max-w-sm bg-white rounded-[24px] shadow-2xl pointer-events-auto"
          style={{ animation: 'dialog-pop 0.22s cubic-bezier(0.22,1,0.36,1) both' }}>

        <div className="px-5 pt-5 pb-6">

          {/* ── Header row ──────────────────────────────────────────── */}
          <div className="flex items-start gap-3.5">
            {/* Icon */}
            <div className="w-[52px] h-[52px] rounded-[14px] bg-[#DC2626]/[0.09] flex items-center justify-center flex-shrink-0">
              <UserCircle size={26} className="text-[#4d4141]" />
            </div>

            {/* Text */}
            <div className="flex-1 min-w-0">
              <p className="text-[17px] font-black text-[#1C1C2E] tracking-tight leading-snug">
                {headline}
              </p>
              <p className="text-[12px] text-[#6B7280] font-medium leading-relaxed mt-1">
                {subtitle}
              </p>
            </div>

            {/* Close */}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-[9px] bg-[#F2F4F8] flex items-center justify-center flex-shrink-0"
            >
              <X size={15} className="text-[#9CA3AF]" />
            </button>
          </div>

          {/* ── Warning badge ────────────────────────────────────────── */}
          <div className="flex items-start gap-2 mt-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2.5">
            <AlertTriangle size={14} className="text-[#D97706] flex-shrink-0 mt-0.5" />
            <p className="text-[12px] text-[#92400E] font-semibold leading-snug">
              {missingCount} item{missingCount > 1 ? 's' : ''}{' '}
              need{missingCount === 1 ? 's' : ''} your attention to complete profile setup.
            </p>
          </div>

          {/* ── Missing items ─────────────────────────────────────────── */}
          <div className="mt-3.5 flex flex-col gap-2.5">
            {missingAadhar && (
              <MissingItemTile
                icon={<CreditCard size={20} />}
                iconColor="text-[#8B5CF6]"
                iconBg="bg-[#F5F3FF]"
                title="Aadhaar Number"
                subtitle="Required for identity verification"
              />
            )}
            {missingAddress && (
              <MissingItemTile
                icon={<MapPin size={20} />}
                iconColor="text-[#0D9488]"
                iconBg="bg-[#F0FDFA]"
                title="Home Address"
                subtitle="Required to find parking near you"
              />
            )}
          </div>

          {/* ── CTA ──────────────────────────────────────────────────── */}
          <button
            onClick={handleComplete}
            className="mt-[18px] w-full h-[52px] bg-[#DC2626] text-white rounded-[14px] flex items-center justify-center gap-2 font-extrabold text-[15px] hover:bg-[#b91c1c] transition-colors"
          >
            <Pencil size={17} />
            {ctaLabel}
          </button>

          {/* ── Remind later ─────────────────────────────────────────── */}
          <button
            onClick={onClose}
            className="mt-2 w-full py-2 text-[12px] text-[#9CA3AF] font-semibold text-center"
          >
            Remind me later
          </button>

        </div>
        </div>
      </div>
    </>
  );
}

// ─── Missing item tile ────────────────────────────────────────────────────────

interface TileProps {
  icon: React.ReactNode;
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
}

function MissingItemTile({ icon, iconColor, iconBg, title, subtitle }: TileProps) {
  return (
    <div className="flex items-center gap-3 bg-[#F9FAFB] border border-[#EEEEF2] rounded-[14px] px-3.5 py-3">
      {/* Icon */}
      <div className={`w-[42px] h-[42px] rounded-[11px] ${iconBg} flex items-center justify-center flex-shrink-0`}>
        <span className={iconColor}>{icon}</span>
      </div>

      {/* Labels */}
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-extrabold text-[#1C1C2E]">{title}</p>
        <p className="text-[11px] text-[#9CA3AF] font-medium mt-0.5">{subtitle}</p>
      </div>

      {/* Missing badge */}
      <div className="flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-full px-2.5 py-1 flex-shrink-0">
        <div className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
        <span className="text-[10px] font-bold text-[#EF4444]">Missing</span>
      </div>
    </div>
  );
}
