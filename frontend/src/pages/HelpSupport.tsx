import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MdArrowBackIosNew, MdEmail, MdPhone, MdLanguage,
  MdDescription, MdChevronRight, MdKeyboardArrowDown,
  MdQuestionAnswer, MdStorefront, MdOutlineSupportAgent,
} from 'react-icons/md';
import SEO from '../components/SEO';
import EnquiryFormSection from '../components/EnquiryFormSection';

// ── Helpers & Constants ────────────────────────────────────────────────────────

const SUPPORT_EMAIL = 'support@slogsolutions.com';
const SUPPORT_PHONE = '1800 123 4567';
const WEBSITE_URL   = 'https://www.slogsolutions.com/';

const openEmail = () =>
  window.open(`mailto:${SUPPORT_EMAIL}?subject=App%20Support`, '_blank');
const openOwnerEmail = () =>
  window.open(`mailto:${SUPPORT_EMAIL}?subject=Owner%20Enquiry%20-%20ParkYourVehicles`, '_blank');
const openPhone = () =>
  window.open(`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`, '_blank');
const openWebsite = () =>
  window.open(WEBSITE_URL, '_blank');

// ── Section card ───────────────────────────────────────────────────────────────

function SectionCard({
  label, accentColor, icon, title, subtitle, children, id,
}: {
  label: string; accentColor: string; icon: React.ReactNode;
  title: string; subtitle: string; children: React.ReactNode; id?: string;
}) {
  return (
    <div
      id={id}
      className="bg-white dark:bg-slate-900 rounded-[20px] mb-4 overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm"
    >
      {/* Header strip */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800"
      >
        <div className="flex items-center gap-2">
          <div className="w-[3px] h-[14px] rounded-full" style={{ backgroundColor: accentColor }} />
          <span className="text-[10px] font-extrabold tracking-[1.2px] text-slate-400 dark:text-slate-500 uppercase">
            {label}
          </span>
        </div>
        <span style={{ color: accentColor, fontSize: 16 }}>{icon}</span>
      </div>

      <div className="px-4 pt-4 pb-5">
        <p className="text-[15px] font-black mb-1 text-slate-900 dark:text-white" style={{ letterSpacing: -0.2 }}>{title}</p>
        <p className="text-[12px] font-medium mb-4 text-slate-500 dark:text-slate-400">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

// ── Contact row ────────────────────────────────────────────────────────────────

function ContactRow({ icon, iconColor, iconBg, label, value }: {
  icon: React.ReactNode; iconColor: string; iconBg: string; label: string; value: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div
        className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <span style={{ color: iconColor, fontSize: 16 }}>{icon}</span>
      </div>
      <div>
        <p className="text-[9px] font-bold uppercase tracking-[0.5px] text-slate-400 dark:text-slate-500">{label}</p>
        <p className="text-[13px] font-bold text-slate-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

// ── Action button ──────────────────────────────────────────────────────────────

function ActionBtn({ label, icon, filled, onTap }: {
  label: string; icon: React.ReactNode; filled: boolean; onTap: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onTap}
      className="flex-1 h-[46px] rounded-[13px] flex items-center justify-center gap-1.5 text-[13px] font-extrabold transition-all cursor-pointer"
      style={filled
        ? { backgroundColor: '#DC2626', color: 'white' }
        : {
          backgroundColor: 'rgba(220,38,38,0.06)',
          color: '#DC2626',
          border: '1.2px solid rgba(220,38,38,0.30)',
        }}
    >
      <span style={{ fontSize: 16 }}>{icon}</span>
      {label}
    </button>
  );
}

// ── Expandable FAQ ─────────────────────────────────────────────────────────────

function FaqItem({ question, answer, isLast }: { question: string; answer: string; isLast: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(p => !p)}
        className="w-full text-left rounded-[13px] px-3.5 py-3.5 transition-all cursor-pointer"
        style={{
          backgroundColor: open ? 'rgba(220,38,38,0.06)' : 'rgba(0,0,0,0.02)',
          border: `1px solid ${open ? 'rgba(220,38,38,0.25)' : 'rgba(0,0,0,0.06)'}`,
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <span
            className="text-[13px] font-extrabold leading-snug flex-1 text-slate-900 dark:text-white"
            style={{ color: open ? '#DC2626' : undefined }}
          >
            {question}
          </span>
          <MdKeyboardArrowDown
            className="flex-shrink-0 text-[18px] transition-transform"
            style={{
              color: open ? '#DC2626' : '#9CA3AF',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          />
        </div>
        {open && (
          <p className="text-[12px] font-medium leading-relaxed mt-2.5 text-slate-600 dark:text-slate-300" style={{ lineHeight: 1.55 }}>
            {answer}
          </p>
        )}
      </button>
      {!isLast && <div className="h-2.5" />}
    </>
  );
}

// ── Reach tile ─────────────────────────────────────────────────────────────────

function ReachTile({ icon, iconColor, iconBg, title, subtitle, onTap }: {
  icon: React.ReactNode; iconColor: string; iconBg: string;
  title: string; subtitle: string; onTap: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onTap}
      className="w-full flex items-center gap-3 text-left p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer"
    >
      <div
        className="w-11 h-11 rounded-[12px] flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <span style={{ color: iconColor, fontSize: 20 }}>{icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-extrabold text-slate-900 dark:text-white">{title}</p>
        <p className="text-[11px] font-medium mt-0.5 leading-snug text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <MdChevronRight className="flex-shrink-0 text-[18px]" style={{ color: 'rgba(220,38,38,0.4)' }} />
    </button>
  );
}

// ── FAQ data ───────────────────────────────────────────────────────────────────

const FAQS = [
  {
    question: 'How do I book a parking slot?',
    answer: 'Select your preferred parking location, choose your vehicle type (Car or Bike), pick the date and duration, and proceed to confirm your booking with instant UPI or card payment.',
  },
  {
    question: 'Can I cancel my booking?',
    answer: 'Yes, you can cancel an upcoming booking from the booking details page. Refund eligibility depends on how many hours remain before the booking starts.',
  },
  {
    question: 'How do I extend my parking time?',
    answer: 'Open your active pass in "My Bookings" and tap "Extend Time". Additional duration will be calculated based on the space rates and added immediately.',
  },
  {
    question: 'What happens if I overstay?',
    answer: 'If your vehicle remains parked after the booking end time, overstay charges apply based on the location rules. We encourage extending beforehand from the app.',
  },
  {
    question: 'Where can I see my passes & QR codes?',
    answer: 'You can view all active, upcoming, and past parking passes in the "My Bookings" section from the top navigation bar or menu.',
  },
  {
    question: 'Payment deducted but booking failed. What to do?',
    answer: 'If your payment was deducted and the booking was not confirmed, the amount is automatically refunded within 5–7 business days. You can also contact our support team immediately.',
  },
  {
    question: 'How do I list my parking space as an owner?',
    answer: 'Click "List your space" or register with a seller account. Provide your parking location, bay numbers, vehicle types accepted, and pricing. Our partner team reviews and activates your space.',
  },
  {
    question: 'How and when do parking space owners get paid?',
    answer: 'Earnings from verified parking sessions are automatically tracked in your Seller Dashboard and disbursed directly to your registered bank account on a regular schedule.',
  },
];

// ── Main HelpSupport Component ─────────────────────────────────────────────────

export default function HelpSupport() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  // Scroll to owner section if ?type=owner is passed
  useEffect(() => {
    if (location.search.includes('owner') || location.hash === '#owner-enquiries') {
      const timer = setTimeout(() => {
        document.getElementById('owner-enquiries')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [location.search, location.hash]);

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      <SEO
        title="Help Centre & Contact Us – ParkYourVehicles"
        description="Get in touch with ParkYourVehicles customer support, browse FAQs, or reach partner team for space owner enquiries."
      />

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #111215 0%, #E01E42 160%)' }}
      >
        <div className="pointer-events-none absolute rounded-full"
          style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <div className="pointer-events-none absolute rounded-full"
          style={{ bottom: -15, left: 60, width: 80, height: 80, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative max-w-3xl mx-auto w-full flex items-center gap-3.5 px-5 pt-8 pb-6">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="flex-shrink-0 flex items-center justify-center rounded-[10px] hover:bg-white/20 transition cursor-pointer"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight tracking-tight">
              {t('helpSupport.title', 'Help & Support')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5 text-white/80">
              {t('helpSupport.subtitle', 'Get answers, reach our team & owner enquiries')}
            </p>
          </div>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-5 max-w-3xl mx-auto w-full">

        {/* Contact card */}
        <div
          id="contact-us"
          className="bg-white dark:bg-slate-900 rounded-[20px] mb-4 overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm"
        >
          {/* Header strip */}
          <div
            className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800"
          >
            <div className="flex items-center gap-2">
              <div className="w-[3px] h-[14px] rounded-full bg-[#DC2626]" />
              <span className="text-[10px] font-extrabold tracking-[1.2px] text-slate-400 dark:text-slate-500 uppercase">
                {t('helpSupport.contactSupport', 'CONTACT SUPPORT')}
              </span>
            </div>
            {/* Online badge */}
            <div
              className="flex items-center gap-1.5 rounded-[20px] px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800"
            >
              <div className="w-[5px] h-[5px] rounded-full bg-emerald-500" />
              <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                {t('helpSupport.online', 'Online')}
              </span>
            </div>
          </div>

          <div className="px-4 pt-4 pb-5">
            <p className="text-[15px] font-black mb-1 text-slate-900 dark:text-white" style={{ letterSpacing: -0.2 }}>
              {t('helpSupport.needHelpNow', 'Need help right now?')}
            </p>
            <p className="text-[12px] font-medium mb-4 leading-relaxed text-slate-600 dark:text-slate-400" style={{ lineHeight: 1.55 }}>
              {t('helpSupport.needHelpDesc', 'Our support team helps with booking issues, payment concerns, refunds, active passes, and account-related questions.')}
            </p>

            <ContactRow
              icon={<MdEmail />} iconColor="#DC2626"
              iconBg="rgba(220,38,38,0.09)"
              label={t('helpSupport.email', 'Email')} value={SUPPORT_EMAIL}
            />
            <div className="h-2.5" />
            <ContactRow
              icon={<MdPhone />} iconColor="#10B981"
              iconBg="rgba(16,185,129,0.09)"
              label={t('helpSupport.phone', 'Phone')} value={SUPPORT_PHONE}
            />

            <div className="flex gap-3 mt-4">
              <ActionBtn label={t('helpSupport.emailUs', 'Email Us')} icon={<MdEmail />} filled onTap={openEmail} />
              <ActionBtn label={t('helpSupport.callSupport', 'Call Support')} icon={<MdPhone />} filled={false} onTap={openPhone} />
            </div>
          </div>
        </div>

        {/* Space Owner & Partner Enquiries Section */}
        <div
          id="owner-enquiries"
          className="bg-white dark:bg-slate-900 rounded-[20px] mb-4 overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm"
        >
          {/* Header strip */}
          <div
            className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800"
          >
            <div className="flex items-center gap-2">
              <div className="w-[3px] h-[14px] rounded-full bg-teal-600" />
              <span className="text-[10px] font-extrabold tracking-[1.2px] text-slate-400 dark:text-slate-500 uppercase">
                FOR SPACE OWNERS & PARTNERS
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
              <span className="text-[10px] font-extrabold text-teal-600 dark:text-teal-400">Owner Enquiries</span>
            </div>
          </div>

          <div className="px-4 pt-4 pb-5">
            <p className="text-[15px] font-black mb-1 text-slate-900 dark:text-white" style={{ letterSpacing: -0.2 }}>
              Rent out your parking space & start earning
            </p>
            <p className="text-[12px] font-medium mb-4 leading-relaxed text-slate-600 dark:text-slate-400" style={{ lineHeight: 1.55 }}>
              Have empty driveways, garages, or commercial parking spaces? Join ParkYourVehicles as a partner. Our onboarding team assists you with listing, automated pricing, gate management, and weekly payouts.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => navigate('/become-seller')}
                className="flex-1 h-[46px] rounded-[13px] flex items-center justify-center gap-2 text-[13px] font-extrabold bg-[#0D9488] hover:bg-[#0f766e] text-white shadow-sm transition-all cursor-pointer"
              >
                <MdStorefront className="text-[18px]" />
                List Your Space Now
              </button>
              <button
                type="button"
                onClick={openOwnerEmail}
                className="flex-1 h-[46px] rounded-[13px] flex items-center justify-center gap-2 text-[13px] font-extrabold text-[#0D9488] dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-all cursor-pointer"
              >
                <MdEmail className="text-[16px]" />
                Email Owner Support
              </button>
            </div>
          </div>
        </div>

        {/* Embedded Seller & Buyer Enquiry Form */}
        <div className="rounded-[24px] overflow-hidden mb-4 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <EnquiryFormSection
            id="enquiry-form"
            source="help_page"
            defaultEnquiryType={location.search.includes('owner') ? 'seller' : undefined}
            compact
          />
        </div>

        {/* FAQ section */}
        <SectionCard
          id="faqs"
          label={t('helpSupport.faqs', 'FAQs')}
          accentColor="#F59E0B"
          icon={<MdQuestionAnswer />}
          title={t('helpSupport.faqTitle', 'Frequently Asked Questions')}
          subtitle={t('helpSupport.faqSubtitle', 'Quick answers for booking and space owner questions')}
        >
          {FAQS.map((faq, i) => (
            <FaqItem
              key={i}
              question={faq.question}
              answer={faq.answer}
              isLast={i === FAQS.length - 1}
            />
          ))}
        </SectionCard>

        {/* More ways section */}
        <SectionCard
          label={t('helpSupport.reachUs', 'REACH US')}
          accentColor="#3B82F6"
          icon={<MdLanguage />}
          title={t('helpSupport.moreWays', 'More Ways To Reach Us')}
          subtitle={t('helpSupport.moreWaysSub', 'Choose the channel that works best for you')}
        >
          <ReachTile
            icon={<MdLanguage />}
            iconColor="#3B82F6" iconBg="#EFF6FF"
            title={t('helpSupport.visitWebsite', 'Visit Website')}
            subtitle={t('helpSupport.visitWebsiteSub', 'Read updates and access platform resources')}
            onTap={openWebsite}
          />
          <div className="h-px my-3 bg-slate-100 dark:bg-slate-800" />
          <ReachTile
            icon={<MdDescription />}
            iconColor="#10B981" iconBg="#ECFDF5"
            title={t('helpSupport.shareIssue', 'Share An Issue')}
            subtitle={t('helpSupport.shareIssueSub', 'Send screenshots or details over email')}
            onTap={openEmail}
          />
          <div className="h-px my-3 bg-slate-100 dark:bg-slate-800" />
          <ReachTile
            icon={<MdOutlineSupportAgent />}
            iconColor="#EC4899" iconBg="#FDF2F8"
            title="Chat & Tickets"
            subtitle="Open the live support desk to chat or raise a ticket"
            onTap={() => navigate('/help')}
          />
        </SectionCard>

        <div className="h-6" />
      </div>
    </div>
  );
}
