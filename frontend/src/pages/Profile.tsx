// src/pages/Profile.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import api from "../utils/api";
import LoadingScreen from "./LoadingScreen";
import {
  MdEmail, MdSecurity, MdHelp, MdNotificationsNone,
  MdChevronRight, MdRefresh, MdEdit, MdLocalParking,
  MdDashboard, MdStar, MdVerifiedUser, MdErrorOutline,
  MdBadge, MdCreditCard, MdDeleteForever,
} from "react-icons/md";
<<<<<<< HEAD
import { Sparkles, User, ShieldCheck, MapPin, Phone, AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";

=======

// helpers
>>>>>>> origin/devops
function getInitials(name?: string) {
  const parts = (name || "").trim().split(" ").filter(Boolean);
  if (!parts.length) return "U";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatAadhar(num?: string) {
  if (!num || num.length < 12) return num || "-";
  return `${num.slice(0, 4)} ${num.slice(4, 8)} ${num.slice(8, 12)}`;
}

<<<<<<< HEAD
=======
// InfoTile
>>>>>>> origin/devops
function InfoTile({
  icon, label, value, showArrow = false, onClick,
}: {
  icon: React.ReactNode; label: string; value: string;
  showArrow?: boolean; onClick?: () => void;
}) {
  return (
<<<<<<< HEAD
    <div
      role={onClick ? "button" : undefined}
      onClick={onClick}
      className={`flex items-center gap-4 p-4 rounded-2xl glass-card border border-white/50 dark:border-white/10 ${
        onClick ? "cursor-pointer hover:border-rose-500/40 transition-all active:scale-[0.99]" : ""
      }`}
    >
      <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center flex-shrink-0 text-xl font-bold">
        {icon}
=======
    <div>
      {!isFirst && <div className="ml-[72px] h-px bg-[#F4F4F8]" />}
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
        className={`flex items-center gap-3.5 px-4 py-3.5 ${onClick ? "cursor-pointer active:bg-gray-50 transition-colors" : ""}`}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: iconBg }}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold leading-tight text-gray-800 dark:text-gray-200">{label}</p>
          <p className="text-[12px] mt-0.5 truncate text-gray-400 dark:text-gray-500">{value}</p>
        </div>
        {showArrow && <MdChevronRight className="flex-shrink-0 text-xl text-gray-300 dark:text-gray-600" />}
>>>>>>> origin/devops
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">{value}</p>
      </div>
      {showArrow && <MdChevronRight className="text-xl text-slate-400 flex-shrink-0" />}
    </div>
  );
}

<<<<<<< HEAD
function ToggleTile({
  icon, label, value, toggled, onToggle,
}: {
  icon: React.ReactNode; label: string; value: string;
  toggled: boolean; onToggle: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl glass-card border border-white/50 dark:border-white/10">
      <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center flex-shrink-0 text-xl font-bold">
        {icon}
=======
// ToggleTile
function ToggleTile({
  iconBg, icon, label, value, isFirst = false, toggled, onToggle, activeBgClass,
}: {
  iconBg: string; icon: React.ReactNode; label: string; value: string;
  isFirst?: boolean; toggled: boolean; onToggle: (v: boolean) => void;
  activeBgClass?: string;
}) {
  return (
    <div>
      {!isFirst && <div className="ml-[72px] h-px bg-[#F4F4F8]" />}
      <div className="flex items-center gap-3.5 px-4 py-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: iconBg }}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold leading-tight text-gray-800 dark:text-gray-200">{label}</p>
          <p className="text-[12px] mt-0.5 text-gray-400 dark:text-gray-500">{value}</p>
        </div>
        <button
          type="button"
          onClick={() => onToggle(!toggled)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${toggled ? (activeBgClass || "bg-red-600") : "bg-gray-300 dark:bg-gray-600"
            }`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${toggled ? "translate-x-6" : "translate-x-1"}`} />
        </button>
>>>>>>> origin/devops
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">{value}</p>
      </div>
      <button
        type="button"
        onClick={() => onToggle(!toggled)}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-300 ${
          toggled ? "bg-rose-600" : "bg-slate-300 dark:bg-slate-700"
        }`}
      >
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-300 ${toggled ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
  );
}

<<<<<<< HEAD
function Field({ label, value, colored }: { label: string; value: React.ReactNode; colored?: string }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 text-sm font-semibold truncate">
        {colored ? (
          <span className={colored}>{value}</span>
        ) : (
          <span className="text-slate-900 dark:text-white">{value || <span className="text-slate-400">-</span>}</span>
=======
// Field box helper
function Field({ label, value, colored }: { label: string; value: React.ReactNode; colored?: string }) {
  return (
    <div>
      <p className="text-[12px] font-semibold text-gray-400 dark:text-gray-500 mb-2">{label}</p>
      <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-4 py-3 text-[14px] truncate">
        {colored ? (
          <span className={colored}>{value}</span>
        ) : (
          <span className="text-gray-700 dark:text-gray-300">{value || <span className="text-gray-300 dark:text-gray-600">-</span>}</span>
>>>>>>> origin/devops
        )}
      </div>
    </div>
  );
}

<<<<<<< HEAD
=======
// Main component
>>>>>>> origin/devops
export default function Profile() {
  const navigate = useNavigate();
  const { user: authUser, logout, refreshUser } = useAuth();
  const { role: contextRole } = useRole();

  const [profile, setProfile] = useState<any>(authUser || null);
  const [bookingsCount, setBookingsCount] = useState("-");
  const [spacesCount, setSpacesCount] = useState("-");
  const [ratingsGiven, setRatingsGiven] = useState("-");
  const [loading, setLoading] = useState(!authUser);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notifications, setNotifications] = useState(() => {
    return localStorage.getItem("notifications_enabled") !== "false";
  });

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmStep, setConfirmStep] = useState(1);
  const [loadingDelete, setLoadingDelete] = useState(false);

<<<<<<< HEAD
  const handleDeleteAccount = async () => {
    try {
      setLoadingDelete(true);
      const token = localStorage.getItem("token");

      const res = await fetch(`${API_BASE}/api/auth/delete-account`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      localStorage.removeItem("token");
      navigate("/login");
    } catch (err: any) {
      alert(err.message || "Failed to delete account");
=======
  const handleToggleNotifications = (val: boolean) => {
    setNotifications(val);
    localStorage.setItem("notifications_enabled", String(val));
  };

  const handleDeleteAccount = async () => {
    try {
      setLoadingDelete(true);
      await api.delete("/auth/delete-account");
      logout?.();
      navigate("/login");
    } catch (err: any) {
      try {
        await api.delete("/auth/me");
        logout?.();
        navigate("/login");
      } catch (innerErr: any) {
        alert(err?.response?.data?.message || err?.message || "Failed to delete account. Please try again.");
      }
>>>>>>> origin/devops
    } finally {
      setLoadingDelete(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!profile) setLoading(true);
      setError(null);
      try {
<<<<<<< HEAD
        const token = localStorage.getItem("token");
        if (!token) throw new Error("Not authenticated.");
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`Failed: ${res.status}`);
        const data = await res.json();
        if (mounted) setProfile(data?.user ?? data);
        const headers = { Authorization: `Bearer ${token}` };
        const userId = data?._id || data?.id || data?.user?._id;
=======
        const { data: meData } = await api.get("/auth/me");
        if (!mounted) return;
        setProfile(meData);

        const userId = meData?._id || meData?.id;
        const currentRole = meData?.role || contextRole || "buyer";
        const bookingRoute = currentRole === "seller" ? "/booking/provider-bookings" : "/booking/my-bookings";

>>>>>>> origin/devops
        const [bRes, sRes, rRes] = await Promise.allSettled([
          api.get(bookingRoute),
          api.get("/parking/my-spaces"),
          userId ? api.get(`/ratings/user/${userId}`) : Promise.reject("no id"),
        ]);

        if (mounted) {
          if (bRes.status === "fulfilled") {
            const d = bRes.value.data;
            setBookingsCount(String(Array.isArray(d) ? d.length : (d?.bookings?.length ?? d?.count ?? "-")));
          }
          if (sRes.status === "fulfilled") {
            const d = sRes.value.data;
            setSpacesCount(String(Array.isArray(d) ? d.length : (d?.spaces?.length ?? d?.count ?? "-")));
          }
          if (rRes.status === "fulfilled") {
            const d = rRes.value.data;
            setRatingsGiven(String(Array.isArray(d) ? d.length : (d?.ratings?.length ?? d?.count ?? "-")));
          }
        }
      } catch (e: any) {
        if (mounted) {
          if (!profile) {
            setError(e?.response?.data?.message || e?.message || "Failed to load profile.");
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [refreshKey, contextRole]);

  const handleRefresh = async () => {
    setRefreshKey((k) => k + 1);
    try {
      await refreshUser();
    } catch {
      // Ignore refresh errors
    }
  };

  const kycRaw = (profile?.kycStatus || "").toLowerCase();
  const isVerified = ["approved", "verified", "done"].includes(kycRaw);
  const city = profile?.kycData?.city || profile?.userAddress?.city || profile?.city || "";
  const effectiveRole = profile?.role || contextRole || "buyer";
  const isSellerRole = effectiveRole === "seller";

  const memberSince = (() => {
    const d = profile?.createdAt || profile?.updatedAt;
    if (!d) return "-";
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  })();

  if (loading && !profile) {
    return (
<<<<<<< HEAD
      <div className="min-h-screen flex items-center justify-center">
=======
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-gray-900">
>>>>>>> origin/devops
        <LoadingScreen />
      </div>
    );
  }

  if (error && !profile) {
    return (
<<<<<<< HEAD
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card variant="glass" className="max-w-sm w-full text-center p-6">
          <MdErrorOutline className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-4">{error}</p>
          <Button variant="primary" onClick={() => setRefreshKey((k) => k + 1)}>
            <MdRefresh className="mr-1" /> Retry
          </Button>
        </Card>
=======
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-gray-900 p-6">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-4">
            <MdErrorOutline className="text-3xl text-rose-500" />
          </div>
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-4">{error}</p>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-bold shadow-md"
          >
            <MdRefresh size={16} /> Retry
          </button>
        </div>
>>>>>>> origin/devops
      </div>
    );
  }

  const accentHex = isSellerRole ? "#1B7C63" : "#ef4444";
  const iconTileBg = isSellerRole ? "rgba(27,124,99,0.10)" : "rgba(239,68,68,0.10)";

  const stats = [
<<<<<<< HEAD
    { icon: <MdLocalParking className="text-xl" />, value: bookingsCount, label: "Bookings", gradient: "from-rose-600 to-pink-500" },
    { icon: <MdDashboard className="text-xl" />, value: spacesCount, label: "Spaces", gradient: "from-indigo-600 to-purple-500" },
    { icon: <MdStar className="text-xl" />, value: ratingsGiven, label: "Ratings", gradient: "from-amber-500 to-orange-500" },
  ];

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      
      {/* Profile Banner */}
      <div className="relative glass-panel rounded-3xl p-6 sm:p-8 overflow-hidden shadow-xl border border-white/60 dark:border-white/10">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-rose-500/20 via-indigo-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center space-x-5">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-500 p-0.5 shadow-xl shadow-rose-500/25 flex-shrink-0">
              <div className="w-full h-full rounded-[22px] bg-slate-900 flex items-center justify-center text-white font-black text-2xl">
                {getInitials(profile?.name)}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant={isVerified ? "success" : "warning"} className="gap-1">
                  {isVerified ? <MdVerifiedUser className="w-3.5 h-3.5" /> : <MdErrorOutline className="w-3.5 h-3.5" />}
                  {isVerified ? "Verified Account" : "KYC Pending"}
                </Badge>
                <Sparkles className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight capitalize">
                {profile?.name || "User Profile"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                {profile?.email || ""}
              </p>
            </div>
          </div>

          {/* Action Header Buttons */}
          <div className="flex items-center space-x-3">
            <Button variant="glass" size="sm" onClick={() => setRefreshKey((k) => k + 1)}>
              <MdRefresh className="w-4 h-4 text-slate-500" />
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate("/edit-profile")}>
              <MdEdit className="w-4 h-4 mr-1.5" /> Edit Profile
            </Button>
          </div>
        </div>

        {/* Stats Chips */}
        <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-slate-200/50 dark:border-slate-800/60">
          {stats.map((s) => (
            <div key={s.label} className="p-4 rounded-2xl glass-card border border-white/50 dark:border-white/10 flex flex-col items-center justify-center text-center">
              <span className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${s.gradient} text-white flex items-center justify-center shadow-md mb-2`}>
                {s.icon}
              </span>
              <span className="text-xl font-black text-slate-900 dark:text-white leading-none">{s.value}</span>
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mt-1">{s.label}</span>
=======
    {
      icon: <MdLocalParking className="text-[18px]" style={{ color: "#ffffff" }} />,
      value: bookingsCount,
      label: "Bookings",
      color: "#ffffff",
      onClick: () => navigate(isSellerRole ? "/dashboard?page=requests" : "/bookings"),
    },
    {
      icon: <MdStar className="text-[18px]" style={{ color: "#ffffff" }} />,
      value: ratingsGiven,
      label: "Ratings",
      color: "#ffffff",
      onClick: undefined,
    },
  ];

  if (isSellerRole) {
    stats.splice(1, 0, {
      icon: <MdDashboard className="text-[18px]" style={{ color: "#ffffff" }} />,
      value: spacesCount,
      label: "Spaces",
      color: "#ffffff",
      onClick: () => navigate("/dashboard?page=spaces"),
    });
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-gray-900 md:pb-0 pb-28">

      {/* Header */}
      <div className={`relative overflow-hidden ${isSellerRole ? "bg-[#1B7C63]" : "bg-gradient-to-r from-black via-black-900 to-red-900"}`}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute -bottom-8 left-20 h-28 w-28 rounded-full bg-white/[0.05]" />

        {/* Top bar */}
        <div className="relative flex items-center justify-between px-5 pt-12 pb-4">
          <h1 className="text-[20px] font-black text-white tracking-tight">
            {isSellerRole ? "Partner Profile" : "Driver Profile"}
          </h1>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              aria-label="Refresh Profile"
              className="flex items-center justify-center w-9 h-9 rounded-xl active:scale-95 transition-all"
              style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.2)" }}
            >
              <MdRefresh className="text-white text-[18px]" />
            </button>
            <button
              onClick={() => navigate("/edit-profile")}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white active:scale-95 transition-all"
              style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.2)" }}
            >
              <MdEdit className="text-white" /> Edit
            </button>
          </div>
        </div>

        {/* Avatar + name */}
        <div className="relative px-5 pb-6 flex items-center gap-4">
          <div
            className={`w-[72px] h-[72px] rounded-full flex items-center justify-center flex-shrink-0 border-2 border-white shadow-lg bg-white ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"}`}
          >
            <span className="font-black text-[26px] leading-none">{getInitials(profile?.name)}</span>
          </div>
          <div>
            <h2 className="text-[19px] font-black text-white leading-tight capitalize">{profile?.name || "User"}</h2>
            <p className={`text-[12px] mt-0.5 ${isSellerRole ? "text-[#A3D3C6]" : "text-rose-100"}`}>{profile?.email || ""}</p>
            {isVerified ? (
              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-white bg-white/20 px-2 py-0.5 rounded-full">
                <MdVerifiedUser className="text-[13px]" /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-amber-200 bg-amber-500/30 px-2 py-0.5 rounded-full">
                <MdErrorOutline className="text-[13px]" /> Unverified
              </span>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className={`relative grid ${stats.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-2 px-5 pb-6`}>
          {stats.map((s) => (
            <div
              key={s.label}
              onClick={s.onClick}
              className={`flex flex-col items-center gap-1 rounded-2xl py-3 px-2 bg-white/10 border border-white/20 backdrop-blur-sm ${s.onClick ? "cursor-pointer hover:bg-white/20 active:scale-95 transition-all" : ""}`}
            >
              {s.icon}
              <span className="text-[18px] font-black leading-none" style={{ color: s.color }}>{s.value}</span>
              <span className="text-[10px] font-bold text-white/80">{s.label}</span>
>>>>>>> origin/devops
            </div>
          ))}
        </div>
      </div>

<<<<<<< HEAD
      {/* Profile Details & Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Personal Details */}
        <Card variant="glass" className="lg:col-span-2 space-y-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Personal Details</CardTitle>
            <CardDescription>Account credentials and contact preferences</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Full Name" value={profile?.name} />
            <Field label="Email Address" value={profile?.email} />
            <Field label="Phone Number" value={profile?.kycData?.phoneNumber || profile?.phone} />
            <Field label="Address" value={profile?.kycData?.address || profile?.address} />
            <Field label="City" value={city} />
            <Field
              label="KYC Status"
              value={isVerified ? "Verified" : "Pending Verification"}
              colored={isVerified ? "text-emerald-600 font-bold" : "text-amber-500 font-bold"}
=======
      {/* Body card */}
      <div className="my-8 mx-3 rounded-3xl bg-white dark:bg-gray-800 shadow-sm overflow-hidden">
        {/* Personal Information */}
        <div className="px-7 pt-6 pb-2">
          <p className={`text-[11px] font-extrabold uppercase tracking-widest ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"} mb-5 flex items-center gap-2`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}`}></div>
            Personal Information
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-5">
            <Field label="Full Name" value={profile?.name} />
            <Field label="Email" value={profile?.email} />
            <Field label="Phone" value={profile?.kycData?.phoneNumber || profile?.phone || profile?.mobileNumber} />
            <Field label="Address" value={profile?.kycData?.address || profile?.address || profile?.userAddress?.address} />
            <Field label="City" value={city} />
            <Field
              label="KYC Status"
              value={isVerified ? "Verified" : "Pending"}
              colored={isVerified ? (isSellerRole ? "text-[#1B7C63] font-semibold" : "text-red-600 font-semibold") : "text-amber-500 font-semibold"}
>>>>>>> origin/devops
            />
            <Field label="Member Since" value={memberSince} />
            {profile?.isAdharNumberGiven && (
              <Field label="Aadhaar Number" value={formatAadhar(profile?.adharNumber)} />
            )}
<<<<<<< HEAD
          </CardContent>
        </Card>

        {/* Account & Settings */}
        <Card variant="glass" className="space-y-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Account & Security</CardTitle>
            <CardDescription>Security, notifications & platform policies</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!isVerified && (
              <InfoTile
                icon={<MdBadge />}
                label="KYC Verification"
                value="Verify identity to unlock all features"
                showArrow
                onClick={() => navigate("/kyc")}
              />
            )}
            <ToggleTile
              icon={<MdNotificationsNone />}
              label="Notifications"
              value="Push and email notifications"
              toggled={notifications}
              onToggle={setNotifications}
            />
=======
          </div>
        </div>

        <div className="h-px bg-gray-100 dark:bg-gray-700 mx-7 my-6" />

        {/* Email section */}
        <div className="px-7 pb-2">
          <p className={`text-[11px] font-extrabold uppercase tracking-widest ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"} mb-4 flex items-center gap-2`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}`}></div>
            My Email Address
          </p>
          <div className="flex items-center gap-4 py-3.5 px-4 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isSellerRole ? "bg-[#E8F5F1] text-[#1B7C63]" : "bg-rose-50 text-red-600"}`}>
              <MdEmail className="text-[20px]" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-gray-700 dark:text-gray-200 truncate">{profile?.email || "-"}</p>
              <p className="text-[12px] text-gray-400 dark:text-gray-500 mt-0.5">Member since {memberSince}</p>
            </div>
          </div>
        </div>

        <div className="h-px bg-gray-100 dark:bg-gray-700 mx-7 my-6" />

        {/* Account & Settings */}
        <div className="px-7 pb-4">
          <p className={`text-[11px] font-extrabold uppercase tracking-widest ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"} mb-2 flex items-center gap-2`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}`}></div>
            Account & Settings
          </p>
          {!isVerified ? (
>>>>>>> origin/devops
            <InfoTile
              icon={<MdSecurity />}
              label="Terms & Conditions"
              value="Read platform terms"
              showArrow
              onClick={() => navigate("/terms")}
            />
<<<<<<< HEAD
            <InfoTile
              icon={<MdHelp />}
              label="Help & Support"
              value="FAQs and support chat"
              showArrow
              onClick={() => navigate("/help")}
            />
            {profile?.isAdharNumberGiven && (
              <InfoTile
                icon={<MdCreditCard />}
                label="Aadhaar Linked"
                value={formatAadhar(profile?.adharNumber)}
              />
            )}

            <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/80">
              <Button
                variant="danger"
                className="w-full justify-between"
                onClick={() => setShowDeleteModal(true)}
              >
                <span>Delete Account</span>
                <MdDeleteForever className="w-5 h-5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Delete Dialog */}
      <Dialog
        isOpen={showDeleteModal}
        onClose={() => { setShowDeleteModal(false); setConfirmStep(1); }}
        title={confirmStep === 1 ? "Delete Account?" : "Final Confirmation ⚠️"}
      >
        <div className="space-y-4 pt-2">
          {confirmStep === 1 ? (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Are you sure you want to request account deletion? This will remove your saved locations and bookings.
              </p>
              <div className="flex items-center space-x-3 pt-2">
                <Button variant="glass" className="flex-1" onClick={() => setShowDeleteModal(false)}>
                  Cancel
                </Button>
                <Button variant="danger" className="flex-1" onClick={() => setConfirmStep(2)}>
                  Continue
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>This action is permanent and cannot be undone.</span>
              </div>
              <div className="flex items-center space-x-3 pt-2">
                <Button variant="glass" className="flex-1" onClick={() => { setConfirmStep(1); setShowDeleteModal(false); }}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  className="flex-1"
                  onClick={handleDeleteAccount}
                  isLoading={loadingDelete}
                >
                  Delete Permanently
                </Button>
              </div>
            </>
          )}
=======
          ) : (
            <InfoTile
              isFirst
              iconBg={iconTileBg}
              icon={<MdBadge className="text-[20px]" style={{ color: accentHex }} />}
              label="Update KYC"
              value="Update your verified DL or DigiLocker info"
              showArrow
              onClick={() => navigate("/kyc?update=true")}
            />
          )}
          <ToggleTile
            isFirst={isVerified}
            iconBg={iconTileBg}
            icon={<MdNotificationsNone className="text-[20px]" style={{ color: accentHex }} />}
            label="Notifications"
            value="Manage push and email alerts"
            toggled={notifications}
            onToggle={handleToggleNotifications}
            activeBgClass={isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}
          />
          <InfoTile
            iconBg={iconTileBg}
            icon={<MdSecurity className="text-[20px]" style={{ color: accentHex }} />}
            label="Terms & Conditions"
            value="Read user platform terms"
            showArrow
            onClick={() => navigate("/terms")}
          />
          <InfoTile
            iconBg={iconTileBg}
            icon={<MdHelp className="text-[20px]" style={{ color: accentHex }} />}
            label="Help & Support"
            value="FAQs and contact support"
            showArrow
            onClick={() => navigate("/help")}
          />
          {profile?.isAdharNumberGiven && (
            <InfoTile
              iconBg={iconTileBg}
              icon={<MdCreditCard className="text-[20px]" style={{ color: accentHex }} />}
              label="Aadhar Linked"
              value={formatAadhar(profile?.adharNumber)}
            />
          )}
        </div>

        {/* Delete button */}
        <div className="h-px bg-gray-100 dark:bg-gray-700 mx-7" />
        <div className="px-7 py-5">
          <button
            onClick={() => setShowDeleteModal(true)}
            className="w-full py-3 rounded-xl text-red-600 font-semibold border border-red-200 bg-red-50 hover:bg-red-100 active:scale-95 transition-transform"
          >
            Delete Account
          </button>
        </div>
      </div>

      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm text-center shadow-xl">
            {confirmStep === 1 ? (
              <>
                <h3 className="text-lg font-bold text-gray-800 mb-2">Delete Account?</h3>
                <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setConfirmStep(2)}
                    className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-semibold hover:bg-red-600 transition-colors"
                  >
                    Continue
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold text-red-600 mb-2">Final Confirmation ⚠️</h3>
                <p className="text-sm text-gray-500 mb-6">Are you absolutely sure? Your account & data will be permanently deleted.</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setConfirmStep(1); setShowDeleteModal(false); }}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={loadingDelete}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {loadingDelete ? "Deleting..." : "Delete Permanently"}
                  </button>
                </div>
              </>
            )}
          </div>
>>>>>>> origin/devops
        </div>
      </Dialog>
    </div>
  );
}
