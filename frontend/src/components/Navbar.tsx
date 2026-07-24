import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LogOut,
  User as UserIcon,
  Calendar,
  LayoutDashboard,
  Bell,
  MapPin,
  Home,
  BookOpen,
  Sun,
  Moon,
  Receipt,
  LifeBuoy,
} from "lucide-react";
import { useRole } from "../context/RoleContext";
import { Button } from "./ui/button";

const logoUrl = "/Park_your_Vehicle_log.png";

export default function Navbar() {
  const { isAuthenticated, logout, user, refreshUser } = useAuth();
  const { role } = useRole();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return JSON.parse(localStorage.getItem("darkMode") || "false");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("darkMode", JSON.stringify(darkMode));
    window.dispatchEvent(new Event("storage"));
  }, [darkMode]);

  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const [unreadCount] = useState(0);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    setShowLogoutDialog(false);
    logout?.();
    navigate('/');
  };
<<<<<<< HEAD
=======
  const location = useLocation();
  const navigate = useNavigate(); // ✅ NEW
  const isSeller = role === "seller" || user?.role === "seller" || (user as any)?.isSeller === true || location.pathname.includes('/seller') || location.pathname.includes('/dashboard');

  const isAdminUser = Boolean((user as any)?.isAdmin || (user as any)?.isSuperAdmin);
  const isSuperAdminUser = Boolean((user as any)?.isSuperAdmin);
  const isCaptainUser = Boolean(user?.isCaptain);
>>>>>>> origin/devops


  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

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

<<<<<<< HEAD
  // Flat, single-accent nav item state — active = brand red, everything else neutral ink.
  const getNavItemClass = (path: string) =>
    location.pathname === path
      ? "bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold"
      : "text-ink-600 dark:text-white/60 hover:text-ink dark:hover:text-white hover:bg-ink/[0.04] dark:hover:bg-white/[0.06]";
=======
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
      ? "bg-slate-100 text-red-600 font-bold border border-slate-200/90 rounded-xl px-3.5 py-2 shadow-xs transition-all flex items-center gap-2"
      : "text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 rounded-xl px-3.5 py-2 transition-all font-semibold text-sm flex items-center gap-2";
>>>>>>> origin/devops

  const rawKyc = (user as any)?.kycStatus ?? null;
  const kycNormalized = typeof rawKyc === "string" ? rawKyc.trim().toLowerCase() : null;
  const shouldShowKYC = !(kycNormalized === "submitted" || kycNormalized === "approved");

  if (isMobile) {
    return (
<<<<<<< HEAD
      <nav className="fixed bottom-3 left-3 right-3 z-50 bg-white/95 dark:bg-ink-800/95 backdrop-blur-sm rounded-2xl p-2 shadow-panel border border-line dark:border-line-dark md:hidden">
        <div className="flex justify-around items-center">
          {isAuthenticated ? (
            <>
              <Link to="/" className={`flex flex-col items-center p-1.5 rounded-xl transition-colors ${getNavItemClass("/")}`}>
                <Home className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Home</span>
              </Link>

              {!shouldShowKYC && role === "seller" && (
                <Link
                  to="/register-parking"
                  onClick={guardNav("/register-parking")}
                  className={`flex flex-col items-center p-1.5 rounded-xl transition-colors ${getNavItemClass("/register-parking")}`}
                >
                  <MapPin className="h-5 w-5" />
                  <span className="text-[10px] mt-0.5 font-bold">Register</span>
                </Link>
              )}

              {role === "buyer" && (
                <Link
                  to="/bookings"
                  onClick={guardNav("/bookings")}
                  className={`flex flex-col items-center p-1.5 rounded-xl transition-colors ${getNavItemClass("/bookings")}`}
                >
                  <Calendar className="h-5 w-5" />
                  <span className="text-[10px] mt-0.5 font-bold">Bookings</span>
                </Link>
              )}

              {role === "seller" && (
                <Link
                  to="/dashboard"
                  onClick={guardNav("/dashboard")}
                  className={`flex flex-col items-center p-1.5 rounded-xl transition-colors ${getNavItemClass("/dashboard")}`}
                >
                  <LayoutDashboard className="h-5 w-5" />
                  <span className="text-[10px] mt-0.5 font-bold">Dashboard</span>
                </Link>
              )}

              <Link
                to="/profileuser"
                onClick={guardNav("/profileuser")}
                className={`flex flex-col items-center p-1.5 rounded-xl transition-colors ${getNavItemClass("/profileuser")}`}
              >
                <UserIcon className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold truncate max-w-[50px]">
                  {(user as any)?.name ? (user as any).name.split(" ")[0] : "Profile"}
                </span>
              </Link>

              <button
                onClick={toggleRole}
                className={`flex flex-col items-center px-2 py-1 rounded-xl border text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  role === "seller"
                    ? "border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-400"
                    : "border-signal-available/30 bg-signal-available/10 text-signal-available"
                }`}
              >
                <span>{role}</span>
              </button>

              <button
                onClick={() => setShowLogoutDialog(true)}
                className="flex flex-col items-center p-1.5 text-ink-400 hover:text-brand-600 dark:text-white/50 dark:hover:text-brand-400"
              >
                <LogOut className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Logout</span>
=======
      <nav className="fixed bottom-3 left-3 right-3 z-50 rounded-3xl border border-slate-200/90 bg-white/95 p-2 shadow-xl backdrop-blur-2xl text-slate-900">
        <div className="flex items-center justify-around">
          {isAuthenticated ? (
            <>
              {/* Home */}
              <Link to="/" className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/") ? "bg-slate-100 text-red-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}>
                <MdHome className="h-5 w-5" />
                <span className="text-[10px] font-bold mt-0.5">Home</span>
              </Link>

              {/* Register Space for sellers */}
              {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
                <Link
                  to="/register-parking"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/register-parking") ? "bg-slate-100 text-teal-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <MdMap className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">Register</span>
                </Link>
              )}

              {/* Bookings (buyer) */}
              {!isAdminUser && !isCaptainUser && role === "buyer" && (
                <Link
                  to="/bookings"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/bookings") ? "bg-slate-100 text-rose-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <Calendar className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">Bookings</span>
                </Link>
              )}

              {/* Dashboard (seller) */}
              {!isAdminUser && !isCaptainUser && role === "seller" && (
                <button
                  onClick={() => navigate('/dashboard?page=dashboard')}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${location.pathname.includes('/dashboard') ? "bg-slate-100 text-teal-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <LayoutDashboard className="h-5 w-5" />
                  <span className="text-[10px] font-bold mt-0.5">Dashboard</span>
                </button>
              )}

              {/* Captain Panel */}
              {isCaptainUser && (
                <Link
                  to="/captain"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/captain") ? "bg-slate-100 text-blue-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <LayoutDashboard className="h-5 w-5 text-blue-600" />
                  <span className="text-[10px] font-bold mt-0.5">Captain</span>
                </Link>
              )}

              {/* Admin Panel */}
              {isAdminUser && (
                <Link
                  to="/admin"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/admin") ? "bg-slate-100 text-purple-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <LayoutDashboard className="h-5 w-5 text-purple-600" />
                  <span className="text-[10px] font-bold mt-0.5">Admin</span>
                </Link>
              )}

              {/* Super Admin Panel */}
              {isSuperAdminUser && (
                <Link
                  to="/super-admin"
                  className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/super-admin") ? "bg-slate-100 text-indigo-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <LayoutDashboard className="h-5 w-5 text-indigo-600" />
                  <span className="text-[10px] font-bold mt-0.5">SuperAdmin</span>
                </Link>
              )}

              {/* Profile */}
              <Link
                to="/profileuser"
                className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition-all ${isActive("/profileuser") ? "bg-slate-100 text-red-600 font-bold" : "text-slate-600 hover:text-slate-900"}`}
              >
                <UserIcon className="h-5 w-5" />
                <span className="text-[10px] font-bold mt-0.5">{(user as any)?.name ? (user as any).name.split(' ')[0] : "Profile"}</span>
              </Link>

              <button
                onClick={() => setShowLogoutDialog(true)}
                className="flex flex-col items-center px-3 py-1.5 rounded-2xl text-rose-600 hover:text-rose-700 transition-colors"
              >
                <LogOut className="h-5 w-5" />
                <span className="text-[10px] font-bold mt-0.5">Logout</span>
>>>>>>> origin/devops
              </button>
            </>
          ) : (
            <>
<<<<<<< HEAD
              <Link to="/blogs" className={`flex flex-col items-center p-1.5 rounded-xl ${getNavItemClass("/blogs")}`}>
                <BookOpen className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Blog</span>
              </Link>
              <Link to="/guest" className={`flex flex-col items-center p-1.5 rounded-xl ${getNavItemClass("/guest")}`}>
                <UserIcon className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Login</span>
=======
              <Link to="/blogs" className={`flex flex-col items-center px-4 py-1.5 rounded-2xl ${isActive("/blogs") ? "bg-slate-100 text-red-600" : "text-slate-600"}`}>
                <span className="text-base font-bold">✍</span>
                <span className="text-[10px] font-bold mt-0.5">Blog</span>
              </Link>
              <Link to="/login" className="flex flex-col items-center px-4 py-1.5 text-slate-700 hover:text-slate-900 font-bold text-xs">
                <UserIcon className="h-5 w-5" />
                <span className="text-[10px]">Login</span>
              </Link>
              <Link
                to="/register"
                className="flex items-center justify-center text-xs font-black text-white bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 rounded-2xl shadow-md"
              >
                <span>Register</span>
>>>>>>> origin/devops
              </Link>
              <Button variant="primary" size="sm" onClick={() => navigate("/guest")}>
                Register
              </Button>
            </>
          )}
        </div>
      </nav>
    );
  }

  return (
    <>
<<<<<<< HEAD
      <header className="sticky top-0 z-50 bg-paper/95 dark:bg-ink/95 backdrop-blur-sm border-b border-line dark:border-line-dark">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">

            {/* Brand Logo — one flat brand-red mark, no gradient */}
            <Link to="/" className="flex items-center space-x-3 group">
              <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shadow-sm group-hover:bg-brand-600 transition-colors">
                <img className="h-5 w-5 object-contain" src={logoUrl} alt="ParkYourVehicles" />
              </div>
              <span className="font-bold text-base text-ink dark:text-white tracking-tight">
                ParkYourVehicles
              </span>
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center space-x-1">
              <Link
                to="/blogs"
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/blogs")}`}
              >
                <BookOpen className="w-4 h-4" />
=======
      <nav className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-2xl text-slate-900 shadow-sm transition-all">
        <div className="w-full px-4 sm:px-8 lg:px-14">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Brand Logo & Role Badge */}
            <div className="flex items-center gap-4">
              <Link to="/" className="flex items-center gap-3 group">
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-red-500/20 bg-red-50 text-red-600 shadow-xs group-hover:scale-105 transition-transform">
                  <img className="h-6 w-6 object-contain" src={logoUrl} alt="ParkYourVehicles" />
                </div>
                <span className="text-lg font-black tracking-tight text-slate-900">
                  ParkYourVehicles
                </span>
              </Link>

              {isAuthenticated && (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border backdrop-blur-md ${
                  (user as any)?.isSuperAdmin
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : (user as any)?.isAdmin
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : user?.isCaptain
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : role === 'seller'
                    ? 'bg-teal-50 text-teal-700 border-teal-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${
                    (user as any)?.isSuperAdmin
                      ? 'bg-purple-500'
                      : (user as any)?.isAdmin
                      ? 'bg-indigo-500'
                      : user?.isCaptain
                      ? 'bg-blue-500'
                      : role === 'seller'
                      ? 'bg-teal-500'
                      : 'bg-rose-500'
                  } animate-pulse`} />
                  {(user as any)?.isSuperAdmin
                    ? 'Super Admin'
                    : (user as any)?.isAdmin
                    ? 'Admin'
                    : user?.isCaptain
                    ? 'Captain'
                    : role === 'seller'
                    ? 'Seller'
                    : 'Buyer'}
                </span>
              )}
            </div>

            {/* Desktop Right Nav Items */}
            <div className="hidden lg:flex items-center gap-3">
              {/* Blog Link */}
              <Link to="/blogs" className={getNavItemClass("/blogs")}>
>>>>>>> origin/devops
                <span>Blog</span>
              </Link>

              {isAuthenticated ? (
                <>
<<<<<<< HEAD
                  <Link
                    to="/"
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/")}`}
                  >
                    <Home className="w-4 h-4" />
                    <span>Home</span>
                  </Link>

                  {!shouldShowKYC && role === "seller" && (
                    <Link
                      to="/register-parking"
                      onClick={guardNav("/register-parking")}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/register-parking")}`}
                    >
                      <MapPin className="w-4 h-4" />
=======
                  {/* Home */}
                  <Link to="/" className={getNavItemClass("/")}>
                    <MdHome className="h-4 w-4 text-red-600" />
                    <span>Home</span>
                  </Link>

                  {/* Register Space for sellers */}
                  {!isAdminUser && !isCaptainUser && !shouldShowKYC && role === "seller" && (
                    <Link to="/register-parking" className={getNavItemClass("/register-parking")}>
                      <MdMap className="h-4 w-4 text-teal-600" />
>>>>>>> origin/devops
                      <span>Register Space</span>
                    </Link>
                  )}

<<<<<<< HEAD
                  {role === "buyer" && (
                    <Link
                      to="/bookings"
                      onClick={guardNav("/bookings")}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/bookings")}`}
                    >
                      <Calendar className="w-4 h-4" />
=======
                  {/* Bookings for buyers */}
                  {!isAdminUser && !isCaptainUser && role === "buyer" && (
                    <Link to="/bookings" className={getNavItemClass("/bookings")}>
                      <MdCalendarMonth className="h-4 w-4 text-rose-600" />
>>>>>>> origin/devops
                      <span>My Bookings</span>
                    </Link>
                  )}

<<<<<<< HEAD
                  {role === "seller" && (
                    <Link
                      to="/dashboard"
                      onClick={guardNav("/dashboard")}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/dashboard")}`}
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>Dashboard</span>
                    </Link>
                  )}

                  <Link
                    to="/profileuser"
                    onClick={guardNav("/profileuser")}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/profileuser")}`}
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>{(user as any)?.name || "Profile"}</span>
                  </Link>

                  <span className="mx-1.5 h-5 w-px bg-line dark:bg-line-dark" />

                  {/* Role Switch Pill — brand red for seller, signal green for buyer (semantic, not decorative) */}
                  <button
                    onClick={toggleRole}
                    className={`px-3 py-1.5 rounded-full border text-xs font-bold tracking-wide capitalize transition-colors flex items-center space-x-1.5 ${
                      role === "seller"
                        ? "border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-400 hover:bg-brand-500/15"
                        : "border-signal-available/30 bg-signal-available/10 text-signal-available hover:bg-signal-available/15"
                    }`}
                    title={`Switch to ${role === "buyer" ? "seller" : "buyer"}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${role === "seller" ? "bg-brand-500" : "bg-signal-available"}`} />
                    <span>{role}</span>
                  </button>

                  {/* Recharge & Bills (buyer feature) */}
                  {role === "buyer" && (
                    <button
                      type="button"
                      onClick={() => navigate('/recharge-bills')}
                      aria-label="Recharge & Bills"
                      title="Recharge & Bills"
                      className="relative flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 dark:text-white/60 hover:bg-ink/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                    >
                      <Receipt className="w-4 h-4" />
                    </button>
                  )}

                  {/* Help & Support */}
                  <button
                    type="button"
                    onClick={() => navigate('/help')}
                    aria-label="Help & Support"
                    title="Help & Support"
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 dark:text-white/60 hover:bg-ink/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <LifeBuoy className="w-4 h-4" />
                  </button>

                  {/* Alerts Bell */}
=======
                  {/* Dashboard for sellers */}
                  {!isAdminUser && !isCaptainUser && role === "seller" && (
                    <button
                      onClick={() => navigate('/dashboard?page=dashboard')}
                      className={location.pathname.includes('/dashboard') ? "bg-slate-100 text-teal-600 font-bold border border-slate-200/90 rounded-xl px-3.5 py-2 shadow-xs transition-all flex items-center gap-2" : "text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 rounded-xl px-3.5 py-2 transition-all font-semibold text-sm flex items-center gap-2"}
                    >
                      <MdDashboard className="h-4 w-4 text-teal-600" />
                      <span>Dashboard</span>
                    </button>
                  )}

                  {/* Captain Panel Link */}
                  {isCaptainUser && (
                    <Link to="/captain" className={getNavItemClass("/captain")}>
                      <LayoutDashboard className="h-4 w-4 text-blue-600" />
                      <span>Captain Panel</span>
                    </Link>
                  )}

                  {/* Admin Panel Link */}
                  {((user as any)?.isAdmin || (user as any)?.isSuperAdmin) && (
                    <Link to="/admin" className={getNavItemClass("/admin")}>
                      <LayoutDashboard className="h-4 w-4 text-purple-600" />
                      <span>Admin Panel</span>
                    </Link>
                  )}

                  {/* Super Admin Panel Link */}
                  {(user as any)?.isSuperAdmin && (
                    <Link to="/super-admin" className={getNavItemClass("/super-admin")}>
                      <LayoutDashboard className="h-4 w-4 text-indigo-600" />
                      <span>Super Admin</span>
                    </Link>
                  )}

                  {/* Profile */}
                  <Link to="/profileuser" className={getNavItemClass("/profileuser")}>
                    <MdPerson className="h-4 w-4 text-red-600" />
                    <span>{(user as any)?.name || "Profile"}</span>
                  </Link>

                  {/* Notifications Bell */}
>>>>>>> origin/devops
                  <button
                    type="button"
                    onClick={() => navigate('/notifications')}
                    aria-label="Notifications"
<<<<<<< HEAD
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 dark:text-white/60 hover:bg-ink/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white">
=======
                    className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Bell size={17} />
                    {unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white shadow-xs">
>>>>>>> origin/devops
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Logout Button */}
                  <button
                    onClick={() => setShowLogoutDialog(true)}
<<<<<<< HEAD
                    className="p-2 rounded-xl text-ink-400 hover:text-brand-600 hover:bg-brand-500/5 dark:text-white/40 dark:hover:text-brand-400 dark:hover:bg-brand-500/10 transition-colors"
                    title="Sign Out"
                  >
                    <LogOut className="w-4.5 h-4.5" />
                  </button>
                </>
              ) : (
                <div className="flex items-center space-x-2 ml-2">
                  <Button variant="ghost" size="sm" onClick={() => navigate("/guest")}>
                    Login
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => navigate("/guest")}>
                    Register
                  </Button>
                </div>
              )}

              {/* Theme Switcher Toggle */}
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                aria-label="Toggle Theme"
                className="ml-2 flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 dark:text-white/60 hover:bg-ink/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {darkMode ? (
                  <Sun className="w-4.5 h-4.5 text-amber-400" />
                ) : (
                  <Moon className="w-4.5 h-4.5 text-indigo-400" />
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Logout Confirmation — flat modal, no blur/glass */}
      {showLogoutDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-fade-in"
          onClick={() => setShowLogoutDialog(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-ink-800 rounded-2xl p-6 shadow-panel animate-zoom-in space-y-4 border border-line dark:border-line-dark"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink dark:text-white">Sign out</h3>
                <p className="text-xs text-ink-400 dark:text-white/50 font-medium">Confirm account logout</p>
              </div>
            </div>

            <p className="text-xs text-ink-600 dark:text-white/60 leading-relaxed">
              Are you sure you want to sign out from your ParkYourVehicles account?
            </p>

            <div className="flex items-center space-x-3 pt-2">
              <Button
                variant="glass"
                className="flex-1"
                onClick={() => setShowLogoutDialog(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={handleLogout}
              >
                Sign out
              </Button>
            </div>
          </div>
=======
                    className="flex items-center gap-2 px-4 py-2 rounded-2xl border border-rose-200 bg-rose-50 text-rose-600 text-sm font-bold transition hover:bg-rose-100"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <Link
                    to="/login"
                    className="px-5 py-2.5 rounded-2xl border border-slate-200 bg-white text-slate-800 text-xs font-bold transition hover:bg-slate-50 shadow-xs"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-black shadow-md shadow-red-500/20 transition hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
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
                  <h3 className="text-base font-extrabold text-white tracking-tight">Log Out</h3>
                  <p className="text-[11px] text-teal-200/60 font-medium">Partner Workspace Session</p>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                Are you sure you want to log out from your seller workspace account?
              </p>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-11 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors">
                  Cancel
                </button>
                <button type="button" onClick={handleLogout}
                  className="flex-1 h-11 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-lg shadow-rose-900/40 transition-all">
                  Log Out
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
                <p className="text-[15px] font-bold text-gray-900">Log Out</p>
              </div>
              <p className="px-5 pb-4 text-[13px] text-gray-500">
                Are you sure you want to log out from your account?
              </p>
              <div className="flex gap-2 px-5 pb-5">
                <button type="button" onClick={() => setShowLogoutDialog(false)}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold bg-gray-100 text-gray-600">
                  Cancel
                </button>
                <button type="button" onClick={handleLogout}
                  className="flex-1 h-10 rounded-xl text-[13px] font-semibold text-white bg-red-500">
                  Log Out
                </button>
              </div>
            </div>
          )}
>>>>>>> origin/devops
        </div>
      )}
    </>
  );
}
