import React, { useEffect, useState } from 'react';
import {
  Building2,
  Car,
  CheckCircle2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../context/RoleContext';
import {
  BUYER_CATEGORIES,
  EnquiryItem,
  EnquirySource,
  EnquiryType,
  SELLER_CATEGORIES,
  enquiryService,
} from '../services/enquiry.service';

interface EnquiryFormSectionProps {
  id?: string;
  source?: EnquirySource;
  defaultEnquiryType?: EnquiryType;
  darkSurface?: boolean;
  compact?: boolean;
}

interface FormErrors {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
}

export default function EnquiryFormSection({
  id = 'enquiry',
  source = 'main_page',
  defaultEnquiryType,
  darkSurface = false,
  compact = false,
}: EnquiryFormSectionProps) {
  const { user } = useAuth();
  const { role } = useRole();

  const userTouchedTab = React.useRef(false);

  const resolvedInitialType: EnquiryType =
    defaultEnquiryType ||
    (role === 'buyer' && (user as any)?._id ? 'buyer' : 'seller');

  const [enquiryType, setEnquiryType] = useState<EnquiryType>(resolvedInitialType);
  const [category, setCategory] = useState<string>(
    resolvedInitialType === 'seller' ? 'first_enquiry' : 'booking_issue'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedEnquiry, setSubmittedEnquiry] = useState<EnquiryItem | null>(null);

  // Sync user profile fields and default role tab when logged-in user loads
  useEffect(() => {
    if (!user) return;
    setName((prev) => prev || (user as any).name || '');
    setEmail((prev) => prev || (user as any).email || '');
    setPhone((prev) => prev || (user as any).phone || '');
    setCity((prev) => prev || (user as any).city || '');

    if (!defaultEnquiryType && !userTouchedTab.current) {
      const nextType: EnquiryType = role === 'buyer' ? 'buyer' : 'seller';
      setEnquiryType(nextType);
      setCategory(nextType === 'seller' ? 'first_enquiry' : 'booking_issue');
    }
  }, [user, role, defaultEnquiryType]);

  // Allow external triggers (Navbar / Owner enquiries CTA) to select type
  useEffect(() => {
    const handleSelectType = (e: Event) => {
      const customEvent = e as CustomEvent<{ type?: EnquiryType }>;
      const nextType = customEvent?.detail?.type;
      if (nextType === 'seller' || nextType === 'buyer') {
        userTouchedTab.current = true;
        setEnquiryType(nextType);
        setCategory(nextType === 'seller' ? 'first_enquiry' : 'booking_issue');
        setSubmittedEnquiry(null);
      }
    };
    window.addEventListener('select-enquiry-type', handleSelectType);
    return () => window.removeEventListener('select-enquiry-type', handleSelectType);
  }, []);

  const handleTypeSwitch = (nextType: EnquiryType) => {
    userTouchedTab.current = true;
    setEnquiryType(nextType);
    setCategory(nextType === 'seller' ? 'first_enquiry' : 'booking_issue');
    setErrors({});
    setSubmitError(null);
    setSubmittedEnquiry(null);
  };

  const categories = enquiryType === 'seller' ? SELLER_CATEGORIES : BUYER_CATEGORIES;

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!name.trim() || name.trim().length < 2) {
      nextErrors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (phone.trim()) {
      const digits = phone.trim().replace(/[\s\-()+]/g, '');
      if (!/^\d{7,15}$/.test(digits)) {
        nextErrors.phone = 'Enter a valid phone number (7–15 digits).';
      }
    }
    if (!subject.trim() || subject.trim().length < 3) {
      nextErrors.subject = 'Please add a short subject (at least 3 characters).';
    }
    if (!message.trim() || message.trim().length < 10) {
      nextErrors.message = 'Please describe your enquiry or issue in at least 10 characters.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const res = await enquiryService.submitEnquiry({
        enquiryType,
        category,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim(),
        referenceId: referenceId.trim(),
        subject: subject.trim(),
        message: message.trim(),
        source,
      });

      setSubmittedEnquiry(res.enquiry);
      setSubject('');
      setMessage('');
      setReferenceId('');
      setErrors({});
      toast.success(`Enquiry submitted (${res.enquiry.enquiryNumber})!`);
    } catch (err: any) {
      const fieldMsg = err?.response?.data?.error?.fields?.[0]?.message;
      const errMsg =
        fieldMsg ||
        err?.response?.data?.message ||
        err?.response?.data?.error?.message ||
        'Could not submit your enquiry. Please try again.';
      setSubmitError(errMsg);
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const isSeller = enquiryType === 'seller';

  const sectionBgClass = darkSurface
    ? 'bg-slate-950 text-slate-100 border-t border-slate-800'
    : 'bg-[#F6F6F5] dark:bg-slate-950 text-[#111215] dark:text-slate-100 border-t border-[#E5E5E7]/80 dark:border-slate-800';

  const cardBgClass = darkSurface
    ? 'bg-slate-900 border-slate-800 text-white'
    : 'bg-white dark:bg-slate-900 border-[#E5E5E7] dark:border-slate-800 text-[#111215] dark:text-white';

  const inputClass = darkSurface
    ? 'w-full rounded-xl border-2 border-slate-700 bg-slate-800 px-4 py-3 text-sm font-semibold text-white placeholder:text-slate-400 focus:border-teal-400 focus:outline-none transition-colors'
    : 'w-full rounded-xl border-2 border-[#E5E5E7] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-semibold text-[#111215] dark:text-white placeholder:text-[#8E9299] dark:placeholder:text-slate-400 focus:border-[#E01E42] dark:focus:border-rose-500 focus:outline-none transition-colors';

  const labelClass = darkSurface
    ? 'block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5'
    : 'block text-xs font-black uppercase tracking-wider text-[#575D64] dark:text-slate-300 mb-1.5';

  return (
    <section
      id={id}
      className={`w-full transition-colors ${compact ? 'py-8 px-4' : 'py-20 sm:py-24 lg:py-28 px-6 sm:px-10 lg:px-16 xl:px-20'} ${sectionBgClass}`}
    >
      <div className="max-w-[1360px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Context & Quick Guidance */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <span className="inline-flex items-center gap-2 text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                <MessageSquarePlus className="w-4 h-4 stroke-[2.5]" />
                <span>SELLER & BUYER ENQUIRY DESK</span>
              </span>
              <h2
                className={`text-3xl sm:text-4xl lg:text-[46px] font-black leading-[1.08] tracking-tight ${
                  darkSurface ? 'text-white' : 'text-[#111215] dark:text-white'
                }`}
              >
                Have an enquiry or facing an issue?
              </h2>
              <p
                className={`text-[15px] sm:text-[17px] font-medium leading-relaxed ${
                  darkSurface ? 'text-slate-300' : 'text-[#4C4E55] dark:text-slate-300'
                }`}
              >
                Whether you are a parking owner sending your <strong>first enquiry</strong> or reporting a host issue, or a driver needing help with a booking or payment — reach our team directly here.
              </p>
            </div>

            {/* Dual Highlights: Seller vs Buyer */}
            <div className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => handleTypeSwitch('seller')}
                className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                  isSeller
                    ? darkSurface
                      ? 'bg-teal-950/50 border-teal-500 shadow-md'
                      : 'bg-[#F0FDFA] dark:bg-teal-950/30 border-teal-600 shadow-sm'
                    : darkSurface
                      ? 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      : 'bg-white dark:bg-slate-900 border-[#E5E5E7] dark:border-slate-800 hover:border-teal-400'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-base font-black ${darkSurface ? 'text-white' : 'text-[#111215] dark:text-white'}`}>
                        Seller First Enquiry & Host Issues
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300">
                        For Space Owners
                      </span>
                    </div>
                    <p className={`text-xs font-medium mt-1 leading-relaxed ${darkSurface ? 'text-slate-300' : 'text-[#575D64] dark:text-slate-400'}`}>
                      Ask anything before onboarding, listing spaces, KYC verification, payouts, walk-ins, or technical issues.
                    </p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTypeSwitch('buyer')}
                className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                  !isSeller
                    ? darkSurface
                      ? 'bg-rose-950/50 border-[#E01E42] shadow-md'
                      : 'bg-[#FFF5F7] dark:bg-rose-950/30 border-[#E01E42] shadow-sm'
                    : darkSurface
                      ? 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      : 'bg-white dark:bg-slate-900 border-[#E5E5E7] dark:border-slate-800 hover:border-[#E01E42]/50'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#E01E42] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Car className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-base font-black ${darkSurface ? 'text-white' : 'text-[#111215] dark:text-white'}`}>
                        Buyer Issues & Booking Help
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-300">
                        For Drivers
                      </span>
                    </div>
                    <p className={`text-xs font-medium mt-1 leading-relaxed ${darkSurface ? 'text-slate-300' : 'text-[#575D64] dark:text-slate-400'}`}>
                      Report booking issues, payment/refund queries, parking entry problems, or vehicle & account concerns.
                    </p>
                  </div>
                </div>
              </button>
            </div>

            <div
              className={`flex items-center gap-3 p-4 rounded-2xl border ${
                darkSurface
                  ? 'bg-slate-900/60 border-slate-800 text-slate-300'
                  : 'bg-white/80 dark:bg-slate-900/60 border-[#E5E5E7] dark:border-slate-800 text-[#575D64] dark:text-slate-300'
              }`}
            >
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-xs font-semibold leading-relaxed">
                Every enquiry goes directly to our SuperAdmin operations team with a trackable reference ID.
              </p>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-7">
            <div className={`rounded-[28px] border-2 p-6 sm:p-8 lg:p-10 shadow-sm ${cardBgClass}`}>
              {/* Top Role Toggle Tabs */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E5E7] dark:border-slate-800">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                    {isSeller ? 'Seller Enquiry Form' : 'Buyer Issue & Enquiry Form'}
                  </h3>
                  <p className={`text-xs font-semibold mt-1 ${darkSurface ? 'text-slate-400' : 'text-[#575D64] dark:text-slate-400'}`}>
                    {isSeller
                      ? 'Send your first enquiry or report any seller/space issue to us'
                      : 'Tell us about any driver, booking, payment, or parking issue'}
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Enquiry type"
                  className={`inline-flex items-center gap-1.5 p-1.5 rounded-xl border self-start sm:self-auto ${
                    darkSurface
                      ? 'bg-slate-800 border-slate-700'
                      : 'bg-[#F6F6F5] dark:bg-slate-800 border-[#E5E5E7] dark:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSeller}
                    onClick={() => handleTypeSwitch('seller')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      isSeller
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Seller</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isSeller}
                    onClick={() => handleTypeSwitch('buyer')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      !isSeller
                        ? 'bg-[#E01E42] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" />
                    <span>Buyer</span>
                  </button>
                </div>
              </div>

              {submittedEnquiry ? (
                <div className="py-10 text-center flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <Sparkles className="w-3.5 h-3.5" />
                      Reference: {submittedEnquiry.enquiryNumber}
                    </span>
                    <h4 className="text-xl font-black mt-2">
                      {submittedEnquiry.enquiryType === 'seller'
                        ? 'Seller enquiry received!'
                        : 'Buyer enquiry received!'}
                    </h4>
                    <p className={`text-sm font-medium ${darkSurface ? 'text-slate-300' : 'text-[#575D64] dark:text-slate-300'}`}>
                      Thank you, <strong>{submittedEnquiry.name}</strong>. Our team has received your enquiry and will respond to{' '}
                      <strong>{submittedEnquiry.email}</strong> shortly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubmittedEnquiry(null)}
                    className="mt-2 px-6 py-3 rounded-xl bg-[#111215] dark:bg-white text-white dark:text-[#111215] text-xs font-black hover:opacity-90 transition cursor-pointer"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="pt-6 space-y-5">
                  {submitError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Category */}
                  <div>
                    <label htmlFor={`${id}-category`} className={labelClass}>
                      {isSeller ? 'Seller Topic / Issue Type' : 'Buyer Issue Category'} *
                    </label>
                    <select
                      id={`${id}-category`}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={inputClass}
                    >
                      {categories.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Name & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor={`${id}-name`} className={labelClass}>
                        Full Name *
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id={`${id}-name`}
                          type="text"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                          }}
                          placeholder="Enter your full name"
                          className={`${inputClass} pl-10`}
                          required
                        />
                      </div>
                      {errors.name && <p className="text-xs font-bold text-rose-600 mt-1">{errors.name}</p>}
                    </div>

                    <div>
                      <label htmlFor={`${id}-email`} className={labelClass}>
                        Email Address *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id={`${id}-email`}
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                          }}
                          placeholder="you@example.com"
                          className={`${inputClass} pl-10`}
                          required
                        />
                      </div>
                      {errors.email && <p className="text-xs font-bold text-rose-600 mt-1">{errors.email}</p>}
                    </div>
                  </div>

                  {/* Phone & City */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor={`${id}-phone`} className={labelClass}>
                        Phone Number (Optional)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id={`${id}-phone`}
                          type="tel"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                          }}
                          placeholder="e.g. 9876543210"
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                      {errors.phone && <p className="text-xs font-bold text-rose-600 mt-1">{errors.phone}</p>}
                    </div>

                    <div>
                      <label htmlFor={`${id}-city`} className={labelClass}>
                        City / Area (Optional)
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id={`${id}-city`}
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Bengaluru, Dehradun, Delhi"
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Reference / Space / Booking */}
                  <div>
                    <label htmlFor={`${id}-reference`} className={labelClass}>
                      {isSeller
                        ? 'Parking Space Name / Property Address (Optional)'
                        : 'Booking ID / Parking Location (Optional)'}
                    </label>
                    <input
                      id={`${id}-reference`}
                      type="text"
                      value={referenceId}
                      onChange={(e) => setReferenceId(e.target.value)}
                      placeholder={
                        isSeller
                          ? 'e.g. MG Road Commercial Lot (15 spots)'
                          : 'e.g. Booking ID or parking space name'
                      }
                      className={inputClass}
                    />
                  </div>

                  {/* Subject */}
                  <div>
                    <label htmlFor={`${id}-subject`} className={labelClass}>
                      Subject *
                    </label>
                    <input
                      id={`${id}-subject`}
                      type="text"
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        if (errors.subject) setErrors((p) => ({ ...p, subject: undefined }));
                      }}
                      placeholder={
                        isSeller
                          ? 'e.g. Want to list my parking space / payout settlement question'
                          : 'e.g. Payment deducted for booking / entry gate issue'
                      }
                      className={inputClass}
                      required
                    />
                    {errors.subject && <p className="text-xs font-bold text-rose-600 mt-1">{errors.subject}</p>}
                  </div>

                  {/* Message */}
                  <div>
                    <label htmlFor={`${id}-message`} className={labelClass}>
                      {isSeller ? 'Your Enquiry / Issue Details *' : 'Describe Your Issue / Enquiry *'}
                    </label>
                    <textarea
                      id={`${id}-message`}
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (errors.message) setErrors((p) => ({ ...p, message: undefined }));
                      }}
                      placeholder={
                        isSeller
                          ? 'Tell us about your parking space, onboarding question, or any seller issue...'
                          : 'Tell us what happened, when it occurred, and how we can help...'
                      }
                      className={`${inputClass} resize-y min-h-[110px]`}
                      required
                    />
                    {errors.message && <p className="text-xs font-bold text-rose-600 mt-1">{errors.message}</p>}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full h-[54px] rounded-[14px] text-white font-black text-sm tracking-wide flex items-center justify-center gap-2.5 transition-all shadow-lg cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      isSeller
                        ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/25'
                        : 'bg-[#E01E42] hover:bg-[#c91839] shadow-[#E01E42]/25'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        <span>Submitting Enquiry...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{isSeller ? 'Submit Seller Enquiry' : 'Submit Buyer Enquiry'}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
