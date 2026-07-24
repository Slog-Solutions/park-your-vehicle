import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import SEO from '../components/SEO';
import { BreadcrumbSchema } from '../components/SchemaMarkup';
import {
  ArrowRight,
  BatteryCharging,
  CalendarCheck,
  Car,
  CheckCircle2,
  Clock3,
  Compass,
  CreditCard,
  LocateFixed,
  Map,
  Navigation2,
  Search,
  ShieldCheck,
<<<<<<< HEAD
=======
  ShieldAlert,
  Sparkles,
>>>>>>> origin/devops
  Star,
  TimerReset,
  Receipt,
  Store,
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
import feature1 from '../assest/feature1.jpg';
import feature4 from '../assest/feature4.jpg';
import feature5 from '../assest/feature5.jpg';

import offerBanner1 from '../assest/offer_banner.webp';
import offerBanner2 from '../assest/offer_banner2.webp';

import icoBookParking from '../assest/book_parking.png';
import icoKyc from '../assest/kyc.png';
import icoCurrentLoc from '../assest/current_location.png';
import icoOffers from '../assest/offers.png';
import icoMyVehicles from '../assest/my_vehicles.png';
import icoTicket from '../assest/ticket.png';
import icoRate from '../assest/rate.png';
import icoProfile from '../assest/profile.png';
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

const offerBanners = [offerBanner1, offerBanner2];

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
  const reduceMotion = useReducedMotion();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPassesOpen, setIsPassesOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeBanner, setActiveBanner] = useState(0);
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
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveBanner((current) => (current + 1) % offerBanners.length);
    }, 4200);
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
      { icon: icoBookParking, label: 'Book', action: openSearch },
      { icon: icoKyc, label: 'KYC', action: () => navigate('/kyc') },
      { icon: icoCurrentLoc, label: 'Nearby', action: () => navigate('/', { replace: true, state: { showHome: true, nearby: true } }) },
      { icon: icoOffers, label: 'Offers', action: openSearch },
      { icon: icoMyVehicles, label: 'Vehicles', action: () => navigate('/check-vehicle') },
      { icon: icoTicket, label: 'Passes', action: () => setIsPassesOpen(true) },
      { icon: Receipt, label: 'Recharge', action: () => navigate('/recharge-bills') },
    ],
    [navigate, openSearch],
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
<<<<<<< HEAD
      <div className="min-h-screen overflow-x-hidden bg-paper text-ink">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="relative min-h-[88vh] overflow-hidden bg-ink text-white">
=======
      <div
        className="min-h-screen overflow-x-hidden bg-[#f5f3ee] text-[#171717]"
        style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" }}
      >
        <section className="relative min-h-[580px] overflow-hidden bg-[#111111] text-white">
>>>>>>> origin/devops
          <AnimatePresence mode="wait">
            <motion.img
              key={activeSlide}
              src={heroSlides[activeSlide].url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
<<<<<<< HEAD
              fetchPriority={activeSlide === 0 ? 'high' : 'auto'}
              loading="eager"
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.05 }}
              animate={{ opacity: 0.5, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: EASE }}
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,19,22,0.92),rgba(18,19,22,0.55),rgba(18,19,22,0.3))]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,19,22,0.3),rgba(18,19,22,0.05),rgba(18,19,22,0.88))]" />

          <div className="relative flex min-h-[420px] flex-col justify-between p-6 sm:p-10">
            <div className="grid flex-1 items-center gap-10 py-14 lg:grid-cols-[minmax(0,1.05fr)_420px]">
              <div className="max-w-4xl">
=======
              fetchpriority={activeSlide === 0 ? 'high' : 'auto'}
              loading="eager"
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.05 }}
              animate={{ opacity: 0.66, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: EASE }}
            />
          </AnimatePresence>        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(225,29,72,0.22),transparent_60%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0.4),rgba(15,23,42,0.85),rgba(15,23,42,0.98))]" />
          <div className="relative w-full flex min-h-[460px] flex-col justify-between px-4 py-4 sm:px-8 lg:px-14">
            <div className="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,1.2fr)_440px]">
              <div className="w-full">
>>>>>>> origin/devops
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.62, ease: EASE }}
<<<<<<< HEAD
                  className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  Smart city parking
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, delay: 0.08, ease: EASE }}
                  className="max-w-5xl font-display text-[clamp(2.9rem,7vw,6.4rem)] font-semibold leading-[0.96] tracking-tight"
                >
                  Park faster.
                  <br />
                  Arrive calmer.
=======
                  className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-rose-400 backdrop-blur-md shadow-lg shadow-rose-500/10"
                >
                  <Sparkles size={14} className="text-rose-400 animate-pulse" />
                  Smart City Mobility & Parking
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 34 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, delay: 0.08, ease: EASE }}
                  className="text-4xl sm:text-6xl lg:text-7xl font-black leading-[1.05] tracking-tight text-white"
                >
                  Park faster.
                  <br />
                  <span className="bg-gradient-to-r from-rose-400 via-rose-500 to-amber-300 bg-clip-text text-transparent">
                    Arrive calmer.
                  </span>
>>>>>>> origin/devops
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.72, delay: 0.18, ease: EASE }}
<<<<<<< HEAD
                  className="mt-6 max-w-2xl text-base leading-7 text-white/65 sm:text-lg"
                >
                  Find verified parking near your destination, book a live space, and follow guidance to the right entrance.
=======
                  className="mt-4 max-w-3xl text-base leading-relaxed text-slate-300 sm:text-lg font-medium"
                >
                  Discover verified parking spaces near your destination, compare real-time slot rates, and get turn-by-turn guidance straight to the gate.
>>>>>>> origin/devops
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.72, delay: 0.3, ease: EASE }}
<<<<<<< HEAD
                  className="mt-8 flex flex-col gap-3 sm:flex-row"
                >
                  <button
                    type="button"
                    onClick={openSearch}
                    className="group inline-flex h-13 items-center justify-center gap-2.5 rounded-xl bg-brand-500 px-6 text-sm font-bold text-white shadow-[0_16px_40px_-8px_rgba(226,55,68,0.55)] transition hover:-translate-y-0.5 hover:bg-brand-600"
                  >
                    Find parking
                    <ArrowRight size={17} className="transition group-hover:translate-x-1" />
                  </button>
                </motion.div>
              </div>

              <motion.aside
                initial={{ opacity: 0, x: reduceMotion ? 0 : 32 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.16, ease: EASE }}
                className="hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 lg:block"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-400">Recommended</p>
                    <h2 className="mt-1 text-xl font-semibold">{activeArea.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={openSearch}
                    className="grid h-10 w-10 place-items-center rounded-xl bg-white text-ink transition hover:bg-brand-500 hover:text-white"
                    aria-label="Open recommended parking"
                  >
                    <Navigation2 size={17} />
                  </button>
                </div>
                <div className="mt-4 overflow-hidden rounded-xl bg-black">
                  <img src={activeArea.imageUrl} alt={activeArea.title} className="h-[260px] w-full object-cover" loading="lazy" decoding="async" />
                </div>
                <p className="mt-4 text-sm leading-6 text-white/55">{activeArea.description}</p>
                <div className="mt-5 grid grid-cols-3 gap-2.5">
                  {trustSignals.map(({ Icon, value, label }) => (
                    <div key={label} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <Icon size={16} className="text-brand-400" />
                      <p className="mt-2.5 text-base font-bold">{value}</p>
                      <p className="mt-0.5 text-[10px] leading-4 text-white/45">{label}</p>
                    </div>
                  ))}
                </div>
              </motion.aside>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="flex gap-2">
                {heroSlides.map((slide, index) => (
                  <button
                    key={slide.title}
                    type="button"
                    aria-label={`Show ${slide.title}`}
                    onClick={() => setActiveSlide(index)}
                    className={`h-1.5 rounded-full transition-all ${
                      index === activeSlide ? 'w-8 bg-brand-500' : 'w-1.5 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                ))}
              </div>
              <p className="hidden max-w-md text-right text-sm font-medium text-white/45 md:block">
                {heroSlides[activeSlide].title} — {heroSlides[activeSlide].subtitle}
              </p>
            </div>
          </div>
        </section>

        <main>
          {/* ── Search bar + quick actions ──────────────────────────────── */}
          <section className="relative z-20 -mt-8 px-4 sm:px-6 lg:px-10">
            <motion.button
              type="button"
              onClick={openSearch}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.32, ease: EASE }}
              className="group mx-auto flex w-full max-w-[1180px] items-center gap-4 rounded-2xl border border-line bg-white p-3 text-left shadow-panel transition hover:-translate-y-0.5"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-paper text-ink sm:h-13 sm:w-13">
                <Search size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Where to?</span>
                <span className="mt-0.5 block truncate text-base font-bold text-ink sm:text-xl">
                  Search destination, landmark, or parking area
                </span>
              </span>
              <span className="hidden h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-bold text-white transition group-hover:bg-brand-500 sm:inline-flex">
                Open map
                <ArrowRight size={15} />
              </span>
            </motion.button>

            <motion.div {...reveal} className="mx-auto mt-3 grid max-w-[1180px] gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              {quickActions.map((item, index) => (
                <motion.button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.035, duration: 0.42, ease: EASE }}
                  whileHover={{ y: reduceMotion ? 0 : -2 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex min-h-[92px] flex-col items-center justify-center gap-2.5 rounded-2xl border border-line bg-white p-4 text-center shadow-card transition hover:border-brand-500/30 hover:shadow-card-hover"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper">
                    <img src={item.icon} alt="" className="h-6 w-6 object-contain" loading="lazy" decoding="async" />
                  </span>
                  <span className="text-xs font-bold text-ink-600">{item.label}</span>
                </motion.button>
              ))}
            </motion.div>
          </section>

          {/* ── How it works ────────────────────────────────────────────── */}
          <section className="px-4 py-20 sm:px-6 sm:py-24 lg:px-10">
            <div className="mx-auto grid max-w-[1180px] gap-12 lg:grid-cols-2 lg:items-center">
              <motion.div {...reveal}>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-600">How it works</p>
                <h2 className="mt-3 font-display text-[clamp(2rem,4.2vw,3.6rem)] font-semibold leading-[1.02] tracking-tight">
                  The last mile of the drive, handled.
                </h2>
                <p className="mt-5 max-w-lg text-base leading-7 text-ink-400">
                  The front door opens directly into the parking workflow: search, compare, reserve, and move.
                </p>
                <div className="mt-8 space-y-3">
                  {steps.map((step, index) => (
                    <div key={step} className="flex items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <span className="text-sm font-semibold text-ink-600">{step}</span>
=======
                  className="mt-6 flex flex-col gap-4 sm:flex-row items-stretch sm:items-center"
                >
                  <button
                    type="button"
                    onClick={openSearch}
                    className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 px-8 text-sm font-black text-white shadow-xl shadow-rose-600/35 transition-all duration-200 hover:shadow-2xl hover:shadow-rose-600/50 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>Find Parking Near Me</span>
                    <ArrowRight size={18} className="transition group-hover:translate-x-1.5" />
                  </button>
                </motion.div>
              </div>

              <motion.aside
                initial={{ opacity: 0, x: reduceMotion ? 0 : 32 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.16, ease: EASE }}
                className="hidden rounded-3xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur-xl lg:block shadow-2xl text-white"
              >
                <>
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div>
                      <span className="text-[11px] font-black uppercase tracking-widest text-rose-400">Featured Location</span>
                      <h2 className="mt-0.5 text-xl font-black text-white tracking-tight">{activeArea.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={openSearch}
                      className="grid h-10 w-10 place-items-center rounded-xl bg-rose-600 text-white transition hover:bg-rose-500 shadow-md shadow-rose-600/30"
                      aria-label="Open recommended parking"
                    >
                      <Navigation2 size={18} />
                    </button>
                  </div>
                  <div className="mt-4 overflow-hidden rounded-2xl bg-slate-950 border border-slate-800/80">
                    <img src={activeArea.imageUrl} alt={activeArea.title} className="h-[240px] w-full object-cover transition-transform duration-500 hover:scale-105" loading="lazy" decoding="async" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-300 font-medium">{activeArea.description}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2.5">
                    {trustSignals.map(({ Icon, value, label }) => (
                      <div key={label} className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center">
                        <Icon size={16} className="mx-auto text-rose-400" />
                        <p className="mt-1.5 text-sm font-black text-white">{value}</p>
                        <p className="text-[10px] font-bold text-slate-400">{label}</p>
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
                <span className="block text-[11px] font-black uppercase tracking-widest text-rose-600">Where are you heading?</span>
                <span className="mt-0.5 block truncate text-base font-black text-slate-900 sm:text-xl">
                  Search destination, landmark, or parking area
                </span>
              </span>
              <span className="hidden h-12 items-center gap-2 rounded-2xl bg-slate-900 px-6 text-xs font-extrabold text-white transition-colors duration-200 group-hover:bg-rose-600 sm:inline-flex shadow-sm">
                <span>Open Map</span>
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
                    {typeof item.icon === 'string' ? (
                      <img src={item.icon} alt="" className="h-6 w-6 object-contain" loading="lazy" decoding="async" />
                    ) : (
                      <item.icon className="h-5 w-5 text-slate-700 group-hover:text-rose-600 transition-colors" />
                    )}
                  </span>
                  <span className="text-xs font-black text-slate-700 group-hover:text-slate-900">{item.label}</span>
                </motion.button>
              ))}
            </motion.div>
          </section>

          {/* How It Works & Stats */}
          <section className="px-4 py-16 sm:px-8 lg:px-14 w-full">
            <div className="grid gap-12 lg:grid-cols-2 items-center w-full">
              <motion.div {...reveal}>
                <span className="text-xs font-black uppercase tracking-widest text-rose-600">Simple & Seamless</span>
                <h2 className="mt-2 text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
                  The last mile of your drive, completely handled.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-600 font-medium">
                  ParkYourVehicle connects drivers to open spaces in real time. Compare prices, reserve upfront, and drive directly to your reserved spot.
                </p>
                <div className="mt-8 space-y-4">
                  {steps.map((step, index) => (
                    <div key={step} className="flex items-center gap-4 p-3.5 rounded-2xl bg-white border border-slate-100 shadow-sm transition hover:border-rose-100">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-sm font-black text-white shadow-md shadow-rose-500/20">
                        {index + 1}
                      </span>
                      <span className="font-extrabold text-slate-800 text-sm">{step}</span>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div {...reveal} className="grid gap-4 sm:grid-cols-2">
                {stats.map(({ Icon, value, label }) => (
                  <div key={label} className="group rounded-3xl bg-white p-7 shadow-sm border border-slate-100 transition-all duration-300 hover:shadow-xl hover:border-rose-100 hover:-translate-y-1">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 transition-colors group-hover:bg-rose-600 group-hover:text-white">
                      <Icon size={24} />
                    </div>
                    <p className="mt-6 text-4xl font-black text-slate-900 tracking-tight">{value}</p>
                    <p className="mt-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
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
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeBanner}
                  src={offerBanners[activeBanner]}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="lazy"
                  decoding="async"
                  initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: EASE }}
                />
              </AnimatePresence>
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent" />
              <div className="relative flex min-h-[440px] flex-col justify-between p-8 sm:p-12">
                <span className="w-fit rounded-full border border-rose-500/30 bg-rose-500/20 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-rose-300 backdrop-blur-md">
                  Special Offers
                </span>
                <div>
                  <h2 className="text-3xl sm:text-5xl font-black text-white leading-tight tracking-tight">
                    Park closer.
                    <br />
                    Pay smarter.
                  </h2>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-rose-400 transition-all duration-200 group-hover:gap-4">
                    <span>Explore Live Deals</span>
                    <ArrowRight size={18} />
                  </span>
                </div>
              </div>
            </motion.button>

            {/* Driver Confidence */}
            <div className="flex items-center bg-slate-900/90 px-6 py-16 sm:px-10 lg:px-14 border-t lg:border-t-0 lg:border-l border-slate-800">
              <motion.div {...reveal} className="w-full">
                <span className="text-xs font-black uppercase tracking-widest text-rose-400">Driver Confidence</span>
                <h2 className="mt-2 text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                  Know before you go.
                </h2>
                <div className="mt-8 grid gap-4">
                  {trustSignals.map(({ Icon, value, label }) => (
                    <div key={label} className="flex items-center justify-between rounded-2xl bg-slate-950/80 p-5 border border-slate-800/80 shadow-md">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
                        <p className="mt-1 text-2xl font-black text-white tracking-tight">{value}</p>
                      </div>
                      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                        <Icon size={22} />
                      </span>
>>>>>>> origin/devops
                    </div>
                  ))}
                </div>
              </motion.div>
<<<<<<< HEAD

              <motion.div {...reveal} className="grid gap-3 sm:grid-cols-2">
                {stats.map(({ Icon, value, label }) => (
                  <div key={label} className="rounded-2xl border border-line bg-white p-5 shadow-card">
                    <Icon size={20} className="text-brand-600" />
                    <p className="mt-6 font-display text-4xl font-semibold tracking-tight">{value}</p>
                    <p className="mt-1.5 text-xs font-bold uppercase tracking-[0.14em] text-ink-400">{label}</p>
                  </div>
                ))}
              </motion.div>
=======
            </div>
          </section>

          {/* Combined Buyer/Seller Host Banner */}
          <section className="bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950/80 px-6 py-16 sm:px-10 lg:px-14 border-t border-slate-800/80 text-white w-full">
            <div className="w-full flex flex-col lg:flex-row items-center justify-between gap-8">
              <div className="max-w-2xl space-y-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-widest text-teal-400">
                  <Store size={14} /> Partner & Earn
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                  Have an empty garage, driveway, or commercial space?
                </h2>
                <p className="text-slate-300 text-sm sm:text-base font-medium leading-relaxed">
                  Join hundreds of space owners earning steady passive income by listing their parking slots on ParkYourVehicle.
                </p>
              </div>

              <div className="flex flex-wrap gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-teal-500 px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-teal-500/20 hover:bg-teal-400 transition hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Store size={18} />
                  <span>List Your Space</span>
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
                Intelligent parking discovery, real-time booking, and entrance guidance for everyday urban trips.
              </p>
            </div>

            {/* Navigation */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                Navigation
              </h3>
              <div className="mt-4 space-y-2.5 text-xs font-semibold">
                <button
                  onClick={() => navigate('/find')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Find Parking
                </button>
                <button
                  onClick={() => navigate('/blogs')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Blog & Guides
                </button>
                <button
                  onClick={() => navigate('/help')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Help & Support
                </button>
                <button
                  onClick={() => navigate('/terms')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Terms & Conditions
                </button>
              </div>
>>>>>>> origin/devops
            </div>
          </section>

<<<<<<< HEAD
          {/* ── Platform services — flat dark section, single brand accent only ── */}
          <section className="relative overflow-hidden bg-ink py-20 text-white sm:py-24 px-4 sm:px-6 lg:px-10 border-y border-white/5">
            <div className="pointer-events-none absolute -top-40 left-1/4 h-[420px] w-[420px] rounded-full bg-brand-500/12 blur-[130px]" />

            <div className="relative mx-auto max-w-[1180px]">
              <motion.div {...reveal} className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-400">Platform services</p>
                  <h2 className="mt-3 max-w-2xl font-display text-[clamp(1.9rem,4vw,3.2rem)] font-semibold leading-tight tracking-tight">
                    Built for drivers who don't want to circle the block.
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={openSearch}
                  className="group inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-sm font-bold text-white shadow-[0_16px_40px_-10px_rgba(226,55,68,0.55)] transition hover:bg-brand-600"
                >
                  Explore spaces
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                </button>
              </motion.div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {services.map(({ id, title, description, Icon }, index) => (
                  <motion.button
                    key={id}
                    type="button"
                    onClick={openSearch}
                    initial={{ opacity: 0, y: reduceMotion ? 0 : 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: index * 0.05, duration: 0.5, ease: EASE }}
                    className="group relative text-left rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition-colors duration-200 hover:border-brand-500/40 hover:bg-white/[0.05]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/12 text-brand-400">
                      <Icon size={20} />
                    </div>

                    <h3 className="mt-5 text-base font-bold text-white">
                      {title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-white/45">
                      {description}
                    </p>

                    <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-brand-400 opacity-0 transition-opacity group-hover:opacity-100">
                      <span>Learn more</span>
                      <ArrowRight size={13} />
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          </section>

          {/* ── Offers + trust signals ──────────────────────────────────── */}
          <section className="grid gap-0 bg-white lg:grid-cols-2">
            <motion.button
              type="button"
              onClick={openSearch}
              {...reveal}
              className="group relative min-h-[380px] overflow-hidden bg-ink text-left"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeBanner}
                  src={offerBanners[activeBanner]}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  loading="lazy"
                  decoding="async"
                  initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: EASE }}
                />
              </AnimatePresence>
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,19,22,0.88),rgba(18,19,22,0.45),rgba(18,19,22,0.05))]" />
              <div className="relative flex min-h-[380px] flex-col justify-between p-7 sm:p-10">
                <span className="w-fit rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                  Limited offers
                </span>
                <div>
                  <h2 className="max-w-md font-display text-[clamp(2rem,4.4vw,3.6rem)] font-semibold leading-[0.98] tracking-tight text-white">
                    Park closer. Pay smarter.
                  </h2>
                  <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-white/70 transition group-hover:gap-3.5">
                    See offers <ArrowRight size={15} />
                  </span>
                </div>
              </div>
            </motion.button>

            <div className="flex items-center bg-paper px-4 py-14 sm:px-6 lg:px-10">
              <motion.div {...reveal} className="mx-auto max-w-xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-600">Driver confidence</p>
                <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,3.2rem)] font-semibold leading-tight tracking-tight">
                  Know before you go.
                </h2>
                <div className="mt-7 grid gap-2.5">
                  {trustSignals.map(({ Icon, value, label }) => (
                    <div key={label} className="flex items-center justify-between rounded-xl border border-line bg-white p-4 shadow-card">
                      <div>
                        <p className="text-xs font-semibold text-ink-400">{label}</p>
                        <p className="mt-0.5 text-2xl font-semibold tracking-tight">{value}</p>
                      </div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-white">
                        <Icon size={19} />
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>

          {/* ── Download app ────────────────────────────────────────────── */}
          <section className="relative overflow-hidden bg-ink px-4 py-20 text-white sm:px-6 sm:py-24 lg:px-10">
            <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-brand-500/14 blur-[120px]" />
            <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-brand-500/10 blur-[100px]" />

            <motion.div
              {...reveal}
              className="relative mx-auto grid max-w-[1180px] items-center gap-14 lg:grid-cols-2"
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-400">
                  Now on mobile
                </p>
                <h2 className="mt-3 font-display text-[clamp(2rem,4.6vw,3.8rem)] font-semibold leading-[1.02] tracking-tight">
                  Manage your<br />parking easily
                </h2>
                <p className="mt-4 max-w-md text-base leading-7 text-white/55">
                  Track bookings, earnings &amp; availability — all from your pocket.
                  Available free on Android and iOS.
                </p>

                <div className="mt-7 flex flex-wrap gap-2.5">
                  {['Live slot updates', 'Instant booking', 'Digital payments', 'Walk-in support'].map((f) => (
                    <span
                      key={f}
                      className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-white/70"
                    >
                      <CheckCircle2 size={13} className="text-brand-400" />
                      {f}
                    </span>
                  ))}
                </div>

                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <a
                    href="https://play.google.com/store/apps/details?id=com.slog.parkyourvehicle"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 transition hover:bg-white/[0.08]"
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6 flex-shrink-0" fill="none">
                      <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335"/>
                      <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04"/>
                      <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853"/>
                      <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4"/>
                    </svg>
                    <div>
                      <p className="text-[10px] font-medium text-white/45">Get it on</p>
                      <p className="text-sm font-bold text-white leading-tight">Google Play</p>
                    </div>
                  </a>

                  <a
                    href="https://apps.apple.com/in/app/parkyourvehicle-seller/id6765592999"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 transition hover:bg-white/[0.08]"
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6 flex-shrink-0 text-white" fill="currentColor">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                    </svg>
                    <div>
                      <p className="text-[10px] font-medium text-white/45">Download on the</p>
                      <p className="text-sm font-bold text-white leading-tight">App Store</p>
                    </div>
                  </a>
                </div>
              </div>

              {/* Phone mockup — unchanged content, cleaned surrounding chrome */}
              <div className="flex justify-center lg:justify-end">
                <div className="relative" style={{ perspective: '1000px' }}>
                  <div className="absolute inset-0 -z-10 scale-75 rounded-[52px] bg-brand-500/25 blur-3xl" />

                  <div
                    className="relative overflow-hidden rounded-[44px] shadow-[0_40px_80px_rgba(0,0,0,0.6)]"
                    style={{
                      width: 260,
                      height: 530,
                      background: '#111',
                      border: '8px solid #2a2a2a',
                      boxShadow: '0 0 0 1px #3a3a3a, 0 40px 80px rgba(0,0,0,0.7)',
                    }}
                  >
                    <div className="absolute top-0 left-1/2 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-[#111]" />

                    <div className="h-full w-full overflow-hidden" style={{ background: '#f5f5f5' }}>
                      <div
                        className="relative flex flex-col justify-end px-4 pb-5 pt-10"
                        style={{
                          background: 'linear-gradient(160deg, #E23744 0%, #a8232d 100%)',
                          height: '42%',
                        }}
                      >
                        <div className="absolute top-4 right-4 h-20 w-20 rounded-full opacity-20" style={{ background: 'rgba(255,255,255,0.25)' }} />
                        <div className="absolute top-12 right-12 h-10 w-10 rounded-full opacity-10" style={{ background: 'rgba(255,255,255,0.4)' }} />

                        <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
                          <div className="h-3 w-3 rounded-sm bg-white/80" />
                          <span className="text-[9px] font-bold text-white">Buyer</span>
                        </div>

                        <div className="mb-2 flex items-center gap-2">
                          <img src={appLogo} alt="logo" className="h-7 w-7 rounded-lg object-contain" loading="lazy" decoding="async" />
                          <span className="text-[11px] font-black text-white">ParkYourVehicle</span>
                        </div>

                        <p className="text-[15px] font-black leading-tight text-white">
                          Manage Your<br />Parking Spaces
                        </p>
                        <p className="mt-1 text-[8px] font-medium text-white/70">
                          Track bookings, earnings &amp; availability
                        </p>
                      </div>

                      <div className="flex flex-col gap-2.5 px-3 pt-3">
                        <div className="rounded-2xl p-3" style={{ background: '#1C1C2E' }}>
                          <p className="text-[7px] font-bold uppercase tracking-wider text-[#E23744]">Instant Booking</p>
                          <p className="mt-0.5 text-[12px] font-black text-white">Walk-In Parking</p>
                          <p className="text-[7px] text-white/50">Book a slot directly for your walk-in customer</p>
                          <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#E23744] px-3 py-1.5">
                            <span className="text-[8px] font-bold text-white">Book Now</span>
                            <ArrowRight size={8} className="text-white" />
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[10px] font-black text-[#1C1C2E]">Quick Actions</span>
                          <span className="text-[8px] font-semibold text-gray-400">See all ›</span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {[icoBookParking, icoMyVehicles, icoTicket, icoProfile].map((src, i) => (
                            <div key={i} className="flex flex-col items-center gap-1">
                              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100">
                                <img src={src} alt="" className="h-5 w-5 object-contain" loading="lazy" decoding="async" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="absolute right-[-10px] top-[120px] h-14 w-[4px] rounded-r-full bg-[#2a2a2a]" />
                    <div className="absolute left-[-10px] top-[100px] h-10 w-[4px] rounded-l-full bg-[#2a2a2a]" />
                    <div className="absolute left-[-10px] top-[118px] h-10 w-[4px] rounded-l-full bg-[#2a2a2a]" />
                  </div>
                </div>
              </div>
            </motion.div>
          </section>
        </main>

        {/* ── Footer ───────────────────────────────────────────────────── */}
        <footer className="w-full bg-paper border-t border-line px-4 sm:px-6 lg:px-10 py-14">
          <div className="mx-auto w-full max-w-[1180px] grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
            <div>
              <div className="flex items-center gap-3">
                <img
                  src={appLogo}
                  alt="ParkYourVehicle"
                  className="h-10 w-10 rounded-xl object-contain"
                  loading="lazy"
                  decoding="async"
                />
                <span className="text-lg font-bold tracking-tight text-ink">
                  ParkYourVehicle
                </span>
              </div>

              <p className="mt-5 max-w-sm text-sm leading-6 text-ink-400">
                Intelligent parking discovery, booking, and navigation for everyday city trips.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-ink-400">
                Navigation
              </h3>
              <div className="mt-5 space-y-3 text-sm">
                <button onClick={() => navigate('/blogs')} className="block font-medium text-ink-600 hover:text-brand-600 transition-colors">
                  Blog &amp; guides
                </button>
                <button onClick={openWidget} className="block font-medium text-ink-600 hover:text-brand-600 transition-colors">
                  Help &amp; support
                </button>
                <button onClick={() => navigate('/terms')} className="block font-medium text-ink-600 hover:text-brand-600 transition-colors">
                  Terms &amp; conditions
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-ink-400">
                Account
              </h3>
              <div className="mt-5 space-y-3 text-sm">
                <button onClick={() => navigate('/favorite')} className="block font-medium text-ink-600 hover:text-brand-600 transition-colors">
                  Favorites
                </button>
                <button onClick={() => navigate('/profileuser')} className="block font-medium text-ink-600 hover:text-brand-600 transition-colors">
                  Profile
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-ink-400">
                Newsletter
              </h3>
              <p className="mt-5 text-sm leading-6 text-ink-400">
                Get parking updates and city mobility insights.
              </p>
              <div className="mt-5 flex items-center rounded-xl border border-line bg-white p-1.5 focus-within:ring-2 focus-within:ring-brand-500/20">
                <input
                  type="email"
                  placeholder="Enter your email"
                  className="flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-ink-400/70"
                />
                <button className="flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-500">
                  Subscribe
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-12 max-w-[1180px] border-t border-line pt-6 text-center text-xs text-ink-400">
=======
            {/* Account */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                Account
              </h3>
              <div className="mt-4 space-y-2.5 text-xs font-semibold">
                <button
                  onClick={() => navigate('/bookings')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  My Bookings
                </button>
                <button
                  onClick={() => navigate('/favorite')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Favorites
                </button>
                <button
                  onClick={() => navigate('/profileuser')}
                  className="block text-slate-300 hover:text-rose-400 transition-colors text-left"
                >
                  Profile
                </button>
              </div>
            </div>

            {/* Newsletter */}
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                Newsletter
              </h3>
              <p className="mt-4 text-xs text-slate-400 leading-relaxed font-medium">
                Get parking updates and city mobility insights directly to your inbox.
              </p>
              <form onSubmit={(e) => { e.preventDefault(); alert('Subscribed to newsletter!'); }} className="mt-4 flex items-center rounded-2xl border border-slate-800 bg-slate-900 p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-rose-500/50">
                <input
                  type="email"
                  placeholder="Enter your email"
                  required
                  className="flex-1 bg-transparent px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 font-medium"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs font-black text-white transition hover:opacity-90 shadow-md shadow-rose-600/20"
                >
                  <span>Subscribe</span>
                  <ArrowRight size={14} />
                </button>
              </form>
            </div>
          </div>

          {/* Bottom */}
          <div className="w-full mt-12 border-t border-slate-800/80 pt-6 text-center text-xs font-semibold text-slate-500">
>>>>>>> origin/devops
            © {new Date().getFullYear()} ParkYourVehicle. All rights reserved.
          </div>
        </footer>

<<<<<<< HEAD
        <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
        <PassesOverlay isOpen={isPassesOpen} onClose={() => setIsPassesOpen(false)} />

        {showRecommendationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-ink/55" onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }} />
            <div className="relative z-10 w-[min(680px,96%)] rounded-2xl bg-white p-6 shadow-panel border border-line">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-ink">Recommended for you</h3>
                  <p className="text-sm text-ink-400">Book again at your recent parking</p>
                </div>
                <button
                  onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }}
                  className="ml-4 grid h-9 w-9 place-items-center rounded-full text-ink-400 hover:bg-ink/[0.05] hover:text-ink transition-colors"
=======

        {showRecommendationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }} />
            <div className="relative z-60 w-[min(720px,96%)] rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold">Recommended for you</h3>
                  <p className="text-sm text-gray-600">Book again at your recent parking</p>
                </div>
                <button
                  onClick={() => { recommendationsDismissed.current = true; setShowRecommendationModal(false); }}
                  className="ml-4 rounded-full bg-gray-100 p-2 text-gray-700 hover:bg-gray-200"
>>>>>>> origin/devops
                  aria-label="Close recommendations"
                >
                  ×
                </button>
              </div>

              <div className="mt-4 space-y-3 max-h-[60vh] overflow-auto">
                {recommendation ? (
<<<<<<< HEAD
                  <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ink truncate">{recommendation.title}</div>
                      <div className="mt-1 text-xs text-ink-400 truncate">{recommendation.address ?? 'Recent parking location'}</div>
                      {recommendation.recommendationText ? (
                        <p className="mt-2 text-sm text-ink-600">{recommendation.recommendationText}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        {typeof recommendation.rating === 'number' && recommendation.rating > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-signal-limited/10 px-2 py-1 text-xs font-semibold text-signal-limited">⭐ {Number(recommendation.rating).toFixed(1)}</span>
                        ) : null}
                        {recommendation.lastPricePaid ? (
                          <span className="text-xs font-bold text-brand-600">₹{Math.round(recommendation.lastPricePaid)} paid</span>
=======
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
>>>>>>> origin/devops
                        ) : null}
                      </div>
                    </div>
                    <div className="flex-shrink-0 self-start">
<<<<<<< HEAD
                      <button onClick={() => handleBookNow(recommendation.parkingSpaceId)} className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600 transition-colors">Book</button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-line p-4 text-sm text-ink-400">
=======
                      <button onClick={() => handleBookNow(recommendation.parkingSpaceId)} className="rounded-md bg-[#ff3b30] px-4 py-2 text-xs font-bold text-black">Book</button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-200 p-4 text-sm text-gray-500">
>>>>>>> origin/devops
                    No recommendation available right now.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
<<<<<<< HEAD
=======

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

                <h3 className="text-[18px] font-black text-slate-800 tracking-tight">Identity Verification Required</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 font-semibold max-w-sm">
                  Verify your identity using your government authorized Driving License or DigiLocker account to ensure hassle-free bookings.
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
                  Verify KYC Now
                </button>
                <button
                  type="button"
                  onClick={() => setShowKycPrompt(false)}
                  className="w-full h-11 bg-slate-50 hover:bg-slate-100 text-slate-600 font-extrabold text-xs rounded-xl flex items-center justify-center transition active:scale-[0.98] border border-slate-200"
                >
                  Remind Me Later
                </button>
              </div>
            </div>
          </div>
        )}
>>>>>>> origin/devops
      </div>
    </>
  );
}
