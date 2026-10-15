// import React, { useState } from 'react';
// import axios from 'axios';
// import { toast } from 'react-toastify';
// import { useNavigate } from 'react-router-dom';
// import {
//   MdArrowBackIosNew, MdAddCircle, MdDirectionsCar, MdBadge,
//   MdCalendarToday, MdNumbers, MdVerified, MdSearch, MdTwoWheeler,
//   MdLocalShipping, MdCategory,
// } from 'react-icons/md';

// const API_BASE = import.meta.env.VITE_BASE_URL || '';

// // ── helpers ────────────────────────────────────────────────────────────────────

// function FieldIcon({ icon, color }: { icon: React.ReactNode; color: string }) {
//   return (
//     <div
//       className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0"
//       style={{ backgroundColor: color + '18' }}
//     >
//       <span style={{ color }}>{icon}</span>
//     </div>
//   );
// }

// interface FieldProps {
//   label: string;
//   icon: React.ReactNode;
//   iconColor: string;
//   value: string;
//   onChange: (v: string) => void;
//   placeholder?: string;
//   type?: string;
//   required?: boolean;
// }

// function Field({ label, icon, iconColor, value, onChange, placeholder, type = 'text', required }: FieldProps) {
//   const [focused, setFocused] = useState(false);
//   return (
//     <div className="mb-3">
//       <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
//         {label}{required && <span style={{ color: '#DC2626' }}> *</span>}
//       </span>
//       <div
//         className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5 transition-all"
//         style={{
//           backgroundColor: focused ? '#FFFFFF' : '#FAFAFB',
//           border: `1.5px solid ${focused ? '#DC2626' : '#E9EBF0'}`,
//         }}
//       >
//         <FieldIcon icon={icon} color={iconColor} />
//         <input
//           type={type}
//           value={value}
//           onChange={(e) => onChange(e.target.value)}
//           placeholder={placeholder}
//           onFocus={() => setFocused(true)}
//           onBlur={() => setFocused(false)}
//           className="flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-[#B0B7C3]"
//           style={{ color: '#1C1C2E' }}
//         />
//       </div>
//     </div>
//   );
// }

// interface SelectFieldProps {
//   label: string;
//   icon: React.ReactNode;
//   iconColor: string;
//   value: string;
//   onChange: (v: string) => void;
//   options: { label: string; value: string }[];
//   required?: boolean;
// }

// function SelectField({ label, icon, iconColor, value, onChange, options, required }: SelectFieldProps) {
//   const [focused, setFocused] = useState(false);
//   return (
//     <div className="mb-3">
//       <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
//         {label}{required && <span style={{ color: '#DC2626' }}> *</span>}
//       </span>
//       <div
//         className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5 transition-all"
//         style={{
//           backgroundColor: focused ? '#FFFFFF' : '#FAFAFB',
//           border: `1.5px solid ${focused ? '#DC2626' : '#E9EBF0'}`,
//         }}
//       >
//         <FieldIcon icon={icon} color={iconColor} />
//         <select
//           value={value}
//           onChange={(e) => onChange(e.target.value)}
//           onFocus={() => setFocused(true)}
//           onBlur={() => setFocused(false)}
//           className="flex-1 bg-transparent text-[14px] font-medium outline-none appearance-none"
//           style={{ color: value ? '#1C1C2E' : '#B0B7C3' }}
//         >
//           <option value="" disabled>Select type</option>
//           {options.map((o) => (
//             <option key={o.value} value={o.value}>{o.label}</option>
//           ))}
//         </select>
//       </div>
//     </div>
//   );
// }

// function SectionCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
//   return (
//     <div
//       className="bg-white rounded-[20px] p-4 mb-4"
//       style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
//     >
//       <p className="text-[15px] font-extrabold mb-0.5" style={{ color: '#1C1C2E' }}>{title}</p>
//       <p className="text-[12px] font-medium mb-4" style={{ color: '#9CA3AF' }}>{subtitle}</p>
//       {children}
//     </div>
//   );
// }

// const VEHICLE_TYPE_OPTIONS = [
//   { label: '2-Wheeler (Bike / Scooter)', value: '2-wheeler' },
//   { label: '4-Wheeler (Car / SUV)', value: '4-wheeler' },
//   { label: 'Heavy Vehicle (Truck / Bus)', value: 'heavy-vehicle' },
// ];

// // ── main ───────────────────────────────────────────────────────────────────────

// interface VehicleDetails {
//   make: string;
//   model: string;
//   vehicleType: string;
//   year: string;
//   licensePlate: string;
//   chassisNumber: string;
//   registrationDate: string;
// }

// const emptyDetails: VehicleDetails = {
//   make: '', model: '', vehicleType: '', year: '',
//   licensePlate: '', chassisNumber: '', registrationDate: '',
// };

// export default function AddVehicle() {
//   const navigate = useNavigate();
//   const [step, setStep] = useState(1);
//   const [rcNumber, setRcNumber] = useState('');
//   const [rcFocused, setRcFocused] = useState(false);
//   const [rcLoading, setRcLoading] = useState(false);
//   const [rcError, setRcError] = useState('');
//   const [details, setDetails] = useState<VehicleDetails>(emptyDetails);
//   const [submitting, setSubmitting] = useState(false);

//   const set = (field: keyof VehicleDetails) => (v: string) =>
//     setDetails((prev) => ({ ...prev, [field]: v }));

//   const handleRcFetch = async (e: React.FormEvent) => {
//     e.preventDefault();
//     if (!rcNumber.trim()) { setRcError('RC number is required.'); return; }
//     setRcError(''); setRcLoading(true);
//     try {
//       const res = await axios.post(`${API_BASE}/proxy/validate-RC`, {
//         document_type: 'RC',
//         reference_id: '0000-0000-0000-2005',
//         consent_purpose: 'For bank account purpose only',
//         id_number: rcNumber.trim(),
//         consent: 'Y',
//       });
//       if (res.data?.kycStatus === 'SUCCESS') {
//         const r = res.data.kycResult || {};
//         setDetails({
//           make: r.maker || '',
//           model: r.class || '',
//           vehicleType: '',
//           year: r.registrationDate ? new Date(r.registrationDate).getFullYear().toString() : '',
//           licensePlate: r.registrationNumber || '',
//           chassisNumber: r.chassisNumber || '',
//           registrationDate: r.registrationDate ? new Date(r.registrationDate).toISOString().slice(0, 10) : '',
//         });
//         setStep(2);
//       } else {
//         setRcError('Could not fetch vehicle details. Check the RC number and try again.');
//       }
//     } catch {
//       setRcError('Failed to fetch vehicle details. Please try again.');
//     } finally {
//       setRcLoading(false);
//     }
//   };

//   const handleSubmit = async () => {
//     if (!details.make.trim()) { toast.error('Make / Brand is required.'); return; }
//     if (!details.model.trim()) { toast.error('Model is required.'); return; }
//     if (!details.vehicleType) { toast.error('Vehicle type is required.'); return; }
//     if (!details.licensePlate.trim()) { toast.error('License plate is required.'); return; }

//     setSubmitting(true);
//     try {
//       const token = localStorage.getItem('token');
//       await axios.post(
//         `${API_BASE}/api/booking/add-vehicle`,
//         details,
//         { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
//       );
//       toast.success('Your vehicle is registered now. Enjoy your booking!');
//       navigate('/vehicle-details');
//     } catch (err: any) {
//       toast.error(err?.response?.data?.message || 'Failed to add vehicle. Please try again.');
//     } finally {
//       setSubmitting(false);
//     }
//   };

//   const TypeIcon = details.vehicleType === '2-wheeler'
//     ? MdTwoWheeler
//     : details.vehicleType === 'heavy-vehicle'
//       ? MdLocalShipping
//       : MdDirectionsCar;

//   return (
//     <div
//       className="min-h-screen flex flex-col bg-[#F2F4F8]"
//       style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
//     >
//       {/* ── Header ──────────────────────────────────────────────────────── */}
//       <div
//         className="relative overflow-hidden flex-shrink-0"
//         style={{ background: 'linear-gradient(135deg, #DC2626 0%, #352121 100%)' }}
//       >
//         <div className="pointer-events-none absolute rounded-full"
//           style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
//         <div className="pointer-events-none absolute rounded-full"
//           style={{ bottom: -20, left: 40, width: 90, height: 90, backgroundColor: 'rgba(255,255,255,0.04)' }} />

//         <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
//           <button
//             onClick={() => step === 2 ? setStep(1) : navigate(-1)}
//             className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
//             style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
//           >
//             <MdArrowBackIosNew className="text-white text-[15px]" />
//           </button>

//           <div className="flex-1 min-w-0">
//             <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
//               Add Vehicle
//             </h1>
//             <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
//               {step === 1 ? 'Enter your RC number to auto-fill details' : 'Register a new vehicle for parking'}
//             </p>
//           </div>

//           {/* Step indicator */}
//           <div
//             className="flex-shrink-0 flex items-center justify-center rounded-[20px] px-3 py-1.5"
//             style={{ backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.30)' }}
//           >
//             <span className="text-white text-[12px] font-extrabold">{step} / 2</span>
//           </div>
//         </div>

//         {/* Progress strip */}
//         <div className="mx-5 mb-4 h-1 rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.25)' }}>
//           <div
//             className="h-1 rounded-full transition-all duration-400"
//             style={{ width: `${(step / 2) * 100}%`, backgroundColor: 'white' }}
//           />
//         </div>
//       </div>

//       {/* ── Body ────────────────────────────────────────────────────────── */}
//       <div className="flex-1 overflow-y-auto px-4 py-5">

//         {/* ── Step 1: RC lookup ── */}
//         {step === 1 && (
//           <form onSubmit={handleRcFetch}>
//             <SectionCard
//               title="Vehicle RC Number"
//               subtitle="We'll auto-fill your vehicle details from the RC"
//             >
//               <div className="mb-1">
//                 <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
//                   RC Number <span style={{ color: '#DC2626' }}>*</span>
//                 </span>
//                 <div
//                   className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5 transition-all"
//                   style={{
//                     backgroundColor: rcFocused ? '#FFFFFF' : '#FAFAFB',
//                     border: `1.5px solid ${rcError ? '#DC2626' : rcFocused ? '#DC2626' : '#E9EBF0'}`,
//                   }}
//                 >
//                   <FieldIcon icon={<MdBadge className="text-[18px]" />} color="#DC2626" />
//                   <input
//                     type="text"
//                     value={rcNumber}
//                     onChange={(e) => { setRcNumber(e.target.value.toUpperCase()); setRcError(''); }}
//                     placeholder="e.g. MH12AB1234"
//                     onFocus={() => setRcFocused(true)}
//                     onBlur={() => setRcFocused(false)}
//                     className="flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-[#B0B7C3] uppercase"
//                     style={{ color: '#1C1C2E' }}
//                   />
//                 </div>
//                 {rcError && (
//                   <p className="text-[11px] mt-1.5 pl-1" style={{ color: '#DC2626' }}>{rcError}</p>
//                 )}
//               </div>
//             </SectionCard>

//             <button
//               type="submit"
//               disabled={rcLoading}
//               className="w-full flex items-center justify-center gap-2 rounded-[16px] text-white text-[15px] font-extrabold transition-opacity disabled:opacity-60"
//               style={{ height: 54, backgroundColor: '#DC2626' }}
//             >
//               {rcLoading ? (
//                 <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
//               ) : (
//                 <>
//                   <MdSearch className="text-[20px]" />
//                   Fetch Vehicle Details
//                 </>
//               )}
//             </button>

//             <p className="text-center text-[12px] font-medium mt-4" style={{ color: '#9CA3AF' }}>
//               Or{' '}
//               <button
//                 type="button"
//                 onClick={() => setStep(2)}
//                 className="font-bold underline"
//                 style={{ color: '#DC2626' }}
//               >
//                 fill details manually
//               </button>
//             </p>
//           </form>
//         )}

//         {/* ── Step 2: Vehicle details ── */}
//         {step === 2 && (
//           <>
//             {/* Vehicle type preview chip */}
//             {details.vehicleType && (
//               <div className="flex justify-center mb-4">
//                 <div
//                   className="flex items-center gap-2 rounded-[20px] px-4 py-2"
//                   style={{ backgroundColor: '#DC262612', border: '1px solid #DC262630' }}
//                 >
//                   <TypeIcon className="text-[18px]" style={{ color: '#DC2626' }} />
//                   <span className="text-[13px] font-bold capitalize" style={{ color: '#DC2626' }}>
//                     {VEHICLE_TYPE_OPTIONS.find((o) => o.value === details.vehicleType)?.label ?? details.vehicleType}
//                   </span>
//                 </div>
//               </div>
//             )}

//             <SectionCard
//               title="Basic Details"
//               subtitle="Required information about your vehicle"
//             >
//               <Field
//                 label="Make / Brand"
//                 icon={<MdDirectionsCar className="text-[18px]" />}
//                 iconColor="#DC2626"
//                 value={details.make}
//                 onChange={set('make')}
//                 placeholder="e.g. Maruti, Honda"
//                 required
//               />
//               <Field
//                 label="Model"
//                 icon={<MdCategory className="text-[18px]" />}
//                 iconColor="#667EEA"
//                 value={details.model}
//                 onChange={set('model')}
//                 placeholder="e.g. Swift, Activa"
//                 required
//               />
//               <SelectField
//                 label="Vehicle Type"
//                 icon={<MdTwoWheeler className="text-[18px]" />}
//                 iconColor="#F59E0B"
//                 value={details.vehicleType}
//                 onChange={set('vehicleType')}
//                 options={VEHICLE_TYPE_OPTIONS}
//                 required
//               />
//               <Field
//                 label="Year"
//                 icon={<MdCalendarToday className="text-[18px]" />}
//                 iconColor="#14B8A6"
//                 value={details.year}
//                 onChange={set('year')}
//                 placeholder="e.g. 2020"
//                 type="number"
//               />
//               <Field
//                 label="License Plate"
//                 icon={<MdBadge className="text-[18px]" />}
//                 iconColor="#8B5CF6"
//                 value={details.licensePlate}
//                 onChange={(v) => set('licensePlate')(v.toUpperCase())}
//                 placeholder="e.g. MH12AB1234"
//                 required
//               />
//             </SectionCard>

//             <SectionCard
//               title="Additional Details"
//               subtitle="Optional but recommended for verification"
//             >
//               <Field
//                 label="Chassis Number"
//                 icon={<MdNumbers className="text-[18px]" />}
//                 iconColor="#F5576C"
//                 value={details.chassisNumber}
//                 onChange={set('chassisNumber')}
//                 placeholder="17-character VIN / chassis no."
//               />
//               <div className="mb-3">
//                 <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: '#9CA3AF' }}>
//                   Registration Date
//                 </span>
//                 <div
//                   className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5"
//                   style={{ backgroundColor: '#FAFAFB', border: '1.5px solid #E9EBF0' }}
//                 >
//                   <FieldIcon icon={<MdVerified className="text-[18px]" />} color="#0EA5E9" />
//                   <input
//                     type="date"
//                     value={details.registrationDate}
//                     onChange={(e) => set('registrationDate')(e.target.value)}
//                     className="flex-1 bg-transparent text-[14px] font-medium outline-none"
//                     style={{ color: details.registrationDate ? '#1C1C2E' : '#B0B7C3' }}
//                   />
//                 </div>
//               </div>
//             </SectionCard>

//             <div className="h-2" />

import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MdArrowBackIosNew, MdAddCircle, MdDirectionsCar, MdBadge,
  MdCalendarToday, MdSearch, MdTwoWheeler, MdCategory, MdNumbers
} from 'react-icons/md';
import api from '../utils/api';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { vehicleSchema, VehicleInput } from '../schemas';

const API_BASE = import.meta.env.VITE_BASE_URL || '';

/* ---------------- UI HELPERS ---------------- */

function FieldIcon({ icon, color }: any) {
  return (
    <div
      className="w-9 h-9 rounded-[10px] flex items-center justify-center"
      style={{ backgroundColor: color + '18' }}
    >
      <span style={{ color }}>{icon}</span>
    </div>
  );
}

const Field = React.forwardRef<HTMLInputElement, any>(
  ({ label, icon, iconColor, placeholder, type = 'text', required, className, ...rest }, ref) => {
    const [focus, setFocus] = useState(false);

    return (
      <div className="mb-3">
        <span className="text-[11px] font-bold text-gray-400 mb-1 block">
          {label} {required && <span className="text-red-600">*</span>}
        </span>

        <div
          className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5"
          style={{
            backgroundColor: focus ? '#fff' : '#FAFAFB',
            border: `1.5px solid ${focus ? '#DC2626' : '#E9EBF0'}`
          }}
        >
          <FieldIcon icon={icon} color={iconColor} />

          <input
            type={type}
            ref={ref}
            {...rest}
            onFocus={(e) => {
              setFocus(true);
              rest.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocus(false);
              rest.onBlur?.(e);
            }}
            placeholder={placeholder}
            className="flex-1 bg-transparent outline-none"
          />
        </div>
      </div>
    );
  }
);
Field.displayName = 'Field';

function SectionCard({ title, subtitle, children }: any) {
  return (
    <div className="bg-white rounded-[20px] p-4 mb-4 border">
      <p className="font-bold">{title}</p>
      <p className="text-sm text-gray-400 mb-3">{subtitle}</p>
      {children}
    </div>
  );
}

/* ---------------- MAIN ---------------- */

export default function AddVehicle() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [rcNumber, setRcNumber] = useState('');
  const [rcLoading, setRcLoading] = useState(false);
  const [rcError, setRcError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<VehicleInput>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      make: '',
      model: '',
      vehicleType: '',
      year: undefined,
      licensePlate: '',
      chassisNumber: '',
      registrationDate: '',
    }
  });

  const details = watch();

  /* ---------------- FETCH VEHICLE ---------------- */

  const handleRcFetch = async (e: any) => {
    e.preventDefault();

    if (!rcNumber.trim()) {
      setRcError(t('vehicles.rcRequired', 'RC number required'));
      return;
    }

    setRcLoading(true);
    setRcError("");

    try {
      const res = await axios.post(
        "https://logitrack.webcorevision.com:2453/vehicle",
        {
          vehiclenumber: rcNumber.trim()
        }
      );

      const data = res.data?.VehicleDetails;

      if (!data || !data.rc_regn_no) {
        setRcError(t('vehicles.vehicleNotFound', 'Vehicle not found'));
        return;
      }

      const maker = data.rc_maker_desc?.[0] || "";
      const model = data.rc_maker_model?.[0] || "";
      const regNo = data.rc_regn_no?.[0] || rcNumber;
      const regDate = data.rc_regn_dt?.[0] || "";
      const chassis = data.rc_chasi_no?.[0] || "";
      const vehicleCat = data.rc_vch_catg_desc?.[0] || "";

      // Convert date
      let formattedDate = "";
      if (regDate) {
        const parsed = new Date(regDate);
        if (!isNaN(parsed.getTime())) {
          formattedDate = parsed.toISOString().slice(0, 10);
        }
      }

      // Auto detect vehicle type
      let vehicleType = "fourWheeler";
      if (vehicleCat.toLowerCase().includes("two")) {
        vehicleType = "twoWheeler";
      }

      setValue('make', maker);
      setValue('model', model);
      setValue('vehicleType', vehicleType);
      if (formattedDate) {
        setValue('year', new Date(formattedDate).getFullYear());
      }
      setValue('licensePlate', regNo);
      setValue('chassisNumber', chassis);
      setValue('registrationDate', formattedDate);

      setStep(2);
      toast.success(t('vehicles.detailsFetched', 'Vehicle details fetched'));

    } catch {
      setRcError(t('vehicles.fetchFailed', 'Failed to fetch vehicle details'));
    } finally {
      setRcLoading(false);
    }
  };

  /* ---------------- SUBMIT ---------------- */

  const onSubmit = async (data: VehicleInput) => {
    setSubmitting(true);

    try {
      const token = localStorage.getItem('token');

      await api.post(
        `/booking/add-vehicle`,
        {
          make: data.make,
          model: data.model,
          year: data.year ? Number(data.year) : undefined,
          licensePlate: data.licensePlate,
          chassisNumber: data.chassisNumber || undefined,
          registrationDate: data.registrationDate || undefined,
          vehicleType: data.vehicleType
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      toast.success(t('vehicles.vehicleAdded', 'Vehicle added successfully'));
      navigate('/vehicle-details');

    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('common.somethingWentWrong', 'Failed to add vehicle'));
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------------- UI ---------------- */

  return (
    <div className=" min-h-screen bg-[#F2F4F8] md:pb-0 pb-24">

      {/* HEADER */}
      <div className="bg-red-600 text-white p-4 flex items-center gap-3">
        <button onClick={() => step === 2 ? setStep(1) : navigate(-1)}>
          <MdArrowBackIosNew />
        </button>
        <h1 className="text-lg font-bold">{t('vehicles.addVehicle', 'Add Vehicle')}</h1>
      </div>

      <div className="p-4">

        {/* STEP 1 */}
        {step === 1 && (
          <form onSubmit={handleRcFetch}>
            <SectionCard title={t('vehicles.enterRcNumber', 'Enter RC Number')} subtitle={t('vehicles.autoFetchDesc', 'Auto fetch vehicle details')}>
              <Field
                label={t('vehicles.rcNumber', 'RC Number')}
                icon={<MdBadge />}
                iconColor="#DC2626"
                value={rcNumber}
                onChange={(e: any) => { setRcNumber(e.target.value.toUpperCase()); setRcError(''); }}
                placeholder={t('vehicles.rcPlaceholder', 'e.g. UP15AB1234')}
                required
              />
              {rcError && <p className="text-red-600 text-sm">{rcError}</p>}
            </SectionCard>

            <button className="w-full bg-red-600 text-white py-3 rounded font-bold transition hover:bg-red-700">
              {rcLoading ? t('common.loading', 'Loading...') : t('vehicles.fetchDetails', 'Fetch Details')}
            </button>
          </form>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <>
            <SectionCard title={t('vehicles.fetchedData', 'Fetched Data')} subtitle={t('vehicles.autoFilledDesc', 'Auto-filled from RC')}>
              <p><b>{t('vehicles.make', 'Make')}:</b> {details.make}</p>
              <p><b>{t('vehicles.model', 'Model')}:</b> {details.model}</p>
              <p><b>{t('vehicles.number', 'Number')}:</b> {details.licensePlate}</p>
              <p><b>{t('vehicles.chassis', 'Chassis')}:</b> {details.chassisNumber || "-"}</p>
              <p><b>{t('vehicles.registrationDate', 'Registration Date')}:</b> {details.registrationDate || "-"}</p>
            </SectionCard>

            <SectionCard title={t('vehicles.vehicleDetails', 'Vehicle Details')} subtitle={t('vehicles.editIfNeeded', 'Edit if needed')}>
              <div>
                <Field label={t('vehicles.make', 'Make')} icon={<MdDirectionsCar />} iconColor="#DC2626"
                  {...register('make')} required />
                {errors.make && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.make.message}</p>
                )}
              </div>

              <div>
                <Field label={t('vehicles.model', 'Model')} icon={<MdCategory />} iconColor="#667EEA"
                  {...register('model')} required />
                {errors.model && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.model.message}</p>
                )}
              </div>

              <div>
                <Field label={t('vehicles.vehicleType', 'Vehicle Type')} icon={<MdTwoWheeler />} iconColor="#F59E0B"
                  {...register('vehicleType')} required />
                {errors.vehicleType && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.vehicleType.message}</p>
                )}
              </div>

              <div>
                <Field label={t('vehicles.year', 'Year')} icon={<MdCalendarToday />} iconColor="#14B8A6"
                  {...register('year')} />
                {errors.year && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.year.message}</p>
                )}
              </div>

              <div>
                <Field label={t('vehicles.licensePlate', 'License Plate')} icon={<MdBadge />} iconColor="#8B5CF6"
                  {...register('licensePlate')} required />
                {errors.licensePlate && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.licensePlate.message}</p>
                )}
              </div>

              <div>
                <Field
                  label={t('vehicles.chassisNumber', 'Chassis Number')}
                  icon={<MdNumbers />}
                  iconColor="#F5576C"
                  {...register('chassisNumber')}
                  placeholder={t('vehicles.chassisNumber', 'Enter chassis number')}
                />
                {errors.chassisNumber && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.chassisNumber.message}</p>
                )}
              </div>

              <div>
                <Field
                  label={t('vehicles.registrationDate', 'Registration Date')}
                  icon={<MdCalendarToday />}
                  iconColor="#0EA5E9"
                  {...register('registrationDate')}
                  type="date"
                />
                {errors.registrationDate && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.registrationDate.message}</p>
                )}
              </div>
            </SectionCard>

            <button
              onClick={handleSubmit(onSubmit)}
              disabled={submitting}
              className="w-full bg-red-600 hover:bg-red-700 text-white py-3 rounded font-bold transition disabled:opacity-50"
            >
              {submitting ? t('vehicles.submitting', 'Submitting...') : t('vehicles.addVehicleBtn', 'Add Vehicle')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}