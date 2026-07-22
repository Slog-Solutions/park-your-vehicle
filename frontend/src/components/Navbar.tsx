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
  const { role, toggleRole } = useRole();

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

  const guardNav = (path: string) => (_e: React.MouseEvent) => {
    navigate(path);
  };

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

  // Flat, single-accent nav item state — active = brand red, everything else neutral ink.
  const getNavItemClass = (path: string) =>
    location.pathname === path
      ? "bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold"
      : "text-ink-600 dark:text-white/60 hover:text-ink dark:hover:text-white hover:bg-ink/[0.04] dark:hover:bg-white/[0.06]";

  const rawKyc = (user as any)?.kycStatus ?? null;
  const kycNormalized = typeof rawKyc === "string" ? rawKyc.trim().toLowerCase() : null;
  const shouldShowKYC = !(kycNormalized === "submitted" || kycNormalized === "approved");

  if (isMobile) {
    return (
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
              </button>
            </>
          ) : (
            <>
              <Link to="/blogs" className={`flex flex-col items-center p-1.5 rounded-xl ${getNavItemClass("/blogs")}`}>
                <BookOpen className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Blog</span>
              </Link>
              <Link to="/guest" className={`flex flex-col items-center p-1.5 rounded-xl ${getNavItemClass("/guest")}`}>
                <UserIcon className="h-5 w-5" />
                <span className="text-[10px] mt-0.5 font-bold">Login</span>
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
                <span>Blog</span>
              </Link>

              {isAuthenticated ? (
                <>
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
                      <span>Register Space</span>
                    </Link>
                  )}

                  {role === "buyer" && (
                    <Link
                      to="/bookings"
                      onClick={guardNav("/bookings")}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 ${getNavItemClass("/bookings")}`}
                    >
                      <Calendar className="w-4 h-4" />
                      <span>My Bookings</span>
                    </Link>
                  )}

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
                  <button
                    type="button"
                    onClick={() => navigate('/notifications')}
                    aria-label="Notifications"
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl text-ink-600 dark:text-white/60 hover:bg-ink/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Logout Button */}
                  <button
                    onClick={() => setShowLogoutDialog(true)}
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
        </div>
      )}
    </>
  );
}
