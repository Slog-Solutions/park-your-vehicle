// src/pages/Profile.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import api from "../utils/api";
import LoadingScreen from "./LoadingScreen";
import { useTranslation } from "react-i18next";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  Car,
  Star,
  LayoutDashboard,
  RefreshCw,
  Edit3,
  ChevronRight,
  Bell,
  FileText,
  HelpCircle,
  CreditCard,
  Trash2,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Clock,
} from "lucide-react";

// Helpers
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

// Reusable Field Item for Personal Details
interface FieldItemProps {
  label: string;
  value?: React.ReactNode;
  icon?: React.ReactNode;
  statusBadge?: React.ReactNode;
}

function FieldItem({ label, value, icon, statusBadge }: FieldItemProps) {
  return (
    <div className="flex flex-col gap-1.5 p-4 rounded-2xl bg-paper/80 dark:bg-ink/50 border border-line dark:border-line-dark transition-all hover:border-brand-500/40 hover:bg-white dark:hover:bg-ink-800">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400 dark:text-white/50 flex items-center gap-1.5">
          {icon && <span className="opacity-70">{icon}</span>}
          {label}
        </span>
        {statusBadge}
      </div>
      <div className="text-sm font-bold text-ink dark:text-white truncate">
        {value || <span className="text-ink-400 dark:text-white/40 font-normal">-</span>}
      </div>
    </div>
  );
}

// Reusable Action Row for Settings & Legal
interface ActionTileProps {
  icon: React.ReactNode;
  iconBgClass?: string;
  label: string;
  sublabel: string;
  badge?: React.ReactNode;
  onClick?: () => void;
  rightElement?: React.ReactNode;
}

function ActionTile({
  icon,
  iconBgClass = "bg-brand-500/10 text-brand-600 dark:text-brand-400",
  label,
  sublabel,
  badge,
  onClick,
  rightElement,
}: ActionTileProps) {
  const isClickable = Boolean(onClick);

  return (
    <div
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={isClickable ? (e) => e.key === "Enter" && onClick?.() : undefined}
      className={`group flex items-center justify-between gap-4 p-4 rounded-2xl transition-all duration-200 ${
        isClickable
          ? "cursor-pointer hover:bg-paper dark:hover:bg-ink/60 active:scale-[0.99]"
          : ""
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconBgClass}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-ink dark:text-white tracking-tight truncate">
              {label}
            </h4>
            {badge}
          </div>
          <p className="text-xs text-ink-400 dark:text-white/50 truncate mt-0.5">
            {sublabel}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {rightElement || (
          isClickable && (
            <ChevronRight className="w-5 h-5 text-ink-400 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all" />
          )
        )}
      </div>
    </div>
  );
}

export default function Profile() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user: authUser, logout, refreshUser } = useAuth();
  const { role: contextRole } = useRole();

  const [profile, setProfile] = useState<any>(authUser || null);
  const [bookingsCount, setBookingsCount] = useState("-");
  const [spacesCount, setSpacesCount] = useState("-");
  const [ratingsGiven, setRatingsGiven] = useState("-");
  const [loading, setLoading] = useState(!authUser);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notifications, setNotifications] = useState(() => {
    return localStorage.getItem("notifications_enabled") !== "false";
  });

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmStep, setConfirmStep] = useState(1);
  const [loadingDelete, setLoadingDelete] = useState(false);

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
        alert(
          err?.response?.data?.message ||
            err?.message ||
            "Failed to delete account. Please try again."
        );
      }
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
        const { data: meData } = await api.get("/auth/me");
        if (!mounted) return;
        setProfile(meData);

        const userId = meData?._id || meData?.id;
        const currentRole = meData?.role || contextRole || "buyer";
        const bookingRoute =
          currentRole === "seller"
            ? "/booking/provider-bookings"
            : "/booking/my-bookings";

        const [bRes, sRes, rRes] = await Promise.allSettled([
          api.get(bookingRoute),
          api.get("/parking/my-spaces"),
          userId ? api.get(`/ratings/user/${userId}`) : Promise.reject("no id"),
        ]);

        if (mounted) {
          if (bRes.status === "fulfilled") {
            const d = bRes.value.data;
            setBookingsCount(
              String(Array.isArray(d) ? d.length : (d?.bookings?.length ?? d?.count ?? "-"))
            );
          }
          if (sRes.status === "fulfilled") {
            const d = sRes.value.data;
            setSpacesCount(
              String(Array.isArray(d) ? d.length : (d?.spaces?.length ?? d?.count ?? "-"))
            );
          }
          if (rRes.status === "fulfilled") {
            const d = rRes.value.data;
            setRatingsGiven(
              String(Array.isArray(d) ? d.length : (d?.ratings?.length ?? d?.count ?? "-"))
            );
          }
        }
      } catch (e: any) {
        if (mounted) {
          if (!profile) {
            setError(
              e?.response?.data?.message || e?.message || "Failed to load profile."
            );
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [refreshKey, contextRole]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setRefreshKey((k) => k + 1);
    try {
      await refreshUser();
    } catch {
      // Ignore refresh errors
    }
  };

  const kycRaw = (profile?.kycStatus || "").toLowerCase();
  const isVerified = ["approved", "verified", "done"].includes(kycRaw);
  const city =
    profile?.kycData?.city || profile?.userAddress?.city || profile?.city || "";
  const effectiveRole = profile?.role || contextRole || "buyer";
  const isSellerRole = effectiveRole === "seller";

  const memberSince = (() => {
    const d = profile?.createdAt || profile?.updatedAt;
    if (!d) return "-";
    return new Date(d).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  })();

  if (loading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-ink">
        <LoadingScreen />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-ink p-6">
        <div className="glass-card max-w-md w-full p-8 rounded-3xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-black text-ink dark:text-white">
            Unable to load profile
          </h3>
          <p className="text-xs text-ink-400 dark:text-white/60">{error}</p>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Try Again</span>
          </button>
        </div>
      </div>
    );
  }

  const roleAccentColor = isSellerRole ? "text-emerald-600 dark:text-emerald-400" : "text-brand-600 dark:text-brand-400";
  const roleBadgeBg = isSellerRole
    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
    : "bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500/30";

  return (
    <div className="min-h-screen w-full bg-paper dark:bg-ink text-ink dark:text-white pb-28 md:pb-16 pt-3 sm:pt-6 font-sans">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 space-y-6">

        {/* ========================================================
            HERO PROFILE CARD (Light Color, Zero Black Background)
           ======================================================== */}
        <div className="w-full rounded-3xl bg-white dark:bg-ink-800 border border-line dark:border-line-dark shadow-card overflow-hidden">
          
          {/* Top Bar with Role Label & Actions */}
          <div className="flex items-center justify-between px-6 sm:px-8 pt-6 pb-4 border-b border-line/80 dark:border-line-dark/80 bg-gradient-to-r from-paper/60 via-white to-brand-50/20 dark:from-ink-800 dark:via-ink-800 dark:to-ink-800">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${roleBadgeBg}`}
              >
                <Sparkles size={12} className={roleAccentColor} />
                {isSellerRole
                  ? t("profilePage.partnerProfile", "Partner Profile")
                  : t("profilePage.driverProfile", "Driver Profile")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh Profile"
                aria-label="Refresh Profile"
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-paper dark:bg-ink hover:bg-slate-100 dark:hover:bg-ink-600 border border-line dark:border-line-dark text-ink-600 dark:text-white transition-all active:scale-95 shadow-xs"
              >
                <RefreshCw
                  size={15}
                  className={`transition-transform duration-500 ${
                    isRefreshing ? "animate-spin" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => navigate("/edit-profile")}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm transition-all active:scale-95"
              >
                <Edit3 size={13} />
                <span>{t("profilePage.edit", "Edit")}</span>
              </button>
            </div>
          </div>

          {/* User Info Header */}
          <div className="px-6 sm:px-8 py-6 sm:py-7 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white dark:bg-ink-800">
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Avatar with brand gradient ring */}
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-0.5 shadow-sm flex-shrink-0 ${
                  isSellerRole
                    ? "bg-gradient-to-tr from-emerald-600 via-teal-500 to-emerald-400"
                    : "bg-gradient-to-tr from-red-600 via-rose-500 to-brand-500"
                }`}
              >
                <div
                  className={`w-full h-full rounded-[14px] flex items-center justify-center font-black text-2xl tracking-tight ${
                    isSellerRole
                      ? "bg-emerald-50 text-emerald-700 dark:bg-ink dark:text-emerald-400"
                      : "bg-brand-50 text-brand-600 dark:bg-ink dark:text-white"
                  }`}
                >
                  {getInitials(profile?.name)}
                </div>
              </div>

              {/* Name & Credentials */}
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-ink dark:text-white tracking-tight capitalize">
                    {profile?.name || "User"}
                  </h2>
                  {isVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-signal-available/10 text-signal-available border border-signal-available/25">
                      <ShieldCheck size={12} />
                      {t("profilePage.verified", "Verified")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-signal-limited/10 text-signal-limited border border-signal-limited/25">
                      <ShieldAlert size={12} />
                      {t("profilePage.unverified", "Unverified")}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-ink-600 dark:text-white/70 font-medium truncate max-w-md">
                  {profile?.email || "No email linked"}
                </p>
                <div className="flex items-center gap-3.5 text-xs text-ink-400 dark:text-white/50 pt-1">
                  <span className="flex items-center gap-1.5">
                    <Clock size={13} /> Member since {memberSince}
                  </span>
                  {city && (
                    <span className="flex items-center gap-1.5">
                      <MapPin size={13} /> {city}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Light Stats Ribbon */}
          <div className="border-t border-line/80 dark:border-line-dark/80 bg-paper/60 dark:bg-ink/40 p-4 sm:p-6">
            <div
              className={`grid ${
                isSellerRole ? "grid-cols-3" : "grid-cols-2"
              } gap-3 sm:gap-4`}
            >
              <button
                type="button"
                onClick={() =>
                  navigate(isSellerRole ? "/dashboard?page=requests" : "/bookings")
                }
                className="group flex flex-col items-center justify-center p-4 rounded-2xl bg-white dark:bg-ink-800 border border-line dark:border-line-dark hover:border-brand-500/40 hover:shadow-card transition-all active:scale-[0.99]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 mb-2 group-hover:scale-110 transition-transform">
                  <Car size={18} />
                </span>
                <span className="text-xl sm:text-2xl font-black text-ink dark:text-white leading-none">
                  {bookingsCount}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400 dark:text-white/50 mt-1.5">
                  Bookings
                </span>
              </button>

              {isSellerRole && (
                <button
                  type="button"
                  onClick={() => navigate("/dashboard?page=spaces")}
                  className="group flex flex-col items-center justify-center p-4 rounded-2xl bg-white dark:bg-ink-800 border border-line dark:border-line-dark hover:border-emerald-500/40 hover:shadow-card transition-all active:scale-[0.99]"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-2 group-hover:scale-110 transition-transform">
                    <LayoutDashboard size={18} />
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-ink dark:text-white leading-none">
                    {spacesCount}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400 dark:text-white/50 mt-1.5">
                    Spaces
                  </span>
                </button>
              )}

              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white dark:bg-ink-800 border border-line dark:border-line-dark">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500/10 text-amber-500 mb-2">
                  <Star size={18} />
                </span>
                <span className="text-xl sm:text-2xl font-black text-ink dark:text-white leading-none">
                  {ratingsGiven}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400 dark:text-white/50 mt-1.5">
                  Ratings
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================
            FULL-SCREEN RESPONSIVE GRID LAYOUT
           ======================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* LEFT COLUMN: Personal Information (Span 7 on lg, 8 on xl) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            <div className="glass-card rounded-3xl p-6 sm:p-7 border border-line dark:border-line-dark bg-white dark:bg-ink-800 shadow-card space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                      isSellerRole
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                    }`}
                  >
                    <User size={16} />
                  </div>
                  <h3 className="text-base font-black text-ink dark:text-white tracking-tight">
                    {t("profilePage.personalInfo", "Personal Information")}
                  </h3>
                </div>
                <button
                  onClick={() => navigate("/edit-profile")}
                  className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
                >
                  <span>{t("profilePage.edit", "Edit")}</span>
                  <ChevronRight size={13} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                <FieldItem
                  label={t("profilePage.fullName", "Full Name")}
                  value={profile?.name}
                  icon={<User size={13} />}
                />
                <FieldItem
                  label={t("profilePage.email", "Email Address")}
                  value={profile?.email}
                  icon={<Mail size={13} />}
                />
                <FieldItem
                  label={t("profilePage.phone", "Phone Number")}
                  value={
                    profile?.kycData?.phoneNumber ||
                    profile?.phone ||
                    profile?.mobileNumber
                  }
                  icon={<Phone size={13} />}
                />
                <FieldItem
                  label={t("profilePage.address", "Address")}
                  value={
                    profile?.kycData?.address ||
                    profile?.address ||
                    profile?.userAddress?.address
                  }
                  icon={<MapPin size={13} />}
                />
                <FieldItem
                  label={t("profilePage.city", "City")}
                  value={city}
                  icon={<MapPin size={13} />}
                />
                <FieldItem
                  label={t("profilePage.kycStatus", "KYC Status")}
                  value={
                    isVerified
                      ? t("profilePage.verified", "Verified")
                      : t("profilePage.pending", "Pending")
                  }
                  icon={<ShieldCheck size={13} />}
                  statusBadge={
                    isVerified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-available/10 text-signal-available border border-signal-available/25">
                        <CheckCircle2 size={10} /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-limited/10 text-signal-limited border border-signal-limited/25">
                        <AlertCircle size={10} /> Action Needed
                      </span>
                    )
                  }
                />
                <FieldItem
                  label={t("profilePage.memberSince", "Member Since")}
                  value={memberSince}
                  icon={<Calendar size={13} />}
                />
                {profile?.isAdharNumberGiven && (
                  <FieldItem
                    label={t("profilePage.aadharNumber", "Aadhaar Number")}
                    value={formatAadhar(profile?.adharNumber)}
                    icon={<CreditCard size={13} />}
                  />
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Account & Settings + Account Actions (Span 5 on lg, 4 on xl) */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-6">
            
            {/* Account & Settings Card */}
            <div className="glass-card rounded-3xl p-6 border border-line dark:border-line-dark bg-white dark:bg-ink-800 shadow-card space-y-3">
              <div className="flex items-center gap-2.5 mb-1 pb-3 border-b border-line dark:border-line-dark">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isSellerRole
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                  }`}
                >
                  <FileText size={16} />
                </div>
                <h3 className="text-base font-black text-ink dark:text-white tracking-tight">
                  {t("profilePage.accountSettings", "Account & Settings")}
                </h3>
              </div>

              <div className="divide-y divide-line/70 dark:divide-line-dark/70">
                {/* KYC verification row */}
                {!isVerified ? (
                  <ActionTile
                    icon={<ShieldAlert size={20} />}
                    iconBgClass="bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    label={t("profilePage.kycVerification", "KYC Verification")}
                    sublabel={t(
                      "profilePage.kycVerificationSub",
                      "Verify your identity to unlock all features"
                    )}
                    badge={
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        Required
                      </span>
                    }
                    onClick={() => navigate("/kyc")}
                  />
                ) : (
                  <ActionTile
                    icon={<ShieldCheck size={20} />}
                    iconBgClass={
                      isSellerRole
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-brand-500/15 text-brand-600 dark:text-brand-400"
                    }
                    label={t("profilePage.updateKyc", "Update KYC")}
                    sublabel={t(
                      "profilePage.updateKycSub",
                      "Update your verified DL or DigiLocker info"
                    )}
                    badge={
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-available/10 text-signal-available border border-signal-available/25">
                        Verified
                      </span>
                    }
                    onClick={() => navigate("/kyc?update=true")}
                  />
                )}

                {/* Notifications Toggle */}
                <ActionTile
                  icon={<Bell size={20} />}
                  iconBgClass={
                    isSellerRole
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                  }
                  label={t("profilePage.notifications", "Notifications")}
                  sublabel={t(
                    "profilePage.notificationsSub",
                    "Manage push and email alerts"
                  )}
                  rightElement={
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifications}
                      onClick={() => handleToggleNotifications(!notifications)}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none ${
                        notifications
                          ? isSellerRole
                            ? "bg-emerald-600"
                            : "bg-brand-500"
                          : "bg-line dark:bg-line-dark"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-200 ease-in-out mt-1 ${
                          notifications ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  }
                />

                {/* Terms & Conditions */}
                <ActionTile
                  icon={<FileText size={20} />}
                  iconBgClass={
                    isSellerRole
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                  }
                  label={t("common.termsAndConditions", "Terms & Conditions")}
                  sublabel={t("profilePage.termsSub", "Read user platform terms")}
                  onClick={() => navigate("/terms")}
                />

                {/* Help & Support */}
                <ActionTile
                  icon={<HelpCircle size={20} />}
                  iconBgClass={
                    isSellerRole
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                  }
                  label={t("common.helpAndSupport", "Help & Support")}
                  sublabel={t("profilePage.helpSub", "FAQs and contact support")}
                  onClick={() => navigate("/help")}
                />

                {/* Aadhaar Linked Status */}
                {profile?.isAdharNumberGiven && (
                  <ActionTile
                    icon={<CreditCard size={20} />}
                    iconBgClass={
                      isSellerRole
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-brand-500/10 text-brand-600 dark:text-brand-400"
                    }
                    label={t("profilePage.aadharLinked", "Aadhaar Linked")}
                    sublabel={formatAadhar(profile?.adharNumber)}
                    badge={
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-available/10 text-signal-available border border-signal-available/25">
                        Linked
                      </span>
                    }
                  />
                )}
              </div>
            </div>

            {/* Account Termination Card */}
            <div className="glass-card rounded-3xl p-5 border border-line dark:border-line-dark bg-white dark:bg-ink-800 shadow-card">
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-ink dark:text-white">
                    Account Termination
                  </h4>
                  <p className="text-xs text-ink-400 dark:text-white/50 mt-0.5">
                    Permanently delete your profile and booking history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-brand-600 dark:text-brand-400 border border-brand-500/30 bg-brand-500/5 hover:bg-brand-500/10 active:scale-95 transition-all"
                >
                  <Trash2 size={14} />
                  <span>{t("profilePage.deleteAccount", "Delete Account")}</span>
                </button>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* ========================================================
          CONFIRM DELETE MODAL
         ======================================================== */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 dark:bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="glass-modal rounded-3xl p-6 sm:p-7 max-w-sm w-full border border-line dark:border-line-dark shadow-panel bg-white dark:bg-ink-800 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
              <Trash2 size={22} />
            </div>

            {confirmStep === 1 ? (
              <>
                <div className="space-y-1">
                  <h3 className="text-lg font-black text-ink dark:text-white tracking-tight">
                    {t("profilePage.confirmDeleteTitle", "Delete Account?")}
                  </h3>
                  <p className="text-xs text-ink-400 dark:text-white/60">
                    {t(
                      "profilePage.confirmDeleteDesc",
                      "This action cannot be undone. All personal records and bookings will be removed."
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(false)}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold border border-line dark:border-line-dark text-ink dark:text-white hover:bg-paper dark:hover:bg-ink transition-all"
                  >
                    {t("common.cancel", "Cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmStep(2)}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm transition-all"
                  >
                    {t("common.apply", "Continue")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <h3 className="text-lg font-black text-brand-600 dark:text-brand-400 tracking-tight">
                    {t("profilePage.finalConfirmTitle", "Final Confirmation ⚠️")}
                  </h3>
                  <p className="text-xs text-ink-400 dark:text-white/60">
                    {t(
                      "profilePage.finalConfirmDesc",
                      "Are you absolutely sure? Your account & data will be permanently deleted."
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmStep(1);
                      setShowDeleteModal(false);
                    }}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold border border-line dark:border-line-dark text-ink dark:text-white hover:bg-paper dark:hover:bg-ink transition-all"
                  >
                    {t("common.cancel", "Cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={loadingDelete}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm transition-all disabled:opacity-50"
                  >
                    {loadingDelete
                      ? t("profilePage.deleting", "Deleting...")
                      : t("profilePage.deletePermanently", "Delete Permanently")}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
