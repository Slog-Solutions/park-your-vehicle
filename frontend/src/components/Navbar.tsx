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
  Menu,
  X,
} from "lucide-react";
import { MdCalendarMonth, MdDashboard, MdHome, MdMap, MdPerson } from "react-icons/md";
import { useRole } from "../context/RoleContext";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "./LanguageSwitcher";

// Vite serves files from public/ at the root path — use the root path instead of importing from /public
const logoUrl = "/Park_your_Vehicle_log.png";

export default function Navbar() {
  const { t } = useTranslation();
  const { isAuthenticated, logout, user, refreshUser } = useAuth();
  const { role } = useRole();

  const [unreadCount] = useState(0);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const isSeller =
    role === "seller" ||
    user?.role === "seller" ||
    (user as any)?.isSeller === true ||
    location.pathname.includes("/seller") ||
    location.pathname.includes("/dashboard");

  const isAdminUser = Boolean((user as any)?.isAdmin || (user as any)?.isSuperAdmin);
  const isSuperAdminUser = Boolean((user as any)?.isSuperAdmin);
  const isCaptainUser = Boolean(user?.isCaptain);
  const isPoliceUser = Boolean((user as any)?.isPolice);
  const isCustomerCareUser = Boolean(
    (user as any)?.role === "customer_care" ||
    (user as any)?.role === "customercare" ||
    (user as any)?.role === "customer" ||
    role === "customer_care" ||
    role === "customercare" ||
    role === "customer"
  );

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // Handle drawer Escape key and lock body scroll when open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };

    if (drawerOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  // Close drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Guarded refreshUser: call only once per user id
  const lastRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = (user as any)?._id ?? null;
    if (!isAuthenticated || !userId) return;
    if (lastRef.current === userId) return;

    lastRef.current = userId;
    (async () => {
      try {
        await refreshUser();
      } catch (err) {
        console.warn("Navbar: refreshUser failed", err);
      }
    })();
  }, [isAuthenticated, (user as any)?._id, refreshUser]);

  // Inject small role-based stylesheet
  useEffect(() => {
    try {
      document.body.setAttribute("data-role", role);
    } catch {
      /* ignore in SSR */
    }

    const styleId = "navbar-role-styles";
    const existing = document.getElementById(styleId) as HTMLStyleElement | null;
    const red = "#ef4444";
    const green = "#16a34a";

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

  const handleLogout = () => {
    setShowLogoutDialog(false);
    logout?.();
    navigate("/");
  };

  const isActive = (path: string) => location.pathname === path;

  const getNavItemClass = (path: string) =>
    isActive(path)
      ? isScrolled
        ? "bg-white/20 text-white font-bold border border-white/30 rounded-xl px-3.5 py-2 shadow-xs transition-all flex items-center gap-2"
        : "bg-slate-100 text-red-600 font-bold border border-slate-200/90 rounded-xl px-3.5 py-2 shadow-xs transition-all flex items-center gap-2"
      : isScrolled
        ? "text-white/80 hover:text-white hover:bg-white/10 rounded-xl px-3.5 py-2 transition-all font-semibold text-sm flex items-center gap-2"
        : "text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 rounded-xl px-3.5 py-2 transition-all font-semibold text-sm flex items-center gap-2";

  // Robust KYC visibility check
  const rawKyc = (user as any)?.kycStatus ?? null;
  const kycNormalized =
    typeof rawKyc === "string" ? rawKyc.trim().toLowerCase() : null;
  const shouldShowKYC = !(kycNormalized === "submitted" || kycNormalized === "approved");

  return (
    <>
      <nav
        className={`sticky top-0 z-50 w-full transition-all duration-300 ${
          isScrolled
            ? "bg-black/35 backdrop-blur-md border-b border-white/10"
            : "bg-white border-b border-slate-200/80 text-slate-900"
        }`}
      >
        <div className="w-full px-4 sm:px-8 lg:px-14">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Brand Logo & Role Badge */}
            <div className="flex items-center gap-4">
              <Link to="/" className="flex items-center gap-3 group">
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-red-500/20 bg-red-50 text-red-600 shadow-xs group-hover:scale-105 transition-transform">
                  <img className="h-6 w-6 object-contain" src={logoUrl} alt="ParkYourVehicles" />
                </div>
                <span
                  className={`text-lg font-black tracking-tight transition-colors duration-300 ${
                    isScrolled ? "text-white" : "text-slate-900"
                  }`}
                >
                  ParkYourVehicles
                </span>
              </Link>

              {isAuthenticated &&
                role !== "buyer" &&
                (role === "seller" ||
                  user?.isCaptain ||
                  (user as any)?.isAdmin ||
                  (user as any)?.isSuperAdmin) && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border backdrop-blur-md ${
                      (user as any)?.isSuperAdmin
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : (user as any)?.isAdmin
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : user?.isCaptain
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : "bg-teal-50 text-teal-700 border-teal-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        (user as any)?.isSuperAdmin
                          ? "bg-purple-500"
                          : (user as any)?.isAdmin
                          ? "bg-indigo-500"
                          : user?.isCaptain
                          ? "bg-blue-500"
                          : "bg-teal-500"
                      } animate-pulse`}
                    />
                    {(user as any)?.isSuperAdmin
                      ? "Super Admin"
                      : (user as any)?.isAdmin
                      ? "Admin"
                      : user?.isCaptain
                      ? "Captain"
                      : "Seller"}
                  </span>
                )}
            </div>

            {/* Desktop Navigation Items (>= 1024px) */}
            <div className="hidden lg:flex items-center gap-3">
              <LanguageSwitcher />

              <Link to="/blogs" className={getNavItemClass("/blogs")}>
                <span>{t("nav.blog")}</span>
              </Link>

              {isAuthenticated ? (
                <>
                  {/* Home */}
                  {!isCustomerCareUser && (
                    <Link to="/" className={getNavItemClass("/")}>
                      <MdHome className="h-4 w-4 text-red-600" />
                      <span>{t("nav.home")}</span>
                    </Link>
                  )}

                  {/* Register Space for sellers */}
                  {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
                    <Link to="/register-parking" className={getNavItemClass("/register-parking")}>
                      <MdMap className="h-4 w-4 text-teal-600" />
                      <span>{t("nav.registerSpace")}</span>
                    </Link>
                  )}

                  {/* Bookings for buyers */}
                  {!isAdminUser && !isCaptainUser && role === "buyer" && (
                    <Link to="/bookings" className={getNavItemClass("/bookings")}>
                      <MdCalendarMonth className="h-4 w-4 text-rose-600" />
                      <span>{t("nav.myBookings")}</span>
                    </Link>
                  )}

                  {/* Dashboard for sellers */}
                  {!isAdminUser && !isCaptainUser && role === "seller" && (
                    <button
                      onClick={() => navigate("/dashboard?page=dashboard")}
                      className={
                        location.pathname.includes("/dashboard")
                          ? "bg-slate-100 text-teal-600 font-bold border border-slate-200/90 rounded-xl px-3.5 py-2 shadow-xs transition-all flex items-center gap-2"
                          : "text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 rounded-xl px-3.5 py-2 transition-all font-semibold text-sm flex items-center gap-2"
                      }
                    >
                      <MdDashboard className="h-4 w-4 text-teal-600" />
                      <span>{t("nav.dashboard")}</span>
                    </button>
                  )}

                  {/* Captain Panel Link */}
                  {isCaptainUser && (
                    <Link to="/captain" className={getNavItemClass("/captain")}>
                      <LayoutDashboard className="h-4 w-4 text-blue-600" />
                      <span>{t("nav.captain")}</span>
                    </Link>
                  )}

                  {/* Admin Panel Link */}
                  {((user as any)?.isAdmin || (user as any)?.isSuperAdmin) && (
                    <Link to="/admin" className={getNavItemClass("/admin")}>
                      <LayoutDashboard className="h-4 w-4 text-purple-600" />
                      <span>{t("nav.admin")}</span>
                    </Link>
                  )}

                  {/* Super Admin Panel Link */}
                  {(user as any)?.isSuperAdmin && (
                    <Link to="/super-admin" className={getNavItemClass("/super-admin")}>
                      <LayoutDashboard className="h-4 w-4 text-indigo-600" />
                      <span>{t("nav.superAdmin")}</span>
                    </Link>
                  )}

                  {/* Police Dashboard Link */}
                  {(user as any)?.isPolice && (
                    <Link to="/police" className={getNavItemClass("/police")}>
                      <Shield className="h-4 w-4 text-blue-600" />
                      <span>{t("nav.police")}</span>
                    </Link>
                  )}

                  {/* Customer Care Dashboard Link */}
                  {((user as any)?.role === "customer_care" ||
                    (user as any)?.role === "customercare" ||
                    (user as any)?.role === "customer" ||
                    role === "customer_care" ||
                    role === "customercare" ||
                    role === "customer") && (
                    <Link to="/ccdashboard" className={getNavItemClass("/ccdashboard")}>
                      <LayoutDashboard className="h-4 w-4 text-indigo-600" />
                      <span>Customer Care</span>
                    </Link>
                  )}

                  {/* Profile */}
                  <Link to="/profileuser" className={getNavItemClass("/profileuser")}>
                    <MdPerson className="h-4 w-4 text-red-600" />
                    <span>{(user as any)?.name || t("nav.profile")}</span>
                  </Link>

                  {/* Notifications Bell */}
                  <button
                    type="button"
                    onClick={() => navigate("/notifications")}
                    aria-label={t("nav.notifications")}
                    className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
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
                    className="flex items-center gap-2 px-4 py-2 rounded-2xl border border-rose-200 bg-rose-50 text-rose-600 text-sm font-bold transition hover:bg-rose-100"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t("nav.logout")}</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <Link
                    to="/login"
                    className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition duration-300 ${
                      isScrolled
                        ? "border border-white/30 bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm"
                        : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 shadow-xs"
                    }`}
                  >
                    {t("nav.login")}
                  </Link>
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-black shadow-md shadow-red-500/20 transition hover:scale-[1.02] active:scale-[0.98]"
                  >
                    {t("nav.register")}
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile & Small Screen Right Controls (< 1024px) */}
            <div className="flex lg:hidden items-center gap-2">
              <LanguageSwitcher compact />

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => navigate("/notifications")}
                  aria-label={t("nav.notifications")}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                    isScrolled
                      ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Bell size={16} />
                </button>
              )}

              {/* Three-Line Hamburger Button */}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation drawer"
                aria-expanded={drawerOpen}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
                  isScrolled
                    ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                    : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 hover:text-red-600"
                }`}
              >
                <Menu size={22} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* ── Mobile & Small-Screen Navigation Side Drawer ── */}
      {/* Blurred Backdrop Overlay: semi-transparent with blur effect (40-45% visible) */}
      <div
        className={`fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${
          drawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      {/* Side Drawer: 60vw width, min 270px, max 380px, smooth slide from right */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Navigation Menu"
        className={`fixed top-0 right-0 bottom-0 z-[70] w-[60vw] min-w-[270px] max-w-[380px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full transform transition-transform duration-300 ease-in-out ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Drawer Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <img className="h-7 w-7 object-contain" src={logoUrl} alt="ParkYourVehicles" />
            <span className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              ParkYourVehicles
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* User Card inside Drawer if Authenticated */}
        {isAuthenticated && user && (
          <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 bg-rose-50/30 dark:bg-rose-950/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-red-600 to-rose-500 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                {(user as any)?.name ? (user as any).name.charAt(0).toUpperCase() : "U"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {(user as any)?.name || "User"}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {(user as any)?.email}
                </p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300">
                  {role || "user"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Items List (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
          {/* Home */}
          {!isCustomerCareUser && (
            <Link
              to="/"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/")
                  ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MdHome className="text-lg text-red-600" />
              <span>{t("nav.home")}</span>
            </Link>
          )}

          {/* Bookings (Buyer) */}
          {!isAdminUser && !isCaptainUser && role === "buyer" && (
            <Link
              to="/bookings"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/bookings")
                  ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MdCalendarMonth className="text-lg text-rose-600" />
              <span>{t("nav.myBookings")}</span>
            </Link>
          )}

          {/* Register Space (Seller) */}
          {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
            <Link
              to="/register-parking"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/register-parking")
                  ? "bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MdMap className="text-lg text-teal-600" />
              <span>{t("nav.registerSpace")}</span>
            </Link>
          )}

          {/* Dashboard (Seller) */}
          {!isAdminUser && !isCaptainUser && role === "seller" && (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                navigate("/dashboard?page=dashboard");
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition text-left ${
                location.pathname.includes("/dashboard")
                  ? "bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MdDashboard className="text-lg text-teal-600" />
              <span>{t("nav.dashboard")}</span>
            </button>
          )}

          {/* Captain Panel */}
          {isCaptainUser && (
            <Link
              to="/captain"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/captain")
                  ? "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 text-blue-600" />
              <span>{t("nav.captain")}</span>
            </Link>
          )}

          {/* Admin Panel */}
          {((user as any)?.isAdmin || (user as any)?.isSuperAdmin) && (
            <Link
              to="/admin"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/admin")
                  ? "bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 text-purple-600" />
              <span>{t("nav.admin")}</span>
            </Link>
          )}

          {/* Super Admin Panel */}
          {(user as any)?.isSuperAdmin && (
            <Link
              to="/super-admin"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/super-admin")
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 text-indigo-600" />
              <span>{t("nav.superAdmin")}</span>
            </Link>
          )}

          {/* Police Dashboard */}
          {(user as any)?.isPolice && (
            <Link
              to="/police"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/police")
                  ? "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Shield className="h-4 w-4 text-blue-600" />
              <span>{t("nav.police")}</span>
            </Link>
          )}

          {/* Customer Care Dashboard */}
          {((user as any)?.role === "customer_care" ||
            (user as any)?.role === "customercare" ||
            (user as any)?.role === "customer" ||
            role === "customer_care" ||
            role === "customercare" ||
            role === "customer") && (
            <Link
              to="/ccdashboard"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/ccdashboard")
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 text-indigo-600" />
              <span>Customer Care</span>
            </Link>
          )}

          {/* Blog */}
          <Link
            to="/blogs"
            onClick={() => setDrawerOpen(false)}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
              isActive("/blogs")
                ? "bg-slate-100 text-red-600 dark:bg-slate-800 dark:text-red-400"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <span className="text-base">✍</span>
            <span>{t("nav.blog")}</span>
          </Link>

          {/* Profile */}
          {isAuthenticated && (
            <Link
              to="/profileuser"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive("/profileuser")
                  ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MdPerson className="text-lg text-red-600" />
              <span>{(user as any)?.name || t("nav.profile")}</span>
            </Link>
          )}
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-950/30 space-y-2">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setShowLogoutDialog(true);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition"
            >
              <LogOut size={16} />
              <span>{t("nav.logout")}</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/login"
                onClick={() => setDrawerOpen(false)}
                className="py-2.5 rounded-xl text-center text-xs font-bold border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              >
                {t("nav.login")}
              </Link>
              <Link
                to="/register"
                onClick={() => setDrawerOpen(false)}
                className="py-2.5 rounded-xl text-center text-xs font-bold bg-[#E01E42] text-white hover:bg-[#c91739]"
              >
                {t("nav.register")}
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Logout Confirmation Dialog */}
      {showLogoutDialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center px-6 backdrop-blur-md"
          style={{ backgroundColor: "rgba(7, 15, 25, 0.65)" }}
          onClick={() => setShowLogoutDialog(false)}
        >
          {isSeller ? (
            <div
              className="w-full max-w-sm bg-slate-900 border border-teal-500/30 rounded-3xl overflow-hidden shadow-2xl shadow-teal-950/60 p-6 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3.5 mb-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center flex-shrink-0 text-rose-400">
                  <LogOut size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white tracking-tight">
                    {t("nav.logoutModalTitle")}
                  </h3>
                  <p className="text-[11px] text-teal-200/60 font-medium">
                    Partner Workspace Session
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                {t("nav.logoutModalDesc")}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-11 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                >
                  {t("nav.logoutCancel")}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 h-11 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-lg shadow-rose-900/40 transition-all"
                >
                  {t("nav.logoutConfirm")}
                </button>
              </div>
            </div>
          ) : (
            <div
              className="w-full max-w-xs bg-white rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 pt-5 pb-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0">
                  <LogOut className="text-red-500" size={17} />
                </div>
                <p className="text-[15px] font-bold text-gray-900">{t("nav.logoutModalTitle")}</p>
              </div>
              <p className="px-5 pb-4 text-[13px] text-gray-500">{t("nav.logoutModalDesc")}</p>
              <div className="flex gap-2 px-5 pb-5">
                <button
                  type="button"
                  onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold bg-gray-100 text-gray-600"
                >
                  {t("nav.logoutCancel")}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold text-white bg-red-500"
                >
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