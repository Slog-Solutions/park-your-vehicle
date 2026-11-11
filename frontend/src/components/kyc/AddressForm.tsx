import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KYCFormData } from '../../types/kyc';
import { MdLocationOn, MdApartment, MdMap, MdLocalPostOffice, MdPublic } from 'react-icons/md';

interface Props {
  formData: KYCFormData;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function Field({
  label, name, value, onChange, icon, placeholder,
}: {
  label: string; name: string; value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  icon: React.ReactNode; placeholder?: string;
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
          type="text"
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

export default function AddressForm({ formData, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div>
      <Field label={t('kyc.streetAddress', 'Street Address')} name="address" value={formData.address}
        onChange={onChange} icon={<MdLocationOn />} placeholder={t('kyc.streetPlaceholder', 'Village / Street / Area')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('kyc.cityDistrict', 'City / District')} name="city" value={formData.city}
          onChange={onChange} icon={<MdApartment />} placeholder={t('kyc.cityDistrict', 'City')} />
        <Field label={t('kyc.state', 'State')} name="state" value={formData.state}
          onChange={onChange} icon={<MdMap />} placeholder={t('kyc.state', 'State')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('kyc.pincode', 'PIN Code')} name="zipCode" value={formData.zipCode}
          onChange={onChange} icon={<MdLocalPostOffice />} placeholder={t('editProfile.pincodePlaceholder', '6-digit PIN')} />
        <Field label={t('kyc.country', 'Country')} name="country" value={formData.country}
          onChange={onChange} icon={<MdPublic />} placeholder={t('kyc.country', 'Country')} />
      </div>
    </div>
  );
}
