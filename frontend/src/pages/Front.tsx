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
  ShieldAlert,
  Sparkles,
  Star,
  TimerReset,
  Receipt,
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
      { icon: icoRate, label: 'Ratings', action: openSearch },
      { icon: icoProfile, label: 'Profile', action: () => navigate('/profileuser') },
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
    <div
      className="min-h-screen overflow-x-hidden bg-[#f5f3ee] text-[#171717]"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" }}
    >
      <section className="relative min-h-[92vh] overflow-hidden bg-[#111111] text-white">
        <AnimatePresence mode="wait">
          <motion.img
            key={activeSlide}
            src={heroSlides[activeSlide].url}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            fetchpriority={activeSlide === 0 ? 'high' : 'auto'}
            loading="eager"
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 1.05 }}
            animate={{ opacity: 0.66, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: EASE }}
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.78),rgba(0,0,0,0.38),rgba(0,0,0,0.22))]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.34),rgba(0,0,0,0.08),rgba(0,0,0,0.82))]" />

        <div className="relative flex min-h-[420px] flex-col justify-between p-7 sm:p-10">
          

          <div className="grid flex-1 items-center gap-10 py-14 lg:grid-cols-[minmax(0,1.05fr)_460px]">
            <div className="max-w-4xl">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.62, ease: EASE }}
                className="mb-6 inline-flex items-center gap-2 rounded-lg border border-white/18 bg-white/10 px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] text-white/86 backdrop-blur"
              >
                <Sparkles size={14} className="text-[#ff3232]" />
                Smart city parking
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: reduceMotion ? 0 : 34 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, delay: 0.08, ease: EASE }}
                className="max-w-5xl text-[clamp(3.4rem,8vw,8.2rem)] font-semibold leading-[0.91] tracking-normal"
              >
                Park faster.
                <br />
                Arrive calmer.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: reduceMotion ? 0 : 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.72, delay: 0.18, ease: EASE }}
                className="mt-7 max-w-2xl text-lg leading-8 text-white/74 sm:text-xl"
              >
                Find verified parking near your destination, book a live space, and follow guidance to the right entrance.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.72, delay: 0.3, ease: EASE }}
                className="mt-9 flex flex-col gap-3 sm:flex-row"
              >
                <button
                  type="button"
                  onClick={openSearch}
                  className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-lg bg-[#ff3232d8] px-6 text-sm font-extrabold text-black shadow-[0_22px_55px_rgba(0,0,0,0.3)] transition hover:-translate-y-0.5 hover:bg-white"
                >
                  Find parking
                  <ArrowRight size={18} className="transition group-hover:translate-x-1" />
                </button>

              </motion.div>
            </div>

            <motion.aside
              initial={{ opacity: 0, x: reduceMotion ? 0 : 32 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.16, ease: EASE }}
              className="hidden rounded-2xl border border-white/14 bg-black/28 p-4 backdrop-blur-xl lg:block"
            >
              <>
                <div className="flex items-center justify-between border-b border-white/12 pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ff3232]">Recommended</p>
                    <h2 className="mt-1 text-2xl font-semibold">{activeArea.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={openSearch}
                    className="grid h-11 w-11 place-items-center rounded-lg bg-white text-black transition hover:bg-[#ff3232]"
                    aria-label="Open recommended parking"
                  >
                    <Navigation2 size={18} />
                  </button>
                </div>
                <div className="mt-4 overflow-hidden rounded-lg bg-black">
                  <img src={activeArea.imageUrl} alt={activeArea.title} className="h-[300px] w-full object-cover" loading="lazy" decoding="async" />
                </div>
                <p className="mt-4 text-sm leading-6 text-white/70">{activeArea.description}</p>
                <div className="mt-5 grid grid-cols-3 gap-3">
                  {trustSignals.map(({ Icon, value, label }) => (
                    <div key={label} className="border border-white/10 bg-white/8 p-3">
                      <Icon size={17} className="text-[#ff3232]" />
                      <p className="mt-3 text-lg font-bold">{value}</p>
                      <p className="mt-1 text-[11px] leading-4 text-white/54">{label}</p>
                    </div>
                  ))}
                </div>
              </>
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
                  className={`h-2 rounded-full transition-all ${
                    index === activeSlide ? 'w-10 bg-[#ffcc32]' : 'w-2 bg-white/42 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
            <p className="hidden max-w-md text-right text-sm font-medium text-white/58 md:block">
              {heroSlides[activeSlide].title}: {heroSlides[activeSlide].subtitle}
            </p>
          </div>
        </div>
      </section>

      <main>
        <section className="relative z-20 -mt-9 px-4 sm:px-6 lg:px-10">
          <motion.button
            type="button"
            onClick={openSearch}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.32, ease: EASE }}
            className="group mx-auto flex w-full max-w-[1220px] items-center gap-4 rounded-lg bg-white p-3 text-left shadow-[0_24px_70px_rgba(23,23,23,0.18)] ring-1 ring-black/5 transition hover:-translate-y-0.5"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#f0f0ef] text-black sm:h-14 sm:w-14">
              <Search size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold uppercase tracking-[0.18em] text-[#d9342b]">Where to?</span>
              <span className="mt-1 block truncate text-lg font-extrabold text-black sm:text-2xl">
                Search destination, landmark, or parking area
              </span>
            </span>
            <span className="hidden h-12 items-center gap-2 rounded-lg bg-black px-5 text-sm font-bold text-white transition group-hover:bg-[#d9342b] sm:inline-flex">
              Open map
              <ArrowRight size={16} />
            </span>
          </motion.button>

          <motion.div {...reveal} className="mx-auto mt-4 grid max-w-[1220px] gap-3 sm:grid-cols-4 lg:grid-cols-9">
            {quickActions.map((item, index) => (
              <motion.button
                key={item.label}
                type="button"
                onClick={item.action}
                initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.035, duration: 0.42, ease: EASE }}
                whileHover={{ y: reduceMotion ? 0 : -3 }}
                whileTap={{ scale: 0.98 }}
                className="flex min-h-[96px] flex-col items-center justify-center gap-3 rounded-lg bg-white p-4 text-center shadow-sm ring-1 ring-black/5 transition hover:shadow-xl hover:shadow-black/[0.07]"
              >
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-[#f5f3ee]">
                  {typeof item.icon === 'string' ? (
                    <img src={item.icon} alt="" className="h-7 w-7 object-contain" loading="lazy" decoding="async" />
                  ) : (
                    <item.icon className="h-6 w-6 text-emerald-650" />
                  )}
                </span>
                <span className="text-sm font-bold text-black/78">{item.label}</span>
              </motion.button>
            ))}
          </motion.div>
        </section>

        <section className="px-4 py-20 sm:px-6 sm:py-24 lg:px-10">
          <div className="relative flex min-h-[420px] flex-col justify-between p-7 sm:p-10">
            <motion.div {...reveal}>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">How it works</p>
              <h2 className="mt-3 text-[clamp(2.3rem,5vw,5rem)] font-semibold leading-none tracking-normal">
                The last mile of the drive, handled.
              </h2>
              <p className="mt-6 max-w-lg text-lg leading-8 text-black/58">
                The front door opens directly into the parking workflow: search, compare, reserve, and move.
              </p>
              <div className="mt-8 space-y-3">
                {steps.map((step, index) => (
                  <div key={step} className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black text-sm font-bold text-white">
                      {index + 1}
                    </span>
                    <span className="font-bold text-black/80">{step}</span>
                  </div>
                ))}
              </div>
            </motion.div>

            <motion.div {...reveal} className="grid gap-3 sm:grid-cols-2">
              {stats.map(({ Icon, value, label }) => (
                <div key={label} className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5">
                  <Icon size={25} className="text-[#d9342b]" />
                  <p className="mt-8 text-5xl font-semibold tracking-normal">{value}</p>
                  <p className="mt-2 text-sm font-bold uppercase tracking-[0.16em] text-black/42">{label}</p>
                </div>
              ))}
            </motion.div>
          </div>
        </section>

        <section className="bg-[#171717] py-20 text-white sm:py-24">
          <div className="relative flex min-h-[420px] flex-col justify-between p-7 sm:p-10">
            <motion.div {...reveal} className="mb-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">Services</p>
                <h2 className="mt-3 max-w-4xl text-[clamp(2.3rem,5vw,5rem)] font-semibold leading-none tracking-normal">
                  Built for drivers who do not want to circle the block.
                </h2>
              </div>
              <button
                type="button"
                onClick={openSearch}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-bold text-black transition hover:bg-[#ff3232]"
              >
                Explore spaces
                <ArrowRight size={16} />
              </button>
            </motion.div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {services.map(({ id, imageUrl, title, description, Icon }, index) => (
                <motion.button
                  key={id}
                  type="button"
                  onClick={openSearch}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.045, duration: 0.52, ease: EASE }}
                  className="group overflow-hidden rounded-lg bg-white/[0.06] text-left ring-1 ring-white/10 transition hover:-translate-y-1 hover:bg-white/[0.1]"
                >
                  <div className="relative h-48 overflow-hidden">
                    <img src={imageUrl} alt={title} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-95" loading="lazy" decoding="async" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#171717] to-transparent" />
                    <span className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-lg bg-white text-black">
                      <Icon size={21} />
                    </span>
                  </div>
                  <div className="p-5">
                    <h3 className="text-xl font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-white/58">{description}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-0 bg-white lg:grid-cols-2">
          <motion.button
            type="button"
            onClick={openSearch}
            {...reveal}
            className="group relative min-h-[420px] overflow-hidden bg-black text-left"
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
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.82),rgba(0,0,0,0.42),rgba(0,0,0,0.05))]" />
            <div className="relative flex min-h-[420px] flex-col justify-between p-7 sm:p-10">
              <span className="w-fit rounded-lg bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.18em] text-black">
                Limited offers
              </span>
              <div>
                <h2 className="max-w-md text-[clamp(2.4rem,5vw,5.2rem)] font-semibold leading-[0.96] tracking-normal text-white">
                  Park closer. Pay smarter.
                </h2>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-white/76 transition group-hover:gap-4">
                  See offers <ArrowRight size={16} />
                </span>
              </div>
            </div>
          </motion.button>

          <div className="flex items-center bg-[#f5f3ee] px-4 py-16 sm:px-6 lg:px-10">
            <motion.div {...reveal} className="mx-auto max-w-xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">Driver confidence</p>
              <h2 className="mt-3 text-[clamp(2.2rem,5vw,4.8rem)] font-semibold leading-none tracking-normal">
                Know before you go.
              </h2>
              <div className="mt-8 grid gap-3">
                {trustSignals.map(({ Icon, value, label }) => (
                  <div key={label} className="flex items-center justify-between rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5">
                    <div>
                      <p className="text-sm font-semibold text-black/48">{label}</p>
                      <p className="mt-1 text-3xl font-semibold tracking-normal">{value}</p>
                    </div>
                    <span className="grid h-12 w-12 place-items-center rounded-lg bg-black text-white">
                      <Icon size={22} />
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>


        {/* ── Download App Section ───────────────────────────────────────── */}
        <section className="relative overflow-hidden bg-[#171717] px-4 py-20 text-white sm:px-6 sm:py-28 lg:px-10">
          {/* background blobs */}
          <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-[#DC2626]/20 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-[#DC2626]/15 blur-[100px]" />

          <motion.div
            {...reveal}
            className="relative mx-auto grid max-w-[1220px] items-center gap-16 lg:grid-cols-2"
          >
            {/* ── Left: copy + badges ── */}
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#DC2626]">
                Now on Mobile
              </p>
              <h2 className="mt-3 text-[clamp(2.4rem,5.5vw,5.6rem)] font-semibold leading-none tracking-tight">
                Manage Your<br />Parking Easily
              </h2>
              <p className="mt-5 max-w-md text-lg leading-8 text-white/60">
                Track bookings, earnings &amp; availability — all from your pocket.
                Available free on Android and iOS.
              </p>

              {/* feature pills */}
              <div className="mt-8 flex flex-wrap gap-3">
                {['Live slot updates', 'Instant booking', 'Digital payments', 'Walk-in support'].map((f) => (
                  <span
                    key={f}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-semibold text-white/80"
                  >
                    <CheckCircle2 size={14} className="text-[#DC2626]" />
                    {f}
                  </span>
                ))}
              </div>

              {/* Store badges */}
              <div className="mt-10 flex flex-wrap items-center gap-4">
                {/* Google Play */}
                <a
                  href="https://play.google.com/store/apps/details?id=com.slog.parkyourvehicle"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-xl bg-white/[0.07] px-5 py-3.5 ring-1 ring-white/10 transition hover:bg-white/[0.13]"
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7 flex-shrink-0" fill="none">
                    <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335"/>
                    <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04"/>
                    <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853"/>
                    <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4"/>
                  </svg>
                  <div>
                    <p className="text-[10px] font-medium text-white/50">Get it on</p>
                    <p className="text-[15px] font-bold text-white leading-tight">Google Play</p>
                  </div>
                </a>

                {/* App Store */}
                <a
                  href="https://apps.apple.com/in/app/parkyourvehicle-seller/id6765592999"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-xl bg-white/[0.07] px-5 py-3.5 ring-1 ring-white/10 transition hover:bg-white/[0.13]"
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7 flex-shrink-0 text-white" fill="currentColor">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                  </svg>
                  <div>
                    <p className="text-[10px] font-medium text-white/50">Download on the</p>
                    <p className="text-[15px] font-bold text-white leading-tight">App Store</p>
                  </div>
                </a>
              </div>
            </div>

            {/* ── Right: phone mockup ── */}
            <div className="flex justify-center lg:justify-end">
              <div className="relative" style={{ perspective: '1000px' }}>
                {/* Glow behind phone */}
                <div className="absolute inset-0 -z-10 scale-75 rounded-[52px] bg-[#DC2626]/30 blur-3xl" />

                {/* Phone shell */}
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
                  {/* Notch */}
                  <div className="absolute top-0 left-1/2 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-[#111]" />

                  {/* Screen content — mirrors the Flutter app screenshot */}
                  <div className="h-full w-full overflow-hidden" style={{ background: '#f5f5f5' }}>
                    {/* Red hero area */}
                    <div
                      className="relative flex flex-col justify-end px-4 pb-5 pt-10"
                      style={{
                        background: 'linear-gradient(160deg, #DC2626 0%, #B91C1C 100%)',
                        height: '42%',
                      }}
                    >
                      {/* Decorative blobs */}
                      <div className="absolute top-4 right-4 h-20 w-20 rounded-full opacity-20" style={{ background: 'rgba(255,255,255,0.25)' }} />
                      <div className="absolute top-12 right-12 h-10 w-10 rounded-full opacity-10" style={{ background: 'rgba(255,255,255,0.4)' }} />

                      {/* Seller badge */}
                      <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
                        <div className="h-3 w-3 rounded-sm bg-white/80" />
                        <span className="text-[9px] font-bold text-white">Buyer</span>
                      </div>

                      {/* App logo */}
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

                    {/* White content area */}
                    <div className="flex flex-col gap-2.5 px-3 pt-3">
                      {/* Walk-in card */}
                      <div className="rounded-2xl p-3" style={{ background: '#1C1C2E' }}>
                        <p className="text-[7px] font-bold uppercase tracking-wider text-[#DC2626]">Instant Booking</p>
                        <p className="mt-0.5 text-[12px] font-black text-white">Walk-In Parking</p>
                        <p className="text-[7px] text-white/50">Book a slot directly for your walk-in customer</p>
                        <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-3 py-1.5">
                          <span className="text-[8px] font-bold text-white">Book Now</span>
                          <ArrowRight size={8} className="text-white" />
                        </div>
                      </div>

                      {/* Quick Actions label */}
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[10px] font-black text-[#1C1C2E]">Quick Actions</span>
                        <span className="text-[8px] font-semibold text-gray-400">See all ›</span>
                      </div>

                      {/* Icon grid */}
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
                </div>

                {/* Side button accents */}
                <div className="absolute right-[-10px] top-[120px] h-14 w-[4px] rounded-r-full bg-[#2a2a2a]" />
                <div className="absolute left-[-10px] top-[100px] h-10 w-[4px] rounded-l-full bg-[#2a2a2a]" />
                <div className="absolute left-[-10px] top-[118px] h-10 w-[4px] rounded-l-full bg-[#2a2a2a]" />
              </div>
            </div>
          </motion.div>
        </section>
      </main>

<footer className="w-full bg-[#f5f3ee] px-4 sm:px-6 lg:px-10 py-16">
  <div className="w-full grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">

    {/* Brand */}
    <div>
      <div className="flex items-center gap-3">
        <img
          src={appLogo}
          alt="ParkYourVehicle"
          className="h-11 w-11 rounded-xl object-contain shadow-sm"
          loading="lazy"
          decoding="async"
        />
        <span className="text-xl font-semibold tracking-tight text-black">
          ParkYourVehicle
        </span>
      </div>

      <p className="mt-5 max-w-sm text-sm leading-6 text-black/60">
        Intelligent parking discovery, booking, and navigation for everyday city trips.
      </p>
    </div>

    {/* Navigation */}
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-black/50">
        Navigation
      </h3>

      <div className="mt-5 space-y-3 text-sm">
        <button
          onClick={() => navigate('/blogs')}
          className="block text-black/60 hover:text-black transition"
        >
          Blog & Guides
        </button>
        <button
          onClick={openWidget}
          className="block text-black/60 hover:text-black transition"
        >
          Help & Support
        </button>
        <button
          onClick={() => navigate('/terms')}
          className="block text-black/60 hover:text-black transition"
        >
          Terms & Conditions
        </button>
      </div>
    </div>

    {/* Account */}
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-black/50">
        Account
      </h3>

      <div className="mt-5 space-y-3 text-sm">
        <button
          onClick={() => navigate('/favorite')}
          className="block text-black/60 hover:text-black transition"
        >
          Favorites
        </button>
        <button
          onClick={() => navigate('/profileuser')}
          className="block text-black/60 hover:text-black transition"
        >
          Profile
        </button>
      </div>
    </div>

    {/* Newsletter */}
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-black/50">
        Newsletter
      </h3>

      <p className="mt-5 text-sm text-black/60 leading-6">
        Get parking updates and city mobility insights.
      </p>

      <div className="mt-5 flex items-center rounded-xl border border-black/10 bg-white p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-black/10">
        <input
          type="email"
          placeholder="Enter your email"
          className="flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-black/40"
        />

        <button
          className="flex items-center gap-1 rounded-lg bg-black px-4 py-2 text-sm text-white transition hover:bg-[#d9342b]"
        >
          Subscribe
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  </div>

  {/* Bottom */}
          <div className="mx-auto mt-12 max-w-[1220px] border-t border-black/10 pt-6 text-center text-xs text-black/45">
          © {new Date().getFullYear()} ParkYourVehicle. All rights reserved.
        </div>
      
</footer>

      <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <PassesOverlay isOpen={isPassesOpen} onClose={() => setIsPassesOpen(false)} />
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
                    <button onClick={() => handleBookNow(recommendation.parkingSpaceId)} className="rounded-md bg-[#ff3b30] px-4 py-2 text-xs font-bold text-black">Book</button>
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
    </div>
    </>
  );
}
