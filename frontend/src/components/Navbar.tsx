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
  const { role } = useRole();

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
  const isSeller = role === "seller" || user?.role === "seller" || (user as any)?.isSeller === true || location.pathname.includes('/seller') || location.pathname.includes('/dashboard');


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
                <span className="text-xs mt-1 font-medium">Home</span>
              </Link>

              {/* Register Space only for sellers AFTER KYC — gated */}
              {!shouldShowKYC && role === "seller" && (
                <Link
                  to="/register-parking"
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
                  className={`flex flex-col items-center ${getNavItemClass("/bookings")}`}
                >
                  <Calendar className="h-6 w-6" />
                  <span className="text-xs mt-1 font-medium">My Bookings</span>
                </Link>
              )}

              {/* Dashboard (seller) — gated */}
              {role === "seller" && (
                <button
                  onClick={() => navigate('/dashboard?page=dashboard')}
                  className={`flex flex-col items-center ${getNavItemClass("/dashboard")}`}
                >
                  <LayoutDashboard className="h-6 w-6" />
                  <span className="text-xs mt-1 font-medium">Dashboard</span>
                </button>
              )}

              {/* Profile — gated */}
              <Link
                to="/profileuser"
                className={`flex flex-col items-center ${getNavItemClass("/profileuser")}`}
              >
                <UserIcon className="h-6 w-6" />
                <span className="text-xs mt-1 font-medium">{(user as any)?.name || "Profile"}</span>
              </Link>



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
              <Link to="/blogs" className={`flex flex-col items-center ${getNavItemClass("/blogs")}`}>
                <span className="text-xl font-bold">✍</span>
                <span className="text-xs mt-1 font-medium">Blog</span>
              </Link>
              <Link to="/login" className={`flex flex-col items-center ${getNavItemClass("/login")}`}>
                <UserIcon className="h-6 w-6" />
                <span className="text-xs">Login</span>
              </Link>
              <Link
                to="/register"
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
          <div className="flex items-center space-x-3">
            <Link to="/" className="flex items-center space-x-2">
              <img className="h-6 w-6" src={logoUrl} alt="ParkYourVehicles" />
              <span className="font-bold text-xl text-gray-900 dark:text-gray-100">ParkYourVehicles</span>
            </Link>
            {isAuthenticated && (
              <span className={`text-xs uppercase font-extrabold px-2.5 py-0.5 rounded-full border transition-all ${
                role === 'seller'
                  ? 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50'
                  : 'bg-green-50 text-green-600 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/50'
              }`}>
                {role}
              </span>
            )}
          </div>

          <div className="hidden lg:flex items-center space-x-6">
            {/* Blog link — always visible to all users */}
            <Link
              to="/blogs"
              className={`flex items-center space-x-1 text-sm font-medium ${getNavItemClass("/blogs")}`}
            >
              <span>Blog</span>
            </Link>

            {isAuthenticated ? (
              <>
                {/* Home (leave ungated so landing stays reachable) */}
                <Link to="/" className={`flex items-center space-x-1 ${getNavItemClass("/")}`}>
                  <MdHome className="h-5 w-5 home-icon" />
                  <span>Home</span>
                </Link>

                {/* Register Space only visible for sellers AFTER KYC — gated */}
                {!shouldShowKYC && role === "seller" && (
                  <Link
                    to="/register-parking"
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
                    className={`flex items-center space-x-1 ${getNavItemClass("/bookings")}`}
                  >
                    <MdCalendarMonth className="h-5 w-5" />
                    <span>My Bookings</span>
                  </Link>
                )}

                {/* Dashboard (seller) — gated */}
                {role === "seller" && (
                  <button
                    onClick={() => navigate('/dashboard?page=dashboard')}
                    className={`flex items-center space-x-1 ${getNavItemClass("/dashboard")}`}
                  >
                    <MdDashboard className="h-6 w-6" />
                    <span>Dashboard</span>
                  </button>
                )}

                {/* Profile — gated */}
                <Link
                  to="/profileuser"
                  className={`flex items-center space-x-1 ${getNavItemClass("/profileuser")}`}
                >
                  <MdPerson className="h-5 w-5" />
                  <span>{(user as any)?.name || "Profile"}</span>
                </Link>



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
                <Link to="/login" className={`px-3 py-2 ${getNavItemClass("/login")}`}>
                  Login
                </Link>
                <Link to="/register" className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700">
                  Register
                </Link>
              </>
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