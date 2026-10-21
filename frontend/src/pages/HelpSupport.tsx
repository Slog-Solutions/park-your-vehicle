import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MdArrowBackIosNew, MdEmail, MdPhone, MdLanguage,
  MdDescription, MdChevronRight, MdKeyboardArrowDown,
  MdHelpOutline, MdQuestionAnswer,
} from 'react-icons/md';

// ── helpers ────────────────────────────────────────────────────────────────────

const SUPPORT_EMAIL = 'support@slogsolutions.com';
const SUPPORT_PHONE = '1800 123 4567';
const WEBSITE_URL   = 'https://www.slogsolutions.com/';

const openEmail = () =>
  window.open(`mailto:${SUPPORT_EMAIL}?subject=App%20Support`, '_blank');
const openPhone = () =>
  window.open(`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`, '_blank');
const openWebsite = () =>
  window.open(WEBSITE_URL, '_blank');

// ── Section card ───────────────────────────────────────────────────────────────

function SectionCard({
  label, accentColor, icon, title, subtitle, children,
}: {
  label: string; accentColor: string; icon: React.ReactNode;
  title: string; subtitle: string; children: React.ReactNode;
}) {
  return (
    <div
      className="bg-white rounded-[20px] mb-4 overflow-hidden"
      style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 3px 12px rgba(0,0,0,0.04)' }}
    >
      {/* Header strip */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ backgroundColor: '#F9FAFB', borderBottom: '1px solid #F0F0F5' }}
      >
        <div className="flex items-center gap-2">
          <div className="w-[3px] h-[14px] rounded-full" style={{ backgroundColor: accentColor }} />
          <span className="text-[10px] font-extrabold tracking-[1.2px]" style={{ color: '#9CA3AF' }}>
            {label}
          </span>
        </div>
        <span style={{ color: accentColor, fontSize: 14 }}>{icon}</span>
      </div>

      <div className="px-4 pt-4 pb-5">
        <p className="text-[15px] font-black mb-1" style={{ color: '#1C1C2E', letterSpacing: -0.2 }}>{title}</p>
        <p className="text-[12px] font-medium mb-4" style={{ color: '#9CA3AF' }}>{subtitle}</p>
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
        <p className="text-[9px] font-bold uppercase tracking-[0.5px]" style={{ color: '#9CA3AF' }}>{label}</p>
        <p className="text-[12px] font-bold" style={{ color: '#1C1C2E' }}>{value}</p>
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
      onClick={onTap}
      className="flex-1 h-[46px] rounded-[13px] flex items-center justify-center gap-1.5 text-[13px] font-extrabold transition-all"
      style={filled
        ? { backgroundColor: '#DC2626', color: 'white' }
        : {
          backgroundColor: 'rgba(220,38,38,0.05)',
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
        onClick={() => setOpen(p => !p)}
        className="w-full text-left rounded-[13px] px-3.5 py-3.5 transition-all"
        style={{
          backgroundColor: open ? 'rgba(220,38,38,0.05)' : '#F6F7F9',
          border: `1px solid ${open ? 'rgba(220,38,38,0.20)' : '#EEEFF2'}`,
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <span
            className="text-[13px] font-extrabold leading-snug flex-1"
            style={{ color: open ? '#DC2626' : '#1C1C2E' }}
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
          <p className="text-[12px] font-medium leading-relaxed mt-2.5" style={{ color: '#6B7280', lineHeight: 1.55 }}>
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
    <button onClick={onTap} className="w-full flex items-center gap-3 text-left">
      <div
        className="w-11 h-11 rounded-[12px] flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <span style={{ color: iconColor, fontSize: 20 }}>{icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-extrabold" style={{ color: '#1C1C2E' }}>{title}</p>
        <p className="text-[11px] font-medium mt-0.5 leading-snug" style={{ color: '#9CA3AF' }}>{subtitle}</p>
      </div>
      <MdChevronRight className="flex-shrink-0 text-[18px]" style={{ color: 'rgba(220,38,38,0.4)' }} />
    </button>
  );
}

// ── FAQ data ───────────────────────────────────────────────────────────────────

const FAQS = [
  {
    question: 'How do I book a parking slot?',
    answer: 'Select your preferred parking location, choose the vehicle type, pick the date and time, and proceed to confirm your booking.',
  },
  {
    question: 'Can I cancel my booking?',
    answer: 'Yes, you can cancel from the booking details page. Refund eligibility depends on the cancellation time and the refund policy.',
  },
  {
    question: 'How do I extend my parking time?',
    answer: 'Open your active booking and tap "Extend Time". Additional charges will be calculated based on the parking rates and duration.',
  },
  {
    question: 'What happens if I overstay?',
    answer: 'If your vehicle remains parked after the booking end time, late charges may apply automatically as per the parking location rules.',
  },
  {
    question: 'Where can I see my passes?',
    answer: 'You can view all active and past parking passes in the "My Bookings" section from the home screen.',
  },
  {
    question: 'Payment deducted but booking failed. What to do?',
    answer: 'If payment is deducted and booking is not confirmed, the amount is usually refunded within 5–7 business days. If not, contact support.',
  },
];

// ── Main ───────────────────────────────────────────────────────────────────────

export default function HelpSupport() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8]"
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
          style={{ bottom: -15, left: 60, width: 80, height: 80, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          <button
            onClick={() => navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {t('helpSupport.title')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {t('helpSupport.subtitle')}
            </p>
          </div>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-5">

        {/* Contact card */}
        <div
          className="bg-white rounded-[20px] mb-4 overflow-hidden"
          style={{ border: '1.2px solid #F0F0F5', boxShadow: '0 3px 12px rgba(0,0,0,0.04)' }}
        >
          {/* Header strip */}
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ backgroundColor: '#F9FAFB', borderBottom: '1px solid #F0F0F5' }}
          >
            <div className="flex items-center gap-2">
              <div className="w-[3px] h-[14px] rounded-full" style={{ backgroundColor: '#DC2626' }} />
              <span className="text-[10px] font-extrabold tracking-[1.2px]" style={{ color: '#9CA3AF' }}>
                {t('helpSupport.contactSupport')}
              </span>
            </div>
            {/* Online badge */}
            <div
              className="flex items-center gap-1.5 rounded-[20px] px-2.5 py-1"
              style={{ backgroundColor: '#ECFDF5', border: '1px solid #BBF7D0' }}
            >
              <div className="w-[5px] h-[5px] rounded-full" style={{ backgroundColor: '#10B981' }} />
              <span className="text-[10px] font-extrabold" style={{ color: '#10B981' }}>{t('helpSupport.online')}</span>
            </div>
          </div>

          <div className="px-4 pt-4 pb-5">
            <p className="text-[15px] font-black mb-1" style={{ color: '#1C1C2E', letterSpacing: -0.2 }}>
              {t('helpSupport.needHelpNow')}
            </p>
            <p className="text-[12px] font-medium mb-4 leading-relaxed" style={{ color: '#6B7280', lineHeight: 1.55 }}>
              {t('helpSupport.needHelpDesc')}
            </p>

            <ContactRow
              icon={<MdEmail />} iconColor="#DC2626"
              iconBg="rgba(220,38,38,0.09)"
              label={t('helpSupport.email')} value={SUPPORT_EMAIL}
            />
            <div className="h-2.5" />
            <ContactRow
              icon={<MdPhone />} iconColor="#10B981"
              iconBg="#ECFDF5"
              label={t('helpSupport.phone')} value={SUPPORT_PHONE}
            />

            <div className="flex gap-3 mt-4">
              <ActionBtn label={t('helpSupport.emailUs')} icon={<MdEmail />} filled onTap={openEmail} />
              <ActionBtn label={t('helpSupport.callSupport')} icon={<MdPhone />} filled={false} onTap={openPhone} />
            </div>
          </div>
        </div>

        {/* FAQ section */}
        <SectionCard
          label={t('helpSupport.faqs')}
          accentColor="#F59E0B"
          icon={<MdQuestionAnswer />}
          title={t('helpSupport.faqTitle')}
          subtitle={t('helpSupport.faqSubtitle')}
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
          label={t('helpSupport.reachUs')}
          accentColor="#3B82F6"
          icon={<MdLanguage />}
          title={t('helpSupport.moreWays')}
          subtitle={t('helpSupport.moreWaysSub')}
        >
          <ReachTile
            icon={<MdLanguage />}
            iconColor="#3B82F6" iconBg="#EFF6FF"
            title={t('helpSupport.visitWebsite')}
            subtitle={t('helpSupport.visitWebsiteSub')}
            onTap={openWebsite}
          />
          <div className="h-px my-3" style={{ backgroundColor: '#F0F0F5' }} />
          <ReachTile
            icon={<MdDescription />}
            iconColor="#10B981" iconBg="#ECFDF5"
            title={t('helpSupport.shareIssue')}
            subtitle={t('helpSupport.shareIssueSub')}
            onTap={openEmail}
          />
        </SectionCard>

        <div className="h-6" />
      </div>
    </div>
  );
}
