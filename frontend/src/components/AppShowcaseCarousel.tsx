import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Smartphone,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Bell,
  User,
  Calendar,
  Store,
  TrendingUp,
  FileText,
  CreditCard,
  PlusCircle,
  HelpCircle,
  ShieldCheck,
  Compass,
  ArrowRight,
  QrCode,
  Sparkles,
  Car
} from 'lucide-react';

// Assets from local repo
import bookParkingImg from '../assest/book_parking.png';
import myBookingsImg from '../assest/my_bookings.png';
import myVehiclesImg from '../assest/my_vehicles.png';
import kycImg from '../assest/kyc.png';
import ticketImg from '../assest/ticket.png';

interface AppShowcaseCarouselProps {
  onOpenDownloadModal?: (platform: 'google' | 'apple') => void;
}

export default function AppShowcaseCarousel({ onOpenDownloadModal }: AppShowcaseCarouselProps) {
  const { t } = useTranslation();
  // 0 = Buyer / Driver App, 1 = Seller / Partner App
  const [activeTab, setActiveTab] = useState<0 | 1>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  // Auto-rotate every 7 seconds if not hovered/interacting
  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setActiveTab((prev) => (prev === 0 ? 1 : 0));
    }, 7000);
    return () => clearInterval(timer);
  }, [isAutoPlaying]);

  const handleManualSwitch = (tab: 0 | 1) => {
    setActiveTab(tab);
    setIsAutoPlaying(false);
  };

  const handleNext = () => {
    setActiveTab((prev) => (prev === 0 ? 1 : 0));
    setIsAutoPlaying(false);
  };

  const handlePrev = () => {
    setActiveTab((prev) => (prev === 0 ? 1 : 0));
    setIsAutoPlaying(false);
  };

  const handleDownloadClick = (platform: 'google' | 'apple') => {
    if (onOpenDownloadModal) {
      onOpenDownloadModal(platform);
    } else {
      window.dispatchEvent(new CustomEvent('open-app-modal', { detail: { platform } }));
    }
  };

  return (
    <section
      id="download-app"
      className="relative w-full bg-[#080B11] text-white py-20 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 overflow-hidden border-t border-b border-white/10"
      onMouseEnter={() => setIsAutoPlaying(false)}
      onMouseLeave={() => setIsAutoPlaying(true)}
    >
      {/* Dynamic ambient backlight glows */}
      <div
        className={`absolute -top-32 -left-20 w-[500px] h-[500px] rounded-full blur-[140px] pointer-events-none transition-all duration-1000 ${
          activeTab === 0 ? 'bg-[#E01E42]/18' : 'bg-[#0B7062]/18'
        }`}
      />
      <div
        className={`absolute -bottom-32 right-0 w-[600px] h-[600px] rounded-full blur-[150px] pointer-events-none transition-all duration-1000 ${
          activeTab === 0 ? 'bg-[#E01E42]/12' : 'bg-[#0B7062]/16'
        }`}
      />
      <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:24px_24px] opacity-40 pointer-events-none" />

      <div className="max-w-[1360px] mx-auto relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* ───────────────── LEFT COLUMN: Text, Interactive Carousel Tabs & Stores ───────────────── */}
          <div className="lg:col-span-7 flex flex-col gap-8 text-left">

            {/* Display Heading */}
            <div className="flex flex-col gap-4">
              <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.08] text-white">
                {t('publicHome.appShowcaseTitle', 'Manage Your Parking Easily')}
              </h2>
              <p className="text-[16px] sm:text-[18px] font-medium text-slate-300 leading-relaxed max-w-[580px]">
                {t('publicHome.appShowcaseSubtitle', 'Track bookings, earnings & slot availability — all from your pocket. Designed seamlessly for drivers finding parking and hosts managing spaces.')}
              </p>
            </div>

            {/* Interactive Mode Selector & Feature Pills */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Tab: Buyer Driver App */}
                <button
                  type="button"
                  onClick={() => handleManualSwitch(0)}
                  className={`group px-5 py-3 rounded-2xl text-[14px] font-black transition-all flex items-center gap-2.5 border cursor-pointer ${
                    activeTab === 0
                      ? 'bg-gradient-to-r from-[#E01E42]/25 to-[#E01E42]/10 border-[#E01E42] text-white shadow-lg shadow-[#E01E42]/20 ring-1 ring-[#E01E42]'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                      activeTab === 0 ? 'text-[#FF4D6D]' : 'text-slate-500'
                    }`}
                  />
                  <span>{t('publicHome.appTabBuyer', 'Buyer Driver App')}</span>
                </button>

                {/* Tab: Seller Partner App */}
                <button
                  type="button"
                  onClick={() => handleManualSwitch(1)}
                  className={`group px-5 py-3 rounded-2xl text-[14px] font-black transition-all flex items-center gap-2.5 border cursor-pointer ${
                    activeTab === 1
                      ? 'bg-gradient-to-r from-[#0B7062]/35 to-[#0B7062]/15 border-[#2DD4BF] text-white shadow-lg shadow-[#0B7062]/30 ring-1 ring-[#2DD4BF]'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                      activeTab === 1 ? 'text-[#2DD4BF]' : 'text-slate-500'
                    }`}
                  />
                  <span>{t('publicHome.appTabSeller', 'Seller Partner App')}</span>
                </button>
              </div>

              {/* Feature Chips */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[13px] font-bold text-slate-300 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('publicHome.chipLiveSlots', 'Live Slot Updates')}</span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[13px] font-bold text-slate-300 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('publicHome.chipWalkIn', 'Walk-in Check-in')}</span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[13px] font-bold text-slate-300 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('publicHome.chipGatePass', 'Instant UPI Gate Pass')}</span>
                </div>
              </div>
            </div>

            {/* App Store & Google Play Download Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
              {/* Google Play */}
              <button
                type="button"
                onClick={() => handleDownloadClick('google')}
                className="h-[54px] px-6 rounded-2xl bg-[#111620] hover:bg-[#18202F] border border-white/15 hover:border-white/30 text-white flex items-center gap-3.5 transition-all shadow-md group cursor-pointer"
              >
                {/* Authentic Play Store SVG Icon */}
                <svg className="w-6 h-6 flex-shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M3.609 1.814L13.792 12 3.61 22.185c-.378-.363-.61-.884-.61-1.464V3.278c0-.58.232-1.101.61-1.464z"
                  />
                  <path
                    fill="#34A853"
                    d="M17.228 8.564l-3.436 3.436 3.436 3.436 3.924-2.253c.638-.367.638-1.999 0-2.366l-3.924-2.253z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M3.609 1.814l10.183 10.186 3.436-3.436-11.46-6.58c-.714-.41-1.58-.276-2.159.23-.232.203-.399.467-.399.761 0 .313.136.59.399.839z"
                  />
                  <path
                    fill="#EA4335"
                    d="M17.228 15.436l-3.436-3.436L3.609 22.186c.579.506 1.445.64 2.159.23l11.46-6.98z"
                  />
                </svg>
                <div className="flex flex-col text-left leading-none">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-300">
                    {t('publicHome.getItOn', 'GET IT ON')}
                  </span>
                  <span className="text-[17px] font-black text-white tracking-tight mt-0.5">
                    Google Play
                  </span>
                </div>
              </button>

              {/* App Store */}
              <button
                type="button"
                onClick={() => handleDownloadClick('apple')}
                className="h-[54px] px-6 rounded-2xl bg-[#111620] hover:bg-[#18202F] border border-white/15 hover:border-white/30 text-white flex items-center gap-3.5 transition-all shadow-md group cursor-pointer"
              >
                {/* Authentic Apple Icon */}
                <svg className="w-6 h-6 fill-current flex-shrink-0 text-white" viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.64-.78 1.08-1.86.96-2.95-1 .04-2.16.66-2.84 1.45-.59.68-1.12 1.77-.98 2.84 1.11.09 2.22-.56 2.86-1.34z" />
                </svg>
                <div className="flex flex-col text-left leading-none">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-300">
                    {t('publicHome.downloadOn', 'DOWNLOAD ON')}
                  </span>
                  <span className="text-[17px] font-black text-white tracking-tight mt-0.5">
                    App Store
                  </span>
                </div>
              </button>
            </div>

            {/* Quick Carousel Controls */}
            <div className="flex items-center gap-4 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous app screen"
                  className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next app screen"
                  className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-all cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Indicator dots */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleManualSwitch(0)}
                  aria-label="Switch to Buyer Driver App"
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    activeTab === 0 ? 'w-8 bg-[#E01E42]' : 'w-2.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleManualSwitch(1)}
                  aria-label="Switch to Seller Partner App"
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    activeTab === 1 ? 'w-8 bg-[#2DD4BF]' : 'w-2.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
              </div>

              <span className="text-xs font-semibold text-slate-400 pl-2">
                Showing: {activeTab === 0 ? 'Driver App' : 'Host / Seller App'}
              </span>
            </div>
          </div>

          {/* ───────────────── RIGHT COLUMN: Realistic iPhone 16 Pro Frame with USER'S ACTUAL UI ───────────────── */}
          <div className="lg:col-span-5 flex justify-center items-center relative">
            {/* Phone ambient backdrop glow */}
            <div
              className={`absolute inset-0 rounded-[60px] blur-[60px] transition-all duration-700 pointer-events-none scale-90 ${
                activeTab === 0 ? 'bg-[#E01E42]/25' : 'bg-[#0B7062]/30'
              }`}
            />

            {/* Realistic iPhone Chassis */}
            <div className="relative w-[340px] sm:w-[380px] h-[700px] sm:h-[750px] bg-[#0E121A] rounded-[52px] sm:rounded-[56px] p-3 shadow-[0_25px_70px_rgba(0,0,0,0.85),0_0_0_2px_rgba(255,255,255,0.1),0_0_40px_rgba(0,0,0,0.6)] border-[4px] border-[#222733] select-none">
              {/* Outer chassis hardware buttons */}
              <div className="absolute -left-[7px] top-[115px] w-[3px] h-[28px] bg-[#3A404D] rounded-l-sm" /> {/* Action Button */}
              <div className="absolute -left-[7px] top-[160px] w-[3px] h-[50px] bg-[#3A404D] rounded-l-sm" /> {/* Volume Up */}
              <div className="absolute -left-[7px] top-[225px] w-[3px] h-[50px] bg-[#3A404D] rounded-l-sm" /> {/* Volume Down */}
              <div className="absolute -right-[7px] top-[180px] w-[3px] h-[75px] bg-[#3A404D] rounded-r-sm" /> {/* Power Button */}

              {/* Inner Bezel Screen Window */}
              <div className="relative w-full h-full bg-white rounded-[42px] sm:rounded-[46px] overflow-hidden flex flex-col shadow-inner">
                {/* Dynamic Island Pill Notch */}
                <div className="absolute top-3 inset-x-0 z-50 flex justify-center pointer-events-none">
                  <div className="h-6 w-28 bg-black rounded-full flex items-center justify-between px-2.5 shadow-md">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#111] border border-white/10" />
                    <div className="w-2.5 h-2.5 rounded-full bg-[#051A2E]/80 border border-blue-500/20" />
                  </div>
                </div>

                {/* Glass screen reflection overlay */}
                <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.12] pointer-events-none z-40 rounded-[42px]" />

                {/* ═══════════════════ SLIDE 0: USER'S ACTUAL BUYER DRIVER APP (IMAGE 3) ═══════════════════ */}
                {activeTab === 0 && (
                  <div className="w-full h-full bg-[#F5F6F8] flex flex-col justify-between overflow-y-auto animate-fadeIn relative">
                    {/* Top Status Bar (Red background) */}
                    <div className="bg-[#D92228] text-white pt-2.5 px-6 pb-1 flex items-center justify-between text-[11px] font-bold z-30">
                      <span>9:41</span>
                      <div className="flex items-center gap-1.5 text-white">
                        <span className="text-[10px]">5G</span>
                        <div className="w-4 h-2 rounded-xs border border-white flex items-center p-0.5">
                          <div className="w-full h-full bg-white rounded-2xs" />
                        </div>
                      </div>
                    </div>

                    {/* App Red Curved Header */}
                    <div className="bg-gradient-to-b from-[#D92228] to-[#EA2E35] text-white px-5 pt-3 pb-6 rounded-b-[28px] shadow-sm relative">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-1 text-[11px] font-medium text-white/80">
                            <MapPin className="w-3 h-3 text-white/90" />
                            <span>Parking near</span>
                          </div>
                          <button
                            type="button"
                            className="flex items-center gap-1 text-[16px] font-black text-white tracking-tight mt-0.5"
                          >
                            <span>Set your location</span>
                            <span className="text-xs">▾</span>
                          </button>
                        </div>

                        {/* Bell Notification & Profile Circle */}
                        <div className="flex items-center gap-2.5">
                          <div className="relative w-9 h-9 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/25">
                            <Bell className="w-4 h-4 text-white" />
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white text-[#D92228] text-[9px] font-black flex items-center justify-center shadow-xs">
                              1
                            </span>
                          </div>
                          <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/25">
                            <User className="w-4 h-4 text-white" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Scrollable Main Content */}
                    <div className="flex-1 px-4 py-3 flex flex-col gap-3.5 overflow-y-auto">
                      {/* Section: Quick Actions */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between">
                          <h4 className="text-[15px] font-black text-[#111215] tracking-tight">
                            Quick Actions
                          </h4>
                        </div>
                        <p className="text-[11px] font-semibold text-gray-500">
                          Everything you use most, one tap away
                        </p>

                        {/* Grid: Big Navy Card on Left + 2 Stacked on Right */}
                        <div className="grid grid-cols-2 gap-2.5 mt-1">
                          {/* Large Navy "Book Parking" Card */}
                          <div className="bg-[#0E1B2E] rounded-2xl p-3 text-white flex flex-col justify-between shadow-xs relative overflow-hidden group cursor-pointer hover:bg-[#12223a] transition-colors">
                            <div>
                              <span className="text-[9px] font-bold text-blue-200/80 uppercase tracking-wider block">
                                Find a spot near you
                              </span>
                              <h5 className="text-[15px] font-black text-white leading-tight mt-0.5">
                                Book Parking
                              </h5>
                            </div>
                            <div className="pt-2 flex justify-center">
                              <img
                                src={bookParkingImg}
                                alt="Book parking car illustration"
                                className="w-full h-auto max-h-[70px] object-contain drop-shadow-md group-hover:scale-105 transition-transform"
                              />
                            </div>
                          </div>

                          {/* Right Stack: My Bookings & Your Passes */}
                          <div className="flex flex-col gap-2.5">
                            {/* My Bookings Card (Mint/Pastel Green) */}
                            <div className="bg-[#EBF7EE] rounded-2xl p-2.5 flex items-center justify-between border border-[#D5EFE0] shadow-2xs hover:bg-[#e2f3e6] transition-colors cursor-pointer">
                              <div>
                                <span className="text-[9px] font-bold text-emerald-800">
                                  Active &amp; past
                                </span>
                                <h6 className="text-[12px] font-black text-gray-900 leading-tight">
                                  My Bookings
                                </h6>
                              </div>
                              <img
                                src={myBookingsImg}
                                alt="My bookings icon"
                                className="w-7 h-7 object-contain flex-shrink-0"
                              />
                            </div>

                            {/* Your Passes Card (Warm Cream/Beige) */}
                            <div className="bg-[#FEF6EB] rounded-2xl p-2.5 flex items-center justify-between border border-[#FDE5CA] shadow-2xs hover:bg-[#fdedda] transition-colors cursor-pointer">
                              <div>
                                <span className="text-[9px] font-bold text-amber-800">
                                  Monthly &amp; daily
                                </span>
                                <h6 className="text-[12px] font-black text-gray-900 leading-tight">
                                  Your Passes
                                </h6>
                              </div>
                              <img
                                src={ticketImg}
                                alt="Your passes icon"
                                className="w-7 h-7 object-contain flex-shrink-0"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section: Explore */}
                      <div className="flex flex-col gap-1.5 pt-1">
                        <h4 className="text-[14px] font-black text-[#111215] tracking-tight">
                          Explore
                        </h4>
                        <div className="grid grid-cols-4 gap-2">
                          {/* My Vehicles */}
                          <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-gray-100 shadow-2xs hover:shadow-xs transition-shadow cursor-pointer">
                            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
                              <img
                                src={myVehiclesImg}
                                alt="My Vehicles"
                                className="w-6 h-6 object-contain"
                              />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 tracking-tight text-center truncate w-full">
                              My Vehicles
                            </span>
                          </div>

                          {/* KYC */}
                          <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-gray-100 shadow-2xs hover:shadow-xs transition-shadow cursor-pointer">
                            <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
                              <img
                                src={kycImg}
                                alt="KYC"
                                className="w-6 h-6 object-contain"
                              />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 tracking-tight text-center truncate w-full">
                              KYC
                            </span>
                          </div>

                          {/* Support */}
                          <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-gray-100 shadow-2xs hover:shadow-xs transition-shadow cursor-pointer">
                            <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center">
                              <HelpCircle className="w-5 h-5 text-purple-600" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 tracking-tight text-center truncate w-full">
                              Support
                            </span>
                          </div>

                          {/* Profile */}
                          <div className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-gray-100 shadow-2xs hover:shadow-xs transition-shadow cursor-pointer">
                            <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center">
                              <User className="w-5 h-5 text-emerald-600" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 tracking-tight text-center truncate w-full">
                              Profile
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Section: Initiative by Banner */}
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                          <span>Initiative by</span>
                        </div>
                        <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-green-50 border border-emerald-200/70 p-3 shadow-2xs flex items-center justify-between gap-2">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[8px] font-bold text-emerald-800 uppercase tracking-wider">
                              Rent Your Space as
                            </span>
                            <h6 className="text-[13px] font-black text-gray-900 leading-tight">
                              Home Parking
                            </h6>
                            <p className="text-[9px] font-medium text-gray-600">
                              Turn your empty space into extra income.
                            </p>
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-bold text-[9px]">
                                <span>P</span> List Your Space
                              </span>
                            </div>
                          </div>
                          <div className="w-14 h-14 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-xs flex-shrink-0">
                            <Car className="w-8 h-8 text-emerald-600" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Red Navigation Bar */}
                    <div className="bg-[#D92228] text-white px-6 py-2.5 flex items-center justify-around z-30">
                      <div className="flex items-center gap-1.5 bg-white/25 px-3 py-1 rounded-full text-white font-bold text-[11px] shadow-xs">
                        <Compass className="w-3.5 h-3.5" />
                        <span>Home</span>
                      </div>
                      <div className="text-white/80 hover:text-white p-1">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="text-white/80 hover:text-white p-1">
                        <User className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══════════════════ SLIDE 1: USER'S ACTUAL SELLER PARTNER APP (IMAGE 2) ═══════════════════ */}
                {activeTab === 1 && (
                  <div className="w-full h-full bg-[#F5F8F7] flex flex-col justify-between overflow-y-auto animate-fadeIn relative">
                    {/* Top Status Bar (Teal background) */}
                    <div className="bg-[#0B7062] text-white pt-2.5 px-6 pb-1 flex items-center justify-between text-[11px] font-bold z-30">
                      <span>9:41</span>
                      <div className="flex items-center gap-1.5 text-white">
                        <span className="text-[10px]">5G</span>
                        <div className="w-4 h-2 rounded-xs border border-white flex items-center p-0.5">
                          <div className="w-full h-full bg-white rounded-2xs" />
                        </div>
                      </div>
                    </div>

                    {/* App Teal Curved Wave Header */}
                    <div className="bg-gradient-to-b from-[#0B7062] to-[#0D8776] text-white px-5 pt-3 pb-6 rounded-b-[28px] shadow-sm relative">
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[10px] font-bold text-white border border-white/20">
                          <Store className="w-3 h-3 text-teal-200" />
                          <span>Seller</span>
                        </span>
                        <span className="w-2 h-2 rounded-full bg-emerald-300" />
                      </div>

                      <h3 className="text-[18px] font-black text-white leading-tight tracking-tight">
                        Manage Your Parking Spaces
                      </h3>
                      <p className="text-[11px] font-medium text-teal-100/90 mt-1 leading-snug">
                        Track bookings, earnings &amp; availability easily
                      </p>
                    </div>

                    {/* Scrollable Main Content */}
                    <div className="flex-1 px-4 py-3 flex flex-col gap-3.5 overflow-y-auto">
                      {/* Dark Blue Instant Booking Card with Grid Backdrop */}
                      <div className="bg-[#0F172A] rounded-2xl p-3.5 text-white border border-[#1E293B] shadow-md relative overflow-hidden">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-extrabold tracking-wider uppercase text-teal-400">
                            INSTANT BOOKING
                          </span>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <h4 className="text-[15px] font-black text-white tracking-tight">
                              Walk-In Parking
                            </h4>
                            <p className="text-[10px] font-medium text-slate-300 mt-0.5 leading-snug">
                              Book a slot directly for your walk-in customer
                            </p>

                            <button
                              type="button"
                              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B7062] hover:bg-[#0D8776] text-white text-[11px] font-black shadow-xs transition-colors cursor-pointer"
                            >
                              <span>Book Now</span>
                              <span className="text-xs">&gt;</span>
                            </button>
                          </div>

                          {/* Parking Sign + Car Graphic */}
                          <div className="w-16 h-16 rounded-xl bg-slate-800/80 border border-slate-700/80 flex flex-col items-center justify-center flex-shrink-0 relative">
                            <div className="absolute top-1 left-2 w-4 h-4 rounded-xs bg-blue-500 text-white text-[9px] font-black flex items-center justify-center">
                              P
                            </div>
                            <Car className="w-9 h-9 text-slate-200 mt-2" />
                          </div>
                        </div>
                      </div>

                      {/* Quick Actions Header + See all */}
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[15px] font-black text-[#111215] tracking-tight">
                            Quick Actions
                          </h4>
                          <span className="text-[10px] font-bold text-gray-600 bg-gray-200/70 hover:bg-gray-200 px-2 py-0.5 rounded-full transition-colors cursor-pointer">
                            See all &gt;
                          </span>
                        </div>

                        {/* 2x3 Grid of 6 Pastel Quick Action Cards matching Image 2 */}
                        <div className="grid grid-cols-3 gap-2">
                          {/* 1. Walk-In Booking (Lavender/Soft Purple) */}
                          <div className="p-2.5 rounded-2xl bg-[#EEF2FF] border border-[#E0E7FF] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#E0E7FF] flex items-center justify-center text-indigo-600">
                              <User className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Walk-In Booking
                            </span>
                          </div>

                          {/* 2. Walk-In List (Soft Mint Green) */}
                          <div className="p-2.5 rounded-2xl bg-[#EAF9F1] border border-[#D1F2E0] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#D1F2E0] flex items-center justify-center text-emerald-600">
                              <FileText className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Walk-In List
                            </span>
                          </div>

                          {/* 3. Parking Requests (Soft Peach) */}
                          <div className="p-2.5 rounded-2xl bg-[#FFF1E8] border border-[#FFE1CE] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#FFE1CE] flex items-center justify-center text-orange-600">
                              <Bell className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Parking Requests
                            </span>
                          </div>

                          {/* 4. Your Passes (Soft Lilac) */}
                          <div className="p-2.5 rounded-2xl bg-[#F5EEFD] border border-[#E9DAFB] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#E9DAFB] flex items-center justify-center text-purple-600">
                              <CreditCard className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Your Passes
                            </span>
                          </div>

                          {/* 5. Dashboard (Soft Cream/Yellow) */}
                          <div className="p-2.5 rounded-2xl bg-[#FFFBEA] border border-[#FEF0C7] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#FEF0C7] flex items-center justify-center text-amber-600">
                              <TrendingUp className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Dashboard
                            </span>
                          </div>

                          {/* 6. Register Space (Soft Cyan/Ice Blue) */}
                          <div className="p-2.5 rounded-2xl bg-[#EBF9FC] border border-[#D0F3F9] flex flex-col items-center text-center gap-1.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer">
                            <div className="w-8 h-8 rounded-xl bg-[#D0F3F9] flex items-center justify-center text-teal-600">
                              <PlusCircle className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-bold text-gray-800 leading-tight">
                              Register Space
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Teal Navigation Bar */}
                    <div className="bg-[#0B7062] text-white px-6 py-2.5 flex items-center justify-around z-30">
                      <div className="flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-white font-bold text-[11px] shadow-xs">
                        <Compass className="w-3.5 h-3.5" />
                        <span>Home</span>
                      </div>
                      <div className="text-white/80 hover:text-white p-1">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <div className="text-white/80 hover:text-white p-1">
                        <User className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Home Indicator Bar (White pill at very bottom) */}
                <div className="absolute bottom-1 inset-x-0 flex justify-center pointer-events-none z-50">
                  <div className="w-28 h-1 bg-white/60 rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
