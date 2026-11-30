import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MdArrowBackIosNew, MdDirectionsCar, MdBadge,
  MdCalendarToday, MdSearch, MdTwoWheeler, MdCategory,
  MdNumbers, MdLocalShipping, MdEditNote, MdCheckCircle
} from 'react-icons/md';
import api from '../utils/api';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { vehicleSchema, VehicleInput } from '../schemas';

/* ---------------- UI HELPERS ---------------- */

function FieldIcon({ icon, color }: { icon: React.ReactNode; color: string }) {
  return (
    <div
      className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0"
      style={{ backgroundColor: color + '18' }}
    >
      <span style={{ color }}>{icon}</span>
    </div>
  );
}

const Field = React.forwardRef<HTMLInputElement, any>(
  ({ label, icon, iconColor, placeholder, type = 'text', required, ...rest }, ref) => {
    const [focus, setFocus] = useState(false);

    return (
      <div className="mb-3">
        <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 mb-1 block uppercase tracking-wider">
          {label} {required && <span className="text-red-600">*</span>}
        </span>

        <div
          className={`flex items-center gap-2.5 rounded-[13px] px-3 py-2.5 transition-all border-[1.5px] ${
            focus
              ? 'bg-white dark:bg-slate-800 border-red-600'
              : 'bg-[#FAFAFB] dark:bg-slate-800/80 border-[#E9EBF0] dark:border-slate-700'
          }`}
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
            className="flex-1 bg-transparent outline-none text-[14px] text-gray-800 dark:text-slate-100 placeholder:text-gray-400 dark:placeholder:text-slate-500"
          />
        </div>
      </div>
    );
  }
);
Field.displayName = 'Field';

function SectionCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-[20px] p-4 mb-4 border border-gray-100 dark:border-slate-800 shadow-sm">
      <p className="font-extrabold text-[15px] text-gray-900 dark:text-white">{title}</p>
      {subtitle && <p className="text-[12px] text-gray-400 dark:text-slate-400 mb-3">{subtitle}</p>}
      {children}
    </div>
  );
}

const VEHICLE_TYPES = [
  { value: 'twoWheeler', label: '2-Wheeler', sub: 'Bike / Scooter', icon: MdTwoWheeler, color: '#F59E0B' },
  { value: 'fourWheeler', label: '4-Wheeler', sub: 'Car / SUV', icon: MdDirectionsCar, color: '#DC2626' },
  { value: 'heavyWheeler', label: 'Heavy', sub: 'Truck / Bus', icon: MdLocalShipping, color: '#8B5CF6' },
];

/* ---------------- MAIN ---------------- */

export default function AddVehicle() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState(1);
  const [rcNumber, setRcNumber] = useState('');
  const [rcLoading, setRcLoading] = useState(false);
  const [rcError, setRcError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [autoFetched, setAutoFetched] = useState(false);

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<VehicleInput>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      make: '',
      model: '',
      vehicleType: 'fourWheeler',
      year: new Date().getFullYear(),
      licensePlate: '',
      chassisNumber: '',
      registrationDate: '',
    }
  });

  const details = watch();

  /* ---------------- FETCH VEHICLE VIA RC ---------------- */

  const handleRcFetch = async (e: React.FormEvent) => {
    e.preventDefault();

    const plateClean = rcNumber.trim().toUpperCase().replace(/\s+/g, '');
    if (!plateClean) {
      setRcError(t('vehicles.rcRequired', 'RC number is required'));
      return;
    }

    setRcLoading(true);
    setRcError('');

    try {
      const res = await axios.post(
        'https://logitrack.webcorevision.com:2453/vehicle',
        { vehiclenumber: plateClean },
        { timeout: 8000 }
      );

      const data = res.data?.VehicleDetails;

      if (!data || !data.rc_regn_no) {
        setRcError(t('vehicles.vehicleNotFound', 'Vehicle not found. You can enter details manually below.'));
        return;
      }

      const maker = data.rc_maker_desc?.[0] || '';
      const model = data.rc_maker_model?.[0] || '';
      const regNo = data.rc_regn_no?.[0] || plateClean;
      const regDate = data.rc_regn_dt?.[0] || '';
      const chassis = data.rc_chasi_no?.[0] || '';
      const vehicleCat = (data.rc_vch_catg_desc?.[0] || '').toLowerCase();

      // Convert date
      let formattedDate = '';
      if (regDate) {
        const parsed = new Date(regDate);
        if (!isNaN(parsed.getTime())) {
          formattedDate = parsed.toISOString().slice(0, 10);
        }
      }

      // Auto detect vehicle type
      let vehicleType = 'fourWheeler';
      if (vehicleCat.includes('two') || vehicleCat.includes('2w') || vehicleCat.includes('bike') || vehicleCat.includes('scooter')) {
        vehicleType = 'twoWheeler';
      } else if (vehicleCat.includes('heavy') || vehicleCat.includes('truck') || vehicleCat.includes('bus')) {
        vehicleType = 'heavyWheeler';
      }

      setValue('make', maker || 'Vehicle');
      setValue('model', model || 'Standard');
      setValue('vehicleType', vehicleType);
      setValue('year', formattedDate ? new Date(formattedDate).getFullYear() : new Date().getFullYear());
      setValue('licensePlate', regNo.toUpperCase().replace(/\s+/g, ''));
      setValue('chassisNumber', chassis);
      setValue('registrationDate', formattedDate);

      setAutoFetched(true);
      setStep(2);
      toast.success(t('vehicles.detailsFetched', 'Vehicle details fetched'));

    } catch (err) {
      setRcError(t('vehicles.fetchFailed', 'Could not auto-fetch vehicle details. You can enter them manually below.'));
    } finally {
      setRcLoading(false);
    }
  };

  const handleManualEntry = () => {
    const plateClean = rcNumber.trim().toUpperCase().replace(/\s+/g, '');
    if (plateClean) {
      setValue('licensePlate', plateClean);
    }
    if (!details.vehicleType) {
      setValue('vehicleType', 'fourWheeler');
    }
    if (!details.year) {
      setValue('year', new Date().getFullYear());
    }
    setRcError('');
    setAutoFetched(false);
    setStep(2);
  };

  /* ---------------- SUBMIT ---------------- */

  const onSubmit = async (data: VehicleInput) => {
    setSubmitting(true);

    try {
      const payload = {
        make: data.make.trim(),
        model: data.model.trim(),
        year: data.year ? Number(data.year) : new Date().getFullYear(),
        licensePlate: data.licensePlate.trim().toUpperCase().replace(/\s+/g, ''),
        chassisNumber: data.chassisNumber?.trim() || undefined,
        registrationDate: data.registrationDate || undefined,
        vehicleType: data.vehicleType || 'fourWheeler'
      };

      await api.post(`/booking/add-vehicle`, payload);

      toast.success(t('vehicles.vehicleAdded', 'Vehicle added successfully'));

      // If user came with return destination or spaceId, restore context
      if (location.state?.returnTo) {
        navigate(location.state.returnTo, { state: location.state });
      } else if (location.state?.spaceId) {
        navigate('/vehicle-details', { state: location.state });
      } else {
        navigate('/check-vehicle');
      }

    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('common.somethingWentWrong', 'Failed to add vehicle'));
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------------- UI ---------------- */

  return (
    <div
      className="min-h-screen bg-[#F2F4F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 md:pb-0 pb-24 flex flex-col"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      {/* HEADER */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #1f2125 0%, #352121 100%)' }}
      >
        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          <button
            type="button"
            onClick={() => step === 2 ? setStep(1) : navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {t('vehicles.addVehicle', 'Add Vehicle')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {step === 1
                ? t('vehicles.autoFetchDesc', 'Enter RC number or fill details manually')
                : t('vehicles.enterVehicleDetails', 'Provide your vehicle information')}
            </p>
          </div>
          <div
            className="flex-shrink-0 flex items-center justify-center rounded-[20px] px-3 py-1.5"
            style={{ backgroundColor: 'rgba(255,255,255,0.20)', border: '1px solid rgba(255,255,255,0.30)' }}
          >
            <span className="text-white text-[12px] font-extrabold">{step} / 2</span>
          </div>
        </div>
      </div>

      <div className="p-4 max-w-xl mx-auto w-full flex-1">

        {/* STEP 1: RC Lookup or Manual Jump */}
        {step === 1 && (
          <div>
            <form onSubmit={handleRcFetch}>
              <SectionCard
                title={t('vehicles.enterRcNumber', 'Enter Vehicle Number (RC)')}
                subtitle={t('vehicles.autoFetchSubtitle', "We'll attempt to auto-fill your vehicle details from official records.")}
              >
                <Field
                  label={t('vehicles.rcNumber', 'Vehicle Number')}
                  icon={<MdBadge />}
                  iconColor="#DC2626"
                  value={rcNumber}
                  onChange={(e: any) => { setRcNumber(e.target.value.toUpperCase()); setRcError(''); }}
                  placeholder="e.g. DL01AB1234 or MH12AB1234"
                  required
                />
                {rcError && (
                  <div className="rounded-[10px] p-3 bg-red-50 border border-red-200 mt-2">
                    <p className="text-red-700 text-xs font-semibold">{rcError}</p>
                    <button
                      type="button"
                      onClick={handleManualEntry}
                      className="mt-2 text-xs font-bold text-red-600 underline flex items-center gap-1 hover:text-red-800"
                    >
                      <MdEditNote className="text-sm" />
                      {t('vehicles.fillManuallyNow', 'Click here to enter details manually')}
                    </button>
                  </div>
                )}
              </SectionCard>

              <button
                type="submit"
                disabled={rcLoading}
                className="w-full flex items-center justify-center gap-2 rounded-[14px] text-white text-[15px] font-extrabold transition-opacity disabled:opacity-60"
                style={{ height: 50, backgroundColor: '#DC2626' }}
              >
                {rcLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <MdSearch className="text-[20px]" />
                    {t('vehicles.fetchDetails', 'Fetch Vehicle Details')}
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 text-center">
              <span className="text-gray-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider block mb-2">— OR —</span>
              <button
                type="button"
                onClick={handleManualEntry}
                className="w-full py-3 px-4 rounded-[14px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-700 dark:text-slate-200 font-bold text-sm shadow-sm hover:bg-gray-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2 transition-all"
              >
                <MdEditNote className="text-lg text-gray-500" />
                {t('vehicles.enterManually', 'Enter Details Manually')}
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Full Vehicle Details */}
        {step === 2 && (
          <form onSubmit={handleSubmit(onSubmit)}>
            {autoFetched && (
              <SectionCard
                title={t('vehicles.fetchedData', 'Auto-Fetched Info')}
                subtitle={t('vehicles.autoFilledDesc', 'Verified from vehicle records. You may adjust any field below.')}
              >
                <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 bg-gray-50 p-2.5 rounded-[12px]">
                  <p><b className="text-gray-900">{t('vehicles.make', 'Make')}:</b> {details.make}</p>
                  <p><b className="text-gray-900">{t('vehicles.model', 'Model')}:</b> {details.model}</p>
                  <p><b className="text-gray-900">{t('vehicles.plate', 'Plate')}:</b> {details.licensePlate}</p>
                  <p><b className="text-gray-900">{t('vehicles.year', 'Year')}:</b> {details.year || '—'}</p>
                </div>
              </SectionCard>
            )}

            <SectionCard
              title={t('vehicles.vehicleDetails', 'Vehicle Details')}
              subtitle={t('vehicles.editIfNeeded', 'Make sure details match your registration.')}
            >
              {/* Vehicle Type Selection */}
              <div className="mb-4">
                <span className="text-[11px] font-bold text-gray-400 mb-2 block uppercase tracking-wider">
                  {t('vehicles.vehicleType', 'Vehicle Type')} <span className="text-red-600">*</span>
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {VEHICLE_TYPES.map((vt) => {
                    const isSelected = details.vehicleType === vt.value;
                    const Icon = vt.icon;
                    return (
                      <button
                        key={vt.value}
                        type="button"
                        onClick={() => setValue('vehicleType', vt.value, { shouldValidate: true })}
                        className={`flex flex-col items-center justify-center p-3 rounded-[14px] border transition-all text-center ${
                          isSelected
                            ? 'border-red-600 bg-red-50/50 shadow-sm'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center mb-1.5"
                          style={{ backgroundColor: isSelected ? '#DC2626' : '#F2F4F8' }}
                        >
                          <Icon className={`text-xl ${isSelected ? 'text-white' : 'text-gray-600'}`} />
                        </div>
                        <span className={`text-xs font-black leading-tight ${isSelected ? 'text-red-600' : 'text-gray-800'}`}>
                          {vt.label}
                        </span>
                        <span className="text-[10px] text-gray-400 truncate mt-0.5">{vt.sub}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.vehicleType && (
                  <p className="text-red-600 text-xs mt-1.5">{errors.vehicleType.message}</p>
                )}
              </div>

              {/* License Plate */}
              <div>
                <Field
                  label={t('vehicles.licensePlate', 'License Plate Number')}
                  icon={<MdBadge />}
                  iconColor="#8B5CF6"
                  placeholder="e.g. DL01AB1234"
                  {...register('licensePlate')}
                  onChange={(e: any) => setValue('licensePlate', e.target.value.toUpperCase().replace(/\s+/g, ''), { shouldValidate: true })}
                  required
                />
                {errors.licensePlate && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.licensePlate.message}</p>
                )}
              </div>

              {/* Make / Brand */}
              <div>
                <Field
                  label={t('vehicles.make', 'Brand / Manufacturer')}
                  icon={<MdDirectionsCar />}
                  iconColor="#DC2626"
                  placeholder="e.g. Maruti Suzuki, Hyundai, Honda"
                  {...register('make')}
                  required
                />
                {errors.make && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.make.message}</p>
                )}
              </div>

              {/* Model */}
              <div>
                <Field
                  label={t('vehicles.model', 'Model')}
                  icon={<MdCategory />}
                  iconColor="#667EEA"
                  placeholder="e.g. Swift, City, Activa, Creta"
                  {...register('model')}
                  required
                />
                {errors.model && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.model.message}</p>
                )}
              </div>

              {/* Year */}
              <div>
                <Field
                  label={t('vehicles.year', 'Manufacturing Year')}
                  icon={<MdCalendarToday />}
                  iconColor="#14B8A6"
                  type="number"
                  placeholder={`e.g. ${new Date().getFullYear()}`}
                  {...register('year')}
                  required
                />
                {errors.year && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.year.message}</p>
                )}
              </div>

              {/* Chassis Number (Optional) */}
              <div>
                <Field
                  label={t('vehicles.chassisNumber', 'Chassis Number (Optional)')}
                  icon={<MdNumbers />}
                  iconColor="#F5576C"
                  placeholder="17-character VIN / chassis number"
                  {...register('chassisNumber')}
                />
                {errors.chassisNumber && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.chassisNumber.message}</p>
                )}
              </div>

              {/* Registration Date (Optional) */}
              <div>
                <Field
                  label={t('vehicles.registrationDate', 'Registration Date (Optional)')}
                  icon={<MdCalendarToday />}
                  iconColor="#0EA5E9"
                  type="date"
                  {...register('registrationDate')}
                />
                {errors.registrationDate && (
                  <p className="text-red-600 text-xs -mt-2 mb-2">{errors.registrationDate.message}</p>
                )}
              </div>
            </SectionCard>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-red-600 hover:bg-red-700 text-white py-3.5 rounded-[14px] font-extrabold text-[15px] transition shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <MdCheckCircle className="text-lg" />
                  {t('vehicles.saveVehicle', 'Save Vehicle')}
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
