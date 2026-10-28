// src/pages/Profile.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import api from "../utils/api";
import { ticketApi } from "../chatsupport/services/api";
import LoadingScreen from "./LoadingScreen";
import {
  MdEmail, MdSecurity, MdHelp, MdNotificationsNone,
  MdChevronRight, MdRefresh, MdEdit, MdLocalParking,
  MdDashboard, MdStar, MdVerifiedUser, MdErrorOutline,
  MdBadge, MdCreditCard, MdPhone, MdClose, MdAdd,
} from "react-icons/md";
import { useTranslation } from "react-i18next";

// helpers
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

// InfoTile
function InfoTile({
  iconBg, icon, label, value,
  isFirst = false, showArrow = false, onClick,
}: {
  iconBg: string; icon: React.ReactNode; label: string; value: string;
  isFirst?: boolean; showArrow?: boolean; onClick?: () => void;
}) {
  return (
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
      </div>
    </div>
  );
}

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
      </div>
    </div>
  );
}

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
        )}
      </div>
    </div>
  );
}

// Main component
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
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notifications, setNotifications] = useState(() => {
    return localStorage.getItem("notifications_enabled") !== "false";
  });

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmStep, setConfirmStep] = useState(1);
  // Phone management modal state
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneSuccess, setPhoneSuccess] = useState<string | null>(null);

  const handleToggleNotifications = (val: boolean) => {
    setNotifications(val);
    localStorage.setItem("notifications_enabled", String(val));
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    setPhoneSuccess(null);

    let cleaned = phoneInput.trim().replace(/[\s\-()]/g, "");
    if (cleaned.startsWith("+91")) cleaned = cleaned.slice(3);
    else if (cleaned.startsWith("0") && cleaned.length === 11) cleaned = cleaned.slice(1);

    if (!cleaned) {
      setPhoneError("Phone number is required.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setPhoneError("Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.");
      return;
    }

    setSavingPhone(true);
    try {
      await api.patch("/auth/phone", { phone: cleaned });
      setPhoneSuccess("Phone number updated successfully!");
      await refreshUser();
      setRefreshKey((k) => k + 1);
      setTimeout(() => {
        setShowPhoneModal(false);
        setPhoneSuccess(null);
      }, 1000);
    } catch (err: any) {
      setPhoneError(err?.response?.data?.message || err?.message || "Failed to update phone number.");
    } finally {
      setSavingPhone(false);
    }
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
        const bookingRoute = currentRole === "seller" ? "/booking/provider-bookings" : "/booking/my-bookings";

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

  const [agentResolvedCount, setAgentResolvedCount] = useState<number | null>(null);
  const [agentRatingStats, setAgentRatingStats] = useState<{ averageRating: number; totalRatings: number } | null>(null);

  const kycRaw = (profile?.kycStatus || "").toLowerCase();
  const isVerified = ["approved", "verified", "done"].includes(kycRaw);
  const city = profile?.kycData?.city || profile?.userAddress?.city || profile?.city || "";
  const effectiveRole = profile?.role || contextRole || "buyer";
  const isSellerRole = effectiveRole === "seller";
  const isSuperOrAdmin = Boolean(
    profile?.isSuperAdmin ||
    profile?.isAdmin ||
    (authUser as any)?.isSuperAdmin ||
    (authUser as any)?.isAdmin
  );

  const isCustomerCareRole = Boolean(
    !isSuperOrAdmin &&
    (effectiveRole === "customer_care" ||
     effectiveRole === "customercare" ||
     effectiveRole === "customer" ||
     (authUser as any)?.role === "customer_care" ||
     (authUser as any)?.role === "customercare" ||
     (authUser as any)?.role === "customer")
  );

  useEffect(() => {
    const agentId = profile?._id || (authUser as any)?._id || (authUser as any)?.id;
    if (!isCustomerCareRole || !agentId) return;
    let mounted = true;
    ticketApi.getAgentStats(agentId.toString())
      .then((res: any) => {
        if (!mounted || !res?.data) return;
        setAgentResolvedCount(res.data.ticketsResolved ?? 0);
        setAgentRatingStats({
          averageRating: res.data.averageRating ?? 0,
          totalRatings: res.data.totalRatings ?? 0,
        });
      })
      .catch((err: any) => {
        console.warn("Failed to fetch agent profile stats", err);
      });
    return () => { mounted = false; };
  }, [isCustomerCareRole, profile?._id, (authUser as any)?._id, refreshKey]);

  const userPhone = profile?.phone || profile?.kycData?.phoneNumber || profile?.mobileNumber || "";
  const isPhoneVerified = Boolean(profile?.phoneVerified);

  const memberSince = (() => {
    const d = profile?.createdAt || profile?.updatedAt;
    if (!d) return "-";
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  })();

  if (loading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-gray-900">
        <LoadingScreen />
      </div>
    );
  }

  if (error && !profile) {
    return (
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
      </div>
    );
  }

  const accentHex = isSellerRole ? "#1B7C63" : "#ef4444";
  const iconTileBg = isSellerRole ? "rgba(27,124,99,0.10)" : "rgba(239,68,68,0.10)";

  let stats: any[] = [];
  if (isCustomerCareRole) {
    stats = [
      {
        icon: <MdVerifiedUser className="text-[18px]" style={{ color: "#ffffff" }} />,
        value: agentResolvedCount !== null ? String(agentResolvedCount) : "...",
        label: "Tickets Resolved",
        color: "#ffffff",
        onClick: () => navigate("/ccdashboard?section=resolved"),
      },
      {
        icon: <MdStar className="text-[18px]" style={{ color: "#ffffff" }} />,
        value: agentRatingStats
          ? agentRatingStats.totalRatings > 0
            ? `${agentRatingStats.averageRating.toFixed(1)} ★`
            : "—"
          : "—",
        label: agentRatingStats && agentRatingStats.totalRatings > 0
          ? `Rating (${agentRatingStats.totalRatings})`
          : "No ratings yet",
        color: "#ffffff",
        onClick: undefined,
      },
    ];
  } else {
    stats = [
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
            {isSellerRole
              ? t("profilePage.partnerProfile", "Partner Profile")
              : isCustomerCareRole
              ? "Customer Care Agent Profile"
              : t("profilePage.driverProfile", "Driver Profile")}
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
              <MdEdit className="text-white" /> {t("profilePage.edit", "Edit")}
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
                <MdVerifiedUser className="text-[13px]" /> {t("profilePage.verified", "Verified")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-amber-200 bg-amber-500/30 px-2 py-0.5 rounded-full">
                <MdErrorOutline className="text-[13px]" /> {t("profilePage.unverified", "Unverified")}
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
            </div>
          ))}
        </div>
      </div>

      {/* Body card */}
      <div className="my-8 mx-3 rounded-3xl bg-white dark:bg-gray-800 shadow-sm overflow-hidden">
        {/* Personal Information */}
        <div className="px-7 pt-6 pb-2">
          <p className={`text-[11px] font-extrabold uppercase tracking-widest ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"} mb-5 flex items-center gap-2`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}`}></div>
            {t("profilePage.personalInfo", "Personal Information")}
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-5">
            <Field label={t("profilePage.fullName", "Full Name")} value={profile?.name} />
            <Field label={t("profilePage.email", "Email")} value={profile?.email} />
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[12px] font-semibold text-gray-400 dark:text-gray-500">
                  {t("profilePage.phone", "Phone")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPhoneInput(userPhone ? userPhone.replace(/^\+91/, '') : "");
                    setPhoneError(null);
                    setPhoneSuccess(null);
                    setShowPhoneModal(true);
                  }}
                  className={`text-[11px] font-bold ${
                    isSellerRole ? "text-[#1B7C63] hover:text-[#145e4b]" : "text-red-600 hover:text-red-700"
                  } flex items-center gap-1 transition-colors`}
                >
                  <MdEdit className="text-xs" />
                  {userPhone ? "Edit Phone" : "Add Phone"}
                </button>
              </div>
              <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-4 py-2.5 text-[14px] flex items-center justify-between">
                {userPhone ? (
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-gray-700 dark:text-gray-300 font-medium font-mono text-sm">
                      {userPhone.startsWith("+") ? userPhone : `+91 ${userPhone}`}
                    </span>
                    {isPhoneVerified ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                        <MdVerifiedUser className="text-[11px]" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                        Unverified
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between w-full">
                    <span className="text-gray-400 dark:text-gray-500 text-xs italic">
                      No phone number added
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneInput("");
                        setPhoneError(null);
                        setPhoneSuccess(null);
                        setShowPhoneModal(true);
                      }}
                      className={`text-[11px] font-bold ${
                        isSellerRole ? "text-[#1B7C63]" : "text-red-600"
                      } underline flex items-center gap-0.5`}
                    >
                      <MdAdd className="text-sm" /> Add
                    </button>
                  </div>
                )}
              </div>
            </div>
            <Field label={t("profilePage.address", "Address")} value={profile?.kycData?.address || profile?.address || profile?.userAddress?.address} />
            <Field label={t("profilePage.city", "City")} value={city} />
            <Field
              label={t("profilePage.kycStatus", "KYC Status")}
              value={isVerified ? t("profilePage.verified", "Verified") : t("profilePage.pending", "Pending")}
              colored={isVerified ? (isSellerRole ? "text-[#1B7C63] font-semibold" : "text-red-600 font-semibold") : "text-amber-500 font-semibold"}
            />
            <Field label={t("profilePage.memberSince", "Member Since")} value={memberSince} />
            {profile?.isAdharNumberGiven && (
              <Field label={t("profilePage.aadharNumber", "Aadhaar Number")} value={formatAadhar(profile?.adharNumber)} />
            )}
          </div>
        </div>

        <div className="h-px bg-gray-100 dark:bg-gray-700 mx-7 my-6" />

        {/* Email section */}
        <div className="px-7 pb-2">
          <p className={`text-[11px] font-extrabold uppercase tracking-widest ${isSellerRole ? "text-[#1B7C63]" : "text-red-600"} mb-4 flex items-center gap-2`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}`}></div>
            {t("profilePage.myEmail", "My Email Address")}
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
            {t("profilePage.accountSettings", "Account & Settings")}
          </p>
          {!isVerified ? (
            <InfoTile
              isFirst
              iconBg="rgba(245,158,11,0.10)"
              icon={<MdBadge className="text-[20px]" style={{ color: "#D97706" }} />}
              label={t("profilePage.kycVerification", "KYC Verification")}
              value={t("profilePage.kycVerificationSub", "Verify your identity to unlock all features")}
              showArrow
              onClick={() => navigate("/kyc")}
            />
          ) : (
            <InfoTile
              isFirst
              iconBg={iconTileBg}
              icon={<MdBadge className="text-[20px]" style={{ color: accentHex }} />}
              label={t("profilePage.updateKyc", "Update KYC")}
              value={t("profilePage.updateKycSub", "Update your verified DL or DigiLocker info")}
              showArrow
              onClick={() => navigate("/kyc?update=true")}
            />
          )}
          <ToggleTile
            isFirst={isVerified}
            iconBg={iconTileBg}
            icon={<MdNotificationsNone className="text-[20px]" style={{ color: accentHex }} />}
            label={t("profilePage.notifications", "Notifications")}
            value={t("profilePage.notificationsSub", "Manage push and email alerts")}
            toggled={notifications}
            onToggle={handleToggleNotifications}
            activeBgClass={isSellerRole ? "bg-[#1B7C63]" : "bg-red-600"}
          />
          <InfoTile
            iconBg={iconTileBg}
            icon={<MdPhone className="text-[20px]" style={{ color: accentHex }} />}
            label={userPhone ? t("profilePage.editPhone", "Edit Phone Number") : t("profilePage.addPhone", "Add Phone Number")}
            value={userPhone ? `${userPhone.startsWith("+") ? userPhone : `+91 ${userPhone}`} (${isPhoneVerified ? "Verified" : "Unverified"})` : "Add your 10-digit mobile number"}
            showArrow
            onClick={() => {
              setPhoneInput(userPhone ? userPhone.replace(/^\+91/, '') : "");
              setPhoneError(null);
              setPhoneSuccess(null);
              setShowPhoneModal(true);
            }}
          />
          <InfoTile
            iconBg={iconTileBg}
            icon={<MdSecurity className="text-[20px]" style={{ color: accentHex }} />}
            label={t("common.termsAndConditions", "Terms & Conditions")}
            value={t("profilePage.termsSub", "Read user platform terms")}
            showArrow
            onClick={() => navigate("/terms")}
          />
          {!isCustomerCareRole && (
            <InfoTile
              iconBg={iconTileBg}
              icon={<MdHelp className="text-[20px]" style={{ color: accentHex }} />}
              label={t("common.helpAndSupport", "Help & Support")}
              value={t("profilePage.helpSub", "FAQs and contact support")}
              showArrow
              onClick={() => navigate("/help")}
            />
          )}
          {profile?.isAdharNumberGiven && (
            <InfoTile
              iconBg={iconTileBg}
              icon={<MdCreditCard className="text-[20px]" style={{ color: accentHex }} />}
              label={t("profilePage.aadharLinked", "Aadhaar Linked")}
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
            {t("profilePage.deleteAccount", "Delete Account")}
          </button>
        </div>
      </div>

      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm text-center shadow-xl">
            {confirmStep === 1 ? (
              <>
                <h3 className="text-lg font-bold text-gray-800 mb-2">{t("profilePage.confirmDeleteTitle", "Delete Account?")}</h3>
                <p className="text-sm text-gray-500 mb-6">{t("profilePage.confirmDeleteDesc", "This action cannot be undone.")}</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors"
                  >
                    {t("common.cancel", "Cancel")}
                  </button>
                  <button
                    onClick={() => setConfirmStep(2)}
                    className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-semibold hover:bg-red-600 transition-colors"
                  >
                    {t("common.apply", "Continue")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold text-red-600 mb-2">{t("profilePage.finalConfirmTitle", "Final Confirmation ⚠️")}</h3>
                <p className="text-sm text-gray-500 mb-6">{t("profilePage.finalConfirmDesc", "Are you absolutely sure? Your account & data will be permanently deleted.")}</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setConfirmStep(1); setShowDeleteModal(false); }}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors"
                  >
                    {t("common.cancel", "Cancel")}
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={loadingDelete}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {loadingDelete ? t("profilePage.deleting", "Deleting...") : t("profilePage.deletePermanently", "Delete Permanently")}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Phone Number Modal */}
      {showPhoneModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-gray-800 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-gray-100 dark:border-gray-700 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-lg"
                  style={{ backgroundColor: iconTileBg, color: accentHex }}
                >
                  <MdPhone />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900 dark:text-white">
                    {userPhone ? "Edit Phone Number" : "Add Phone Number"}
                  </h3>
                  <p className="text-xs text-gray-400 dark:text-gray-500">
                    Used for booking updates, support tickets, and call requests
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPhoneModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {phoneError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                <MdErrorOutline className="text-base shrink-0" />
                <span>{phoneError}</span>
              </div>
            )}

            {phoneSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                <MdVerifiedUser className="text-base shrink-0" />
                <span>{phoneSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePhoneSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                  Mobile Number
                </label>
                <div className="flex rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden focus-within:ring-2 focus-within:ring-red-500/20 focus-within:border-red-500 transition-all bg-gray-50 dark:bg-gray-900/50">
                  <span className="px-3.5 py-3 text-sm font-bold text-gray-500 dark:text-gray-400 border-r border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 select-none flex items-center">
                    +91
                  </span>
                  <input
                    type="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setPhoneError(null);
                    }}
                    placeholder="98765 43210"
                    maxLength={15}
                    className="w-full px-3.5 py-3 text-sm bg-transparent outline-none text-gray-900 dark:text-white placeholder-gray-400 font-mono"
                  />
                </div>
                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5">
                  Enter standard 10-digit mobile number (e.g. 9876543210).
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingPhone}
                  onClick={() => setShowPhoneModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPhone}
                  style={{ backgroundColor: accentHex }}
                  className="px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-md hover:opacity-90 active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {savingPhone ? (
                    <>
                      <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Phone Number</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
