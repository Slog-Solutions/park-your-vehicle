import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Info, ChevronDown } from 'lucide-react';
import api from '../utils/api';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../context/RoleContext';
import SEO from '../components/SEO';
import { MdArrowBackIosNew } from 'react-icons/md';

// ─── Data ─────────────────────────────────────────────────────────────────────

interface Section {
  id: number;
  title: string;
  content?: string;
  note?: string;
  definitions?: Record<string, string>;
  bullets?: string[];
}

const SELLER_SECTIONS: Section[] = [
  {
    id: 1,
    title: 'Introduction',
    content: 'The Platform, ParkYourVehicles, operated by Slog Solutions Pvt Ltd, enables Sellers to list, manage, and offer parking spaces to Users for booking. By registering, the Seller confirms that they are legally authorized to offer the listed parking space and are competent to enter into binding agreements under applicable laws of India.'
  },
  {
    id: 2,
    title: 'Definitions',
    definitions: {
      Seller: 'Any individual or entity listing parking spaces on the Platform.',
      User: 'Customers booking parking spaces.',
      Booking: 'A confirmed reservation made by a User.',
      Platform: 'ParkYourVehicles mobile application and services.',
      Commission: 'The percentage fee charged by the Platform on each booking.'
    }
  },
  {
    id: 3,
    title: 'Seller Registration',
    content: 'To list parking spaces, the Seller must:',
    bullets: [
      'Provide accurate personal, business, and banking details.',
      'Submit valid identification and verification documents as required.',
      'Ensure that all information provided remains updated.'
    ],
    note: 'The Platform reserves the right to approve, reject, or suspend any Seller account at its sole discretion.'
  },
  {
    id: 4,
    title: 'Listing Requirements',
    content: 'The Seller agrees to provide accurate details of the parking space, including:',
    bullets: [
      'Location',
      'Amenities (e.g., concrete, covered, open, valet)',
      'Availability timings',
      'Pricing details',
      'Photos of parking space',
      'Ensure that the parking space is safe, accessible, and usable.',
      'Keep listing details updated at all times.'
    ],
    note: 'Any misleading or incorrect listing may result in penalties or removal from the Platform.'
  },
  {
    id: 5,
    title: 'Availability & Booking Obligations',
    bullets: [
      'Sellers must honor all confirmed Bookings without exception.',
      'Double booking or denial of access to Users with confirmed Bookings is strictly prohibited.',
      'Sellers must ensure the parking space is available for the entire booked duration.'
    ],
    note: 'Failure to comply may result in penalties, refunds to Users, or suspension of Seller account.'
  },
  {
    id: 6,
    title: 'Pricing & Payments',
    bullets: [
      'Parking prices may be set by the Seller or guided by Platform policies.',
      'All payments are processed through secure third-party payment gateways, including Razorpay.',
      'The Platform shall collect payments from Users on behalf of the Seller.'
    ]
  },
  {
    id: 7,
    title: 'Commission & Payouts',
    content: 'The Platform shall charge a Commission on each successful Booking. The applicable Commission percentage shall be communicated separately.',
    bullets: [
      'Payout deductions:',
      '• Commission',
      '• Applicable taxes',
      '• Refunds or penalties (if any)'
    ],
    note: 'Payouts shall be credited to the Seller\'s registered bank account within a reasonable timeframe as determined by the Platform.'
  },
  {
    id: 8,
    title: 'Seller Responsibilities',
    bullets: [
      'Maintain the safety and condition of the parking space.',
      'Ensure no obstruction or unauthorized use of the listed space.',
      'Comply with all applicable local laws, municipal regulations, and zoning requirements.',
      'Provide reasonable assistance to Users, if required.'
    ],
    note: 'The Seller shall be solely responsible for any damage, loss, or claims arising from the use of their parking space.'
  },
  {
    id: 9,
    title: 'Cancellations & Penalties',
    bullets: [
      'Sellers shall not cancel confirmed Bookings without valid and justifiable reasons.',
      'Seller initiated cancellation:',
      '• The Platform may issue a full refund to the User.',
      '• Penalties may be imposed on the Seller.',
      'Repeated cancellation consequences:',
      '• Temporary suspension.',
      '• Permanent removal from the Platform.'
    ]
  },
  {
    id: 10,
    title: 'Limitation of Liability',
    content: 'The Platform acts solely as an intermediary between Users and Sellers. To the fullest extent permitted by law, Slog Solutions Pvt Ltd shall not be liable for:',
    bullets: [
      'Any disputes between Users and Sellers.',
      'Damage, theft, or loss related to vehicles parked at Seller locations.',
      'Any indirect, incidental, or consequential damages.'
    ],
    note: 'The Seller agrees to indemnify and hold harmless the Platform from any claims arising out of their services.'
  },
  {
    id: 11,
    title: 'Governing Law & Jurisdiction',
    content: 'These Terms shall be governed by and construed in accordance with the laws of India. Any disputes arising under these Terms shall be subject to the exclusive jurisdiction of the courts located in Delhi, India.'
  }
];

const SECTIONS: Section[] = [
  {
    id: 1,
    title: 'Acceptance of Terms',
    content:
      'By registering, accessing, or using the ParkYourVehicles platform, you confirm that you have read, understood, and agree to be legally bound by these Terms and Conditions. If you do not agree, please discontinue use of the platform immediately.',
  },
  {
    id: 2,
    title: 'Definitions',
    content: 'The following terms shall have the meanings set out below throughout this agreement.',
    definitions: {
      Platform: 'The ParkYourVehicles website, mobile application, and associated services.',
      User: 'Any individual who registers or uses the Platform as a buyer or parker.',
      Provider: 'Any individual or entity that lists a parking space on the Platform.',
      Booking: 'A confirmed reservation of a parking space made by a User through the Platform.',
    },
  },
  {
    id: 3,
    title: 'User Eligibility & Account',
    content:
      'To use ParkYourVehicles you must be at least 18 years of age and provide accurate registration information.',
    bullets: [
      'You are responsible for maintaining the confidentiality of your account credentials.',
      'You must complete KYC verification to access all platform features.',
      'You agree not to share your account with any other person.',
      'One account per person is permitted on the Platform.',
    ],
  },
  {
    id: 4,
    title: 'Booking & Payments',
    content:
      'All bookings are subject to availability and confirmation by the parking space provider.',
    bullets: [
      'Payments are processed securely through Razorpay.',
      'The Platform charges a convenience fee on each transaction.',
      'Prices displayed include all applicable taxes and platform fees.',
      'Booking confirmation is issued via email and/or SMS notification.',
    ],
  },
  {
    id: 5,
    title: 'Cancellations & Refunds',
    content:
      "Cancellation and refund eligibility depends on timing and the provider's specific terms.",
    bullets: [
      'Cancellations before check-in may qualify for a partial or full refund.',
      'No refunds are issued for no-shows or cancellations made after check-in.',
      'Approved refunds are processed within 5–7 business days.',
    ],
    note: "Refund eligibility is determined at the time of cancellation and is subject to the provider's policy.",
  },
  {
    id: 6,
    title: 'User Obligations',
    content:
      'By using the Platform you agree to abide by the following obligations at all times.',
    bullets: [
      'Arrive at the booked space within the time window specified in your confirmation.',
      'Use only the parking spot assigned to your booking.',
      'Do not engage in any illegal activity on or around the parking premises.',
      'Report any disputes or issues through the official support channel promptly.',
      'Treat parking space providers and their property with care and respect.',
    ],
  },
  {
    id: 7,
    title: 'Privacy & Data Protection',
    content:
      'ParkYourVehicles collects and processes personal data in accordance with applicable Indian data protection laws.',
    bullets: [
      'Your data is used solely to operate the Platform and improve services.',
      'Vehicle and KYC information is stored securely and not shared with third parties without consent.',
      'Location data is used exclusively to display nearby parking spaces.',
      'You may request deletion of your account and associated data at any time.',
    ],
  },
  {
    id: 8,
    title: 'Limitation of Liability',
    content:
      'ParkYourVehicles acts as an intermediary platform connecting users with parking space providers. We are not liable for damage, theft, or loss of vehicles or property at any parking location.',
    note: 'Users park at their own risk. The Platform does not guarantee the safety or security of any listed parking space.',
  },
  {
    id: 9,
    title: 'Governing Law',
    content:
      'These Terms and Conditions are governed by the laws of India. Any disputes arising from use of the Platform shall be subject to the exclusive jurisdiction of the competent courts of India.',
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TermsAndConditions() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth() as any;
  const { role } = useRole();
  const currentSections = role === 'seller' ? SELLER_SECTIONS : SECTIONS;
  const alreadyAccepted = user?.termsAccepted === true;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scrolledToBottom, setScrolledToBottom] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    // Content short enough — already at bottom
    if (el.scrollHeight <= el.clientHeight + 10) {
      setScrolledToBottom(true);
      return;
    }

    const onScroll = () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight <= 80) {
        setScrolledToBottom(true);
      }
    };

    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const handleAccept = async () => {
    if (!agreed || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api.post('/auth/accepet-term');
      await refreshUser(); // sync termsAccepted=true into context before navigating
      toast.success('Terms accepted!');
      navigate('/', { replace: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to accept terms. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#F2F4F8] overflow-hidden">
      <SEO
        title="Terms & Conditions – ParkYourVehicles"
        description="Read ParkYourVehicles terms and conditions. Learn about your rights, obligations and our policies when using our parking platform."
        keywords="terms conditions, parking terms, ParkYourVehicles policy, parking agreement"
        url="https://parking.slogsolutions.com/terms"
        noIndex={true}
      />

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-[#332b2b] to-[#332b2b] pt-14 flex-shrink-0">
        <div className="flex items-center gap-3.5 px-5 pb-5">
          {alreadyAccepted && (
            <button
              onClick={() => navigate(-1)}
              className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
              style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
            >
              <MdArrowBackIosNew className="text-white text-[15px]" />
            </button>
          )}
          <div className="w-10 h-10 rounded-[13px] bg-white/20 flex items-center justify-center flex-shrink-0">
            <FileText size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-white font-black text-xl leading-tight">
              Terms & Conditions
            </h1>
            <p className="text-white/70 text-[11px] font-medium mt-0.5">
              ParkYourVehicles · Effective Jan 1, 2025
            </p>
          </div>
        </div>
      </div>

      {/* ── Scrollable content ────────────────────────────────────────────── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5">
        {currentSections.map((s) => (
          <SectionCard key={s.id} section={s} />
        ))}
        {!scrolledToBottom && <ScrollHint />}
        <div className="h-4" />
      </div>

      {/* ── Bottom bar ────────────────────────────────────────────────────── */}
      {!alreadyAccepted && (
        <BottomBar
          agreed={agreed}
          enabled={scrolledToBottom}
          isLoading={isSubmitting}
          onToggle={() => setAgreed((v) => !v)}
          onProceed={handleAccept}
        />
      )}

    </div>
  );
}

// ─── Section Card ─────────────────────────────────────────────────────────────

function SectionCard({ section }: { section: Section }) {
  const hasContent = section.content && section.content.length > 0;
  const hasDefs = section.definitions && Object.keys(section.definitions).length > 0;
  const hasBullets = section.bullets && section.bullets.length > 0;

  return (
    <div className="bg-white border border-[#F0F0F5] rounded-2xl p-4 mb-3">
      {/* Number + title */}
      <div className="flex items-center gap-2.5 mb-3.5">
        <div className="w-7 h-7 rounded-lg bg-[#DC2626] flex items-center justify-center flex-shrink-0">
          <span className="text-white text-[12px] font-black leading-none">{section.id}</span>
        </div>
        <span className="text-[14px] font-black text-[#1C1C2E] flex-1 leading-snug">
          {section.title}
        </span>
      </div>

      {hasContent && <BodyText text={section.content!} />}

      {hasDefs && (
        <div className={hasContent ? 'mt-2.5' : ''}>
          {Object.entries(section.definitions!).map(([term, meaning]) => (
            <DefinitionRow key={term} term={term} meaning={meaning} />
          ))}
        </div>
      )}

      {hasBullets && (
        <div className={hasContent || hasDefs ? 'mt-2.5' : ''}>
          {section.bullets!.map((b, i) => (
            <BulletRow key={i} text={b} />
          ))}
        </div>
      )}

      {section.note && (
        <div className="mt-2.5 bg-[#DC2626]/[0.05] border border-[#DC2626]/[0.12] rounded-[10px] p-2.5 flex gap-2 items-start">
          <Info size={13} className="text-[#DC2626] flex-shrink-0 mt-0.5" />
          <BodyText text={section.note} />
        </div>
      )}
    </div>
  );
}

function BodyText({ text }: { text: string }) {
  return (
    <p className="text-[13px] text-[#374151] font-medium leading-relaxed">{text}</p>
  );
}

function DefinitionRow({ term, meaning }: { term: string; meaning: string }) {
  return (
    <div className="flex gap-2 items-start mb-2">
      <span className="bg-[#DC2626]/[0.09] text-[#DC2626] text-[12px] font-extrabold px-2 py-0.5 rounded-md flex-shrink-0 whitespace-nowrap">
        "{term}"
      </span>
      <BodyText text={meaning} />
    </div>
  );
}

function BulletRow({ text }: { text: string }) {
  return (
    <div className="flex gap-2.5 items-start mb-1.5">
      <div className="w-1.5 h-1.5 rounded-full bg-[#DC2626] flex-shrink-0 mt-[7px]" />
      <BodyText text={text} />
    </div>
  );
}

function ScrollHint() {
  return (
    <div className="flex items-start gap-2 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2.5 mb-3">
      <ChevronDown size={14} className="text-[#D97706] flex-shrink-0 mt-0.5" />
      <p className="text-[12px] text-[#92400E] font-semibold leading-snug">
        Please scroll to the bottom to read all terms before agreeing.
      </p>
    </div>
  );
}

// ─── Bottom Bar ───────────────────────────────────────────────────────────────

interface BottomBarProps {
  agreed: boolean;
  enabled: boolean;
  isLoading: boolean;
  onToggle: () => void;
  onProceed: () => void;
}

function BottomBar({ agreed, enabled, isLoading, onToggle, onProceed }: BottomBarProps) {
  const canProceed = agreed && enabled && !isLoading;

  return (
    <div className="bg-white border-t border-[#F0F0F5] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] px-5 pt-4 pb-6 flex-shrink-0">

      {/* Checkbox row */}
      <button
        type="button"
        onClick={enabled && !isLoading ? onToggle : undefined}
        disabled={!enabled || isLoading}
        className={`flex items-start gap-3 w-full text-left transition-opacity duration-200 ${
          enabled ? 'opacity-100' : 'opacity-45'
        }`}
      >
        <div
          className={`w-[22px] h-[22px] rounded-[6px] border-[1.5px] flex items-center justify-center flex-shrink-0 transition-colors duration-200 ${
            agreed ? 'bg-[#DC2626] border-[#DC2626]' : 'bg-white border-[#D1D5DB]'
          }`}
        >
          {agreed && (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 13l4 4L19 7"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
        <span
          className={`text-[13px] font-medium leading-relaxed ${
            enabled ? 'text-[#374151]' : 'text-[#9CA3AF]'
          }`}
        >
          I have read and understood the Terms & Conditions of ParkYourVehicles and agree to be
          legally bound by them.
        </span>
      </button>

      {/* Scroll-to-bottom hint */}
      {!enabled && (
        <div className="flex items-center gap-1.5 mt-2.5">
          <ChevronDown size={12} className="text-[#B0B7C3]" />
          <span className="text-[11px] text-[#B0B7C3] font-medium">
            Scroll to the bottom to enable agreement
          </span>
        </div>
      )}

      {/* CTA */}
      <button
        type="button"
        onClick={canProceed ? onProceed : undefined}
        disabled={!canProceed}
        className={`mt-3.5 w-full h-[52px] rounded-[14px] flex items-center justify-center font-extrabold text-[15px] transition-colors ${
          canProceed
            ? 'bg-[#DC2626] text-white hover:bg-[#b91c1c]'
            : 'bg-[#E9EBF0] text-[#9CA3AF] cursor-not-allowed'
        }`}
      >
        {isLoading ? (
          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
        ) : agreed ? (
          'Continue to App'
        ) : (
          'Agree to Continue'
        )}
      </button>

    </div>
  );
}
