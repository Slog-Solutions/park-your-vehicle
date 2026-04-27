import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LogOut,
  User as UserIcon,
  Calendar,
  LayoutDashboard,
  Bell,
} from "lucide-react";
import { MdCalendarMonth, MdDashboard, MdHome, MdMap, MdPerson } from "react-icons/md";
import { useRole } from "../context/RoleContext";


// Vite serves files from public/ at the root path — use the root path instead of importing from /public
const logoUrl = "/Park_your_Vehicle_log.png";


export default function Navbar() {
  // NOTE: we request refreshUser so Navbar always shows up-to-date kycStatus
  const { isAuthenticated, logout, user, refreshUser } = useAuth();
  const { role, toggleRole } = useRole();

  // SSR-safe window usage for initial state
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const [unreadCount] = useState(0);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  const handleLogout = () => {
    setShowLogoutDialog(false);
    logout?.();
    navigate('/');
  };
  const location = useLocation();
  const navigate = useNavigate(); // ✅ NEW

  const guardNav = (path: string) => (_e: React.MouseEvent) => {
    navigate(path);
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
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

  const getNavItemClass = (path: string) =>
    location.pathname === path
      ? "text-red-600 font-bold dark:text-red-400"
      : "text-gray-700 dark:text-gray-300";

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
      <nav className="fixed bottom-0 left-0 w-full bg-white shadow-md border-t border-gray-200 z-50 dark:bg-gray-900 dark:border-gray-800">
        <div className="flex justify-around py-3">
          {isAuthenticated ? (
            <>
              {/* Home (leave ungated so landing stays reachable) */}
              <Link to="/" className={`flex flex-col items-center ${getNavItemClass("/")}`}>
                <MdHome className="h-6 w-6 home-icon" />
              </Link>

              {/* Register Space only for sellers AFTER KYC — gated */}
              {!shouldShowKYC && role === "seller" && (
                <Link
                  to="/register-parking"
                  onClick={guardNav("/register-parking")}
                  className={`flex flex-col items-center ${getNavItemClass("/register-parking")}`}
                >
                  <MdMap className="h-6 w-6" />
                  <span className="text-xs mt-1 font-medium">Register Space</span>
                </Link>
              )}

              {/* Bookings (buyer) — gated */}
              {role === "buyer" && (
                <Link
                  to="/bookings"
                  onClick={guardNav("/bookings")}
                  className={`flex flex-col items-center ${getNavItemClass("/bookings")}`}
                >
                  <Calendar className="h-6 w-6" />
                  <span className="text-xs mt-1 font-medium">My Bookings</span>
                </Link>
              )}

              {/* Dashboard (seller) — gated */}
              {role === "seller" && (
                <Link
                  to="/dashboard"
                  onClick={guardNav("/dashboard")}
                  className={`flex flex-col items-center ${getNavItemClass("/dashboard")}`}
                >
                  <LayoutDashboard className="h-6 w-6" />
                  <span className="text-xs mt-1 font-medium">Dashboard</span>
                </Link>
              )}

              {/* Profile — gated */}
              <Link
                to="/profileuser"
                onClick={guardNav("/profileuser")}
                className={`flex flex-col items-center ${getNavItemClass("/profileuser")}`}
              >
                <UserIcon className="h-6 w-6" />
                <span className="text-xs mt-1 font-medium">{(user as any)?.name || "Profile"}</span>
              </Link>

              {/* Role Toggle - Mobile */}
              <button
                onClick={toggleRole}
                className={`flex flex-col items-center px-2 py-1 rounded-lg border-2 ${
                  role === "seller"
                    ? "border-red-500 bg-red-50 text-red-600"
                    : "border-green-500 bg-green-50 text-green-600"
                }`}
                title={`Switch to ${role === "buyer" ? "seller" : "buyer"}`}
              >
                <span className="text-xs font-medium capitalize">{role}</span>
              </button>

              <button
                onClick={() => setShowLogoutDialog(true)}
                className="flex flex-col items-center text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
              >
                <LogOut className="h-6 w-6" />
                <span className="text-xs mt-1 font-medium">Logout</span>
              </button>

              
            </>
          ) : (
            <>
              <Link to="/guest" className={`flex flex-col items-center ${getNavItemClass("/guest")}`}>
                <UserIcon className="h-6 w-6" />
                <span className="text-xs">Login</span>
              </Link>
              <Link
                to="/guest"
                className="flex flex-col items-center text-white bg-red-600 px-3 py-1 rounded-md hover:bg-red-700"
              >
                <span className="text-xs">Register</span>
              </Link>
            </>
          )}
        </div>
      </nav>
    );
  }

  return (
    <>
    <nav className="bg-white shadow-lg z-50 relative dark:bg-gray-900 dark:border-b dark:border-gray-800">
      <div className="w-full px-4 sm:px-6 lg:px-10">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center">
            <Link to="/" className="flex items-center space-x-2">
              <img className="h-6 w-6" src={logoUrl} alt="ParkYourVehicles" />
              <span className="font-bold text-xl text-gray-900 dark:text-gray-100">ParkYourVehicles</span>
            </Link>
          </div>

          <div className="hidden lg:flex items-center space-x-6">
            {isAuthenticated ? (
              <>
                {/* Home (leave ungated so landing stays reachable) */}
                <Link to="/" className={`flex items-center space-x-1 ${getNavItemClass("/")}`}>
                  <MdHome className="h-5 w-5 home-icon" />
                </Link>

                {/* Register Space only visible for sellers AFTER KYC — gated */}
                {!shouldShowKYC && role === "seller" && (
                  <Link
                    to="/register-parking"
                    onClick={guardNav("/register-parking")}
                    className={`flex items-center space-x-1 ${getNavItemClass("/register-parking")}`}
                  >
                    <MdMap className="h-5 w-5" />
                    <span>Register Space</span>
                  </Link>
                )}

                {/* Bookings (buyer) — gated */}
                {role === "buyer" && (
                  <Link
                    to="/bookings"
                    onClick={guardNav("/bookings")}
                    className={`flex items-center space-x-1 ${getNavItemClass("/bookings")}`}
                  >
                    <MdCalendarMonth className="h-5 w-5" />
                    <span>My Bookings</span>
                  </Link>
                )}

                {/* Dashboard (seller) — gated */}
                {role === "seller" && (
                  <Link
                    to="/dashboard"
                    onClick={guardNav("/dashboard")}
                    className={`flex items-center space-x-1 ${getNavItemClass("/dashboard")}`}
                  >
                    <MdDashboard className="h-6 w-6" />
                    <span>Dashboard</span>
                  </Link>
                )}

                {/* Profile — gated */}
                <Link
                  to="/profileuser"
                  onClick={guardNav("/profileuser")}
                  className={`flex items-center space-x-1 ${getNavItemClass("/profileuser")}`}
                >
                  <MdPerson className="h-5 w-5" />
                  <span>{(user as any)?.name || "Profile"}</span>
                </Link>

                {/* Role Toggle */}
                <button
                  onClick={toggleRole}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border-2 transition-all ${
                    role === "seller"
                      ? "border-red-500 bg-red-50 text-red-600"
                      : "border-green-500 bg-green-50 text-green-600"
                  }`}
                  title={`Switch to ${role === "buyer" ? "seller" : "buyer"}`}
                >
                  <span className="text-sm font-medium capitalize">{role}</span>
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                    />
                  </svg>
                </button>

                <button
                            type="button"
                            onClick={() => navigate('/notifications')}
                            aria-label="Notifications"
                            className="relative flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.06] text-[#1d1d1f] transition hover:bg-black/10"
                          >
                            <Bell size={17} />
                            {unreadCount > 0 && (
                              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
                                {unreadCount}
                              </span>
                            )}
                          </button>

                <button
                  onClick={() => setShowLogoutDialog(true)}
                  className="flex items-center space-x-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                >
                  <LogOut className="h-5 w-5" />
                  <span>Logout</span>
                </button>

                
                {/* end role toggle */}
              </>
            ) : (
              <>
                <Link to="/guest" className={`px-3 py-2 ${getNavItemClass("/guest")}`}>
                  Login
                </Link>
                <Link to="/guest" className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>

    {showLogoutDialog && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center px-6 backdrop-blur-sm"
        style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
        onClick={() => setShowLogoutDialog(false)}>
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
      </div>
    )}
  </>
  );
}
