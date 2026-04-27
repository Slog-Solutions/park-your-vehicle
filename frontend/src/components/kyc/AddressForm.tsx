import React, { useState } from 'react';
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
  return (
    <div>
      <Field label="Street Address" name="address" value={formData.address}
        onChange={onChange} icon={<MdLocationOn />} placeholder="Village / Street / Area" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="City / District" name="city" value={formData.city}
          onChange={onChange} icon={<MdApartment />} placeholder="City" />
        <Field label="State" name="state" value={formData.state}
          onChange={onChange} icon={<MdMap />} placeholder="State" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="PIN Code" name="zipCode" value={formData.zipCode}
          onChange={onChange} icon={<MdLocalPostOffice />} placeholder="6-digit PIN" />
        <Field label="Country" name="country" value={formData.country}
          onChange={onChange} icon={<MdPublic />} placeholder="Country" />
      </div>
    </div>
  );
}
