import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import SEO from '../components/SEO';
import { BreadcrumbSchema } from '../components/SchemaMarkup';
import {
  ArrowRight,
  BadgePercent,
  BatteryCharging,
  CalendarCheck,
  Car,
  CarFront,
  CheckCircle2,
  Clock3,
  Compass,
  CreditCard,
  LocateFixed,
  Map,
  MapPinSearch,
  Motorbike,
  Navigation2,
  Receipt,
  ScrollText,
  Search,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Ticket,
  TimerReset,
  X,
  ExternalLink,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useSupport } from '../chatsupport/context/SupportContext';
import { GeocodingResult } from '../utils/geocoding';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useMapContext } from '../context/MapContext';
import { SearchOverlay } from './SearchOverlayProps';
import PassesOverlay from './PassesOverlay';

import image1 from '../assest/1.jpg';
import image2 from '../assest/2.jpg';
import image3 from '../assest/3.jpg';
import image4 from '../assest/4.jpg';
import image5 from '../assest/5.jpg';
import image6 from '../assest/6.jpg';

import affordable from '../assest/affordable.jpg';
import easyBooking from '../assest/easy-booking.jpg';
import navImg from '../assest/navigation.jpg';
import parkingSpot from '../assest/parking-spot.jpg';
import realTime from '../assest/real-time.jpg';
import securePark from '../assest/secure-parking.jpg';
import feature1 from '../assest/feature1.png';
import feature2 from '../assest/feature2.png';
import feature3 from '../assest/feature3.png';
import feature4 from '../assest/feature4.png';
import feature5 from '../assest/feature5.png';
import offerImg from '../assest/offer.png';
import appLogo from '../assest/app_logo.png';



const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const heroSlides = [
  {
    url: feature1,
    title: 'Reserve before you arrive',
    subtitle: 'See open spaces, compare rates, and drive to the right entrance.',
  },
  {
    url: feature4,
    title: 'Closer city parking',
    subtitle: 'Verified lots near offices, markets, airports, and events.',
  },
  {
    url: feature5,
    title: 'Navigation that finishes the trip',
    subtitle: 'Get guidance to the correct gate, level, or pickup point.',
  },
];

const popularAreas = [
  { id: '1', imageUrl: image1, title: 'Downtown Premium', description: 'Covered city-center access' },
  { id: '2', imageUrl: image2, title: 'Business District', description: 'Weekday parking near offices' },
  { id: '3', imageUrl: image3, title: 'EV Charging Hub', description: 'Plug in while you work' },
  { id: '4', imageUrl: image4, title: 'Residential Zone', description: 'Quiet overnight stays' },
  { id: '5', imageUrl: image5, title: 'Valet Service', description: 'Assisted arrivals at busy venues' },
  { id: '6', imageUrl: image6, title: 'Airport Parking', description: 'Long-stay friendly spaces' },
];

const services = [
  { id: '1', imageUrl: easyBooking, title: 'Easy Booking', description: 'Reserve a verified spot in a few taps.', Icon: CalendarCheck },
  { id: '2', imageUrl: realTime, title: 'Live Availability', description: 'See open spaces before you start driving.', Icon: TimerReset },
  { id: '3', imageUrl: securePark, title: 'Secure Parking', description: 'Monitored locations with trusted hosts.', Icon: ShieldCheck },
  { id: '4', imageUrl: affordable, title: 'Clear Pricing', description: 'Compare rates before you commit.', Icon: CreditCard },
  { id: '5', imageUrl: navImg, title: 'Guided Arrival', description: 'Navigate to the right gate or entrance.', Icon: Navigation2 },
  { id: '6', imageUrl: parkingSpot, title: 'Useful Spots', description: 'Find practical spaces near your destination.', Icon: LocateFixed },
];

const stats = [
  { Icon: Car, value: '10K+', label: 'listed spaces' },
  { Icon: Map, value: '50+', label: 'active cities' },
  { Icon: Star, value: '4.8', label: 'driver rating' },
  { Icon: ShieldCheck, value: '24/7', label: 'support and security' },
];

const trustSignals = [
  { Icon: Clock3, label: 'Average booking', value: '38 sec' },
  { Icon: BatteryCharging, label: 'EV-ready spaces', value: '500+' },
  { Icon: Compass, label: 'Entrance guidance', value: 'Live' },
];

const steps = [
  'Search your destination',
  'Compare live spaces and prices',
  'Reserve, pay, and navigate',
];

interface Props {
  onLocationSelect?: (location: GeocodingResult) => void;
  onProceed?: () => void;
}



export default function Front({ onProceed }: Props) {
  const { viewport, setViewport } = useMapContext();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openWidget } = useSupport();
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPassesOpen, setIsPassesOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [showKycPrompt, setShowKycPrompt] = useState(false);

  useEffect(() => {
    if (user) {
      const kycRaw = (user.kycStatus || '').toLowerCase();
      const isKycVerified = ['approved', 'verified', 'done'].includes(kycRaw);
      const isKycSubmitted = kycRaw === 'submitted';
      const promptShown = localStorage.getItem('kyc_prompt_shown');
      if (!isKycVerified && !isKycSubmitted && !promptShown) {
        setShowKycPrompt(true);
        localStorage.setItem('kyc_prompt_shown', 'true');
      }
    }
  }, [user]);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % heroSlides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  useEffect(() => {
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        setViewport({ ...viewport, latitude, longitude });
      },
      (error) => console.error(error),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSearch = useCallback(() => {
    navigate('/', {
      replace: true,
      state: {
        showHome: true,
        showEasyParkingPopup: true
      }
    });
    onProceed?.();
  }, [navigate, onProceed]);

  const quickActions = useMemo(
    () => [
      { icon: CarFront, label: t('frontMore.book'), action: openSearch },
      { icon: ScrollText, label: t('frontMore.kyc'), action: () => navigate('/kyc') },
      { icon: MapPinSearch, label: t('frontMore.nearby'), action: () => navigate('/', { replace: true, state: { showHome: true, nearby: true } }) },
      { icon: BadgePercent, label: t('frontMore.offers'), action: openSearch },
      { icon: Motorbike, label: t('frontMore.vehicles'), action: () => navigate('/check-vehicle') },
      { icon: Ticket, label: t('frontMore.passes'), action: () => setIsPassesOpen(true) },
      { icon: Receipt, label: t('frontMore.recharge'), action: () => navigate('/recharge-bills') },
    ],
    [navigate, openSearch, t],
  );

  const reveal = {
    initial: { opacity: 0, y: reduceMotion ? 0 : 26 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-80px' },
    transition: { duration: 0.68, ease: EASE },
  };

  const activeArea = popularAreas[activeSlide % popularAreas.length];

  type Recommendation = {
    parkingSpaceId: string;
    title: string;
    address?: string | null;
    count?: number;
    lastBookedAt?: string;
    lastBookingId?: string;
    recommendationText?: string;
    rating?: number | null;
    lastPricePaid?: number | null;
  };

  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [showRecommendationModal, setShowRecommendationModal] = useState(false);
  const recommendationsDismissed = useRef(false);

  useEffect(() => {
    if (!user) {
      setRecommendation(null);
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const lat = viewport?.latitude;
        const lng = viewport?.longitude;
        const query = typeof lat === 'number' && typeof lng === 'number' ? `?lat=${lat}&lng=${lng}&radius=6000` : '';
        const { data } = await api.get(`/recommendations${query}`);
        if (cancelled) return;

        const currentRecommendation = data?.recommendation ?? null;
        setRecommendation(currentRecommendation);

        if (!recommendationsDismissed.current && currentRecommendation) {
          setShowRecommendationModal(true);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to load recommendations (front):', err);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [user, viewport?.latitude, viewport?.longitude]);
  const handleBookNow = (parkingSpaceId: string) => {
    navigate(`/parking-details/${parkingSpaceId}`);
  };

  return (
    <>
      <SEO
        title="ParkYourVehicles – Find & Book Parking Near You"
        description="Discover affordable parking spaces near you in seconds. ParkYourVehicles offers instant booking, secure payments and real-time slot availability across India."
        keywords="find parking near me, book parking online, parking space, car parking, two wheeler parking, India parking app, instant parking booking"
        url="https://parking.slogsolutions.com/"
      />
      <BreadcrumbSchema
        items={[{ name: 'Home', url: 'https://parking.slogsolutions.com/' }]}
      />
      <div
        className="min-h-screen overflow-x-hidden bg-[#f5f3ee] text-[#171717]"
        style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" }}
      >
        <section className="relative min-h-[580px] overflow-hidden bg-[#0a0f1d] text-white">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeSlide}
              src={heroSlides[activeSlide].url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover brightness-105 contrast-105"
              fetchpriority={activeSlide === 0 ? 'high' : 'auto'}
              loading="eager"
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.05 }}
              animate={{ opacity: 0.96, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: EASE }}
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(225,29,72,0.18),transparent_60%)] pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 via-slate-950/35 to-black/10 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-black/20 pointer-events-none" />
          <div className="relative w-full flex min-h-[460px] flex-col justify-between px-4 py-4 sm:px-8 lg:px-14">
            <div className="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,1.2fr)_360px]">
              <div className="w-full">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.62, ease: EASE }}
                  className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-rose-400 backdrop-blur-md shadow-lg shadow-rose-500/10"
                >
                  <Sparkles size={14} className="text-rose-400 animate-pulse" />
                  {t('frontMore.smartMobility')}
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 34 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, delay: 0.08, ease: EASE }}
                  className="text-3xl sm:text-4xl lg:text-[52px] font-black leading-[1.08] tracking-tight text-white"
                >
                  {t('frontMore.parkFaster')} <span className="text-rose-500">{t('frontMore.fasterAccent')}</span>
                  <br />
                  {t('frontMore.arriveCalmer')} <span className="text-rose-500">{t('frontMore.calmerAccent')}</span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.72, delay: 0.18, ease: EASE }}
                  className="mt-4 max-w-3xl text-xs sm:text-[14px] leading-relaxed text-slate-300 font-medium"
                >
                  {t('frontMore.heroDescription')}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.72, delay: 0.3, ease: EASE }}
                  className="mt-6 flex flex-col gap-4 sm:flex-row items-stretch sm:items-center"
                >
                  <button
                    type="button"
                    onClick={openSearch}
                    className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 px-5 text-[10px] uppercase font-black tracking-wider text-white shadow-xl shadow-rose-600/35 transition-all duration-200 hover:shadow-2xl hover:shadow-rose-600/50 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>{t('frontMore.findParkingNearMe')}</span>
                    <ArrowRight size={14} className="transition group-hover:translate-x-1.5" />
                  </button>
                </motion.div>
              </div>

              <motion.aside
                initial={{ opacity: 0, x: reduceMotion ? 0 : 32 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.16, ease: EASE }}
                className="hidden rounded-3xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-xl lg:block shadow-2xl text-white max-w-[360px]"
              >
                <>
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">{t('frontMore.featuredLocation')}</span>
                      <h2 className="mt-0.5 text-base font-black text-white tracking-tight">{activeArea.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={openSearch}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-rose-600 text-white transition hover:bg-rose-500 shadow-md shadow-rose-600/30"
                      aria-label="Open recommended parking"
                    >
                      <Navigation2 size={15} />
                    </button>
                  </div>
                  <div className="mt-3 overflow-hidden rounded-xl bg-slate-950 border border-slate-800/80">
                    <img src={activeArea.imageUrl} alt={activeArea.title} className="h-[165px] w-full object-cover transition-transform duration-500 hover:scale-105" loading="lazy" decoding="async" />
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-300 font-medium">{activeArea.description}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {trustSignals.map(({ Icon, value, label }) => (
                      <div key={label} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-center">
                        <Icon size={14} className="mx-auto text-rose-400" />
                        <p className="mt-1 text-xs font-black text-white">{value}</p>
                        <p className="text-[9px] font-bold text-slate-400">{label}</p>
                      </div>
                    ))}
                  </div>
                </>
              </motion.aside>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
              <div className="flex gap-2">
                {heroSlides.map((slide, index) => (
                  <button
                    key={slide.title}
                    type="button"
                    aria-label={`Show ${slide.title}`}
                    onClick={() => setActiveSlide(index)}
                    className={`h-2 rounded-full transition-all duration-300 ${index === activeSlide ? 'w-10 bg-rose-500' : 'w-2 bg-slate-700 hover:bg-slate-500'
                      }`}
                  />
                ))}
              </div>
              <p className="hidden text-right text-xs font-semibold text-slate-400 md:block">
                {heroSlides[activeSlide].title}: {heroSlides[activeSlide].subtitle}
              </p>
            </div>
          </div>
        </section>

        <main className="w-full">
          {/* Floating Search Bar */}
          <section className="relative z-20 -mt-8 px-4 sm:px-8 lg:px-14 w-full">
            <motion.button
              type="button"
              onClick={openSearch}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.32, ease: EASE }}
              className="group flex w-full items-center gap-4 rounded-3xl bg-white/95 backdrop-blur-md p-3.5 sm:p-4 text-left shadow-[0_20px_60px_rgba(0,0,0,0.12)] border border-slate-200/80 transition-all duration-300 hover:border-rose-500/40 hover:shadow-[0_25px_70px_rgba(225,29,72,0.12)] hover:-translate-y-0.5"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-md shadow-rose-600/30 sm:h-14 sm:w-14">
                <Search size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-black uppercase tracking-widest text-rose-600">{t('frontMore.whereHeading')}</span>
                <span className="mt-0.5 block truncate text-base font-black text-slate-900 sm:text-xl font-headline">
                  {t('frontMore.searchPrompt')}
                </span>
              </span>
              <span className="hidden h-12 items-center gap-2 rounded-2xl bg-slate-900 px-6 text-xs font-extrabold text-white transition-colors duration-200 group-hover:bg-rose-600 sm:inline-flex shadow-sm">
                <span>{t('frontMore.openMap')}</span>
                <ArrowRight size={16} />
              </span>
            </motion.button>

            {/* Quick Actions Grid */}
            <motion.div {...reveal} className="mt-6 grid w-full grid-cols-3 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
              {quickActions.map((item, index) => (
                <motion.button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.035, duration: 0.42, ease: EASE }}
                  whileHover={{ y: reduceMotion ? 0 : -4 }}
                  whileTap={{ scale: 0.97 }}
                  className="group flex min-h-[100px] flex-col items-center justify-center gap-2.5 rounded-2xl bg-white p-3.5 text-center shadow-sm border border-slate-100 transition-all duration-200 hover:border-rose-500/25 hover:shadow-xl hover:shadow-rose-500/5"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-50 transition-colors duration-200 group-hover:bg-rose-50 border border-slate-100 group-hover:border-rose-100">
                    <item.icon className="h-5 w-5 text-slate-700 group-hover:text-rose-600 transition-colors stroke-[2]" />
                  </span>
                  <span className="text-xs font-black text-slate-700 group-hover:text-slate-900">{item.label}</span>
                </motion.button>
              ))}
            </motion.div>
          </section>

          {/* How It Works & Stats */}
          <section className="px-4 py-16 sm:px-8 lg:px-14 w-full">
            <motion.div {...reveal} className="w-full">
              <h2 className="text-xl sm:text-2xl lg:text-[28px] font-black text-slate-900 tracking-tight leading-tight">
                {t('frontMore.lastMileTitle')}
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 font-medium">
                {t('frontMore.lastMileSub')}
              </p>
            </motion.div>

            <div className="mt-6 grid gap-5 lg:gap-6 lg:grid-cols-12 items-stretch w-full">
              {/* How It Works Steps */}
              <motion.div {...reveal} className="lg:col-span-7 flex flex-col justify-between gap-3 h-full">
                {[t('frontMore.step1'), t('frontMore.step2'), t('frontMore.step3')].map((step, index) => (
                  <div key={index} className="flex-1 flex items-center gap-4 px-4 py-3.5 rounded-2xl bg-white border border-slate-100 shadow-sm transition hover:border-rose-100 hover:shadow-md">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-sm font-black text-white shadow-md shadow-rose-500/20">
                      {index + 1}
                    </span>
                    <span className="font-black text-slate-800 text-sm sm:text-base font-headline">{step}</span>
                  </div>
                ))}
              </motion.div>

              {/* Small Stat Cards right of How It Works */}
              <motion.div {...reveal} className="lg:col-span-5 grid grid-cols-2 gap-3 h-full w-full">
                {[
                  { Icon: Car, value: '10K+', label: t('frontMore.statSpaces') },
                  { Icon: Map, value: '50+', label: t('frontMore.statCities') },
                  { Icon: Star, value: '4.8', label: t('frontMore.statRating') },
                  { Icon: ShieldCheck, value: '24/7', label: t('frontMore.statSupport') },
                ].map(({ Icon, value, label }) => (
                  <div key={label} className="group rounded-2xl bg-white p-3.5 sm:p-4 shadow-sm border border-slate-100 transition-all duration-300 hover:shadow-xl hover:border-rose-100 hover:-translate-y-0.5 flex flex-col justify-between">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 transition-colors group-hover:bg-rose-600 group-hover:text-white">
                      <Icon size={18} />
                    </div>
                    <div className="mt-2.5">
                      <p className="text-[24px] font-black text-slate-900 tracking-tight leading-none">{value}</p>
                      <p className="mt-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 leading-snug">{label}</p>
                    </div>
                  </div>
                ))}
              </motion.div>
            </div>
          </section>

          {/* Offers & Driver Confidence */}
          <section className="grid gap-0 bg-slate-900 lg:grid-cols-2 text-white w-full">
            <motion.button
              type="button"
              onClick={openSearch}
              {...reveal}
              className="group relative min-h-[440px] overflow-hidden bg-slate-950 text-left cursor-pointer"
            >
              <img
                src={offerImg}
                alt="Special Parking Offers & Deals"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/45 to-transparent pointer-events-none" />
              <div className="relative flex min-h-[440px] flex-col justify-between p-8 sm:p-12">
                <span className="w-fit rounded-full border border-rose-500/30 bg-rose-500/20 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-rose-300 backdrop-blur-md">
                  {t('frontMore.specialOffers')}
                </span>
                <div>
                  <h2 className="text-3xl sm:text-5xl font-black text-white leading-tight tracking-tight">
                    {t('frontMore.parkCloser')} <span className="text-rose-500">{t('frontMore.closerAccent')}</span>
                    <br />
                    {t('frontMore.paySmarter')} <span className="text-rose-500">{t('frontMore.smarterAccent')}</span>
                  </h2>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-rose-400 transition-all duration-200 group-hover:gap-4">
                    <span>{t('frontMore.exploreDeals')}</span>
                    <ArrowRight size={18} />
                  </span>
                </div>
              </div>
            </motion.button>

            {/* Driver Confidence */}
            <div className="flex items-center bg-slate-900/90 px-6 py-16 sm:px-10 lg:px-14 border-t lg:border-t-0 lg:border-l border-slate-800">
              <motion.div {...reveal} className="w-full">
                <span className="text-xs font-black uppercase tracking-widest text-rose-400">{t('frontMore.driverConfidence')}</span>
                <h2 className="mt-2 text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                  {t('frontMore.knowBeforeYouGo')}
                </h2>
                <div className="mt-8 grid gap-4">
                  {[
                    { Icon: Clock3, label: t('frontMore.avgBooking'), value: '38 sec' },
                    { Icon: BatteryCharging, label: t('frontMore.evReady'), value: '500+' },
                    { Icon: Compass, label: t('frontMore.entranceGuidance'), value: 'Live' },
                  ].map(({ Icon, value, label }) => (
                    <div key={label} className="flex items-center justify-between rounded-2xl bg-slate-950/80 p-5 border border-slate-800/80 shadow-md">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
                        <p className="mt-1 text-2xl font-black text-white tracking-tight">{value}</p>
                      </div>
                      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                        <Icon size={22} />
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>

          {/* Combined Buyer/Seller Host Banner */}
          <section className="bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950/80 px-6 py-16 sm:px-10 lg:px-14 border-t border-slate-800/80 text-white w-full">
            <div className="w-full flex flex-col lg:flex-row items-center justify-between gap-8">
              <div className="max-w-2xl space-y-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-widest text-teal-400">
                  <Store size={14} /> {t('frontMore.partnerEarn')}
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                  {t('frontMore.partnerHeading')}
                </h2>
                <p className="text-slate-300 text-sm sm:text-base font-medium leading-relaxed">
                  {t('frontMore.partnerSub')}
                </p>
              </div>

              <div className="flex flex-wrap gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-teal-500 px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-teal-500/20 hover:bg-teal-400 transition hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Store size={18} />
                  <span>{t('frontMore.listYourSpace')}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="w-full bg-slate-950 text-white px-6 sm:px-10 lg:px-14 py-16 border-t border-slate-800/80">
          <div className="w-full grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
            {/* Brand */}
            <div>
              <div className="flex items-center gap-3">
                <img
                  src={appLogo}
                  alt="ParkYourVehicle"
                  className="h-11 w-11 rounded-2xl object-contain shadow-md border border-slate-800"
                  loading="lazy"
                  decoding="async"
                />
                <span className="text-xl font-black tracking-tight text-white">
                  ParkYourVehicle
                </span>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400 font-medium">
                {t('frontMore.footerDesc')}
              </p>
            </div>

            {/* Navigation */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                {t('frontMore.footerNav')}
              </h3>
              <div className="mt-4 space-y-2.5 text-xs font-semibold">
                <button
                  onClick={() => navigate('/find')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('front.directions')}
                </button>
                <button
                  onClick={() => navigate('/blogs')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('common.blog')}
                </button>
                <button
                  onClick={() => navigate('/help')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('common.helpAndSupport')}
                </button>
                <button
                  onClick={() => navigate('/terms')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('common.termsAndConditions')}
                </button>
              </div>
            </div>

            {/* Account */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                {t('frontMore.footerAccount')}
              </h3>
              <div className="mt-4 space-y-2.5 text-xs font-semibold">
                <button
                  onClick={() => navigate('/bookings')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('common.myBookings')}
                </button>
                <button
                  onClick={() => navigate('/favorite')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('favorites.title')}
                </button>
                <button
                  onClick={() => navigate('/profileuser')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  {t('common.profile')}
                </button>
              </div>
            </div>

            {/* Newsletter */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                {t('frontMore.footerNewsletter')}
              </h3>
              <p className="mt-4 text-xs text-slate-400 leading-relaxed font-medium">
                {t('frontMore.newsletterSub')}
              </p>
              <form onSubmit={(e) => { e.preventDefault(); alert('Subscribed to newsletter!'); }} className="mt-4 flex items-center rounded-2xl border border-slate-800 bg-slate-900 p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-rose-500/50">
                <input
                  type="email"
                  placeholder={t('frontMore.enterEmail')}
                  required
                  className="flex-1 bg-transparent px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 font-medium"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs font-black text-white transition hover:opacity-90 shadow-md shadow-rose-600/20"
                >
                  <span>{t('frontMore.subscribe')}</span>
                  <ArrowRight size={14} />
                </button>
              </form>
            </div>
          </div>

          {/* Bottom */}
          <div className="w-full mt-12 border-t border-slate-800/80 pt-6 text-center text-xs font-semibold text-slate-500">
            © {new Date().getFullYear()} ParkYourVehicle. {t('frontMore.allRights')}
          </div>
        </footer>


        {showRecommendationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }} />
            <div className="relative z-60 w-[min(720px,96%)] rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold">{t('frontMore.recTitle')}</h3>
                  <p className="text-sm text-gray-600">{t('frontMore.recSub')}</p>
                </div>
                <button
                  onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }}
                  className="ml-4 rounded-full bg-gray-100 p-2 text-gray-700 hover:bg-gray-200"
                  aria-label="Close recommendations"
                >
                  ×
                </button>
              </div>

              <div className="mt-4 space-y-3 max-h-[60vh] overflow-auto">
                {recommendation ? (
                  <div className="flex flex-col gap-4 rounded-lg border p-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-gray-900 truncate">{recommendation.title}</div>
                      <div className="mt-1 text-xs text-gray-600 truncate">{recommendation.address ?? 'Recent parking location'}</div>
                      {recommendation.recommendationText ? (
                        <p className="mt-2 text-sm text-gray-700">{recommendation.recommendationText}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        {typeof recommendation.rating === 'number' && recommendation.rating > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">⭐ {Number(recommendation.rating).toFixed(1)}</span>
                        ) : null}
                        {recommendation.lastPricePaid ? (
                          <span className="text-xs font-semibold text-red-600">₹{Math.round(recommendation.lastPricePaid)} paid</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex-shrink-0 self-start">
                      <button onClick={() => handleBookNow(recommendation.parkingSpaceId)} className="rounded-md bg-[#ff3b30] px-4 py-2 text-xs font-bold text-black">{t('front.bookSlot')}</button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                    No recommendation available right now.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {showKycPrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center animate-fadeIn">
            {/* Overlay backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowKycPrompt(false)} />
            {/* Modal Container */}
            <div className="relative z-[60] w-[min(420px,92%)] rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 text-left">
              <div className="flex flex-col items-center text-center">
                {/* Shield Icon */}
                <div className="w-16 h-16 rounded-[20px] bg-amber-50 border border-amber-100 flex items-center justify-center mb-4">
                  <ShieldAlert className="text-amber-500 text-3xl" />
                </div>

                <h3 className="text-[18px] font-black text-slate-800 tracking-tight">{t('frontMore.kycRequired')}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 font-semibold max-w-sm">
                  {t('frontMore.kycDesc')}
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowKycPrompt(false);
                    navigate('/kyc');
                  }}
                  className="w-full h-11 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                >
                  {t('frontMore.verifyKycNow')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowKycPrompt(false)}
                  className="w-full h-11 bg-slate-50 hover:bg-slate-100 text-slate-600 font-extrabold text-xs rounded-xl flex items-center justify-center transition active:scale-[0.98] border border-slate-200"
                >
                  {t('frontMore.remindLater')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
