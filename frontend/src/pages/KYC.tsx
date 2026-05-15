import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import PersonalInfoForm from '../components/kyc/PersonalInfoForm';
import AddressForm from '../components/kyc/AddressForm';
import IdentificationForm from '../components/kyc/IdentificationForm';
import { KYCFormData } from '../types/kyc';
import LoadingScreen from './LoadingScreen';
import SEO from '../components/SEO';
import {
  MdArrowBackIosNew, MdVerifiedUser, MdInfoOutline,
  MdBadge, MdCheckCircle, MdArrowForward, MdPerson, MdLocationOn,
} from 'react-icons/md';

// ── Progress strip ─────────────────────────────────────────────────────────────

const STEPS = ['Aadhaar', 'OTP', 'Details'] as const;

function ProgressStrip({ currentStep }: { currentStep: number }) {
  return (
    <div
      className="bg-white rounded-[18px] px-4 py-3.5  mb-5"
      style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}
    >
      <div className="flex items-center">
        {STEPS.map((label, i) => {
          const step = i + 1;
          const isActive = step === currentStep;
          const isDone = step < currentStep;
          const isLast = i === STEPS.length - 1;
          const accentColor = '#DC2626';

          return (
            <React.Fragment key={label}>
              {i > 0 && (
                <div className="flex-1 h-0.5 mx-1" style={{ backgroundColor: isDone ? accentColor : '#E9EBF0' }} />
              )}
              <div className="flex flex-col items-center">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                  style={{
                    backgroundColor: isActive || isDone ? accentColor : '#F4F4F6',
                    border: `1.5px solid ${isActive || isDone ? accentColor : '#D1D5DB'}`,
                    boxShadow: isActive ? '0 3px 10px rgba(220,38,38,0.30)' : 'none',
                  }}
                >
                  {isDone
                    ? <MdCheckCircle className="text-white text-[14px]" />
                    : <span className="text-[12px] font-extrabold" style={{ color: isActive ? 'white' : '#9CA3AF' }}>{step}</span>}
                </div>
                <span
                  className="text-[10px] font-bold mt-1.5 uppercase tracking-wide"
                  style={{ color: isActive || isDone ? accentColor : '#9CA3AF' }}
                >
                  {label}
                </span>
              </div>
              {!isLast && (
                <div className="flex-1 h-0.5 mx-1" style={{ backgroundColor: isDone ? accentColor : '#E9EBF0' }} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ── Info banner ────────────────────────────────────────────────────────────────

const BANNERS = [
  'Enter your 12-digit Aadhaar number. An OTP will be sent to your Aadhaar-linked mobile number.',
  'OTP has been sent. Enter it below to verify your Aadhaar identity.',
  'Review your personal & address details auto-filled from Aadhaar, then submit.',
];

function InfoBanner({ text }: { text: string }) {
  return (
    <div
      className="flex items-start gap-3 rounded-[14px] px-3.5 py-3 mb-5"
      style={{ backgroundColor: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.15)' }}
    >
      <div
        className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0 mt-0.5"
        style={{ backgroundColor: 'rgba(220,38,38,0.10)' }}
      >
        <MdInfoOutline className="text-[16px]" style={{ color: '#DC2626' }} />
      </div>
      <p className="text-[12px] font-semibold leading-relaxed flex-1" style={{ color: '#DC2626' }}>{text}</p>
    </div>
  );
}

// ── Section header ─────────────────────────────────────────────────────────────

function SectionHeader({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2.5 mb-4">
      <div
        className="w-8 h-8 rounded-[9px] flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: 'rgba(220,38,38,0.09)' }}
      >
        <span style={{ color: '#DC2626', fontSize: 16 }}>{icon}</span>
      </div>
      <span className="text-[15px] font-black" style={{ color: '#1C1C2E', letterSpacing: -0.2 }}>{label}</span>
    </div>
  );
}

// ── Approved state ─────────────────────────────────────────────────────────────

function ApprovedBanner({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-8 py-16">
      <div
        className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
        style={{ backgroundColor: 'rgba(22,163,74,0.10)', border: '1.2px solid rgba(22,163,74,0.25)' }}
      >
        <MdVerifiedUser className="text-[52px]" style={{ color: '#16A34A' }} />
      </div>
      <h3 className="text-[20px] font-black mb-2" style={{ color: '#1C1C2E' }}>KYC Approved</h3>
      <p className="text-[13px] font-medium text-center leading-relaxed mb-6" style={{ color: '#9CA3AF' }}>
        Your identity has been verified. You can now access all platform features.
      </p>
      <button
        onClick={onContinue}
        className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
        style={{ backgroundColor: '#16A34A' }}
      >
        <MdCheckCircle className="text-[18px]" />
        Continue
      </button>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const STEP_HEADERS = [
  { icon: <MdBadge />, label: 'Aadhaar Verification' },
  { icon: <MdBadge />, label: 'OTP Verification' },
  { icon: <MdPerson />, label: 'Personal & Address Details' },
];

const initialForm: KYCFormData = {
  fullName: '', dateOfBirth: '', address: '', city: '',
  state: '', zipCode: '', country: '', idType: 'passport', idNumber: '', phoneNumber: '',
};

// ── Main ───────────────────────────────────────────────────────────────────────

export default function KYC() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [formData, setFormData] = useState<KYCFormData>(initialForm);
  const [kycStatus, setKycStatus] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [step, setStep] = useState(1); // 1=Aadhaar, 2=OTP, 3=Details
  const [otpVerified, setOtpVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(p => ({ ...p, [name]: value }));
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try { await refreshUser(); } catch { /* ignore */ }
      if (!mounted) return;
      try {
        const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/kyc/status`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!mounted) return;
        setKycStatus(data.status);
        if (data.status === 'approved') {
          try { await refreshUser(); } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
      finally { if (mounted) setLoadingStatus(false); }
    })();
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOtpSent = () => {
    setStep(2);
  };

  const handleOtpValidated = (data: any) => {
    setOtpVerified(true);
    const { proofOfIdentity, proofOfAddress } = data.data || {};
    if (proofOfIdentity || proofOfAddress) {
      setFormData(p => ({
        ...p,
        fullName: proofOfIdentity?.name || p.fullName,
        dateOfBirth: proofOfIdentity?.dob || p.dateOfBirth,
        phoneNumber: proofOfIdentity?.mobileNumber || p.phoneNumber,
        address: proofOfAddress
          ? `${proofOfAddress.vtc || ''} ${proofOfAddress.subDistrict || ''}`.trim()
          : p.address,
        city: proofOfAddress?.district || p.city,
        state: proofOfAddress?.state || p.state,
        zipCode: proofOfAddress?.pincode || p.zipCode,
        country: proofOfAddress?.country || p.country,
      }));
    }
    setStep(3);
  };

  const handleSubmit = async () => {
    setSubmitting(true); setSubmitError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/api/kyc`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ ...formData, kycStatus: 'approved' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Failed to submit KYC');
      setKycStatus(data.status || 'approved');
      try { await refreshUser(); } catch { /* ignore */ }
      toast.success('KYC submitted successfully!');
      navigate('/register-parking');
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit KYC');
      toast.error(err.message || 'Failed to submit KYC');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F2F4F8]">
        <LoadingScreen />
      </div>
    );
  }

  const isApproved = kycStatus === 'approved' || kycStatus === 'submitted';
  const stepIdx = Math.min(step, 3) - 1;
  const header = STEP_HEADERS[stepIdx];

  return (
    <>
      <SEO
        title="KYC Verification – ParkYourVehicles"
        description="Complete your identity verification on ParkYourVehicles. Quick KYC process for secure parking bookings."
        keywords="KYC verification, identity verification, parking KYC, aadhaar verification"
        url="https://parking.slogsolutions.com/kyc"
        noIndex={true}
      />
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8] md:pb-0 pb-11"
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
            onClick={() => step > 1 ? setStep(s => s - 1) : navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              KYC Verification
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              Verify your identity securely
            </p>
          </div>

          {!isApproved && (
            <div
              className="flex-shrink-0 rounded-[20px] px-3 py-1.5"
              style={{ backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.30)' }}
            >
              <span className="text-white text-[12px] font-extrabold">{step} / 3</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      {isApproved ? (
        <ApprovedBanner onContinue={() => navigate('/')} />
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-5">
          <ProgressStrip currentStep={step} />
          <InfoBanner text={BANNERS[stepIdx] ?? BANNERS[0]} />

          <div
            className="bg-white rounded-[20px] p-4 mb-5"
            style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
          >
            <SectionHeader icon={header.icon} label={header.label} />

            {/* Step 1 & 2: Aadhaar + OTP (managed inside IdentificationForm) */}
            {(step === 1 || step === 2) && (
              <IdentificationForm
                formData={{ aadhaarNumber: formData.idNumber }}
                onChange={e => handleChange({ target: { name: 'idNumber', value: e.target.value } } as any)}
                onOtpSent={handleOtpSent}
                onOtpValidated={handleOtpValidated}
              />
            )}

            {/* Step 3: Personal + Address */}
            {step === 3 && (
              <div>
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-3">
                    <MdPerson className="text-[15px]" style={{ color: '#DC2626' }} />
                    <span className="text-[12px] font-black uppercase tracking-wide" style={{ color: '#6B7280' }}>Personal Info</span>
                  </div>
                  <PersonalInfoForm formData={formData} onChange={handleChange} />
                </div>
                <div className="h-px my-3" style={{ backgroundColor: '#F4F4F8' }} />
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <MdLocationOn className="text-[15px]" style={{ color: '#DC2626' }} />
                    <span className="text-[12px] font-black uppercase tracking-wide" style={{ color: '#6B7280' }}>Address</span>
                  </div>
                  <AddressForm formData={formData} onChange={handleChange} />
                </div>

                {submitError && (
                  <div
                    className="rounded-[10px] px-3 py-2.5 mt-3"
                    style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA' }}
                  >
                    <p className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>{submitError}</p>
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="w-full h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-white text-[15px] font-extrabold mt-5 transition-opacity disabled:opacity-60"
                  style={{ backgroundColor: '#DC2626' }}
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <MdCheckCircle className="text-[18px]" />
                      Submit KYC
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Next button for step 3 shown outside only if needed; step 1/2 handled internally */}
          {step === 2 && !otpVerified && (
            <button
              type="button"
              onClick={() => setStep(3)}
              disabled
              className="w-full h-[52px] rounded-[14px] flex items-center justify-center gap-2 font-extrabold text-[15px] transition-opacity opacity-40"
              style={{ border: '1.5px solid rgba(220,38,38,0.3)', color: '#DC2626' }}
            >
              Next
              <MdArrowForward className="text-[18px]" />
            </button>
          )}

          <div className="h-8" />
        </div>
      )}
    </div>
    </>
  );
}
