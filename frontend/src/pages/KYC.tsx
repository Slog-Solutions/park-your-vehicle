import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import LoadingScreen from '@/pages/LoadingScreen';
import SEO from '@/components/SEO';
import api from '@/utils/api';
import { kycDlSchema, kycDigilockerSchema } from '@/schemas/index';
import {
  MdArrowBackIosNew,
  MdVerifiedUser,
  MdInfoOutline,
  MdBadge,
  MdCheckCircle,
  MdDocumentScanner,
} from 'react-icons/md';

export default function KYC() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [kycStatus, setKycStatus] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [isUpdateMode, setIsUpdateMode] = useState(false);

  // Method Selection: null | 'drivingLicense' | 'digilocker'
  const [selectedMethod, setSelectedMethod] = useState<'drivingLicense' | 'digilocker' | null>(null);
  const [hasManuallySelected, setHasManuallySelected] = useState(false);

  // DL Form Fields
  const [dlData, setDlData] = useState({
    licenseNumber: '',
    fullName: '',
    dob: '',
    bloodGroup: '',
    validFrom: '',
    validTo: '',
    fatherName: '',
    gender: 'male',
    rto: '',
    address: '',
  });

  // DigiLocker Form Fields
  const [digilockerData, setDigilockerData] = useState({
    documentId: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('update') === 'true') {
      setIsUpdateMode(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshUser();
      } catch { /* ignore */ }
      if (!mounted) return;
      try {
        const res = await api.get('/kyc/status');
        setKycStatus(res.data.status);
        
        // Pre-fill form if existing data exists
        const data = res.data.data;
        if (data) {
          if (res.data.status === 'approved' || res.data.status === 'submitted') {
            // Check method
            if (data.drivingLicense) {
              setSelectedMethod('drivingLicense');
              setDlData({
                licenseNumber: data.drivingLicense.licenseNumber || '',
                fullName: data.drivingLicense.fullName || '',
                dob: data.drivingLicense.dob ? data.drivingLicense.dob.slice(0, 10) : '',
                bloodGroup: data.drivingLicense.bloodGroup || '',
                validFrom: data.drivingLicense.validFrom ? data.drivingLicense.validFrom.slice(0, 10) : '',
                validTo: data.drivingLicense.validTo ? data.drivingLicense.validTo.slice(0, 10) : '',
                fatherName: data.drivingLicense.fatherName || '',
                gender: data.drivingLicense.gender || 'male',
                rto: data.drivingLicense.rto || '',
                address: data.drivingLicense.address || '',
              });
            } else if (data.digilocker) {
              setSelectedMethod('digilocker');
              setDigilockerData({
                documentId: data.digilocker.documentId || '',
              });
            }
          }
        }
      } catch { /* ignore */ }
      finally {
        if (mounted) setLoadingStatus(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const handleDlChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setDlData(p => ({ ...p, [name]: value }));
  };

  const handleDigilockerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setDigilockerData(p => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (method: 'drivingLicense' | 'digilocker') => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      let validatedData: any;
      if (method === 'drivingLicense') {
        const result = kycDlSchema.safeParse(dlData);
        if (!result.success) {
          const errMsg = result.error.errors[0].message;
          setSubmitError(errMsg);
          toast.error(errMsg);
          setSubmitting(false);
          return;
        }
        validatedData = result.data;
      } else {
        const result = kycDigilockerSchema.safeParse(digilockerData);
        if (!result.success) {
          const errMsg = result.error.errors[0].message;
          setSubmitError(errMsg);
          toast.error(errMsg);
          setSubmitting(false);
          return;
        }
        validatedData = result.data;
      }

      const payload = {
        kycMethod: method,
        kycData: validatedData,
      };

      await api.patch('/auth/me', payload);
      toast.success('KYC verified successfully!');
      await refreshUser();
      navigate('/profileuser');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to submit KYC. Please check your inputs.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const formatVehicleType = (vt?: string) => {
    if (!vt) return '—';
    if (vt === 'twoWheeler') return 'Two Wheeler';
    if (vt === 'fourWheeler') return 'Four Wheeler';
    if (vt === 'heavyWheeler') return 'Heavy Wheeler';
    return vt.charAt(0).toUpperCase() + vt.slice(1);
  };

  if (loadingStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F2F4F8]">
        <LoadingScreen />
      </div>
    );
  }

  const isApproved = (kycStatus === 'approved' || kycStatus === 'submitted') && !isUpdateMode;

  return (
    <>
      <SEO
        title="KYC Verification – ParkYourVehicles"
        description="Verify your driving identity on ParkYourVehicles. Secure DL and DigiLocker options."
        keywords="KYC, driving license verification, digilocker"
        url="https://parking.slogsolutions.com/kyc"
        noIndex={true}
      />
      <div
        className="min-h-screen flex flex-col bg-[#F2F4F8] dark:bg-slate-950 text-slate-800 dark:text-white pb-12"
        style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
      >
        {/* Header */}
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
              onClick={() => (selectedMethod && hasManuallySelected) ? (setSelectedMethod(null), setHasManuallySelected(false)) : navigate(-1)}
              className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
              style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
            >
              <MdArrowBackIosNew className="text-white text-[15px]" />
            </button>

            <div className="flex-1 min-w-0">
              <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
                {isUpdateMode ? 'Update KYC' : 'KYC Verification'}
              </h1>
              <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
                {selectedMethod === 'drivingLicense' ? 'Driving License Method' : selectedMethod === 'digilocker' ? 'DigiLocker Method' : 'Verify your identity securely'}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        {isApproved ? (
          <div className="flex flex-col items-center justify-center flex-1 px-8 py-16 text-center">
            <div
              className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
              style={{ backgroundColor: 'rgba(22,163,74,0.10)', border: '1.2px solid rgba(22,163,74,0.25)' }}
            >
              <MdVerifiedUser className="text-[52px]" style={{ color: '#16A34A' }} />
            </div>
            <h3 className="text-[20px] font-black mb-2 text-slate-800 dark:text-white">KYC Approved</h3>
            <p className="text-[13px] font-medium leading-relaxed mb-6 max-w-xs text-slate-500 dark:text-slate-400">
              Your identity has been verified. You can now access all booking and parking features.
            </p>
            <button
              onClick={() => navigate('/profileuser')}
              className="flex items-center gap-2 px-7 py-3 rounded-[12px] bg-[#16A34A] text-white text-[14px] font-extrabold hover:bg-emerald-700 active:scale-[0.98] transition"
            >
              <MdCheckCircle className="text-[18px]" />
              Go to Profile
            </button>
          </div>
        ) : (
          <div className="flex-1 px-4 py-5 max-w-md mx-auto w-full">
            {/* Method selection screen */}
            {!selectedMethod && (
              <div className="space-y-4">
                <div className="mb-2 text-center">
                  <h2 className="text-base font-black text-slate-800 dark:text-white">Select Verification Method</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Select one of the government authorized methods below</p>
                </div>

                {/* Driving License */}
                <button
                  type="button"
                  onClick={() => { setSelectedMethod('drivingLicense'); setHasManuallySelected(true); }}
                  className="w-full flex items-center gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 hover:border-indigo-500 hover:shadow-lg transition text-left group"
                >
                  <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform flex-shrink-0">
                    <MdBadge className="text-[24px]" />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-black text-slate-800 dark:text-white">Verify via Driving License</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-450 mt-0.5">Fill in license number and address manually</p>
                  </div>
                </button>

                {/* DigiLocker */}
                <button
                  type="button"
                  onClick={() => { setSelectedMethod('digilocker'); setHasManuallySelected(true); }}
                  className="w-full flex items-center gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 hover:border-emerald-500 hover:shadow-lg transition text-left group"
                >
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform flex-shrink-0">
                    <MdDocumentScanner className="text-[24px]" />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-black text-slate-800 dark:text-white">Verify via DigiLocker</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-450 mt-0.5">Instant verification using DigiLocker Document ID</p>
                  </div>
                </button>
              </div>
            )}

            {/* DL Form */}
            {selectedMethod === 'drivingLicense' && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm animate-fadeIn">
                <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <MdBadge className="text-indigo-600 text-lg" />
                  <span className="text-[13px] font-black uppercase tracking-wider text-slate-800 dark:text-white">License Information</span>
                </div>

                {/* Full Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Full Name (as in DL)</label>
                  <input
                    type="text"
                    name="fullName"
                    value={dlData.fullName}
                    onChange={handleDlChange}
                    placeholder="Enter full name"
                    className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* DL Number */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Driving License Number</label>
                  <input
                    type="text"
                    name="licenseNumber"
                    value={dlData.licenseNumber}
                    onChange={handleDlChange}
                    placeholder="e.g. DL1420110012345"
                    className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 uppercase"
                  />
                </div>

                {/* DOB & Gender */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Date of Birth</label>
                    <input
                      type="date"
                      name="dob"
                      value={dlData.dob}
                      onChange={handleDlChange}
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Gender</label>
                    <select
                      name="gender"
                      value={dlData.gender}
                      onChange={handleDlChange}
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="male" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Male</option>
                      <option value="female" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Female</option>
                      <option value="other" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Other</option>
                    </select>
                  </div>
                </div>

                {/* Father's Name & Blood Group */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Father's Name</label>
                    <input
                      type="text"
                      name="fatherName"
                      value={dlData.fatherName}
                      onChange={handleDlChange}
                      placeholder="Father's name"
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Blood Group</label>
                    <input
                      type="text"
                      name="bloodGroup"
                      value={dlData.bloodGroup}
                      onChange={handleDlChange}
                      placeholder="e.g. O+ / B+"
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Valid From & Valid To */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Valid From</label>
                    <input
                      type="date"
                      name="validFrom"
                      value={dlData.validFrom}
                      onChange={handleDlChange}
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Valid To</label>
                    <input
                      type="date"
                      name="validTo"
                      value={dlData.validTo}
                      onChange={handleDlChange}
                      className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* RTO */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Issuing Authority / RTO</label>
                  <input
                    type="text"
                    name="rto"
                    value={dlData.rto}
                    onChange={handleDlChange}
                    placeholder="e.g. Delhi Mall Road RTO"
                    className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Address */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">Address (as in DL)</label>
                  <textarea
                    name="address"
                    value={dlData.address}
                    onChange={handleDlChange}
                    placeholder="Enter complete address as printed on DL"
                    rows={3}
                    className="w-full bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                {submitError && (
                  <div className="rounded-xl px-3.5 py-3 bg-red-50 border border-red-100 text-xs font-bold text-red-600">
                    {submitError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleSubmit('drivingLicense')}
                  disabled={submitting}
                  className="w-full h-12 bg-indigo-600 text-white font-extrabold rounded-xl flex items-center justify-center gap-2 hover:bg-indigo-700 disabled:opacity-65 transition"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <MdCheckCircle className="text-lg" />
                      Verify License Details
                    </>
                  )}
                </button>
              </div>
            )}

            {/* DigiLocker form */}
            {selectedMethod === 'digilocker' && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm animate-fadeIn">
                <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <MdDocumentScanner className="text-emerald-600 text-lg" />
                  <span className="text-[13px] font-black uppercase tracking-wider text-slate-800 dark:text-white">DigiLocker Integration</span>
                </div>

                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-800/40">
                  <MdInfoOutline className="text-emerald-600 text-lg shrink-0 mt-0.5" />
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-350 leading-relaxed">
                    Provide your DigiLocker Document reference ID to automatically sync and verify your Driving License.
                  </p>
                </div>

                {/* Document ID */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase">DigiLocker Document ID</label>
                  <input
                    type="text"
                    name="documentId"
                    value={digilockerData.documentId}
                    onChange={handleDigilockerChange}
                    placeholder="Enter DigiLocker DL Document ID"
                    className="w-full h-11 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {submitError && (
                  <div className="rounded-xl px-3.5 py-3 bg-red-50 border border-red-100 text-xs font-bold text-red-600">
                    {submitError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleSubmit('digilocker')}
                  disabled={submitting}
                  className="w-full h-12 bg-emerald-600 text-white font-extrabold rounded-xl flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-65 transition"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <MdCheckCircle className="text-lg" />
                      Verify and Link DigiLocker
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
