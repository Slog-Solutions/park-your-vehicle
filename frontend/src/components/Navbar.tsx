import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LogOut,
  User as UserIcon,
  Calendar,
  LayoutDashboard,
  Bell,
  Shield,
  MapPin,
  Smartphone,
} from "lucide-react";
import {
  MdCalendarMonth,
  MdDashboard,
  MdHome,
  MdMap,
  MdOutlineDarkMode,
  MdOutlineLightMode,
  MdPerson,
} from "react-icons/md";
import { useRole } from "../context/RoleContext";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "./LanguageSwitcher";


// Vite serves files from public/ at the root path — use the root path instead of importing from /public
const logoUrl = "/Park_your_Vehicle_log.png";


export default function Navbar() {
  const { t } = useTranslation();
  // NOTE: we request refreshUser so Navbar always shows up-to-date kycStatus
  const { isAuthenticated, logout, user, refreshUser } = useAuth();
  const { role } = useRole();

  // SSR-safe window usage for initial state
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const [unreadCount] = useState(0);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
      return true;
    }
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("darkMode") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
    }
    try {
      localStorage.setItem("darkMode", String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleLogout = () => {
    setShowLogoutDialog(false);
    logout?.();
    navigate('/');
  };
  const location = useLocation();
  const navigate = useNavigate(); // ✅ NEW
  const isSeller = role === "seller" || user?.role === "seller" || (user as any)?.isSeller === true || location.pathname.includes('/seller') || location.pathname.includes('/dashboard');

  const isAdminUser = Boolean((user as any)?.isAdmin || (user as any)?.isSuperAdmin);
  const isSuperAdminUser = Boolean((user as any)?.isSuperAdmin);
  const isCaptainUser = Boolean(user?.isCaptain);
  const isPoliceUser = Boolean((user as any)?.isPolice);


  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // ---- Guarded refreshUser: call only once per user id ----
  // Remember which user id we've already refreshed to avoid loops
  const lastRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = (user as any)?._id ?? null; // keep safe typing
    if (!isAuthenticated || !userId) return;

    // If we already refreshed for this user id, skip
    if (lastRef.current === userId) return;

    lastRef.current = userId;

    // fire-and-forget
    (async () => {
      try {
        await refreshUser();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("Navbar: refreshUser failed", err);
      }
    })();
  }, [isAuthenticated, (user as any)?._id, refreshUser]);

  // New: inject small role-based stylesheet and set data-role attribute so .home-icon can change color
  useEffect(() => {
    try {
      document.body.setAttribute("data-role", role);
    } catch {
      /* ignore in SSR */
    }

    const styleId = "navbar-role-styles";
    const existing = document.getElementById(styleId) as HTMLStyleElement | null;
    const red = "#ef4444"; // tailwind red-500
    const green = "#16a34a"; // tailwind emerald-600

    const css = `
      body[data-role="seller"] .home-icon { color: ${red} !important; }
      body[data-role="buyer"]  .home-icon { color: ${green} !important; }
      body[data-role="seller"] .home-icon svg { fill: ${red} !important; }
      body[data-role="buyer"]  .home-icon svg { fill: ${green} !important; }
    `;

    if (existing) {
      existing.textContent = css;
    } else {
      const style = document.createElement("style");
      style.id = styleId;
      style.type = "text/css";
      style.appendChild(document.createTextNode(css));
      document.head.appendChild(style);
    }

    return () => {
      const s = document.getElementById(styleId);
      if (s) s.textContent = "";
    };
  }, [role]);

  const isActive = (path: string) => location.pathname === path;
  const getNavItemClass = (path: string) =>
    isActive(path)
      ? "bg-slate-100 dark:bg-slate-800 text-red-600 dark:text-red-400 font-bold border border-slate-200/90 dark:border-slate-700 rounded-xl px-2 xl:px-3 py-2 shadow-xs transition-all flex items-center gap-1.5 text-xs xl:text-sm whitespace-nowrap shrink-0"
      : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70 rounded-xl px-2 xl:px-3 py-2 transition-all font-semibold text-xs xl:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0";

  // -------------------------
  // Robust KYC visibility check
  // -------------------------
  const rawKyc = (user as any)?.kycStatus ?? null;
  const kycNormalized =
    typeof rawKyc === "string" ? rawKyc.trim().toLowerCase() : null;
  const shouldShowKYC = !(kycNormalized === "submitted" || kycNormalized === "approved");
  // -------------------------

  if (isMobile) {
    return (
      <>
        {/* Mobile top bar with logo and language selector */}
        <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 py-2 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img className="h-7 w-7 object-contain" src={logoUrl} alt="ParkYourVehicles" />
            <span className="text-sm font-black text-slate-900 dark:text-white tracking-tight">ParkYourVehicles</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {isDark ? <MdOutlineLightMode className="text-base text-amber-500" /> : <MdOutlineDarkMode className="text-base" />}
            </button>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                aria-label={t("nav.notifications")}
                className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <Bell size={15} />
              </button>
            )}
          </div>
        </header>

        {/* Mobile bottom nav */}
        <nav className="fixed bottom-3 left-3 right-3 z-50 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-2 shadow-xl backdrop-blur-2xl text-slate-900 dark:text-slate-100">
          <div className="flex items-center justify-around">
            {isAuthenticated ? (
              <>
                {/* Home */}
                <Link to="/" className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/") ? "bg-slate-100 text-red-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}>
                  <MdHome className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">{t("nav.home")}</span>
                </Link>

                {/* Register Space for sellers */}
                {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
                  <Link
                    to="/register-parking"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/register-parking") ? "bg-slate-100 text-teal-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <MdMap className="h-5 w-5" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.registerSpace")}</span>
                  </Link>
                )}

                {/* Bookings (buyer) */}
                {!isAdminUser && !isCaptainUser && role === "buyer" && (
                  <Link
                    to="/bookings"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/bookings") ? "bg-slate-100 text-rose-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <Calendar className="h-5 w-5" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.myBookings")}</span>
                  </Link>
                )}

                {/* List your parking (buyer -> seller signup, separate account) */}
                {!isAdminUser && !isCaptainUser && role === "buyer" && (
                  <Link
                    to="/become-seller"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/become-seller") ? "bg-slate-100 text-teal-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <MapPin className="h-5 w-5" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.becomeSeller")}</span>
                  </Link>
                )}

                {/* Dashboard (seller) */}
                {!isAdminUser && !isCaptainUser && role === "seller" && (
                  <button
                    onClick={() => navigate('/dashboard?page=dashboard')}
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${location.pathname.includes('/dashboard') ? "bg-slate-100 text-teal-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <LayoutDashboard className="h-5 w-5" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.dashboard")}</span>
                  </button>
                )}

                {/* Captain Panel */}
                {isCaptainUser && (
                  <Link
                    to="/captain"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/captain") ? "bg-slate-100 text-blue-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <LayoutDashboard className="h-5 w-5 text-blue-600" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.captain")}</span>
                  </Link>
                )}

                {/* Admin Panel */}
                {isAdminUser && (
                  <Link
                    to="/admin"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/admin") ? "bg-slate-100 text-purple-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <LayoutDashboard className="h-5 w-5 text-purple-600" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.admin")}</span>
                  </Link>
                )}

                {/* Super Admin Panel */}
                {isSuperAdminUser && (
                  <Link
                    to="/super-admin"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/super-admin") ? "bg-slate-100 text-indigo-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <LayoutDashboard className="h-5 w-5 text-indigo-600" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.superAdmin")}</span>
                  </Link>
                )}

                {/* Police Dashboard */}
                {isPoliceUser && (
                  <Link
                    to="/police"
                    className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/police") ? "bg-slate-100 text-blue-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    <Shield className="h-5 w-5 text-blue-600" />
                    <span className="text-[10px] font-bold mt-0.5">{t("nav.police")}</span>
                  </Link>
                )}

                {/* Profile */}
                <Link
                  to="/profileuser"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/profileuser") ? "bg-slate-100 text-red-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <UserIcon className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">{(user as any)?.name ? (user as any).name.split(' ')[0] : t("nav.profile")}</span>
                </Link>

                <button
                  onClick={() => setShowLogoutDialog(true)}
                  className="flex flex-col items-center px-3 py-1.5 rounded-2xl text-rose-600 hover:text-rose-700 transition-colors"
                >
                  <LogOut className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">{t("nav.logout")}</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/blogs" className={`flex flex-col items-center px-3 py-1.5 rounded-2xl ${isActive("/blogs") ? "bg-slate-100 text-red-600" : "text-slate-600"}`}>
                  <span className="text-base font-bold">✍</span>
                  <span className="text-[10px] font-bold mt-0.5">{t("nav.blog")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    if (location.pathname === "/") {
                      document.getElementById("download-app")?.scrollIntoView({ behavior: "smooth" });
                    } else {
                      navigate("/#download-app");
                    }
                  }}
                  className="flex flex-col items-center px-3 py-1.5 rounded-2xl text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <Smartphone className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">App</span>
                </button>
                <Link to="/login" className="flex flex-col items-center px-3 py-1.5 text-slate-700 hover:text-slate-900 font-bold text-xs">
                  <UserIcon className="h-5 w-5" />
                  <span className="text-[10px]">{t("nav.login")}</span>
                </Link>
                <Link
                  to="/register"
                  className="flex items-center justify-center text-xs font-black text-white bg-gradient-to-r from-red-600 to-rose-600 px-3.5 py-2 rounded-2xl shadow-md"
                >
                  <span>{t("nav.register")}</span>
                </Link>
              </>
            )}
          </div>
        </nav>
      </>
    );
  }

  return (
    <>
      <nav className={`sticky top-0 z-50 w-full transition-all duration-300 bg-white dark:bg-slate-900 border-b border-[#E5E5E7] dark:border-slate-800 text-[#202124] dark:text-slate-100 ${
        isScrolled ? "shadow-xs" : ""
      }`}>
        <div className="w-full px-4 sm:px-6 xl:px-8 2xl:px-14">
          <div className="flex h-20 items-center justify-between gap-2 lg:gap-3 xl:gap-5">
            {/* Brand Logo & Role Badge */}
            <div className="flex items-center gap-2.5 xl:gap-3 shrink-0">
              <Link to="/" className="flex items-center gap-2 xl:gap-2.5 group shrink-0">
                <div className="h-[40px] w-[36px] rounded-[11px] bg-[#E01E42] flex items-center justify-center text-white text-[25px] font-black shadow-sm group-hover:scale-105 transition-transform flex-shrink-0">
                  P
                </div>
                <span className="text-lg xl:text-xl 2xl:text-[22px] font-black text-[#111215] dark:text-white tracking-tight whitespace-nowrap">
                  ParkYourVehicles
                </span>
              </Link>

              {isAuthenticated && role !== 'buyer' && !(user as any)?.isSuperAdmin && (role === 'seller' || user?.isCaptain || (user as any)?.isAdmin) && (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border backdrop-blur-md whitespace-nowrap shrink-0 ${(user as any)?.isAdmin
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : user?.isCaptain
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-teal-50 text-teal-700 border-teal-200'
                  }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${(user as any)?.isAdmin
                    ? 'bg-indigo-500'
                    : user?.isCaptain
                      ? 'bg-blue-500'
                      : 'bg-teal-500'
                    } animate-pulse`} />
                  {(user as any)?.isAdmin
                    ? 'Admin'
                    : user?.isCaptain
                      ? 'Captain'
                      : 'Seller'}
                </span>
              )}
            </div>

            {/* Desktop Right Nav Items */}
            {isAuthenticated ? (
              <div className="hidden md:flex flex-1 items-center justify-end gap-1.5 lg:gap-2 xl:gap-3 2xl:gap-4 min-w-0">
                {/* Language Switcher */}
                <div className="shrink-0">
                  <LanguageSwitcher />
                </div>

                {/* Nav Links */}
                <div className="hidden lg:flex items-center gap-1 xl:gap-2 2xl:gap-3 min-w-0 max-w-full overflow-x-auto no-scrollbar py-1">
                  {/* Blog Link */}
                  <Link to="/blogs" className={getNavItemClass("/blogs")}>
                    <span>{t("nav.blog")}</span>
                  </Link>

                  {/* Home */}
                  <Link to="/" className={getNavItemClass("/")}>
                    <MdHome className="h-4 w-4 text-red-600 shrink-0" />
                    <span>{t("nav.home")}</span>
                  </Link>

                  {/* Register Space for sellers */}
                  {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
                    <Link to="/register-parking" className={getNavItemClass("/register-parking")}>
                      <MdMap className="h-4 w-4 text-teal-600 shrink-0" />
                      <span>{t("nav.registerSpace")}</span>
                    </Link>
                  )}

                  {/* Bookings for buyers */}
                  {!isAdminUser && !isCaptainUser && role === "buyer" && (
                    <Link to="/bookings" className={getNavItemClass("/bookings")}>
                      <MdCalendarMonth className="h-4 w-4 text-rose-600 shrink-0" />
                      <span>{t("nav.myBookings")}</span>
                    </Link>
                  )}

                  {/* List your parking (buyer -> seller signup, separate account) */}
                  {!isAdminUser && !isCaptainUser && role === "buyer" && (
                    <Link to="/become-seller" className={getNavItemClass("/become-seller")}>
                      <MdMap className="h-4 w-4 text-teal-600 shrink-0" />
                      <span>{t("nav.becomeSeller")}</span>
                    </Link>
                  )}

                  {/* Dashboard for sellers */}
                  {!isAdminUser && !isCaptainUser && role === "seller" && (
                    <button
                      onClick={() => navigate('/dashboard?page=dashboard')}
                      className={location.pathname.includes('/dashboard') ? "bg-slate-100 dark:bg-slate-800 text-teal-600 dark:text-teal-400 font-bold border border-slate-200/90 dark:border-slate-700 rounded-xl px-2 xl:px-3 py-2 shadow-xs transition-all flex items-center gap-1.5 text-xs xl:text-sm whitespace-nowrap shrink-0" : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70 rounded-xl px-2 xl:px-3 py-2 transition-all font-semibold text-xs xl:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"}
                    >
                      <MdDashboard className="h-4 w-4 text-teal-600 shrink-0" />
                      <span>{t("nav.dashboard")}</span>
                    </button>
                  )}

                  {/* Captain Panel Link */}
                  {isCaptainUser && (
                    <Link to="/captain" className={getNavItemClass("/captain")}>
                      <LayoutDashboard className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>{t("nav.captain")}</span>
                    </Link>
                  )}

                  {/* Admin Panel Link */}
                  {((user as any)?.isAdmin || (user as any)?.isSuperAdmin) && (
                    <Link to="/admin" className={getNavItemClass("/admin")}>
                      <LayoutDashboard className="h-4 w-4 text-purple-600 shrink-0" />
                      <span>{t("nav.admin")}</span>
                    </Link>
                  )}

                  {/* Super Admin Panel Link */}
                  {(user as any)?.isSuperAdmin && (
                    <Link to="/super-admin" className={getNavItemClass("/super-admin")}>
                      <LayoutDashboard className="h-4 w-4 text-indigo-600 shrink-0" />
                      <span>{t("nav.superAdmin")}</span>
                    </Link>
                  )}

                  {/* Police Dashboard Link */}
                  {(user as any)?.isPolice && (
                    <Link to="/police" className={getNavItemClass("/police")}>
                      <Shield className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>{t("nav.police")}</span>
                    </Link>
                  )}

                  {/* Profile */}
                  <Link to="/profileuser" className={getNavItemClass("/profileuser")}>
                    <MdPerson className="h-4 w-4 text-red-600 shrink-0" />
                    <span className="max-w-[110px] xl:max-w-[150px] truncate">{(user as any)?.name || t("nav.profile")}</span>
                  </Link>
                </div>

                {/* Theme Switcher, Notifications Bell & Logout */}
                <div className="flex items-center gap-1.5 xl:gap-2.5 shrink-0">
                  {/* Dark / Light Mode Toggle */}
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    className="flex h-9 w-9 xl:h-10 xl:w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                  >
                    {isDark ? <MdOutlineLightMode className="text-lg text-amber-500" /> : <MdOutlineDarkMode className="text-lg" />}
                  </button>

                  {/* Notifications Bell */}
                  <button
                    type="button"
                    onClick={() => navigate('/notifications')}
                    aria-label={t("nav.notifications")}
                    className="relative flex h-9 w-9 xl:h-10 xl:w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Bell size={17} />
                    {unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white shadow-xs">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Logout Button */}
                  <button
                    onClick={() => setShowLogoutDialog(true)}
                    className="flex items-center gap-1.5 xl:gap-2 px-3 xl:px-3.5 py-2 rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs xl:text-sm font-bold whitespace-nowrap shrink-0 transition hover:bg-rose-100 dark:hover:bg-rose-900/60"
                  >
                    <LogOut className="h-4 w-4 shrink-0" />
                    <span>{t("nav.logout")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-2 xl:gap-4 shrink-0">
                <div className="flex items-center gap-7">
                  {/* Find parking */}
                  <button
                    type="button"
                    onClick={() => {
                      navigate("/find");
                    }}
                    className={`text-[15px] transition-colors cursor-pointer ${
                      location.pathname === "/find" || location.pathname === "/search"
                        ? "text-[#E01E42] font-black"
                        : "text-[#111215] dark:text-slate-200 font-bold hover:text-[#E01E42]"
                    }`}
                  >
                    Find parking
                  </button>

                  {/* How it works */}
                  <button
                    type="button"
                    onClick={() => {
                      if (location.pathname === "/") {
                        document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
                      } else {
                        navigate("/#how-it-works");
                      }
                    }}
                    className="text-[15px] font-bold text-[#111215] dark:text-slate-200 hover:text-[#E01E42] transition-colors cursor-pointer"
                  >
                    How it works
                  </button>

                  {/* Blog */}
                  <Link
                    to="/blogs"
                    className="text-[15px] font-bold text-[#111215] dark:text-slate-200 hover:text-[#E01E42] transition-colors"
                  >
                    Blog
                  </Link>

                  {/* Help */}
                  <button
                    type="button"
                    onClick={() => {
                      if (location.pathname === "/") {
                        document.getElementById("faq")?.scrollIntoView({ behavior: "smooth" });
                      } else {
                        navigate("/#faq");
                      }
                    }}
                    className="text-[15px] font-bold text-[#111215] dark:text-slate-200 hover:text-[#E01E42] transition-colors cursor-pointer"
                  >
                    Help
                  </button>

                  {/* Separator */}
                  <div className="w-[1.5px] h-6 bg-[#E5E5E7] dark:bg-slate-700" />

                  {/* List your space */}
                  <Link
                    to="/become-seller"
                    className="text-[15px] font-black text-[#111215] dark:text-slate-200 hover:text-[#E01E42] transition-colors"
                  >
                    List your space
                  </Link>

                  {/* Sign in */}
                  <Link
                    to="/login"
                    className="h-[44px] px-5 flex items-center justify-center rounded-[11px] border-2 border-[#E5E5E7] dark:border-slate-700 bg-white dark:bg-slate-800 text-[14px] font-bold text-[#111215] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-xs"
                  >
                    Sign in
                  </Link>

                  {/* Download App */}
                  <button
                    type="button"
                    onClick={() => {
                      if (location.pathname === "/") {
                        const el = document.getElementById("download-app");
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth" });
                        }
                      } else {
                        navigate("/#download-app");
                      }
                    }}
                    className="h-[44px] px-5 flex items-center justify-center rounded-[11px] bg-[#111215] dark:bg-white text-[14px] font-black text-white dark:text-[#111215] hover:bg-black dark:hover:bg-slate-200 transition-colors shadow-sm cursor-pointer"
                  >
                    Download App
                  </button>

                  {/* Language Switcher */}
                  <LanguageSwitcher />

                  {/* Dark / Light Mode Toggle */}
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                  >
                    {isDark ? <MdOutlineLightMode className="text-lg text-amber-500" /> : <MdOutlineDarkMode className="text-lg" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </nav>

      {showLogoutDialog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-6 backdrop-blur-md"
          style={{ backgroundColor: 'rgba(7, 15, 25, 0.65)' }}
          onClick={() => setShowLogoutDialog(false)}>
          {isSeller ? (
            <div className="w-full max-w-sm bg-slate-900 border border-teal-500/30 rounded-3xl overflow-hidden shadow-2xl shadow-teal-950/60 p-6 text-white"
              onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-3.5 mb-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center flex-shrink-0 text-rose-400">
                  <LogOut size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white tracking-tight">{t("nav.logoutModalTitle")}</h3>
                  <p className="text-[11px] text-teal-200/60 font-medium">Partner Workspace Session</p>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                {t("nav.logoutModalDesc")}
              </p>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-11 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors">
                  {t("nav.logoutCancel")}
                </button>
                <button type="button" onClick={handleLogout}
                  className="flex-1 h-11 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-lg shadow-rose-900/40 transition-all">
                  {t("nav.logoutConfirm")}
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-xs bg-white rounded-2xl overflow-hidden shadow-2xl"
              onClick={e => e.stopPropagation()}>
              <div className="px-5 pt-5 pb-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0">
                  <LogOut className="text-red-500" size={17} />
                </div>
                <p className="text-[15px] font-bold text-gray-900">{t("nav.logoutModalTitle")}</p>
              </div>
              <p className="px-5 pb-4 text-[13px] text-gray-500">
                {t("nav.logoutModalDesc")}
              </p>
              <div className="flex gap-2 px-5 pb-5">
                <button type="button" onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold bg-gray-100 text-gray-600">
                  {t("nav.logoutCancel")}
                </button>
                <button type="button" onClick={handleLogout}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold text-white bg-red-500">
                  {t("nav.logoutConfirm")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}





// import React, { useState, useEffect, useRef } from "react";
// import { Link, useLocation, useNavigate } from "react-router-dom";
// import { useAuth } from "../context/AuthContext";
// import {
//   LogOut,
//   User as UserIcozzn,
//   Calendar,
//   LayoutDashboard,
//   Bell,
//   Home,
//   Map,
//   ArrowLeftRight,
// } from "lucide-react";
// import { useRole } from "../context/RoleContext";

// const logoUrl = "/Park_your_Vehicle_log.png";

// // ─── Role colour tokens ────────────────────────────────────
// const R = {
//   seller: {
//     accent: "#ef4444",
//     light: "#fef2f2",
//     border: "#fca5a5",
//     dot: "#ef4444",
//     grad: "linear-gradient(90deg,#ef4444,#e11d48)",
//   },
//   buyer: {
//     accent: "#16a34a",
//     light: "#f0fdf4",
//     border: "#86efac",
//     dot: "#16a34a",
//     grad: "linear-gradient(90deg,#16a34a,#059669)",
//   },
// };

// export default function Navbar() {
//   const { isAuthenticated, logout, user, refreshUser } = useAuth();
//   const { role, toggleRole } = useRole();
//   const location = useLocation();
//   const navigate = useNavigate();

//   const [width, setWidth] = useState(
//     typeof window !== "undefined" ? window.innerWidth : 1200
//   );
//   const [unreadCount] = useState(0);
//   const [showLogout, setShowLogout] = useState(false);

//   const c = R[(role as "seller" | "buyer")] ?? R.buyer;
//   const isMobile = width < 640;
//   const isTablet = width >= 640 && width < 1024;

//   useEffect(() => {
//     const fn = () => setWidth(window.innerWidth);
//     window.addEventListener("resize", fn);
//     return () => window.removeEventListener("resize", fn);
//   }, []);

//   // Guarded refreshUser
//   const lastUid = useRef<string | null>(null);
//   useEffect(() => {
//     const uid = (user as any)?._id ?? null;
//     if (!isAuthenticated || !uid || lastUid.current === uid) return;
//     lastUid.current = uid;
//     refreshUser().catch(() => {});
//   }, [isAuthenticated, (user as any)?._id]);

//   const active = (path: string) => location.pathname === path;
//   const kycRaw = (user as any)?.kycStatus ?? "";
//   const kycOk = ["submitted", "approved"].includes(kycRaw.trim().toLowerCase());
//   const userName = (user as any)?.name ?? "Profile";

//   const doLogout = () => {
//     setShowLogout(false);
//     logout?.();
//     navigate("/");
//   };

//   // ─── Visible nav links per role ───────────────────────────
//   const links = [
//     { to: "/", icon: <Home size={20} />, label: "Home", show: true },
//     {
//       to: "/register-parking",
//       icon: <Map size={20} />,
//       label: "Register",
//       show: role === "seller" && kycOk,
//     },
//     {
//       to: "/bookings",
//       icon: <Calendar size={20} />,
//       label: "Bookings",
//       show: role === "buyer",
//     },
//     {
//       to: "/dashboard",
//       icon: <LayoutDashboard size={20} />,
//       label: "Dashboard",
//       show: role === "seller",
//     },
//     {
//       to: "/profileuser",
//       icon: <UserIcon size={20} />,
//       label: userName.split(" ")[0],
//       show: true,
//     },
//   ].filter((l) => l.show);

//   // ══════════════════════════════════════════════════════════
//   // MOBILE — fixed bottom bar
//   // ══════════════════════════════════════════════════════════
//   if (isMobile) {
//     return (
//       <>
//         {/* top role stripe */}
//         {isAuthenticated && (
//           <div
//             className="fixed top-0 left-0 right-0 z-50 h-[3px]"
//             style={{ background: c.grad }}
//           />
//         )}

//         <nav
//           className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200"
//           style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
//         >
//           {isAuthenticated ? (
//             <>
//               {/* Role strip */}
//               <div className="flex items-center justify-between px-4 py-1.5 border-b border-gray-100 bg-gray-50">
//                 <span className="text-[11px] text-gray-400 font-medium truncate max-w-[140px]">
//                   {userName}
//                 </span>
//                 <button
//                   onClick={toggleRole}
//                   className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold"
//                   style={{
//                     background: c.light,
//                     borderColor: c.border,
//                     color: c.accent,
//                   }}
//                 >
//                   <span
//                     className="w-1.5 h-1.5 rounded-full"
//                     style={{ background: c.dot }}
//                   />
//                   <span className="capitalize">{role}</span>
//                   <ArrowLeftRight size={10} />
//                 </button>
//               </div>

//               {/* Icon row */}
//               <div className="flex items-center justify-around px-1 py-2">
//                 {links.map((l) => (
//                   <Link
//                     key={l.to}
//                     to={l.to}
//                     className="flex flex-col items-center gap-0.5 px-1 py-1 min-w-[44px]"
//                   >
//                     <div style={{ color: active(l.to) ? c.accent : "#9ca3af" }}>
//                       {l.icon}
//                     </div>
//                     <span
//                       className="text-[10px] font-semibold"
//                       style={{ color: active(l.to) ? c.accent : "#9ca3af" }}
//                     >
//                       {l.label}
//                     </span>
//                     {active(l.to) && (
//                       <div
//                         className="w-1 h-1 rounded-full"
//                         style={{ background: c.accent }}
//                       />
//                     )}
//                   </Link>
//                 ))}

//                 {/* Bell */}
//                 <button
//                   onClick={() => navigate("/notifications")}
//                   className="flex flex-col items-center gap-0.5 px-1 py-1 min-w-[44px]"
//                 >
//                   <div className="relative">
//                     <Bell size={20} color="#9ca3af" />
//                     {unreadCount > 0 && (
//                       <span
//                         className="absolute -top-1 -right-1 h-4 min-w-4 flex items-center justify-center rounded-full text-[9px] font-bold text-white px-1"
//                         style={{ background: c.accent }}
//                       >
//                         {unreadCount}
//                       </span>
//                     )}
//                   </div>
//                   <span className="text-[10px] font-semibold text-gray-400">
//                     Alerts
//                   </span>
//                 </button>

//                 {/* Logout */}
//                 <button
//                   onClick={() => setShowLogout(true)}
//                   className="flex flex-col items-center gap-0.5 px-1 py-1 min-w-[44px]"
//                 >
//                   <LogOut size={20} color="#ef4444" />
//                   <span className="text-[10px] font-semibold text-red-500">
//                     Logout
//                   </span>
//                 </button>
//               </div>
//             </>
//           ) : (
//             <div className="flex items-center justify-around px-6 py-3">
//               <Link
//                 to="/guest"
//                 className="flex flex-col items-center gap-1 text-gray-600"
//               >
//                 <UserIcon size={22} />
//                 <span className="text-[11px] font-semibold">Login</span>
//               </Link>
//               <Link
//                 to="/guest"
//                 className="px-8 py-2 rounded-xl text-white font-bold text-sm shadow"
//                 style={{ background: c.grad }}
//               >
//                 Register
//               </Link>
//             </div>
//           )}
//         </nav>

//         {/* Spacer so content isn't hidden behind nav */}
//         <div className="h-0" />
//         <LogoutModal
//           open={showLogout}
//           onCancel={() => setShowLogout(false)}
//           onConfirm={doLogout}
//         />
//       </>
//     );
//   }

//   // ══════════════════════════════════════════════════════════
//   // TABLET — sticky top navbar
//   // ══════════════════════════════════════════════════════════
//   if (isTablet) {
//     return (
//       <>
//         <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
//           {isAuthenticated && (
//             <div className="h-[3px] w-full" style={{ background: c.grad }} />
//           )}

//           <div className="flex items-center justify-between px-4 h-14">
//             {/* Logo */}
//             <Link to="/" className="flex items-center gap-2 shrink-0">
//               <img
//                 src={logoUrl}
//                 alt="PYV"
//                 className="h-7 w-7 object-contain"
//               />
//               <span className="font-extrabold text-[15px] text-gray-900 tracking-tight">
//                 Park
//                 <span style={{ color: c.accent }}>Your</span>
//                 Vehicles
//               </span>
//             </Link>

//             {isAuthenticated ? (
//               <div className="flex items-center gap-1 overflow-x-auto">
//                 {/* Nav links */}
//                 {links.map((l) => (
//                   <Link
//                     key={l.to}
//                     to={l.to}
//                     className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap transition-colors"
//                     style={{
//                       color: active(l.to) ? c.accent : "#6b7280",
//                       background: active(l.to) ? c.light : "transparent",
//                     }}
//                   >
//                     {React.cloneElement(l.icon as React.ReactElement<any>, { size: 15 })}
//                     <span>{l.label}</span>
//                   </Link>
//                 ))}

//                 <div className="w-px h-6 bg-gray-200 mx-1 shrink-0" />

//                 {/* Role toggle */}
//                 <button
//                   onClick={toggleRole}
//                   className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 transition-all"
//                   style={{
//                     background: c.light,
//                     borderColor: c.border,
//                     color: c.accent,
//                   }}
//                 >
//                   <span
//                     className="w-2 h-2 rounded-full"
//                     style={{ background: c.dot }}
//                   />
//                   <span className="capitalize">{role}</span>
//                   <ArrowLeftRight size={11} />
//                 </button>

//                 {/* Bell */}
//                 <button
//                   onClick={() => navigate("/notifications")}
//                   className="relative flex items-center justify-center w-9 h-9 rounded-lg hover:bg-gray-100 transition-colors shrink-0"
//                 >
//                   <Bell size={17} color="#6b7280" />
//                   {unreadCount > 0 && (
//                     <span
//                       className="absolute -top-0.5 -right-0.5 h-4 min-w-4 flex items-center justify-center rounded-full text-[9px] font-bold text-white px-1"
//                       style={{ background: c.accent }}
//                     >
//                       {unreadCount}
//                     </span>
//                   )}
//                 </button>

//                 {/* Logout */}
//                 <button
//                   onClick={() => setShowLogout(true)}
//                   className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-500 hover:bg-red-50 text-[12px] font-semibold shrink-0 transition-colors"
//                 >
//                   <LogOut size={15} />
//                   <span>Logout</span>
//                 </button>
//               </div>
//             ) : (
//               <div className="flex items-center gap-2">
//                 <Link
//                   to="/guest"
//                   className="text-sm text-gray-700 font-medium px-3 py-1.5 hover:text-gray-900"
//                 >
//                   Login
//                 </Link>
//                 <Link
//                   to="/guest"
//                   className="px-4 py-1.5 rounded-lg text-white text-sm font-bold shadow-sm"
//                   style={{ background: c.grad }}
//                 >
//                   Register
//                 </Link>
//               </div>
//             )}
//           </div>
//         </nav>

//         <LogoutModal
//           open={showLogout}
//           onCancel={() => setShowLogout(false)}
//           onConfirm={doLogout}
//         />
//       </>
//     );
//   }

//   // ══════════════════════════════════════════════════════════
//   // DESKTOP — full top navbar
//   // ══════════════════════════════════════════════════════════
//   return (
//     <>
//       <nav className="sticky top-0 bg-white shadow z-50 dark:bg-gray-900 dark:border-b dark:border-gray-800">
//         {isAuthenticated && (
//           <div className="h-[2px] w-full" style={{ background: c.grad }} />
//         )}
//         <div className="w-full px-6 lg:px-10">
//           <div className="flex justify-between h-16 items-center">
//             <Link to="/" className="flex items-center gap-2">
//               <img
//                 src={logoUrl}
//                 alt="ParkYourVehicles"
//                 className="h-7 w-7 object-contain"
//               />
//               <span className="font-extrabold text-xl text-gray-900 dark:text-gray-100 tracking-tight">
//                 Park
//                 <span style={{ color: c.accent }}>Your</span>
//                 Vehicles
//               </span>
//             </Link>

//             <div className="flex items-center gap-5">
//               {isAuthenticated ? (
//                 <>
//                   {links.map((l) => (
//                     <Link
//                       key={l.to}
//                       to={l.to}
//                       className="flex items-center gap-1.5 text-sm font-medium transition-colors"
//                       style={{ color: active(l.to) ? c.accent : "#374151" }}
//                     >
//                       {React.cloneElement(l.icon as React.ReactElement<any>, { size: 17 })}
//                       <span>{l.label}</span>
//                     </Link>
//                   ))}

//                   <div className="w-px h-6 bg-gray-200 dark:bg-gray-700" />

//                   {/* Role toggle */}
//                   <button
//                     onClick={toggleRole}
//                     className="flex items-center gap-2 px-4 py-1.5 rounded-full border-2 font-semibold text-sm transition-all"
//                     style={{
//                       background: c.light,
//                       borderColor: c.border,
//                       color: c.accent,
//                     }}
//                   >
//                     <span
//                       className="w-2 h-2 rounded-full"
//                       style={{ background: c.dot }}
//                     />
//                     <span className="capitalize">{role}</span>
//                     <ArrowLeftRight size={13} />
//                   </button>

//                   {/* Bell */}
//                   <button
//                     onClick={() => navigate("/notifications")}
//                     className="relative flex items-center justify-center w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 transition-colors"
//                   >
//                     <Bell size={17} className="text-gray-600 dark:text-gray-300" />
//                     {unreadCount > 0 && (
//                       <span
//                         className="absolute -top-0.5 -right-0.5 h-4 min-w-4 flex items-center justify-center rounded-full text-[9px] font-bold text-white px-1"
//                         style={{ background: c.accent }}
//                       >
//                         {unreadCount}
//                       </span>
//                     )}
//                   </button>

//                   {/* Logout */}
//                   <button
//                     onClick={() => setShowLogout(true)}
//                     className="flex items-center gap-1.5 text-red-600 hover:text-red-700 dark:text-red-400 text-sm font-medium"
//                   >
//                     <LogOut size={17} />
//                     <span>Logout</span>
//                   </button>
//                 </>
//               ) : (
//                 <>
//                   <Link
//                     to="/guest"
//                     className="px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-sm hover:text-gray-900"
//                   >
//                     Login
//                   </Link>
//                   <Link
//                     to="/guest"
//                     className="px-5 py-2 rounded-lg text-white font-bold text-sm shadow"
//                     style={{ background: c.grad }}
//                   >
//                     Register
//                   </Link>
//                 </>
//               )}
//             </div>
//           </div>
//         </div>
//       </nav>

//       <LogoutModal
//         open={showLogout}
//         onCancel={() => setShowLogout(false)}
//         onConfirm={doLogout}
//       />
//     </>
//   );
// }

// // ─── Logout Modal ──────────────────────────────────────────
// function LogoutModal({
//   open,
//   onCancel,
//   onConfirm,
// }: {
//   open: boolean;
//   onCancel: () => void;
//   onConfirm: () => void;
// }) {
//   if (!open) return null;
//   return (
//     <div
//       className="fixed inset-0 z-[100] flex items-center justify-center px-6"
//       style={{
//         backgroundColor: "rgba(0,0,0,0.45)",
//         backdropFilter: "blur(4px)",
//       }}
//       onClick={onCancel}
//     >
//       <div
//         className="w-full max-w-xs bg-white rounded-2xl overflow-hidden shadow-2xl"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <div className="px-5 pt-5 pb-3 flex items-center gap-3">
//           <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center">
//             <LogOut className="text-red-500" size={17} />
//           </div>
//           <p className="text-[15px] font-bold text-gray-900">Log Out</p>
//         </div>
//         <p className="px-5 pb-4 text-[13px] text-gray-500">
//           Are you sure you want to log out?
//         </p>
//         <div className="flex gap-2 px-5 pb-5">
//           <button
//             type="button"
//             onClick={onCancel}
//             className="flex-1 h-10 rounded-xl text-[13px] font-semibold bg-gray-100 text-gray-600"
//           >
//             Cancel
//           </button>
//           <button
//             type="button"
//             onClick={onConfirm}
//             className="flex-1 h-10 rounded-xl text-[13px] font-semibold text-white bg-red-500"
//           >
//             Log Out
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }