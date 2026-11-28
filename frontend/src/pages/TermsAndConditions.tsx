import DOMPurify from 'dompurify';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileText, ChevronDown } from 'lucide-react';
import api from '../utils/api';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../context/RoleContext';
import SEO from '../components/SEO';
import { MdArrowBackIosNew } from 'react-icons/md';

export default function TermsAndConditions() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth() as any;
  const { role } = useRole();
  const alreadyAccepted = user?.termsAccepted === true;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const [dbTerms, setDbTerms] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const isAgent =
    role === 'customer_care' ||
    role === 'customercare' ||
    role === 'customer' ||
    user?.role === 'customer_care' ||
    user?.role === 'customercare' ||
    user?.role === 'customer';
  const targetType = isAgent ? 'customer_care' : role === 'seller' ? 'seller' : 'buyer';

  useEffect(() => {
    const fetchLatestTerms = async () => {
      try {
        const res = await api.get(`/terms-conditions/latest?type=${targetType}`);
        if (res.data?.success && res.data?.data) {
          setDbTerms(res.data.data);
        }
      } catch (err) {
        console.warn('Failed to fetch terms from database.', err);
      } finally {
        setLoading(false);
      }
    };
    fetchLatestTerms();
  }, [targetType]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || loading || !dbTerms) return;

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
  }, [loading, dbTerms]);

  const handleAccept = async () => {
    if (!agreed || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api.post('/auth/accepet-term');
      await refreshUser(); // sync termsAccepted=true into context before navigating
      toast.success(t('terms.acceptedSuccess'));
      navigate(isAgent ? '/ccdashboard' : '/', { replace: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('common.somethingWentWrong'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setIsSubmitting(true);
    try {
      await api.post('/auth/accepet-term');
      await refreshUser();
      navigate(isAgent ? '/ccdashboard' : '/', { replace: true });
    } catch (err) {
      toast.error(t('common.somethingWentWrong'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#F2F4F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200">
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
            <h1 className="text-white font-black text-xl leading-tight font-sans">
              {dbTerms ? dbTerms.title : t('terms.title')}
            </h1>
            <p className="text-white/70 text-[11px] font-medium mt-0.5">
              {dbTerms 
                ? `Effective ${new Date(dbTerms.publishedAt || dbTerms.updatedAt).toLocaleDateString()}` 
                : 'ParkYourVehicles'
              }
            </p>
          </div>
        </div>
      </div>

      {/* ── Scrollable content ────────────────────────────────────────────── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 font-sans">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-3">{t('terms.loadingTerms')}</p>
          </div>
        ) : dbTerms ? (
          <div className="bg-white dark:bg-slate-900 border border-[#F0F0F5] dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div
              className="prose prose-sm dark:prose-invert max-w-none text-slate-700 dark:text-slate-200 leading-relaxed text-sm space-y-4"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(dbTerms.content) }}
            />
          </div>
        ) : (
          /* EMPTY STATE */
          <div className="flex flex-col items-center justify-center p-8 text-center bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm my-6">
            <div className="p-4 bg-gray-50 dark:bg-slate-800 rounded-full text-gray-400 dark:text-slate-300 mb-4">
              <FileText size={32} />
            </div>
            <h3 className="text-base font-bold text-gray-800 dark:text-white">{t('terms.noTerms')}</h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 max-w-xs mt-1 leading-relaxed">
              {t('terms.noTermsDesc')}
            </p>
            {!alreadyAccepted && (
              <button
                onClick={handleSkip}
                disabled={isSubmitting}
                className="mt-5 px-6 py-2.5 bg-[#DC2626] text-white font-extrabold text-xs rounded-xl hover:bg-red-700 transition"
              >
                {isSubmitting ? t('common.loading') : t('terms.continueToApp')}
              </button>
            )}
          </div>
        )}
        {dbTerms && !scrolledToBottom && !loading && <ScrollHint />}
        <div className="h-4" />
      </div>

      {/* ── Bottom bar ────────────────────────────────────────────────────── */}
      {!alreadyAccepted && dbTerms && (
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

// ─── Scroll Hint ──────────────────────────────────────────────────────────────

function ScrollHint() {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2.5 mb-3 mt-4">
      <ChevronDown size={14} className="text-[#D97706] flex-shrink-0 mt-0.5" />
      <p className="text-[12px] text-[#92400E] font-semibold leading-snug">
        {t('terms.scrollHint')}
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
  const { t } = useTranslation();
  const canProceed = agreed && enabled && !isLoading;

  return (
    <div className="bg-white dark:bg-slate-900 border-t border-[#F0F0F5] dark:border-slate-800 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.4)] px-5 pt-4 pb-6 flex-shrink-0 font-sans">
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
            agreed ? 'bg-[#DC2626] border-[#DC2626]' : 'bg-white dark:bg-slate-800 border-[#D1D5DB] dark:border-slate-600'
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
            enabled ? 'text-[#374151] dark:text-slate-200' : 'text-[#9CA3AF] dark:text-slate-400'
          }`}
        >
          {t('terms.checkboxText')}
        </span>
      </button>

      {/* Scroll-to-bottom hint */}
      {!enabled && (
        <div className="flex items-center gap-1.5 mt-2.5">
          <ChevronDown size={12} className="text-[#B0B7C3] dark:text-slate-400" />
          <span className="text-[11px] text-[#B0B7C3] dark:text-slate-400 font-medium">
            {t('terms.scrollToEnable')}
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
          t('terms.continueToApp')
        ) : (
          t('terms.agreeToContinue')
        )}
      </button>
    </div>
  );
}
