import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KYCFormData } from '../../types/kyc';
import { MdPerson, MdCalendarToday, MdPhone } from 'react-icons/md';

interface Props {
  formData: KYCFormData;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function Field({
  label, name, value, onChange, icon, placeholder, type = 'text',
}: {
  label: string; name: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  icon: React.ReactNode; placeholder?: string; type?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="mb-3.5">
      <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
        {label}
      </span>
      <div
        className="flex items-center gap-2.5 rounded-[12px] px-3 py-3 transition-all"
        style={{
          backgroundColor: focused ? 'white' : '#F6F7F9',
          border: `1.5px solid ${focused ? '#DC2626' : '#EEEFF2'}`,
        }}
      >
        <span style={{ color: '#9CA3AF', fontSize: 18 }}>{icon}</span>
        <input
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-[#B0B7C3]"
          style={{ color: '#1C1C2E' }}
        />
      </div>
    </div>
  );
}

export default function PersonalInfoForm({ formData, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div>
      <Field label={t('kyc.fullLegalName', 'Full Legal Name')} name="fullName" value={formData.fullName}
        onChange={onChange} icon={<MdPerson />} placeholder={t('kyc.nameAsPerAadhaar', 'As per Aadhaar')} />
      <Field label={t('kyc.dob', 'Date of Birth')} name="dateOfBirth" value={formData.dateOfBirth}
        onChange={onChange} icon={<MdCalendarToday />} placeholder="DD/MM/YYYY" />
      <Field label={t('kyc.phoneNumber', 'Phone Number')} name="phoneNumber" value={formData.phoneNumber}
        onChange={onChange} icon={<MdPhone />} placeholder={t('kyc.mobilePlaceholder', '10-digit mobile number')} type="tel" />
    </div>
  );
}
