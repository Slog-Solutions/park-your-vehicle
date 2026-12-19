import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  MapPin,
  CalendarDays,
  ArrowRight,
  LocateFixed,
  SlidersHorizontal,
  TicketCheck,
  Building2,
  TrainFront,
  ShoppingBag,
  BriefcaseBusiness,
  Coffee,
  CalendarCheck,
  CircleParking,
  Plus,
  Minus,
  ArrowUpRight,
  X,
  Smartphone,
  CheckCircle2,
  Car,
  Bike,
  ChevronDown,
  Mail,
} from "lucide-react";
import carTopViewImg from "../assest/car_top_view.png";
import AppShowcaseCarousel from "../components/AppShowcaseCarousel";
import BuiltBySlogSection from "../components/BuiltBySlogSection";
import EnquiryFormSection from "../components/EnquiryFormSection";

export default function PublicLanding() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation();

  // Search state
  const [vehicleType, setVehicleType] = useState<"car" | "bike">("car");
  const [hasSelectedVehicle, setHasSelectedVehicle] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState("Bengaluru");
  const [hasSelectedCity, setHasSelectedCity] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Datetime input refs
  const arrivalInputRef = useRef<HTMLInputElement>(null);
  const departureInputRef = useRef<HTMLInputElement>(null);

  // Default dates: today and today + 3 hours
  const [arrivalDate, setArrivalDate] = useState(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [departureDate, setDepartureDate] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 3);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });

  // Helper to format ISO datetime cleanly like Figma (e.g. "Today · 05:30 PM" or "28 Oct · 10:00 AM")
  const formatDisplayDateTime = (isoStr: string) => {
    if (!isoStr) return "";
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      const now = new Date();
      const isToday = d.toDateString() === now.toDateString();

      const tomorrow = new Date();
      tomorrow.setDate(now.getDate() + 1);
      const isTomorrow = d.toDateString() === tomorrow.toDateString();

      const timeStr = d.toLocaleTimeString(i18n.language === "hi" ? "hi-IN" : [], {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });

      if (isToday) {
        return `${t("publicHome.today", "Today")} · ${timeStr}`;
      }
      if (isTomorrow) {
        return `${t("publicHome.tomorrow", "Tomorrow")} · ${timeStr}`;
      }
      const day = d.getDate();
      const month = d.toLocaleDateString(i18n.language === "hi" ? "hi-IN" : [], { month: "short" });
      return `${day} ${month} · ${timeStr}`;
    } catch {
      return isoStr;
    }
  };

  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // App download modal state
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [appPlatform, setAppPlatform] = useState<"google" | "apple">("google");

  // Listen to open-app-modal event from Navbar
  useEffect(() => {
    const handleOpenAppModal = (e: any) => {
      setAppPlatform(e?.detail?.platform || "google");
      setAppModalOpen(true);
    };
    window.addEventListener("open-app-modal", handleOpenAppModal);
    return () => window.removeEventListener("open-app-modal", handleOpenAppModal);
  }, []);

  // Smooth scroll to section when URL hash targets #download-app, #mobile-app, #how-it-works, #faq, or #enquiry
  useEffect(() => {
    const hash = location.hash || window.location.hash;
    const targetMap: Record<string, string> = {
      "#download-app": "download-app",
      "#mobile-app": "download-app",
      "#how-it-works": "how-it-works",
      "#faq": "faq",
      "#enquiry": "enquiry",
    };
    const targetId = targetMap[hash];
    if (!targetId) return;

    const timer = setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
    }, 150);
    return () => clearTimeout(timer);
  }, [location.hash]);

  // Geolocation trigger
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setLocationQuery(t("publicHome.currentLocationNearby", "Current Location (Nearby)"));
        const params = new URLSearchParams({
          lat: String(pos.coords.latitude),
          lng: String(pos.coords.longitude),
        });
        if (hasSelectedVehicle) {
          params.set("vehicleType", vehicleType);
        }
        if (arrivalDate && departureDate) {
          params.set("startTime", arrivalDate);
          params.set("endTime", departureDate);
        }
        navigate(`/search?${params.toString()}`);
      },
      (err) => {
        setIsLocating(false);
        console.warn("Geolocation failed:", err.message);
        setLocationQuery("Indiranagar, Bengaluru");
      },
      { timeout: 8000 }
    );
  };

  const navigateToSearch = (query?: string) => {
    const params = new URLSearchParams();
    if (query) {
      params.set("q", query);
    }
    if (hasSelectedVehicle) {
      params.set("vehicleType", vehicleType);
    }
    if (arrivalDate && departureDate) {
      params.set("startTime", arrivalDate);
      params.set("endTime", departureDate);
    }
    const search = params.toString();
    navigate(search ? `/search?${search}` : "/search");
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    navigateToSearch(locationQuery.trim() || undefined);
  };

  const cities = [
    { key: "bengaluru", name: "Bengaluru", name_hi: "बेंगलुरु" },
    { key: "delhiNcr", name: "Delhi NCR", name_hi: "दिल्ली एनसीआर" },
    { key: "mumbai", name: "Mumbai", name_hi: "मुंबई" },
    { key: "hyderabad", name: "Hyderabad", name_hi: "हैदराबाद" },
    { key: "chennai", name: "Chennai", name_hi: "चेन्नई" },
    { key: "pune", name: "Pune", name_hi: "पुणे" },
  ];

  const discoveryCards = [
    {
      tag: t("publicHome.discoveryCards.metroTag", "METRO CONNECTION"),
      title: t("publicHome.discoveryCards.metroTitle", "Near Indiranagar Metro"),
      sub: t("publicHome.discoveryCards.metroSub", "Cars & two-wheelers · Station area"),
      icon: TrainFront,
      query: "Indiranagar Metro, Bengaluru",
    },
    {
      tag: t("publicHome.discoveryCards.shoppingTag", "SHOPPING & DINING"),
      title: t("publicHome.discoveryCards.shoppingTitle", "Around 100 Feet Road"),
      sub: t("publicHome.discoveryCards.shoppingSub", "Cars & two-wheelers · High street"),
      icon: ShoppingBag,
      query: "100 Feet Road, Indiranagar",
    },
    {
      tag: t("publicHome.discoveryCards.officeTag", "OFFICE PARKING"),
      title: t("publicHome.discoveryCards.officeTitle", "Near your workplace"),
      sub: t("publicHome.discoveryCards.officeSub", "Cars & two-wheelers · Business areas"),
      icon: Building2,
      query: "EGL Tech Park, Bengaluru",
    },
  ];

  const defaultFaqs = [
    {
      q: "How do I find parking near my destination?",
      a: "Enter an area, landmark or city, then add your arrival and departure times. Choose your vehicle type to explore available spaces. Compare the parking details and price before making a reservation.",
    },
    {
      q: "Can I book parking for a two-wheeler?",
      a: "Yes! ParkYourVehicles supports both two-wheelers and four-wheelers. Simply toggle 'Two-wheeler' at the top of the search card to view dedicated bike parking bays and tariffs.",
    },
    {
      q: "How much will my parking cost?",
      a: "Pricing is transparently displayed upfront with no hidden fees. Rates are determined by parking owners and spot duration (hourly, daily, or monthly). You can compare rates side-by-side before booking.",
    },
    {
      q: "Can I change or cancel a booking?",
      a: "Yes, you can easily reschedule or cancel your reservation directly from the 'My Bookings' section. Cancellations made within the free cancellation window receive a prompt, full refund.",
    },
    {
      q: "What should I do when I reach the parking space?",
      a: "Open your active ticket on your phone to view entry instructions, gate pass, or QR code. The app also gives you turn-by-turn navigation directly to the entrance gate.",
    },
  ];

  const localizedFaqs = t("publicHome.faqs", { returnObjects: true });
  const faqs = Array.isArray(localizedFaqs) && localizedFaqs.length > 0 ? localizedFaqs : defaultFaqs;

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-[#111215] dark:text-slate-100 font-sans antialiased selection:bg-[#E01E42] selection:text-white transition-colors duration-200">
      {/* ─────────────────────────── HERO SECTION ─────────────────────────── */}
      <section className="w-full px-6 sm:px-10 lg:px-16 xl:px-20 pt-16 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28 border-b border-[#E5E5E7]/80 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto">
          {/* Top Intro + Illustration */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 xl:gap-20 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                {t("publicHome.heroEyebrow", "LESS CIRCLING. MORE LIVING.")}
              </span>
              <h1 className="text-4xl sm:text-6xl lg:text-[76px] font-black text-[#111215] dark:text-white leading-[1.04] tracking-tight">
                {t("publicHome.heroTitleLine1", "Your destination.")}
                <br />
                {t("publicHome.heroTitleLine2", "Your parking spot.")}
              </h1>
              <p className="text-[18px] sm:text-[20px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed max-w-[580px]">
                {t(
                  "publicHome.heroSubtitle",
                  "Find, compare and book parking near your next stop. For everyday rides and bigger plans across India."
                )}
              </p>
            </div>

            {/* Right Parking Concept Illustration */}
            <div className="lg:col-span-5">
              <div className="relative w-full h-[300px] sm:h-[350px] rounded-[30px] bg-[#F6F6F5] dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 p-7 overflow-hidden shadow-sm">
                {/* Surface area */}
                <div className="absolute inset-x-7 top-18 bottom-7 bg-[#E6E7E4] dark:bg-slate-800 rounded-[24px] p-4 flex flex-col justify-between">
                  {/* Top bays */}
                  <div className="grid grid-cols-6 gap-2.5 h-[80px]">
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md relative flex items-center justify-center p-1">
                      <img
                        src={carTopViewImg}
                        alt="Parked car"
                        className="w-[34px] sm:w-[38px] h-auto object-contain drop-shadow-sm select-none pointer-events-none"
                      />
                    </div>
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md" />
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md relative flex items-center justify-center p-1 bg-[#E01E42]/10">
                      <img
                        src={carTopViewImg}
                        alt="Reserved parking spot"
                        className="w-[36px] sm:w-[40px] h-auto object-contain drop-shadow-md select-none pointer-events-none"
                      />
                      <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#E01E42] border border-white flex items-center justify-center text-[8px] font-black text-white shadow-xs">
                        ✓
                      </span>
                    </div>
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md" />
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md relative flex items-center justify-center p-1">
                      <img
                        src={carTopViewImg}
                        alt="Parked car"
                        className="w-[34px] sm:w-[38px] h-auto object-contain drop-shadow-sm select-none pointer-events-none opacity-90"
                      />
                    </div>
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md" />
                  </div>

                  {/* Driveway */}
                  <div className="h-[34px] bg-[#D7DAD7] dark:bg-slate-700 rounded-md flex items-center px-5 justify-between">
                    <span className="text-[11px] font-black text-[#575D64] dark:text-slate-300 tracking-widest uppercase">
                      {t("publicHome.telemetryOneWay", "ONE-WAY LANE")}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#575D64] dark:text-slate-300 stroke-[2.5]" />
                  </div>

                  {/* Bottom bays */}
                  <div className="grid grid-cols-6 gap-2.5 h-[76px]">
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md" />
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md relative flex items-center justify-center p-1">
                      <img
                        src={carTopViewImg}
                        alt="Parked car"
                        className="w-[34px] sm:w-[38px] h-auto object-contain drop-shadow-sm select-none pointer-events-none rotate-180"
                      />
                    </div>
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md" />
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md" />
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md relative flex items-center justify-center p-1">
                      <img
                        src={carTopViewImg}
                        alt="Parked car"
                        className="w-[34px] sm:w-[38px] h-auto object-contain drop-shadow-sm select-none pointer-events-none rotate-180"
                      />
                    </div>
                    <div className="border-b-2 border-x-2 border-white dark:border-slate-700 rounded-b-md" />
                  </div>
                </div>

                {/* Live Bay Telemetry HUD */}
                <div className="absolute top-5 left-7 bg-white/95 dark:bg-slate-800/95 backdrop-blur-xs rounded-xl px-3.5 py-2 border border-[#E5E5E7] dark:border-slate-700 shadow-sm flex items-center gap-2.5 z-10">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
                  </span>
                  <div className="flex items-center gap-2 text-[13px] font-black text-[#111215] dark:text-white">
                    <span>{t("publicHome.telemetryBaysAvailable", "7 Bays Available")}</span>
                    <span className="text-[#C4C7C5] font-normal">•</span>
                    <span className="text-[11px] font-bold text-[#575D64] dark:text-slate-300 bg-[#F6F6F5] dark:bg-slate-700 px-2 py-0.5 rounded-md border border-[#E5E5E7] dark:border-slate-600">
                      {t("publicHome.telemetryLive", "Live")}
                    </span>
                  </div>
                </div>

                {/* Sign Post with P */}
                <div className="absolute top-4 right-8 flex flex-col items-center z-10">
                  <div className="w-12 h-12 rounded-[14px] bg-[#E01E42] flex items-center justify-center text-white text-[24px] font-black shadow-lg">
                    P
                  </div>
                  <div className="w-1.5 h-7 bg-[#111215] dark:bg-slate-400" />
                </div>
              </div>
            </div>
          </div>

          {/* ─────────────────────────── SEARCH CARD ─────────────────────────── */}
          <div className="mt-14 sm:mt-18 rounded-[28px] bg-white dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 p-7 sm:p-9 lg:p-11 shadow-[0px_14px_44px_0px_rgba(17,18,21,0.06)] dark:shadow-none">
            <form onSubmit={handleSearchSubmit}>
              {/* Header: Title + Vehicle Switch */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-7 border-b border-[#E5E5E7] dark:border-slate-800">
                <h2 className="text-[24px] sm:text-[30px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.searchHeading", "Where are you heading?")}
                </h2>

                <div className="inline-flex items-center gap-2 p-1.5 bg-[#F6F6F5] dark:bg-slate-800 rounded-[14px] border border-[#E5E5E7] dark:border-slate-700 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setVehicleType("car");
                      setHasSelectedVehicle(true);
                    }}
                    className={`flex items-center gap-2.5 h-11 px-5 rounded-[10px] text-[14px] font-black tracking-wide transition-all cursor-pointer ${
                      vehicleType === "car"
                        ? "bg-white dark:bg-slate-900 text-[#E01E42] shadow-sm border border-[#E5E5E7] dark:border-slate-700"
                        : "text-[#575D64] dark:text-slate-400 hover:text-[#111215] dark:hover:text-white"
                    }`}
                  >
                    <Car className="w-4.5 h-4.5 stroke-[2.5]" />
                    <span>{t("publicHome.vehicleCar", "Car")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVehicleType("bike");
                      setHasSelectedVehicle(true);
                    }}
                    className={`flex items-center gap-2.5 h-11 px-5 rounded-[10px] text-[14px] font-black tracking-wide transition-all cursor-pointer ${
                      vehicleType === "bike"
                        ? "bg-white dark:bg-slate-900 text-[#E01E42] shadow-sm border border-[#E5E5E7] dark:border-slate-700"
                        : "text-[#575D64] dark:text-slate-400 hover:text-[#111215] dark:hover:text-white"
                    }`}
                  >
                    <Bike className="w-4.5 h-4.5 stroke-[2.5]" />
                    <span>{t("publicHome.vehicleBike", "Two-wheeler")}</span>
                  </button>
                </div>
              </div>

              {/* Controls Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 pt-8">
                {/* Location input */}
                <div className="md:col-span-2 lg:col-span-5 h-[70px] px-5 rounded-[16px] border-2 border-[#E5E5E7] dark:border-slate-700 hover:border-[#ADB1B4] dark:hover:border-slate-600 focus-within:border-[#E01E42] focus-within:ring-4 focus-within:ring-[#E01E42]/10 transition-all bg-white dark:bg-slate-800 shadow-2xs flex items-center gap-4">
                  <MapPin className="w-6 h-6 text-[#E01E42] flex-shrink-0 stroke-[2.5]" />
                  <div className="flex flex-col flex-grow min-w-0 justify-center">
                    <label className="text-[11px] font-black text-[#64666C] dark:text-slate-400 uppercase tracking-wider leading-none">
                      {t("publicHome.locationLabel", "LOCATION")}
                    </label>
                    <input
                      type="text"
                      value={locationQuery}
                      onChange={(e) => setLocationQuery(e.target.value)}
                      placeholder={t("publicHome.locationPlaceholder", "Enter area, landmark or city (e.g. Indiranagar)")}
                      className="w-full text-[15px] sm:text-[16px] font-bold text-[#111215] dark:text-white placeholder:text-[#8E9299] dark:placeholder:text-slate-400 placeholder:font-medium placeholder:text-[15px] bg-transparent border-0 border-none outline-none focus:outline-none focus:ring-0 p-0 m-0 shadow-none mt-1 leading-normal"
                    />
                  </div>
                  {locationQuery && (
                    <button
                      type="button"
                      onClick={() => setLocationQuery("")}
                      className="w-6 h-6 rounded-full bg-[#F6F6F5] dark:bg-slate-700 hover:bg-[#E5E5E7] dark:hover:bg-slate-600 flex items-center justify-center text-[#64666C] dark:text-slate-300 hover:text-[#111215] dark:hover:text-white transition-colors flex-shrink-0 cursor-pointer"
                      title={t("publicHome.clearLocation", "Clear location")}
                    >
                      <X className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  )}
                </div>

                {/* Arrival Datetime */}
                <div
                  onClick={() => {
                    if (arrivalInputRef.current?.showPicker) {
                      arrivalInputRef.current.showPicker();
                    } else {
                      arrivalInputRef.current?.focus();
                    }
                  }}
                  className="relative md:col-span-1 lg:col-span-2 h-[70px] px-4.5 rounded-[16px] border-2 border-[#E5E5E7] dark:border-slate-700 hover:border-[#ADB1B4] dark:hover:border-slate-600 focus-within:border-[#E01E42] focus-within:ring-4 focus-within:ring-[#E01E42]/10 transition-all bg-white dark:bg-slate-800 shadow-2xs flex items-center gap-3.5 cursor-pointer group"
                >
                  <CalendarDays className="w-5.5 h-5.5 text-[#64666C] dark:text-slate-400 group-hover:text-[#E01E42] transition-colors flex-shrink-0 stroke-[2.2]" />
                  <div className="flex flex-col flex-grow min-w-0 justify-center pointer-events-none">
                    <label className="text-[11px] font-black text-[#64666C] dark:text-slate-400 uppercase tracking-wider leading-none cursor-pointer">
                      {t("publicHome.arrivalLabel", "ARRIVAL")}
                    </label>
                    <span className={`text-[14px] sm:text-[15px] font-bold truncate mt-1 block leading-normal ${arrivalDate ? "text-[#111215] dark:text-white" : "text-[#8E9299] dark:text-slate-400 font-medium"}`}>
                      {arrivalDate ? formatDisplayDateTime(arrivalDate) : t("publicHome.arrivalPlaceholder", "Select arrival time")}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#8E9299] dark:text-slate-400 group-hover:text-[#111215] dark:group-hover:text-white transition-colors flex-shrink-0 pointer-events-none stroke-[2.5]" />
                  <input
                    ref={arrivalInputRef}
                    type="datetime-local"
                    value={arrivalDate}
                    onChange={(e) => setArrivalDate(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer border-0 p-0 m-0 z-10"
                  />
                </div>

                {/* Departure Datetime */}
                <div
                  onClick={() => {
                    if (departureInputRef.current?.showPicker) {
                      departureInputRef.current.showPicker();
                    } else {
                      departureInputRef.current?.focus();
                    }
                  }}
                  className="relative md:col-span-1 lg:col-span-2 h-[70px] px-4.5 rounded-[16px] border-2 border-[#E5E5E7] dark:border-slate-700 hover:border-[#ADB1B4] dark:hover:border-slate-600 focus-within:border-[#E01E42] focus-within:ring-4 focus-within:ring-[#E01E42]/10 transition-all bg-white dark:bg-slate-800 shadow-2xs flex items-center gap-3.5 cursor-pointer group"
                >
                  <CalendarDays className="w-5.5 h-5.5 text-[#64666C] dark:text-slate-400 group-hover:text-[#E01E42] transition-colors flex-shrink-0 stroke-[2.2]" />
                  <div className="flex flex-col flex-grow min-w-0 justify-center pointer-events-none">
                    <label className="text-[11px] font-black text-[#64666C] dark:text-slate-400 uppercase tracking-wider leading-none cursor-pointer">
                      {t("publicHome.departureLabel", "DEPARTURE")}
                    </label>
                    <span className={`text-[14px] sm:text-[15px] font-bold truncate mt-1 block leading-normal ${departureDate ? "text-[#111215] dark:text-white" : "text-[#8E9299] dark:text-slate-400 font-medium"}`}>
                      {departureDate ? formatDisplayDateTime(departureDate) : t("publicHome.departurePlaceholder", "Select departure time")}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#8E9299] dark:text-slate-400 group-hover:text-[#111215] dark:group-hover:text-white transition-colors flex-shrink-0 pointer-events-none stroke-[2.5]" />
                  <input
                    ref={departureInputRef}
                    type="datetime-local"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer border-0 p-0 m-0 z-10"
                  />
                </div>

                {/* Submit CTA */}
                <div className="md:col-span-2 lg:col-span-3">
                  <button
                    type="submit"
                    className="w-full h-[70px] px-8 rounded-[16px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-white font-black text-[16px] tracking-wide flex items-center justify-center gap-3 transition-all shadow-lg shadow-[#E01E42]/25 cursor-pointer"
                  >
                    <span>{t("publicHome.findParkingBtn", "Find parking")}</span>
                    <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Bottom Assistance row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-7 mt-3 text-[13px] font-medium text-[#575D64] dark:text-slate-400 border-t border-[#E5E5E7]/60 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="inline-flex items-center gap-2.5 text-[#E01E42] font-black hover:underline self-start cursor-pointer"
                >
                  <LocateFixed className={`w-4.5 h-4.5 stroke-[2.5] ${isLocating ? "animate-spin" : ""}`} />
                  <span>{isLocating ? t("publicHome.detectingLocation", "Detecting location...") : t("publicHome.useCurrentLocation", "Use my current location")}</span>
                </button>
                <span className="font-semibold text-[#575D64] dark:text-slate-400">
                  {t("publicHome.timeHint", "Choose your times to see available spaces and prices.")}
                </span>
              </div>
            </form>
          </div>

          {/* Product Advantages Strip */}
          <div className="mt-14 sm:mt-18 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="flex items-center gap-4.5 p-5 sm:p-6 rounded-2xl bg-[#FFF8F9] dark:bg-slate-900 border-2 border-[#FBD9DE] dark:border-rose-950/60 shadow-2xs hover:border-[#E01E42]/40 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 border border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-xs">
                <MapPin className="w-6 h-6 stroke-[2.5]" />
              </div>
              <span className="text-[16px] sm:text-[17px] font-black text-[#111215] dark:text-white tracking-tight">
                {t("publicHome.advantage1", "Close to your destination")}
              </span>
            </div>

            <div className="flex items-center gap-4.5 p-5 sm:p-6 rounded-2xl bg-[#F6F8FA] dark:bg-slate-900 border-2 border-[#E2E7ED] dark:border-slate-800 shadow-2xs hover:border-[#111215]/30 dark:hover:border-slate-700 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 border border-[#E5E5E7] dark:border-slate-700 flex items-center justify-center text-[#111215] dark:text-white flex-shrink-0 shadow-xs">
                <SlidersHorizontal className="w-6 h-6 stroke-[2.5]" />
              </div>
              <span className="text-[16px] sm:text-[17px] font-black text-[#111215] dark:text-white tracking-tight">
                {t("publicHome.advantage2", "Compare before you book")}
              </span>
            </div>

            <div className="flex items-center gap-4.5 p-5 sm:p-6 rounded-2xl bg-[#F5F9F6] dark:bg-slate-900 border-2 border-[#DBECE0] dark:border-emerald-950/60 shadow-2xs hover:border-[#16A34A]/40 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 border border-[#E5E5E7] dark:border-slate-700 flex items-center justify-center text-[#16A34A] flex-shrink-0 shadow-xs">
                <TicketCheck className="w-6 h-6 stroke-[2.5]" />
              </div>
              <span className="text-[16px] sm:text-[17px] font-black text-[#111215] dark:text-white tracking-tight">
                {t("publicHome.advantage3", "Your booking, in one place")}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── DISCOVERY SECTION ─────────────────────────── */}
      <section className="w-full bg-[#F6F6F5] dark:bg-slate-950 py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 transition-colors">
        <div className="max-w-[1360px] mx-auto flex flex-col gap-12 sm:gap-14">
          {/* Section Introduction */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
            <div className="flex flex-col gap-3.5">
              <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                {t("publicHome.discoveryEyebrow", "FIND YOUR KIND OF PARKING")}
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-[56px] font-black text-[#111215] dark:text-white leading-[1.08] tracking-tight">
                {t("publicHome.discoveryTitle", "A little closer to where you need to be.")}
              </h2>
            </div>
            <p className="text-[16px] sm:text-[18px] font-semibold text-[#575D64] dark:text-slate-400 leading-relaxed max-w-[500px]">
              {t(
                "publicHome.discoverySubtitle",
                "From a quick coffee to a full workday, explore parking around the places that matter to you."
              )}
            </p>
          </div>

          {/* City Selector Pills */}
          <div className="flex items-center gap-3.5 overflow-x-auto pb-3 scrollbar-none">
            {cities.map((city) => {
              const isSelected = selectedCity === city.name;
              return (
                <button
                  key={city.key}
                  type="button"
                  onClick={() => {
                    setSelectedCity(city.name);
                    setHasSelectedCity(true);
                    setLocationQuery(i18n.language === "hi" ? city.name_hi : city.name);
                  }}
                  className={`h-11 px-6 rounded-full text-[14px] font-black transition-all whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? "bg-[#111215] dark:bg-white text-white dark:text-slate-900 shadow-md scale-105"
                      : "bg-white dark:bg-slate-900 text-[#4C4E55] dark:text-slate-300 border-2 border-[#E5E5E7] dark:border-slate-800 hover:border-[#111215] dark:hover:border-slate-600 hover:text-[#111215] dark:hover:text-white"
                  }`}
                >
                  {t(`publicHome.cities.${city.key}`, city.name)}
                </button>
              );
            })}
          </div>

          {/* Discovery Preview (Map + Cards) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Illustrative Parking Map */}
            <div className="lg:col-span-7 bg-[#ECEEEB] dark:bg-slate-900 rounded-[30px] border-2 border-[#E5E5E7] dark:border-slate-800 relative min-h-[400px] sm:min-h-[460px] overflow-hidden p-7 shadow-sm">
              {/* City Blocks Layout */}
              <div className="absolute inset-5 grid grid-cols-4 grid-rows-3 gap-4 pointer-events-none opacity-90">
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />

                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#CCD7CC] dark:bg-emerald-950/40 rounded-xl flex items-center justify-center p-2 text-center">
                  <span className="text-[11px] text-[#556955] dark:text-emerald-400 font-black uppercase tracking-wider">
                    {t("publicHome.cityParkLabel", "Neighbourhood park")}
                  </span>
                </div>
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />

                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl flex items-end p-3">
                  <span className="text-[11px] font-black text-[#575D64] dark:text-slate-300 tracking-widest uppercase">
                    {t("publicHome.indiranagar", "INDIRANAGAR")}
                  </span>
                </div>
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
                <div className="bg-[#DDDFDB] dark:bg-slate-800/80 rounded-xl" />
              </div>

              {/* Road Label */}
              <div className="absolute top-[34%] left-7 bg-white/95 dark:bg-slate-800/95 backdrop-blur-xs px-3.5 py-1.5 rounded-lg text-[11px] font-black text-[#575D64] dark:text-slate-300 tracking-widest uppercase shadow-xs border border-transparent dark:border-slate-700">
                {t("publicHome.roadLabel", "100 FEET ROAD")}
              </div>

              {/* Map Pins */}
              <button
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent("Indiranagar")}&vehicleType=${vehicleType}`)}
                className="absolute top-[22%] left-[34%] w-12 h-12 rounded-2xl bg-[#E01E42] text-white flex items-center justify-center font-black text-[22px] shadow-xl shadow-[#E01E42]/35 hover:scale-110 transition-transform cursor-pointer z-10"
                title={t("publicHome.spot100FeetRoad", "Active spot: 100 Feet Road")}
              >
                P
              </button>

              <button
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent("Indiranagar")}&vehicleType=${vehicleType}`)}
                className="absolute top-[58%] right-[28%] w-11 h-11 rounded-xl bg-white dark:bg-slate-800 text-[#E01E42] border-2 border-[#E5E5E7] dark:border-slate-700 flex items-center justify-center font-black text-[19px] shadow-sm hover:scale-110 transition-transform cursor-pointer z-10"
                title={t("publicHome.spot12thMain", "Spot: 12th Main")}
              >
                P
              </button>

              <button
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent("Indiranagar")}&vehicleType=${vehicleType}`)}
                className="absolute top-[48%] left-[16%] w-11 h-11 rounded-xl bg-white dark:bg-slate-800 text-[#E01E42] border-2 border-[#E5E5E7] dark:border-slate-700 flex items-center justify-center font-black text-[19px] shadow-sm hover:scale-110 transition-transform cursor-pointer z-10"
                title={t("publicHome.spotMetroStation", "Spot: Metro Station")}
              >
                P
              </button>

              <button
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent("Indiranagar")}&vehicleType=${vehicleType}`)}
                className="absolute top-[16%] right-[14%] w-11 h-11 rounded-xl bg-white dark:bg-slate-800 text-[#E01E42] border-2 border-[#E5E5E7] dark:border-slate-700 flex items-center justify-center font-black text-[19px] shadow-sm hover:scale-110 transition-transform cursor-pointer z-10"
                title={t("publicHome.spotDefenceColony", "Spot: Defence Colony")}
              >
                P
              </button>

              {/* Mini cars on map street */}
              <div className="absolute top-[31%] left-[24%] z-10 hidden sm:block">
                <img
                  src={carTopViewImg}
                  alt="Vehicle on street"
                  className="w-[28px] h-auto object-contain rotate-90 drop-shadow-xs select-none pointer-events-none opacity-90"
                />
              </div>
              <div className="absolute bottom-[23%] right-[22%] z-10 hidden sm:block">
                <img
                  src={carTopViewImg}
                  alt="Vehicle parked"
                  className="w-[26px] h-auto object-contain drop-shadow-xs select-none pointer-events-none opacity-85"
                />
              </div>

              {/* Destination Pulse Pin */}
              <div className="absolute top-[46%] left-[48%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center z-10">
                <div className="w-20 h-20 rounded-full bg-[#E01E42]/15 border-2 border-[#E01E42]/30 animate-ping" />
                <div className="absolute w-5 h-5 rounded-full bg-[#E01E42] border-3 border-white dark:border-slate-900 shadow-lg" />
              </div>

              {/* Bottom Map Legend */}
              <div className="absolute bottom-6 left-6 bg-white dark:bg-slate-800 rounded-xl px-4 py-2.5 border border-[#E5E5E7] dark:border-slate-700 flex items-center gap-2.5 shadow-md z-10">
                <div className="w-3 h-3 rounded-full bg-[#E01E42]" />
                <span className="text-[12px] font-black text-[#111215] dark:text-white">
                  {t("publicHome.yourDestination", "Your destination")}
                </span>
              </div>

              {/* Zoom Controls */}
              <div className="absolute bottom-6 right-6 flex flex-col gap-2 z-10">
                <button
                  type="button"
                  onClick={() => alert("Zooming into " + selectedCity)}
                  className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-[#E5E5E7] dark:border-slate-700 text-[#111215] dark:text-white flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm font-black cursor-pointer"
                >
                  <Plus className="w-4.5 h-4.5 stroke-[3]" />
                </button>
                <button
                  type="button"
                  onClick={() => alert("Zooming out of " + selectedCity)}
                  className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-[#E5E5E7] dark:border-slate-700 text-[#111215] dark:text-white flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm font-black cursor-pointer"
                >
                  <Minus className="w-4.5 h-4.5 stroke-[3]" />
                </button>
              </div>
            </div>

            {/* Parking Listing Previews */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-5">
              {discoveryCards.map((card, idx) => {
                const IconComponent = card.icon;
                return (
                  <div
                    key={idx}
                    onClick={() => navigate(`/search?q=${encodeURIComponent(card.query)}&vehicleType=${vehicleType}`)}
                    className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border-2 border-[#E5E5E7] dark:border-slate-800 p-6 sm:p-7 flex items-center gap-5 hover:border-[#E01E42] dark:hover:border-rose-500 hover:shadow-lg transition-all cursor-pointer group"
                  >
                    <div className="w-16 h-18 rounded-2xl bg-[#FFF2F4] dark:bg-rose-950/40 border border-[#E01E42]/20 dark:border-rose-900/50 flex items-center justify-center text-[#E01E42] group-hover:scale-105 transition-transform flex-shrink-0">
                      <IconComponent className="w-8 h-8 stroke-[2.2]" />
                    </div>

                    <div className="flex flex-col gap-1.5 flex-grow min-w-0">
                      <span className="text-[11px] font-black text-[#E01E42] tracking-wider uppercase">
                        {card.tag}
                      </span>
                      <h3 className="text-[19px] sm:text-[21px] font-black text-[#111215] dark:text-white tracking-tight truncate">
                        {card.title}
                      </h3>
                      <p className="text-[13px] font-semibold text-[#575D64] dark:text-slate-400 truncate">
                        {card.sub}
                      </p>
                    </div>

                    <ArrowUpRight className="w-6 h-6 text-[#A5A6AB] dark:text-slate-500 group-hover:text-[#E01E42] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all flex-shrink-0 stroke-[2.5]" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Context Note */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 text-[14px] font-medium text-[#575D64] dark:text-slate-400">
            <span>
              {t(
                "publicHome.discoveryNote",
                "Illustrative preview. Search your location and times for actual listings, availability and prices."
              )}
            </span>
            <button
              type="button"
              onClick={() => navigateToSearch(hasSelectedCity ? selectedCity : undefined)}
              className="inline-flex items-center gap-2 text-[#E01E42] font-black text-[15px] hover:underline self-start sm:self-auto cursor-pointer"
            >
              <span>{t("publicHome.findParkingNearMe", "Find parking near me")}</span>
              <ArrowRight className="w-4.5 h-4.5 stroke-[3]" />
            </button>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── HOW IT WORKS (3 STEPS) ─────────────────────────── */}
      <section id="how-it-works" className="w-full py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 border-b border-[#E5E5E7]/80 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto flex flex-col gap-16 sm:gap-20">
          <div className="flex flex-col gap-3.5">
            <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
              {t("publicHome.howItWorksEyebrow", "A SIMPLER WAY TO PARK")}
            </span>
            <h2 className="text-3xl sm:text-5xl lg:text-[56px] font-black text-[#111215] dark:text-white leading-[1.08] tracking-tight">
              {t("publicHome.howItWorksTitle", "Three steps. One less thing to think about.")}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14">
            {/* Step 1 */}
            <div className="flex flex-col gap-7 p-8 rounded-3xl bg-[#FFF7F8] dark:bg-slate-900 border-2 border-[#FBD7DC] dark:border-rose-950/60 shadow-xs hover:border-[#E01E42] hover:shadow-md transition-all">
              <div className="flex items-center gap-4">
                <div className="w-[62px] h-[62px] rounded-2xl bg-white dark:bg-slate-800 border-2 border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-xs">
                  <MapPin className="w-7 h-7 stroke-[2.5]" />
                </div>
                <div className="h-[2px] flex-grow bg-[#FBD7DC] dark:bg-rose-950/60" />
                <span className="text-[20px] font-black text-[#E01E42]">01</span>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-[22px] sm:text-[24px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.step1Title", "Tell us where and when")}
                </h3>
                <p className="text-[15px] sm:text-[16px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                  {t(
                    "publicHome.step1Desc",
                    "Enter your destination, arrival and departure times. Choose a car or two-wheeler."
                  )}
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex flex-col gap-7 p-8 rounded-3xl bg-[#F6F8FA] dark:bg-slate-900 border-2 border-[#DCE4EC] dark:border-slate-800 shadow-xs hover:border-[#111215] dark:hover:border-slate-600 hover:shadow-md transition-all">
              <div className="flex items-center gap-4">
                <div className="w-[62px] h-[62px] rounded-2xl bg-white dark:bg-slate-800 border-2 border-[#111215]/15 dark:border-slate-700 flex items-center justify-center text-[#111215] dark:text-white flex-shrink-0 shadow-xs">
                  <SlidersHorizontal className="w-7 h-7 stroke-[2.5]" />
                </div>
                <div className="h-[2px] flex-grow bg-[#DCE4EC] dark:bg-slate-800" />
                <span className="text-[20px] font-black text-[#111215] dark:text-white">02</span>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-[22px] sm:text-[24px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.step2Title", "Pick the spot that fits")}
                </h3>
                <p className="text-[15px] sm:text-[16px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                  {t(
                    "publicHome.step2Desc",
                    "Compare location, price and parking details. Review the terms before you book."
                  )}
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex flex-col gap-7 p-8 rounded-3xl bg-[#F5F9F6] dark:bg-slate-900 border-2 border-[#D3E8DA] dark:border-emerald-950/60 shadow-xs hover:border-[#16A34A] hover:shadow-md transition-all">
              <div className="flex items-center gap-4">
                <div className="w-[62px] h-[62px] rounded-2xl bg-white dark:bg-slate-800 border-2 border-[#16A34A]/20 dark:border-emerald-900/40 flex items-center justify-center text-[#16A34A] flex-shrink-0 shadow-xs">
                  <TicketCheck className="w-7 h-7 stroke-[2.5]" />
                </div>
                <div className="h-[2px] flex-grow bg-[#D3E8DA] dark:bg-emerald-950/60" />
                <span className="text-[20px] font-black text-[#16A34A]">03</span>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-[22px] sm:text-[24px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.step3Title", "Book. Arrive. Park.")}
                </h3>
                <p className="text-[15px] sm:text-[16px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                  {t(
                    "publicHome.step3Desc",
                    "Keep your booking handy and follow the entry instructions at your chosen parking space."
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── EVERYDAY PLANS SECTION ─────────────────────────── */}
      <section className="w-full bg-[#F6F6F5] dark:bg-slate-950 py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 transition-colors">
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-20 items-center">
          {/* Left Concept Illustration */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <div className="relative w-full h-[340px] sm:h-[390px] rounded-[32px] bg-[#EDEEEB] dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 p-7 overflow-hidden shadow-sm">
              <span className="text-[11px] font-black text-[#575D64] dark:text-slate-400 uppercase tracking-widest">
                {t("publicHome.plansEyebrow1", "PARKING THAT FITS YOUR DAY")}
              </span>

              {/* Buildings and Street Illustration */}
              <div className="absolute inset-x-0 bottom-0 h-[112px] bg-[#DADDD9] dark:bg-slate-800 border-t-8 border-white dark:border-slate-700">
                <div className="absolute top-1/2 inset-x-6 -translate-y-1/2 flex justify-between">
                  <div className="w-12 h-1 bg-white dark:bg-slate-600 rounded" />
                  <div className="w-12 h-1 bg-white dark:bg-slate-600 rounded" />
                  <div className="w-12 h-1 bg-white dark:bg-slate-600 rounded" />
                  <div className="w-12 h-1 bg-white dark:bg-slate-600 rounded" />
                </div>
              </div>

              {/* Office building */}
              <div className="absolute left-10 bottom-[112px] w-34 h-48 bg-[#C5C9C7] dark:bg-slate-700 rounded-t-xl p-3.5 flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                  <div className="h-4 bg-[#F8F8F6] dark:bg-slate-600 rounded-xs" />
                </div>
                <div className="mt-auto mx-auto w-9 h-11 bg-[#8E9593] dark:bg-slate-500 rounded-t-xs" />
              </div>

              {/* Local shop */}
              <div className="absolute left-48 bottom-[112px] w-34 h-28 bg-[#D2D5D0] dark:bg-slate-700 rounded-t-lg p-2.5 flex flex-col justify-between">
                <div className="h-4 bg-white dark:bg-slate-600 rounded shadow-xs -mx-1" />
                <div className="flex gap-2">
                  <div className="flex-1 h-13 bg-[#A2AAA6] dark:bg-slate-600 rounded-xs" />
                  <div className="w-7 h-17 bg-[#B3BAB6] dark:bg-slate-500 rounded-t-xs" />
                </div>
              </div>

              {/* Parking Sign Post */}
              <div className="absolute right-12 bottom-[112px] flex flex-col items-center">
                <div className="w-11 h-11 rounded-xl bg-[#E01E42] text-white flex items-center justify-center font-black text-[22px] shadow-md">
                  P
                </div>
                <div className="w-1.5 h-24 bg-[#9EA5A0] dark:bg-slate-500" />
              </div>

              {/* Car on street */}
              <div className="absolute right-14 bottom-5 z-10 flex items-center">
                <img
                  src={carTopViewImg}
                  alt="Car on street"
                  className="w-[84px] sm:w-[98px] h-auto object-contain -rotate-90 drop-shadow-xl select-none pointer-events-none"
                />
              </div>

              {/* Destination badge */}
              <div className="absolute bottom-6 left-6 bg-white/95 dark:bg-slate-800/95 backdrop-blur-xs rounded-xl px-3.5 py-2 border border-[#E5E5E7] dark:border-slate-700 shadow-sm flex items-center gap-2 z-10">
                <MapPin className="w-4 h-4 text-[#E01E42] stroke-[2.5]" />
                <div className="flex items-center gap-1.5 text-[12px] font-black text-[#111215] dark:text-white">
                  <span>{t("publicHome.indiranagarMetro", "Indiranagar Metro")}</span>
                  <span className="text-[#C4C7C5] font-normal">•</span>
                  <span className="text-[11px] font-semibold text-[#575D64] dark:text-slate-400">{t("publicHome.bayB2", "Bay B2")}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Benefits & Use Cases */}
          <div className="lg:col-span-7 flex flex-col gap-10 order-1 lg:order-2">
            <div className="flex flex-col gap-3.5">
              <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                {t("publicHome.plansEyebrow2", "FOR THE WAY YOU MOVE")}
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-[56px] font-black text-[#111215] dark:text-white leading-[1.08] tracking-tight">
                {t("publicHome.plansTitleLine1", "Make room for your plans.")}
                <br />
                {t("publicHome.plansTitleLine2", "Not parking worries.")}
              </h2>
              <p className="text-[16px] sm:text-[18px] font-semibold text-[#575D64] dark:text-slate-400 leading-relaxed">
                {t("publicHome.plansSubtitle", "A better start to the everyday, wherever your day takes you.")}
              </p>
            </div>

            <div className="flex flex-col gap-5 sm:gap-6">
              <div className="flex items-start gap-5 p-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 hover:border-[#E01E42]/50 hover:bg-[#FFF9FA] dark:hover:bg-slate-800/60 shadow-xs transition-all">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF2F4] dark:bg-rose-950/40 border-2 border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-xs mt-0.5">
                  <BriefcaseBusiness className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-[20px] font-black text-[#111215] dark:text-white tracking-tight">
                    {t("publicHome.commuteTitle", "Your everyday commute")}
                  </h3>
                  <p className="text-[15px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                    {t("publicHome.commuteDesc", "Find parking near the office or your metro connection.")}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-5 p-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 hover:border-[#E01E42]/50 hover:bg-[#FFF9FA] dark:hover:bg-slate-800/60 shadow-xs transition-all">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF2F4] dark:bg-rose-950/40 border-2 border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-xs mt-0.5">
                  <Coffee className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-[20px] font-black text-[#111215] dark:text-white tracking-tight">
                    {t("publicHome.outAboutTitle", "Your out-and-about days")}
                  </h3>
                  <p className="text-[15px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                    {t("publicHome.outAboutDesc", "Explore spaces around shops, cafés and city errands.")}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-5 p-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 hover:border-[#E01E42]/50 hover:bg-[#FFF9FA] dark:hover:bg-slate-800/60 shadow-xs transition-all">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF2F4] dark:bg-rose-950/40 border-2 border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-xs mt-0.5">
                  <CalendarCheck className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-[20px] font-black text-[#111215] dark:text-white tracking-tight">
                    {t("publicHome.advanceTitle", "Your plans, made in advance")}
                  </h3>
                  <p className="text-[15px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed">
                    {t("publicHome.advanceDesc", "Compare options before you leave, not after you arrive.")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── FOR PARKING OWNERS ─────────────────────────── */}
      <section className="w-full py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20">
        <div className="max-w-[1360px] mx-auto rounded-[32px] bg-[#FFF2F4] dark:bg-slate-900 border-2 border-[#E01E42]/20 dark:border-rose-950/60 p-8 sm:p-14 lg:p-18 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-18 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 flex flex-col gap-7">
              <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                {t("publicHome.ownerEyebrow", "HAVE A PARKING SPACE?")}
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-[52px] font-black text-[#111215] dark:text-white leading-[1.08] tracking-tight">
                {t("publicHome.ownerTitleLine1", "An empty space.")}
                <br />
                {t("publicHome.ownerTitleLine2", "A new opportunity.")}
              </h2>
              <p className="text-[16px] sm:text-[18px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed max-w-[540px]">
                {t(
                  "publicHome.ownerSubtitle",
                  "Help drivers find a place to park. Tell us about your property and explore listing your space on ParkYourVehicles."
                )}
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate("/become-seller")}
                  className="h-[58px] px-9 rounded-[14px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-white font-black text-[16px] tracking-wide inline-flex items-center gap-3 transition-all shadow-lg shadow-[#E01E42]/25 cursor-pointer"
                >
                  <span>{t("publicHome.listSpaceBtn", "List your parking space")}</span>
                  <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent("select-enquiry-type", { detail: { type: "seller" } }));
                    document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="h-[58px] px-7 rounded-[14px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#111215] dark:text-white border-2 border-[#E5E5E7] dark:border-slate-700 font-black text-[15px] tracking-wide inline-flex items-center gap-2.5 transition-all cursor-pointer"
                >
                  <span>{t("publicHome.sellerEnquiryCta", "Send Seller Enquiry")}</span>
                </button>
              </div>
            </div>

            {/* Right Concept Box */}
            <div className="lg:col-span-5">
              <div className="relative w-full h-[280px] sm:h-[310px] rounded-[24px] bg-[#F3E9EB] dark:bg-slate-800/60 border border-[#E5DDDF] dark:border-slate-700 overflow-hidden p-7 shadow-xs flex flex-col justify-end">
                {/* Garage Building */}
                <div className="absolute inset-x-8 top-12 bottom-0 bg-[#DAD3D4] dark:bg-slate-700 rounded-t-2xl p-5 flex flex-col items-center">
                  <div className="bg-white dark:bg-slate-800 rounded px-3.5 py-1 text-[10px] font-black text-[#111215] dark:text-white tracking-widest uppercase shadow-xs">
                    {t("publicHome.parkingSign", "PARKING")}
                  </div>

                  <div className="mt-4 w-full flex-grow bg-[#B9B5B6] dark:bg-slate-600 rounded-t-xl p-4 grid grid-cols-2 gap-4">
                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md relative flex items-center justify-center p-1">
                      <img
                        src={carTopViewImg}
                        alt="Parked customer car"
                        className="w-[34px] sm:w-[40px] h-auto object-contain drop-shadow-md select-none pointer-events-none"
                      />
                    </div>

                    <div className="border-t-2 border-x-2 border-white dark:border-slate-700 rounded-t-md relative flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center text-[#E01E42] shadow-sm">
                        <Plus className="w-5 h-5 stroke-[3]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Host space status */}
                <div className="absolute top-5 left-7 bg-white/95 dark:bg-slate-800/95 backdrop-blur-xs rounded-xl px-3.5 py-2 border border-[#E5E5E7] dark:border-slate-700 shadow-sm flex items-center gap-2 z-10">
                  <CircleParking className="w-4 h-4 text-[#E01E42] stroke-[2.5]" />
                  <div className="flex items-center gap-1.5 text-[12px] font-black text-[#111215] dark:text-white">
                    <span>{t("publicHome.ownerBayAvailable", "Bay 02 Available")}</span>
                    <span className="text-[#C4C7C5] font-normal">•</span>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {t("publicHome.ownerReadyToHost", "Ready to Host")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── MOBILE APP SHOWCASE CAROUSEL ─────────────────────────── */}
      <AppShowcaseCarousel
        onOpenDownloadModal={(platform) => {
          setAppPlatform(platform);
          setAppModalOpen(true);
        }}
      />

      {/* ─────────────────────────── BUILT BY SLOG SOLUTIONS ─────────────────────────── */}
      <BuiltBySlogSection />

      {/* ─────────────────────────── FAQ SECTION ─────────────────────────── */}
      <section id="faq" className="w-full py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 border-t border-[#E5E5E7]/80 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-20">
          {/* FAQ Intro */}
          <div className="lg:col-span-5 flex flex-col gap-7">
            <div className="flex flex-col gap-3.5">
              <span className="text-[13px] font-black tracking-[0.2em] text-[#E01E42] uppercase">
                {t("publicHome.faqEyebrow", "GOOD TO KNOW")}
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-black text-[#111215] dark:text-white leading-[1.08] tracking-tight">
                {t("publicHome.faqTitleLine1", "A few things you")}
                <br />
                {t("publicHome.faqTitleLine2", "might be wondering.")}
              </h2>
            </div>
            <p className="text-[16px] sm:text-[18px] font-semibold text-[#575D64] dark:text-slate-400 leading-relaxed">
              {t("publicHome.faqSubtitle", "Planning your first booking? Start here.")}
            </p>
            <div>
              <button
                type="button"
                onClick={() => navigate("/contact")}
                className="text-[16px] font-black text-[#E01E42] hover:underline inline-flex items-center gap-2 cursor-pointer"
              >
                <span>{t("publicHome.visitHelpCentre", "Visit the help centre")}</span>
                <ArrowRight className="w-4.5 h-4.5 stroke-[3]" />
              </button>
            </div>
          </div>

          {/* FAQ Accordion List */}
          <div className="lg:col-span-7 flex flex-col gap-4.5">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className={`p-6 sm:p-7 rounded-2xl border-2 transition-all ${
                    isOpen
                      ? "bg-[#FFF6F7] dark:bg-rose-950/20 border-[#E01E42]/35 dark:border-rose-900/50 shadow-xs"
                      : "bg-[#F8F9FA] dark:bg-slate-900 border-[#E5E5E7] dark:border-slate-800 hover:border-[#ADB1B4] dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-800/60 shadow-2xs"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-6 text-left font-black text-[18px] sm:text-[20px] text-[#111215] dark:text-white hover:text-[#E01E42] transition-colors cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <div
                      className={`w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                        isOpen
                          ? "bg-[#E01E42] border-[#E01E42] text-white shadow-xs"
                          : "bg-white dark:bg-slate-800 border-[#E5E5E7] dark:border-slate-700 text-[#111215] dark:text-white"
                      }`}
                    >
                      {isOpen ? <Minus className="w-4.5 h-4.5 stroke-[3]" /> : <Plus className="w-4.5 h-4.5 stroke-[3]" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="pt-4.5 pr-8 text-[15px] sm:text-[16px] font-medium text-[#4C4E55] dark:text-slate-300 leading-relaxed animate-fadeIn">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────────── SELLER & BUYER ENQUIRY SECTION ─────────────────────────── */}
      <EnquiryFormSection id="enquiry" source="main_page" />

      {/* ─────────────────────────── BOTTOM INVITATION BANNER ─────────────────────────── */}
      <section className="w-full px-6 sm:px-10 lg:px-16 xl:px-20 py-8">
        <div className="max-w-[1360px] mx-auto rounded-[32px] bg-[#E01E42] py-16 sm:py-20 px-8 sm:px-14 lg:px-20 text-white shadow-xl shadow-[#E01E42]/20 flex flex-col md:flex-row md:items-center justify-between gap-10">
          <div className="flex flex-col gap-3.5 max-w-[740px]">
            <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-black leading-[1.06] tracking-tight text-white">
              {t("publicHome.bannerTitle", "Your next stop starts with a spot.")}
            </h2>
            <p className="text-[18px] sm:text-[20px] font-semibold text-white/95">
              {t("publicHome.bannerSubtitle", "Set your destination. Find your parking. Get on with your day.")}
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="h-[58px] px-10 rounded-[14px] bg-white dark:bg-slate-900 text-[#E01E42] hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.99] font-black text-[16px] tracking-wide inline-flex items-center gap-3 transition-all shadow-xl shadow-black/15 cursor-pointer flex-shrink-0"
            >
              <span>{t("publicHome.bannerBtn", "Find my parking")}</span>
              <ArrowRight className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </section>

      {/* ─────────────────────────── SITE FOOTER ─────────────────────────── */}
      <footer className="w-full bg-white dark:bg-slate-950 pt-20 pb-16 px-6 sm:px-10 lg:px-16 xl:px-20 border-t-2 border-[#E5E5E7] dark:border-slate-800 mt-12 transition-colors">
        <div className="max-w-[1360px] mx-auto flex flex-col gap-16">
          {/* Top Columns */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-16">
            {/* Brand column */}
            <div className="md:col-span-5 flex flex-col gap-5">
              <div className="flex items-center gap-3.5">
                <div className="h-[44px] w-[40px] rounded-[12px] bg-[#E01E42] flex items-center justify-center text-white text-[26px] font-black shadow-sm">
                  P
                </div>
                <span className="text-[24px] font-black text-[#111215] dark:text-white tracking-tight">
                  ParkYourVehicles
                </span>
              </div>
              <p className="text-[15px] font-medium text-[#575D64] dark:text-slate-400 leading-relaxed max-w-[380px]">
                {t(
                  "publicHome.footerSlogan",
                  "A simpler way to find and book parking. For the places you go, and the plans you make."
                )}
              </p>
              <div className="inline-flex items-center gap-2.5 text-[13px] font-bold text-[#575D64] dark:text-slate-400">
                <MapPin className="w-4.5 h-4.5 text-[#E01E42] stroke-[2.5]" />
                <span>{t("publicHome.footerMadeIn", "Made for journeys across India")}</span>
              </div>

              <div className="pt-5 mt-1 border-t border-[#E5E5E7] dark:border-slate-800 flex flex-col gap-2 max-w-[420px]">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64666C] dark:text-slate-500">
                    {t("publicHome.footerProductOf", "A product of")}
                  </span>
                  <a
                    href="https://www.slogsolutions.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1.5 self-start text-[14px] font-black text-[#111215] dark:text-white tracking-tight hover:text-[#E01E42] dark:hover:text-rose-400 transition-colors"
                  >
                    {t("publicHome.footerCompanyName", "Slog Solutions Pvt. Ltd.")}
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5] text-[#A5A6AB] group-hover:text-[#E01E42] transition-colors" />
                  </a>
                </div>
                <div className="flex flex-col gap-1.5 text-[13px] text-[#575D64] dark:text-slate-400 leading-relaxed">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#111215]/70 dark:text-slate-300">
                    {t("publicHome.footerCorporateAddressLabel", "Corporate Address")}
                  </span>
                  <div className="flex items-start gap-2 font-medium">
                    <Building2 className="w-4 h-4 text-[#E01E42] stroke-[2.25] mt-0.5 flex-shrink-0" />
                    <span>
                      {t(
                        "publicHome.footerCorporateAddress",
                        "1st Floor, Institution of Engineers, Near ISBT, Dehradun (UK) – 248001"
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-medium">
                    <Mail className="w-4 h-4 text-[#E01E42] stroke-[2.25] flex-shrink-0" />
                    <span>
                      {t("publicHome.footerEmailLabel", "Email:")}{" "}
                      <a
                        href="mailto:support@slogsolutions.com"
                        className="font-semibold text-[#111215] dark:text-slate-200 hover:text-[#E01E42] dark:hover:text-rose-400 transition-colors"
                      >
                        support@slogsolutions.com
                      </a>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Links Column: For drivers */}
            <div className="md:col-span-2 sm:col-span-4 flex flex-col gap-4">
              <h3 className="text-[15px] font-black text-[#111215] dark:text-white uppercase tracking-wider">
                {t("publicHome.footerForDrivers", "For drivers")}
              </h3>
              <button
                type="button"
                onClick={() => navigate("/find")}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerFindParking", "Find parking")}
              </button>
              <button
                type="button"
                onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerHowItWorks", "How it works")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/bookings")}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerMyBookings", "My bookings")}
              </button>
              <button
                type="button"
                onClick={() => document.getElementById("download-app")?.scrollIntoView({ behavior: "smooth" })}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerDownloadApp", "Download app")}
              </button>
            </div>

            {/* Links Column: For space owners */}
            <div className="md:col-span-3 sm:col-span-4 flex flex-col gap-4">
              <h3 className="text-[15px] font-black text-[#111215] dark:text-white uppercase tracking-wider">
                {t("publicHome.footerForOwners", "For space owners")}
              </h3>
              <button
                type="button"
                onClick={() => navigate("/become-seller")}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerListSpace", "List your space")}
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent("select-enquiry-type", { detail: { type: "seller" } }));
                  document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerOwnerEnquiries", "Owner enquiries")}
              </button>
            </div>

            {/* Links Column: Need a hand? */}
            <div className="md:col-span-2 sm:col-span-4 flex flex-col gap-4">
              <h3 className="text-[15px] font-black text-[#111215] dark:text-white uppercase tracking-wider">
                {t("publicHome.footerNeedHand", "Need a hand?")}
              </h3>
              <button
                type="button"
                onClick={() => navigate("/contact")}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerHelpContact", "Help & Contact us")}
              </button>
              
              <button
                type="button"
                onClick={() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth" })}
                className="text-[14px] font-semibold text-[#575D64] dark:text-slate-400 hover:text-[#E01E42] dark:hover:text-rose-400 text-left transition-colors cursor-pointer"
              >
                {t("publicHome.footerFaqs", "FAQs")}
              </button>
            </div>
          </div>

          {/* Bottom Legal bar */}
          <div className="pt-10 border-t border-[#E5E5E7] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-[13px] font-medium text-[#575D64] dark:text-slate-500">
            <span>{t("publicHome.footerCopyright", "© 2026 SLOG SOLUTIONS PRIVATE LIMITED. All rights reserved.")}</span>
            <div className="flex items-center gap-7">
              <button
                type="button"
                onClick={() => navigate("/privacy")}
                className="hover:text-[#111215] dark:hover:text-white transition-colors cursor-pointer font-semibold"
              >
                {t("publicHome.footerPrivacy", "Privacy policy")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/terms")}
                className="hover:text-[#111215] dark:hover:text-white transition-colors cursor-pointer font-semibold"
              >
                {t("publicHome.footerTerms", "Terms of use")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/cancellation")}
                className="hover:text-[#111215] dark:hover:text-white transition-colors cursor-pointer font-semibold"
              >
                {t("publicHome.footerCancellation", "Cancellation policy")}
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ─────────────────────────── APP DOWNLOAD MODAL ─────────────────────────── */}
      {appModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-5 animate-fadeIn"
          onClick={() => setAppModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl border-2 border-[#E5E5E7] dark:border-slate-800 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAppModalOpen(false)}
              className="absolute top-6 right-6 w-9 h-9 rounded-full bg-[#F6F6F5] dark:bg-slate-800 flex items-center justify-center text-[#64666C] dark:text-slate-400 hover:text-[#111215] dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>

            <div className="flex items-center gap-4 mb-6">
              <div className="h-[48px] w-[44px] rounded-[14px] bg-[#E01E42] flex items-center justify-center text-white text-[26px] font-black shadow-sm">
                P
              </div>
              <div>
                <h3 className="text-[21px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.appModalTitle", "Download ParkYourVehicles")}
                </h3>
                <p className="text-[13px] font-semibold text-[#575D64] dark:text-slate-400">
                  {t("publicHome.appModalSub", "Available on Android & iOS")}
                </p>
              </div>
            </div>

            <div className="py-5 border-y border-[#E5E5E7] dark:border-slate-800 flex flex-col gap-4 my-2">
              <div className="flex items-center gap-3.5 text-[14px] font-bold text-[#111215] dark:text-slate-100">
                <CheckCircle2 className="w-5 h-5 text-[#E01E42] flex-shrink-0 stroke-[2.5]" />
                <span>{t("publicHome.appModalFeature1", "Turn-by-turn live navigation to gate")}</span>
              </div>
              <div className="flex items-center gap-3.5 text-[14px] font-bold text-[#111215] dark:text-slate-100">
                <CheckCircle2 className="w-5 h-5 text-[#E01E42] flex-shrink-0 stroke-[2.5]" />
                <span>{t("publicHome.appModalFeature2", "Instant QR code check-in & gate pass")}</span>
              </div>
              <div className="flex items-center gap-3.5 text-[14px] font-bold text-[#111215] dark:text-slate-100">
                <CheckCircle2 className="w-5 h-5 text-[#E01E42] flex-shrink-0 stroke-[2.5]" />
                <span>{t("publicHome.appModalFeature3", "Real-time bay extension with 1-tap UPI")}</span>
              </div>
            </div>

            <div className="pt-5 flex flex-col gap-3.5">
              <a
                href="https://play.google.com"
                target="_blank"
                rel="noreferrer"
                className="w-full h-13 rounded-[14px] bg-[#111215] hover:bg-black dark:bg-rose-600 dark:hover:bg-rose-700 text-white font-black text-[15px] flex items-center justify-center gap-3 shadow-sm transition-all"
              >
                <Smartphone className="w-5 h-5 text-emerald-400 dark:text-white stroke-[2.5]" />
                <span>{t("publicHome.appModalGoogle", "Get it on Google Play")}</span>
              </a>

              <a
                href="https://apple.com"
                target="_blank"
                rel="noreferrer"
                className="w-full h-13 rounded-[14px] bg-[#F6F6F5] hover:bg-[#EDEEEB] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#111215] dark:text-white border-2 border-[#E5E5E7] dark:border-slate-700 font-black text-[15px] flex items-center justify-center gap-3 transition-all"
              >
                <Smartphone className="w-5 h-5 text-[#111215] dark:text-white stroke-[2.5]" />
                <span>{t("publicHome.appModalApple", "Download on the App Store")}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
