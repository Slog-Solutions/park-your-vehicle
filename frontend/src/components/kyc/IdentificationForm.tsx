import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MdCreditCard, MdCheckCircle, MdRadioButtonUnchecked,
  MdSend, MdRefresh,
} from 'react-icons/md';

type Props = {
  formData: { aadhaarNumber: string };
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOtpSent?: (info?: any) => void;
  onOtpValidated?: (responseData?: any) => void;
};

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try { return (crypto as any).randomUUID(); } catch { /* fall through */ }
  }
  return 'ref-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
}

function StyledInput({
  label, value, onChange, placeholder, type = 'text', maxLength, readOnly, hint, letterSpaced,
}: {
  label: string; value: string; onChange?: (v: string) => void;
  placeholder?: string; type?: string; maxLength?: number;
  readOnly?: boolean; hint?: string; letterSpaced?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="mb-3">
      <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={e => onChange?.(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        readOnly={readOnly}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode={type === 'number' ? 'numeric' : undefined}
        className={`w-full rounded-[12px] px-4 py-3.5 text-[14px] font-bold outline-none transition-all ${readOnly ? 'opacity-70 cursor-not-allowed' : ''}`}
        style={{
          backgroundColor: focused ? 'white' : '#F6F7F9',
          border: `1.5px solid ${focused ? '#DC2626' : '#EEEFF2'}`,
          color: '#1C1C2E',
          letterSpacing: letterSpaced ? '3px' : undefined,
          fontSize: letterSpaced ? 18 : 14,
        }}
      />
      {hint && (
        <p className="text-[11px] font-medium mt-1 pl-1" style={{ color: '#9CA3AF' }}>{hint}</p>
      )}
    </div>
  );
}

export default function IdentificationForm({ formData, onChange, onOtpSent, onOtpValidated }: Props) {
  const { t } = useTranslation();
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aadhaarLen = formData.aadhaarNumber.trim().length;
  const aadhaarValid = aadhaarLen === 12;

  const handleSendOtp = async () => {
    if (!aadhaarValid) { setError('Enter a valid 12-digit Aadhaar number.'); return; }
    setLoading(true); setError(null);
    try {
      const reference_id = generateUUID();
      localStorage.setItem('reference_id', reference_id);
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/proxy/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference_id, consent: true,
          purpose: 'for bank account verification',
          aadhaar_number: formData.aadhaarNumber.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Failed to send OTP');
      const txnId = data.initiation_transaction_id || data.initiationTransactionId ||
        data.decentroTxnId || data.decentro_txn_id || data.txn_id || null;
      if (txnId) localStorage.setItem('decentroTxnId', txnId);
      setOtpSent(true);
      onOtpSent?.(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleValidateOtp = async () => {
    if (!otp.trim()) { setError('Please enter the OTP.'); return; }
    setLoading(true); setError(null);
    try {
      const reference_id = localStorage.getItem('reference_id');
      const initiation_transaction_id = localStorage.getItem('decentroTxnId');
      if (!reference_id) throw new Error('Reference ID missing. Please request OTP again.');
      if (!initiation_transaction_id) throw new Error('Transaction ID missing. Please request OTP again.');
      const res = await fetch(`${import.meta.env.VITE_BASE_URL}/proxy/validate-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference_id, consent: true,
          purpose: 'for bank account verification',
          initiation_transaction_id, otp: otp.trim(),
          share_code: '1111', generate_pdf: true, generate_xml: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.responseKey || 'Failed to validate OTP');
      onOtpValidated?.(data);
    } catch (err: any) {
      setError(err?.message || 'Invalid OTP or validation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = () => {
    localStorage.removeItem('decentroTxnId');
    localStorage.removeItem('reference_id');
    setOtp(''); setOtpSent(false); setError(null);
  };

  return (
    <div>
      {/* Aadhaar card graphic */}
      <div
        className="rounded-[12px] p-3.5 mb-4 flex items-center gap-3"
        style={{ backgroundColor: '#F6F7F9', border: '1px solid #EEEFF2' }}
      >
        <div
          className="w-10 h-10 rounded-[10px] flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: 'rgba(220,38,38,0.09)' }}
        >
          <MdCreditCard className="text-[20px]" style={{ color: '#DC2626' }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-extrabold" style={{ color: '#1C1C2E' }}>{t('kyc.aadhaarCard', 'Aadhaar Card')}</p>
          <p className="text-[10px] font-medium" style={{ color: '#9CA3AF' }}>{t('kyc.govtUidai', 'Govt. of India · UIDAI')}</p>
        </div>
        <div
          className="flex items-center gap-1 rounded-[20px] px-2.5 py-1"
          style={{
            backgroundColor: otpSent ? '#ECFDF5' : '#FFFBEB',
            border: `1px solid ${otpSent ? '#BBF7D0' : '#FDE68A'}`,
          }}
        >
          {otpSent
            ? <MdCheckCircle className="text-[11px]" style={{ color: '#16A34A' }} />
            : <MdRadioButtonUnchecked className="text-[11px]" style={{ color: '#D97706' }} />}
          <span className="text-[10px] font-bold" style={{ color: otpSent ? '#16A34A' : '#D97706' }}>
            {otpSent ? t('kyc.verified', 'Verified') : t('kyc.pending', 'Pending')}
          </span>
        </div>
      </div>

      {/* Aadhaar input */}
      <div className="mb-1">
        <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
          {t('kyc.aadhaarNumber', 'Aadhaar Number')}
        </span>
        <input
          type="number"
          value={formData.aadhaarNumber}
          onChange={e => onChange({ target: { name: 'aadhaarNumber', value: e.target.value.slice(0, 12) } } as any)}
          placeholder="0000  0000  0000"
          maxLength={12}
          disabled={otpSent}
          className="w-full rounded-[12px] px-4 py-4 outline-none transition-all disabled:opacity-60"
          style={{
            backgroundColor: '#F6F7F9',
            border: `1.5px solid ${aadhaarValid ? '#10B981' : '#EEEFF2'}`,
            color: '#1C1C2E',
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: '4px',
          }}
        />
        <div className="flex items-center justify-between mt-1.5 px-1">
          <span className="text-[11px] font-medium" style={{ color: '#9CA3AF' }}>
            {!aadhaarValid ? t('kyc.enterAadhaarNotice', 'Enter 12-digit Aadhaar number') : ''}
          </span>
          <span
            className="text-[11px] font-bold"
            style={{ color: aadhaarValid ? '#10B981' : '#9CA3AF' }}
          >
            {aadhaarLen}/12 {t('kyc.digits', 'digits')}
          </span>
        </div>
      </div>

      {error && (
        <div
          className="rounded-[10px] px-3 py-2.5 mt-3"
          style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA' }}
        >
          <p className="text-[12px] font-medium" style={{ color: '#B91C1C' }}>{error}</p>
        </div>
      )}

      {/* OTP field (shown after sent) */}
      {otpSent && (
        <div className="mt-4">
          <StyledInput
            label={t('kyc.enterOtp', 'Enter OTP')}
            value={otp}
            onChange={setOtp}
            placeholder={t('kyc.otpPlaceholder', '6-digit OTP')}
            type="number"
            maxLength={6}
            hint={t('kyc.otpHint', 'OTP sent to your Aadhaar-linked mobile number')}
          />
          <button
            type="button"
            onClick={handleResend}
            className="flex items-center gap-1.5 mt-1 mb-3"
          >
            <MdRefresh className="text-[13px]" style={{ color: '#DC2626' }} />
            <span className="text-[12px] font-bold underline" style={{ color: '#DC2626' }}>{t('kyc.resendOrStartOver', 'Resend / Start Over')}</span>
          </button>
        </div>
      )}

      {/* Action button */}
      {!otpSent ? (
        <button
          type="button"
          onClick={handleSendOtp}
          disabled={loading || !aadhaarValid}
          className="w-full h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-white text-[15px] font-extrabold mt-4 transition-all disabled:opacity-50"
          style={{ backgroundColor: '#DC2626' }}
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <MdSend className="text-[17px]" />
              {t('kyc.sendOtp', 'Send OTP')}
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleValidateOtp}
          disabled={loading || !otp.trim()}
          className="w-full h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-white text-[15px] font-extrabold mt-2 transition-all disabled:opacity-50"
          style={{ backgroundColor: '#10B981' }}
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <MdCheckCircle className="text-[17px]" />
              {t('kyc.validateOtp', 'Validate OTP')}
            </>
          )}
        </button>
      )}
    </div>
  );
}
