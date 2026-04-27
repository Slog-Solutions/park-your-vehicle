import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Sparkles,
  Star,
  TimerReset,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { GeocodingResult } from '../utils/geocoding';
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
import feature2 from '../assest/feature2.jpg';
import feature3 from '../assest/feature3.jpg';
import feature4 from '../assest/feature4.jpg';
import feature5 from '../assest/feature5.jpg';

import offerBanner1 from '../assest/offer_banner.png';
import offerBanner2 from '../assest/offer_banner2.png';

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
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPassesOpen, setIsPassesOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeBanner, setActiveBanner] = useState(0);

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
    setIsSearchOpen(true);
    onProceed?.();
  }, [onProceed]);

  const quickActions = useMemo(
    () => [
      { icon: icoBookParking, label: 'Book', action: openSearch },
      { icon: icoKyc, label: 'KYC', action: () => navigate('/kyc') },
      { icon: icoCurrentLoc, label: 'Nearby', action: () => navigate('/', { replace: true, state: { showHome: true, nearby: true } }) },
      { icon: icoOffers, label: 'Offers', action: openSearch },
      { icon: icoMyVehicles, label: 'Vehicles', action: () => navigate('/check-vehicle') },
      { icon: icoTicket, label: 'Passes', action: () => setIsPassesOpen(true) },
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

  return (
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
                <Sparkles size={14} className="text-[#ffcc32]" />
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
                  className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-lg bg-[#ffcc32] px-6 text-sm font-extrabold text-black shadow-[0_22px_55px_rgba(0,0,0,0.3)] transition hover:-translate-y-0.5 hover:bg-white"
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
              className="hidden border border-white/14 bg-black/28 p-4 backdrop-blur-xl lg:block"
            >
              <div className="flex items-center justify-between border-b border-white/12 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ffcc32]">Recommended</p>
                  <h2 className="mt-1 text-2xl font-semibold">{activeArea.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={openSearch}
                  className="grid h-11 w-11 place-items-center rounded-lg bg-white text-black transition hover:bg-[#ffcc32]"
                  aria-label="Open recommended parking"
                >
                  <Navigation2 size={18} />
                </button>
              </div>
              <div className="mt-4 overflow-hidden rounded-lg bg-black">
                <img src={activeArea.imageUrl} alt={activeArea.title} className="h-[300px] w-full object-cover" />
              </div>
              <p className="mt-4 text-sm leading-6 text-white/70">{activeArea.description}</p>
              <div className="mt-5 grid grid-cols-3 gap-3">
                {trustSignals.map(({ Icon, value, label }) => (
                  <div key={label} className="border border-white/10 bg-white/8 p-3">
                    <Icon size={17} className="text-[#ffcc32]" />
                    <p className="mt-3 text-lg font-bold">{value}</p>
                    <p className="mt-1 text-[11px] leading-4 text-white/54">{label}</p>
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

          <motion.div {...reveal} className="mx-auto mt-4 grid max-w-[1220px] gap-3 sm:grid-cols-4 lg:grid-cols-8">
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
                  <img src={item.icon} alt="" className="h-7 w-7 object-contain" />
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
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ffcc32]">Services</p>
                <h2 className="mt-3 max-w-4xl text-[clamp(2.3rem,5vw,5rem)] font-semibold leading-none tracking-normal">
                  Built for drivers who do not want to circle the block.
                </h2>
              </div>
              <button
                type="button"
                onClick={openSearch}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-bold text-black transition hover:bg-[#ffcc32]"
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
                    <img src={imageUrl} alt={title} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-95" />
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


        <section className="bg-[#171717] px-4 py-20 text-white sm:px-6 sm:py-24 lg:px-10">
          <motion.div {...reveal} className="mx-auto grid max-w-[1220px] gap-10 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ffcc32]">Ready when you are</p>
              <h2 className="mt-3 text-[clamp(2.6rem,6vw,6.4rem)] font-semibold leading-none tracking-normal">
                Find your spot. Start now.
              </h2>
              <p className="mt-6 max-w-xl text-lg leading-8 text-white/62">
                Open the map, choose a verified space, and make parking the easiest part of the journey.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={openSearch}
                  className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-lg bg-[#ffcc32] px-6 text-sm font-extrabold text-black transition hover:bg-white"
                >
                  Search parking
                  <ArrowRight size={17} className="transition group-hover:translate-x-1" />
                </button>
                
              </div>
            </div>

            <div className="grid gap-3">
              {['Verified hosts', 'Live slot status', 'Secure digital payments'].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.06] p-5">
                  <CheckCircle2 size={22} className="shrink-0 text-[#ffcc32]" />
                  <span className="font-bold text-white/82">{item}</span>
                </div>
              ))}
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
          onClick={() => navigate('/help')}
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
    </div>
  );
}
