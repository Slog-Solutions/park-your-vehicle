import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Car,
<<<<<<< HEAD
  CarFront,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  LocateFixed,
  MapPinned,
  Navigation,
  ParkingCircle,
=======
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPinned,
>>>>>>> origin/devops
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TimerReset,
  WalletCards,
  X,
<<<<<<< HEAD
=======
  Building2,
  CircleDollarSign,
  DoorOpen,
>>>>>>> origin/devops
} from "lucide-react";
import heroImage from "../assest/feature1.jpg";
import navigationImage from "../assest/navigation.jpg";
import easyBooking from "../assest/easy-booking.jpg";
import realTime from "../assest/real-time.jpg";
import securePark from "../assest/secure-parking.jpg";
import appLogo from "../assest/app_logo.png";
import icoBookParking from "../assest/book_parking.png";
import icoMyVehicles from "../assest/my_vehicles.png";
import icoTicket from "../assest/ticket.png";
import icoProfile from "../assest/profile.png";

<<<<<<< HEAD
const benefits = [
  { icon: LocateFixed, title: "Live Discovery", text: "Find open spaces, check hourly rates, and reserve before driving out." },
  { icon: ShieldCheck, title: "Verified Listings", text: "Park only in validated residential, commercial, or gated parking zones." },
  { icon: TimerReset, title: "Instant Access", text: "Passes, active digital receipts, and one-tap extensions in your pocket." },
];

const services = [
  { imageUrl: easyBooking, title: "Instant Hourly Slots", description: "Seamless reservation for short stops, errands, and meetings.", Icon: CalendarCheck },
  { imageUrl: realTime, title: "Live Occupancy Tracking", description: "Real-time updates to eliminate circling around busy areas.", Icon: MapPinned },
  { imageUrl: securePark, title: "Monthly Subscriptions", description: "Lock down reliable daily parking near your office or home.", Icon: WalletCards },
=======
const platformBenefits = [
  { icon: LocateFixed, title: "Live Driver Discovery", text: "Drivers find open spaces, check hourly rates, and reserve before leaving home.", role: "Driver" },
  { icon: CircleDollarSign, title: "Owner Passive Income", text: "Turn unused driveways, garages, or commercial lots into daily revenue.", role: "Partner" },
  { icon: ShieldCheck, title: "Verified Listings", text: "All spaces undergo verification for max safety and smooth parking experiences.", role: "All Users" },
  { icon: DoorOpen, title: "Walk-in & Digital Passes", text: "Sellers check in walk-in visitors while drivers use instant digital access passes.", role: "All Users" },
>>>>>>> origin/devops
];

export default function PublicLanding() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [appModal, setAppModal] = useState<{ isOpen: boolean; platform: 'google' | 'apple' }>({ isOpen: false, platform: 'google' });

  const reveal = (delay = 0) =>
    reduceMotion ? {} : { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5, delay } };

<<<<<<< HEAD
  const begin = () => navigate("/login");

  return (
    <main className="min-h-screen bg-[#0d1520] text-slate-900">


      <section className="relative overflow-hidden bg-gradient-to-b from-[#0d1520] via-[#111e2e] to-[#0d1520] px-5 pb-20 pt-14 text-white sm:px-8 sm:pt-20 lg:px-10 lg:pt-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <motion.div {...reveal()}>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1.5 text-xs font-bold text-teal-300">
              <Sparkles size={14} /> Next-Gen Urban Parking Platform
            </span>
            <h1 className="mt-5 text-4xl font-black tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              Park smarter. <span className="text-teal-400">Drive calmer.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              Discover open spaces, reserve slots in advance, and manage walk-in customers—all with real-time updates and effortless digital payments.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <button onClick={() => navigate("/register")} className="inline-flex items-center gap-2 rounded-2xl bg-teal-400 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-teal-400/20 transition hover:bg-teal-300">
                Get started free <ArrowRight size={17} />
              </button>
              <button onClick={() => navigate("/login")} className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                Sign in to workspace
              </button>
            </div>
          </motion.div>
=======
  const beginLogin = () => navigate("/login");
  const beginRegister = () => navigate("/register");

  return (
    <main className="min-h-screen bg-[#0d1520] text-slate-900">
      {/* Hero Section: Combined Buyer & Seller Theme */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0d1520] via-[#111e2e] to-[#0d1520] px-5 pb-20 pt-14 text-white sm:px-8 sm:pt-20 lg:px-14 lg:pt-24 w-full">
        <div className="w-full grid items-center gap-12 lg:grid-cols-2">
          <motion.div {...reveal()}>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-bold text-rose-300 backdrop-blur-md">
              <Sparkles size={14} className="text-rose-400 animate-pulse" />
              Unified Ecosystem for Drivers & Space Owners
            </div>
            <h1 className="mt-5 text-4xl font-black tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              Park smarter. <br />
              <span className="bg-gradient-to-r from-rose-400 via-amber-300 to-teal-400 bg-clip-text text-transparent">
                Monetize your space.
              </span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8 font-medium">
              Whether you are a driver searching for instant parking or a space owner ready to earn passive income, ParkYourVehicle connects you seamlessly.
            </p>

            {/* Dual CTA Buttons */}
            <div className="mt-8 flex flex-wrap gap-4">
              <button
                onClick={beginLogin}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 px-7 py-4 text-sm font-black text-white shadow-xl shadow-rose-600/30 transition hover:scale-[1.02] active:scale-[0.98]"
              >
                <Car size={18} />
                <span>Find & Book Parking</span>
                <ArrowRight size={16} />
              </button>
              <button
                onClick={beginRegister}
                className="inline-flex items-center gap-2.5 rounded-2xl border border-teal-500/40 bg-teal-500/10 px-7 py-4 text-sm font-black text-teal-300 transition hover:bg-teal-500/20 hover:scale-[1.02] active:scale-[0.98]"
              >
                <Store size={18} />
                <span>List Space & Start Earning</span>
              </button>
            </div>
          </motion.div>

>>>>>>> origin/devops
          <motion.div {...reveal(0.12)} className="relative">
            <div className="overflow-hidden rounded-3xl border border-white/10 shadow-2xl shadow-slate-950/50">
              <img src={heroImage} alt="Modern parking facility" className="h-[360px] w-full object-cover sm:h-[440px]" />
            </div>
          </motion.div>
        </div>
      </section>

<<<<<<< HEAD
      <section className="bg-slate-50 px-5 py-16 sm:px-8 sm:py-24 lg:px-10">
        <div className="mx-auto max-w-7xl text-center">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-teal-700">Why drivers choose us</p>
          <h2 className="mt-3 text-3xl font-black tracking-[-0.04em] text-slate-900 sm:text-5xl">Everything needed for effortless parking</h2>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">{benefits.map((benefit, index) => { const Icon = benefit.icon; return <motion.article key={benefit.title} {...reveal(0.08 * index)} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Icon size={22} /></span><h3 className="mt-5 text-lg font-black tracking-tight text-slate-900">{benefit.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{benefit.text}</p></motion.article> })}</div>
      </section>

      <section className="bg-[#171717] px-5 py-16 text-white sm:px-8 sm:py-24 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#ff3232]">Services</p><h2 className="mt-3 max-w-4xl text-3xl font-semibold leading-none tracking-tight sm:text-5xl">Built for drivers who do not want to circle the block.</h2></div><button onClick={begin} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-bold text-black transition hover:bg-[#ff3232]">Explore spaces <ArrowRight size={16} /></button></div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{services.map(({ imageUrl, title, description, Icon }, index) => <motion.button key={title} onClick={begin} {...reveal(index * .04)} className="group overflow-hidden rounded-lg bg-white/[.06] text-left ring-1 ring-white/10 transition hover:-translate-y-1 hover:bg-white/[.1]"><div className="relative h-48 overflow-hidden"><img src={imageUrl} alt={title} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-95" loading="lazy" /><div className="absolute inset-0 bg-gradient-to-t from-[#171717] to-transparent" /><span className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-lg bg-white text-black"><Icon size={21} /></span></div><div className="p-5"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-white/60">{description}</p></div></motion.button>)}</div>
        </div>
      </section>

      <section className="bg-slate-100/70"><div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:px-10 lg:py-20"><div className="overflow-hidden rounded-3xl shadow-xl shadow-slate-200"><img src={navigationImage} alt="Navigation for reaching a parking entrance" className="h-64 w-full object-cover sm:h-80" /></div><div><p className="text-xs font-black uppercase tracking-[.18em] text-teal-700">Built for trust</p><h2 className="mt-3 text-3xl font-black tracking-[-.04em] text-slate-900">A smooth arrival starts before you arrive.</h2><div className="mt-7 space-y-4">{[[ShieldCheck, "Verified spaces and clear details"], [WalletCards, "Secure payments with no surprises"], [BadgeCheck, "Support when you need it"]].map(([Icon, text]) => { const ItemIcon = Icon as typeof ShieldCheck; return <div key={text as string} className="flex items-center gap-3 text-sm font-bold text-slate-700"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-teal-700 shadow-sm"><ItemIcon size={18} /></span>{text as string}</div> })}</div><button onClick={begin} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-700">Create your account <ArrowRight size={16} /></button></div></div></section>

      <section className="relative overflow-hidden bg-[#171717] px-5 py-20 text-white sm:px-8 sm:py-28 lg:px-10">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#DC2626]/20 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-[#DC2626]/15 blur-[100px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#DC2626]">Now on Mobile</p>
            <h2 className="mt-3 text-4xl font-semibold leading-none tracking-tight sm:text-6xl">Manage Your<br />Parking Easily</h2>
            <p className="mt-5 max-w-md text-lg leading-8 text-white/60">Track bookings, earnings &amp; availability — all from your pocket. Available free on Android and iOS.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {["Live slot updates", "Instant booking", "Digital payments", "Walk-in support"].map((feature) => (
                <span key={feature} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[.06] px-4 py-2 text-sm font-semibold text-white/80">
                  <CheckCircle2 size={14} className="text-[#DC2626]" />{feature}
                </span>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setAppModal({ isOpen: true, platform: 'google' })}
                className="group flex items-center gap-3 rounded-xl bg-white/[0.07] px-5 py-3.5 ring-1 ring-white/10 transition hover:bg-white/[0.13] text-left cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-7 w-7 flex-shrink-0" fill="none">
=======
      {/* Dual Perspective Grid: Buyer (Driver) vs Seller (Host) */}
      <section className="bg-slate-900 px-5 py-16 text-white sm:px-8 sm:py-24 lg:px-14 w-full border-t border-slate-800">
        <div className="w-full text-center">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-400">Choose Your Platform Role</p>
          <h2 className="mt-3 text-3xl font-black tracking-[-0.04em] text-white sm:text-5xl">Built for Both Drivers & Space Owners</h2>
        </div>

        <div className="mt-12 grid gap-8 md:grid-cols-2 w-full">
          {/* Driver Card */}
          <motion.div {...reveal(0.08)} className="rounded-3xl border border-rose-500/20 bg-gradient-to-b from-slate-900 via-rose-950/20 to-slate-900 p-8 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <Car size={24} />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Buyer Platform</span>
                <h3 className="text-2xl font-black text-white">For Drivers & Commuters</h3>
              </div>
            </div>

            <ul className="mt-6 space-y-3.5 text-sm text-slate-300 font-medium">
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-rose-400 shrink-0" />
                <span>Search & reserve parking near work, home, or events</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-rose-400 shrink-0" />
                <span>Real-time slot availability & transparent hourly pricing</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-rose-400 shrink-0" />
                <span>Turn-by-turn map navigation directly to parking entrance</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-rose-400 shrink-0" />
                <span>Instant digital passes & cashless UPI/card payments</span>
              </li>
            </ul>

            <button
              onClick={beginLogin}
              className="mt-8 w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-rose-600 text-sm font-black text-white hover:bg-rose-500 transition shadow-lg shadow-rose-600/30"
            >
              <span>Explore Driver Portal</span>
              <ArrowRight size={16} />
            </button>
          </motion.div>

          {/* Partner Card */}
          <motion.div {...reveal(0.16)} className="rounded-3xl border border-teal-500/20 bg-gradient-to-b from-slate-900 via-teal-950/20 to-slate-900 p-8 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                <Store size={24} />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-teal-400">Seller Platform</span>
                <h3 className="text-2xl font-black text-white">For Space Owners & Hosts</h3>
              </div>
            </div>

            <ul className="mt-6 space-y-3.5 text-sm text-slate-300 font-medium">
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-teal-400 shrink-0" />
                <span>Monetize driveways, garages, residential or commercial lots</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-teal-400 shrink-0" />
                <span>Check in walk-in visitors with instant QR receipts</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-teal-400 shrink-0" />
                <span>Set custom hourly or monthly subscription rates</span>
              </li>
              <li className="flex items-center gap-3">
                <CheckCircle2 size={16} className="text-teal-400 shrink-0" />
                <span>Track daily earnings and receive direct bank payouts</span>
              </li>
            </ul>

            <button
              onClick={beginRegister}
              className="mt-8 w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-teal-500 text-sm font-black text-slate-950 hover:bg-teal-400 transition shadow-lg shadow-teal-500/20"
            >
              <span>Start Earning as Partner</span>
              <ArrowRight size={16} />
            </button>
          </motion.div>
        </div>
      </section>

      {/* Platform Features */}
      <section className="bg-slate-50 px-5 py-16 sm:px-8 sm:py-24 lg:px-14 w-full">
        <div className="w-full text-center">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-teal-700">Platform Excellence</p>
          <h2 className="mt-3 text-3xl font-black tracking-[-0.04em] text-slate-900 sm:text-5xl">Everything needed for smart mobility</h2>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4 w-full">
          {platformBenefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <motion.article key={benefit.title} {...reveal(0.08 * index)} className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Icon size={22} /></span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-600">{benefit.role}</span>
                </div>
                <h3 className="mt-5 text-xl font-black tracking-tight text-slate-900">{benefit.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 font-medium">{benefit.text}</p>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* Mobile Download Section: Fusion of Phone Mockup + Modern UI */}
      <section className="relative overflow-hidden bg-slate-950 px-5 py-10 text-white sm:px-8 sm:py-14 lg:px-14 w-full border-t border-slate-800">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-rose-500/15 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-teal-500/15 blur-[100px]" />

        <div className="relative mx-auto max-w-6xl grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Left Column: Text & Store Actions */}
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-bold text-rose-400 backdrop-blur-md">
              <Sparkles size={14} className="animate-pulse" />
              NOW ON MOBILE
            </div>
            <h2 className="mt-3 text-4xl font-black leading-tight tracking-tight sm:text-5xl text-white">
              Manage Your<br />Parking Easily
            </h2>
            <p className="mt-4 max-w-lg text-sm sm:text-base leading-relaxed text-slate-300 font-medium">
              Track bookings, earnings &amp; slot availability — all from your pocket. Available free on Android and iOS.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 max-w-md">
              <div className="flex items-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-300">
                <Car size={16} className="shrink-0" />
                <span className="truncate">Buyer Driver App</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl border border-teal-500/20 bg-teal-500/10 px-3.5 py-2.5 text-xs font-bold text-teal-300">
                <Store size={16} className="shrink-0" />
                <span className="truncate">Seller Partner App</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[.06] px-3.5 py-2.5 text-xs font-bold text-slate-200">
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                <span className="truncate">Live Slot Updates</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[.06] px-3.5 py-2.5 text-xs font-bold text-slate-200">
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                <span className="truncate">Walk-in Check-in</span>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setAppModal({ isOpen: true, platform: 'google' })}
                className="group flex items-center gap-3.5 rounded-2xl bg-white/10 px-5 py-3 border border-white/15 transition hover:bg-white/20 hover:scale-[1.02] active:scale-[0.98] text-left cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 flex-shrink-0" fill="none">
>>>>>>> origin/devops
                  <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335" />
                  <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04" />
                  <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853" />
                  <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4" />
                </svg>
                <div>
<<<<<<< HEAD
                  <p className="text-[10px] font-medium text-white/50">Get it on</p>
                  <p className="text-[15px] font-bold text-white leading-tight">Google Play</p>
=======
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Get it on</p>
                  <p className="text-sm font-black text-white leading-tight">Google Play</p>
>>>>>>> origin/devops
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAppModal({ isOpen: true, platform: 'apple' })}
<<<<<<< HEAD
                className="group flex items-center gap-3 rounded-xl bg-white/[0.07] px-5 py-3.5 ring-1 ring-white/10 transition hover:bg-white/[0.13] text-left cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-7 w-7 flex-shrink-0 text-white" fill="currentColor">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                </svg>
                <div>
                  <p className="text-[10px] font-medium text-white/50">Download on the</p>
                  <p className="text-[15px] font-bold text-white leading-tight">App Store</p>
=======
                className="group flex items-center gap-3.5 rounded-2xl bg-white/10 px-5 py-3 border border-white/15 transition hover:bg-white/20 hover:scale-[1.02] active:scale-[0.98] text-left cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 flex-shrink-0 text-white" fill="currentColor">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                </svg>
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Download on</p>
                  <p className="text-sm font-black text-white leading-tight">App Store</p>
>>>>>>> origin/devops
                </div>
              </button>
            </div>
          </div>

<<<<<<< HEAD
          <div className="flex justify-center lg:justify-end">
            <div className="relative overflow-hidden rounded-[44px] border-[8px] border-[#2a2a2a] bg-[#f5f5f5] shadow-[0_40px_80px_rgba(0,0,0,.6)]" style={{ width: 260, height: 530 }}>
              <div className="absolute left-1/2 top-0 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-[#111]" />
              <div className="flex h-[42%] flex-col justify-end bg-gradient-to-br from-[#DC2626] to-[#B91C1C] px-4 pb-5 pt-10">
                <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[9px] font-bold">Buyer</div>
                <div className="mb-2 flex items-center gap-2"><img src={appLogo} alt="ParkYourVehicles app" className="h-7 w-7 rounded-lg" /><span className="text-[11px] font-black">ParkYourVehicle</span></div>
                <p className="text-[15px] font-black leading-tight">Manage Your<br />Parking Spaces</p>
                <p className="mt-1 text-[8px] text-white/70">Track bookings, earnings &amp; availability</p>
              </div>
              <div className="p-3">
                <div className="rounded-2xl bg-[#1C1C2E] p-3 text-white">
                  <p className="text-[7px] font-bold uppercase tracking-wider text-[#DC2626]">Instant booking</p>
                  <p className="mt-0.5 text-[12px] font-black">Walk-In Parking</p>
                  <p className="text-[7px] text-white/50">Book a slot directly for your walk-in customer</p>
                  <span className="mt-2 inline-flex rounded-lg bg-[#DC2626] px-3 py-1.5 text-[8px] font-bold">Book now</span>
                </div>
                <div className="mt-3 flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-black text-[#1C1C2E]">Quick Actions</span>
                  <span className="text-[8px] text-gray-400">See all ›</span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[icoBookParking, icoMyVehicles, icoTicket, icoProfile].map((src) => (
                    <div key={src} className="grid h-9 place-items-center rounded-xl bg-gray-100"><img src={src} alt="" className="h-5 w-5 object-contain" /></div>
=======
          {/* Right Column: High-End Phone Mockup */}
          <div className="flex justify-center lg:justify-end">
            <div className="relative overflow-hidden rounded-[38px] border-[6px] border-slate-800 bg-slate-900 shadow-[0_30px_70px_rgba(0,0,0,0.8)]" style={{ width: 260, height: 480 }}>
              <div className="absolute left-1/2 top-0 z-20 h-5 w-24 -translate-x-1/2 rounded-b-xl bg-slate-950 border-b border-x border-slate-800" />

              {/* Phone Header */}
              <div className="flex h-[40%] flex-col justify-end bg-gradient-to-br from-rose-600 via-red-600 to-rose-700 p-4 text-white">
                <div className="mb-1.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[8px] font-black uppercase tracking-wider backdrop-blur-md">
                  Buyer &amp; Seller
                </div>
                <div className="mb-1 flex items-center gap-1.5">
                  <img src={appLogo} alt="ParkYourVehicles app" className="h-6 w-6 rounded-md shadow-md border border-white/20" />
                  <span className="text-[11px] font-black tracking-tight">ParkYourVehicle</span>
                </div>
                <h3 className="text-sm font-black leading-tight">Manage Your<br />Parking Spaces</h3>
                <p className="mt-0.5 text-[8px] text-white/80 font-medium">Track bookings, earnings &amp; availability</p>
              </div>

              {/* Phone Body */}
              <div className="p-3 space-y-2.5 bg-slate-950 h-[60%] overflow-hidden">
                <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 text-white shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="text-[7px] font-black uppercase tracking-wider text-rose-400">Instant Booking</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <p className="mt-0.5 text-xs font-black text-white">Walk-In Parking</p>
                  <p className="text-[8px] text-slate-400 font-medium">Book a slot directly for walk-in customer</p>
                  <button className="mt-2 w-full rounded-lg bg-gradient-to-r from-red-600 to-rose-600 py-1 text-[9px] font-black text-white shadow-sm">
                    Book Now
                  </button>
                </div>

                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-black text-white">Quick Actions</span>
                  <span className="text-[8px] font-bold text-slate-500">See all ›</span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { icon: icoBookParking, label: 'Book' },
                    { icon: icoMyVehicles, label: 'Vehicles' },
                    { icon: icoTicket, label: 'Passes' },
                    { icon: icoProfile, label: 'Profile' },
                  ].map((item) => (
                    <div key={item.label} className="flex flex-col items-center gap-1 rounded-xl bg-slate-900 border border-slate-800/80 p-2 text-center">
                      <img src={item.icon} alt="" className="h-5 w-5 object-contain" />
                      <span className="text-[8px] font-bold text-slate-400">{item.label}</span>
                    </div>
>>>>>>> origin/devops
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

<<<<<<< HEAD
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs font-medium text-slate-500 sm:px-8 lg:px-10">
        <span>© {new Date().getFullYear()} ParkYourVehicle. All rights reserved.</span>
        <div className="flex items-center gap-2"><Star size={14} className="fill-amber-400 text-amber-400" /><span>Parking experiences built around you.</span></div>
=======
      <footer className="w-full flex flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs font-medium text-slate-500 sm:px-8 lg:px-14 border-t border-slate-800/80">
        <span>© {new Date().getFullYear()} ParkYourVehicle. All rights reserved.</span>
        <div className="flex items-center gap-2"><Star size={14} className="fill-amber-400 text-amber-400" /><span>Parking experiences built around drivers & hosts.</span></div>
>>>>>>> origin/devops
      </footer>

      {/* App Choice Modal */}
      {appModal.isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md bg-black/75"
          onClick={() => setAppModal({ isOpen: false, platform: 'google' })}
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-slate-700/80 bg-slate-900 p-6 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setAppModal({ isOpen: false, platform: 'google' })}
              className="absolute right-5 top-5 rounded-full bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white transition"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 border border-white/15 text-teal-300">
                {appModal.platform === 'google' ? (
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                    <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335" />
                    <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04" />
                    <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853" />
                    <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current text-white">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                  </svg>
                )}
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Get for {appModal.platform === 'google' ? 'Android (Google Play)' : 'iOS (App Store)'}
                </h3>
                <p className="text-xs text-slate-400">Select your app role to continue:</p>
              </div>
            </div>

            <div className="mt-6 space-y-3.5">
              {/* Buyer Option */}
              <a
                href={
                  appModal.platform === 'google'
                    ? 'https://play.google.com/store/apps/details?id=com.slog.parkyourvehicle'
                    : 'https://apps.apple.com/in/app/parkyourvehicle/id6766825888'
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setAppModal({ isOpen: false, platform: 'google' })}
                className="group flex items-center justify-between rounded-2xl border border-indigo-500/30 bg-indigo-950/40 p-4 transition duration-200 hover:border-indigo-400 hover:bg-indigo-900/50"
              >
                <div className="flex items-center gap-3.5">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    <Car size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Buyer App</span>
                      <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">Driver</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">Find & book parking spaces</p>
                  </div>
                </div>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-600 text-white shadow-md transition group-hover:scale-105">
                  <ExternalLink size={15} />
                </div>
              </a>

              {/* Seller Option */}
              <a
                href={
                  appModal.platform === 'google'
                    ? 'https://play.google.com/store/apps/details?id=com.app.parkyourvehicles_seller'
                    : 'https://apps.apple.com/in/app/parkyourvehicle-seller/id6765592999'
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setAppModal({ isOpen: false, platform: 'google' })}
                className="group flex items-center justify-between rounded-2xl border border-teal-500/30 bg-teal-950/40 p-4 transition duration-200 hover:border-teal-400 hover:bg-teal-900/50"
              >
                <div className="flex items-center gap-3.5">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    <Store size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Seller App</span>
                      <span className="rounded-full bg-teal-500/20 px-2 py-0.5 text-[10px] font-bold text-teal-300">Partner</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">Manage listings, walk-ins & earnings</p>
                  </div>
                </div>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-teal-500 text-slate-950 font-bold shadow-md transition group-hover:scale-105">
                  <ExternalLink size={15} />
                </div>
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
