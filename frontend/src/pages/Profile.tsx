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
  MdBadge, MdCreditCard,
} from "react-icons/md";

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

// InfoTile component for Red & Black Dark Theme
function InfoTile({
  iconBg, icon, label, value,
  isFirst = false, showArrow = false, onClick,
}: {
  iconBg: string; icon: React.ReactNode; label: string; value: string;
  isFirst?: boolean; showArrow?: boolean; onClick?: () => void;
}) {
  return (
    <div>
      {!isFirst && <div className="ml-[72px] h-px bg-slate-800/80" />}
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
        className={`flex items-center gap-3.5 px-4 py-3.5 ${onClick ? "cursor-pointer hover:bg-slate-800/50 active:bg-slate-800/80 transition-colors" : ""}`}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-red-500/20 bg-red-500/10 text-red-400"
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold leading-tight text-slate-100">{label}</p>
          <p className="text-[12px] mt-0.5 truncate text-slate-400">{value}</p>
        </div>
        {showArrow && <MdChevronRight className="flex-shrink-0 text-xl text-red-500/60" />}
      </div>
    </div>
  );
}

// ToggleTile component
function ToggleTile({
  iconBg, icon, label, value, isFirst = false, toggled, onToggle,
}: {
  iconBg: string; icon: React.ReactNode; label: string; value: string;
  isFirst?: boolean; toggled: boolean; onToggle: (v: boolean) => void;
}) {
  return (
    <div>
      {!isFirst && <div className="ml-[72px] h-px bg-slate-800/80" />}
      <div className="flex items-center gap-3.5 px-4 py-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-red-500/20 bg-red-500/10 text-red-400">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold leading-tight text-slate-100">{label}</p>
          <p className="text-[12px] mt-0.5 text-slate-400">{value}</p>
        </div>
        <button
          type="button"
          onClick={() => onToggle(!toggled)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-all ${
            toggled ? "bg-gradient-to-r from-red-600 to-rose-600 shadow-md shadow-red-600/30" : "bg-slate-800"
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
      <p className="text-[12px] font-semibold text-slate-400 mb-2">{label}</p>
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-[14px] truncate text-slate-200">
        {colored ? (
          <span className={colored}>{value}</span>
        ) : (
          <span className="text-slate-200">{value || <span className="text-slate-600">-</span>}</span>
        )}
      </div>
    </div>
  );
}

// Main component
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
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <LoadingScreen />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto mb-4">
            <MdErrorOutline className="text-3xl text-red-400" />
          </div>
          <p className="text-sm font-medium text-slate-300 mb-4">{error}</p>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-bold shadow-md shadow-red-600/30"
          >
            <MdRefresh size={16} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const stats = [
    {
      icon: <MdLocalParking className="text-[18px] text-red-400" />,
      value: bookingsCount,
      label: "Bookings",
      onClick: () => navigate(isSellerRole ? "/dashboard?page=requests" : "/bookings"),
    },
    {
      icon: <MdStar className="text-[18px] text-red-400" />,
      value: ratingsGiven,
      label: "Ratings",
      onClick: undefined,
    },
  ];

  if (isSellerRole) {
    stats.splice(1, 0, {
      icon: <MdDashboard className="text-[18px] text-teal-400" />,
      value: spacesCount,
      label: "Spaces",
      onClick: () => navigate("/dashboard?page=spaces"),
    });
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white md:pb-0 pb-28">

      {/* Header with Red & Black Ambient Light */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-black border-b border-red-500/20">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-red-600/20 via-rose-600/10 to-transparent" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-red-600/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-8 left-20 h-32 w-32 rounded-full bg-rose-600/10 blur-2xl" />

        {/* Top bar */}
        <div className="relative flex items-center justify-between px-5 sm:px-8 pt-10 pb-4 max-w-5xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500 shadow-md shadow-red-500/80 animate-pulse" />
            <h1 className="text-[20px] font-black text-white tracking-tight">
              {isSellerRole ? "Partner Host Profile" : "Driver Profile"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              aria-label="Refresh Profile"
              className="flex items-center justify-center w-9 h-9 rounded-xl border border-red-500/30 bg-slate-900/80 text-white active:scale-95 transition-all hover:bg-slate-800 hover:border-red-500/50"
            >
              <MdRefresh className="text-red-400 text-[18px]" />
            </button>
            <button
              onClick={() => navigate("/edit-profile")}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 shadow-md shadow-red-600/30 active:scale-95 transition-all hover:scale-[1.02]"
            >
              <MdEdit className="text-white" /> Edit Profile
            </button>
          </div>
        </div>

        {/* Avatar + name */}
        <div className="relative px-5 sm:px-8 pb-6 flex items-center gap-4 max-w-5xl mx-auto">
          <div
            className="w-[76px] h-[76px] rounded-full flex items-center justify-center flex-shrink-0 border-2 border-red-500/60 shadow-xl shadow-red-600/20 bg-slate-900 text-red-500"
          >
            <span className="font-black text-[28px] leading-none tracking-tight">{getInitials(profile?.name)}</span>
          </div>
          <div>
            <h2 className="text-[22px] font-black text-white leading-tight capitalize tracking-tight">{profile?.name || "User"}</h2>
            <p className="text-[13px] mt-0.5 text-slate-400 font-medium">{profile?.email || ""}</p>
            {isVerified ? (
              <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold text-red-300 border border-red-500/40 bg-red-500/20 px-2.5 py-0.5 rounded-full backdrop-blur-md">
                <MdVerifiedUser className="text-[13px] text-red-400" /> Verified Account
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold text-amber-300 border border-amber-500/40 bg-amber-500/20 px-2.5 py-0.5 rounded-full backdrop-blur-md">
                <MdErrorOutline className="text-[13px]" /> KYC Pending
              </span>
            )}
          </div>
        </div>

        {/* Stats Grid */}
        <div className={`relative grid ${stats.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-3 px-5 sm:px-8 pb-6 max-w-5xl mx-auto`}>
          {stats.map((s) => (
            <div
              key={s.label}
              onClick={s.onClick}
              className={`flex flex-col items-center gap-1 rounded-2xl py-3.5 px-3 bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-lg ${s.onClick ? "cursor-pointer hover:border-red-500/40 hover:bg-slate-800/80 active:scale-95 transition-all" : ""}`}
            >
              {s.icon}
              <span className="text-[20px] font-black leading-none text-red-400">{s.value}</span>
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content Card Container */}
      <div className="my-8 mx-3 sm:mx-6 md:mx-auto max-w-4xl rounded-3xl bg-slate-900/90 border border-slate-800/90 shadow-2xl backdrop-blur-2xl text-white overflow-hidden">
        {/* Personal Information */}
        <div className="px-6 sm:px-8 pt-6 pb-2">
          <p className="text-[11px] font-black uppercase tracking-widest text-red-500 mb-5 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
            Personal Information
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-5">
            <Field label="Full Name" value={profile?.name} />
            <Field label="Email" value={profile?.email} />
            <Field label="Phone" value={profile?.kycData?.phoneNumber || profile?.phone || profile?.mobileNumber} />
            <Field label="Address" value={profile?.kycData?.address || profile?.address || profile?.userAddress?.address} />
            <Field label="City" value={city} />
            <Field
              label="KYC Status"
              value={isVerified ? "Verified" : "Pending"}
              colored={isVerified ? "text-red-400 font-bold" : "text-amber-400 font-bold"}
            />
            <Field label="Member Since" value={memberSince} />
            {profile?.isAdharNumberGiven && (
              <Field label="Aadhar Number" value={formatAadhar(profile?.adharNumber)} />
            )}
          </div>
        </div>

        <div className="h-px bg-slate-800/80 mx-6 sm:mx-8 my-6" />

        {/* Email Section */}
        <div className="px-6 sm:px-8 pb-2">
          <p className="text-[11px] font-black uppercase tracking-widest text-red-500 mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
            My Email Address
          </p>
          <div className="flex items-center gap-4 py-3.5 px-4 rounded-2xl border border-slate-800 bg-slate-950/70">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-red-500/30 bg-red-500/10 text-red-400">
              <MdEmail className="text-[20px]" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-slate-100 truncate">{profile?.email || "-"}</p>
              <p className="text-[12px] text-slate-400 mt-0.5">Member since {memberSince}</p>
            </div>
          </div>
        </div>

        <div className="h-px bg-slate-800/80 mx-6 sm:mx-8 my-6" />

        {/* Account & Settings */}
        <div className="px-6 sm:px-8 pb-4">
          <p className="text-[11px] font-black uppercase tracking-widest text-red-500 mb-2 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
            Account & Settings
          </p>
          {!isVerified ? (
            <InfoTile
              isFirst
              iconBg="rgba(245,158,11,0.15)"
              icon={<MdBadge className="text-[20px]" style={{ color: "#f59e0b" }} />}
              label="KYC Verification"
              value="Verify your identity to unlock all features"
              showArrow
              onClick={() => navigate("/kyc")}
            />
          ) : (
            <InfoTile
              isFirst
              iconBg="rgba(239,68,68,0.15)"
              icon={<MdBadge className="text-[20px]" />}
              label="Update KYC"
              value="Update your verified DL or DigiLocker info"
              showArrow
              onClick={() => navigate("/kyc?update=true")}
            />
          )}
          <ToggleTile
            isFirst={isVerified}
            iconBg="rgba(239,68,68,0.15)"
            icon={<MdNotificationsNone className="text-[20px]" />}
            label="Notifications"
            value="Manage push and email alerts"
            toggled={notifications}
            onToggle={handleToggleNotifications}
          />
          <InfoTile
            iconBg="rgba(239,68,68,0.15)"
            icon={<MdSecurity className="text-[20px]" />}
            label="Terms & Conditions"
            value="Read user platform terms"
            showArrow
            onClick={() => navigate("/terms")}
          />
          <InfoTile
            iconBg="rgba(239,68,68,0.15)"
            icon={<MdHelp className="text-[20px]" />}
            label="Help & Support"
            value="FAQs and contact support"
            showArrow
            onClick={() => navigate("/help")}
          />
          {profile?.isAdharNumberGiven && (
            <InfoTile
              iconBg="rgba(239,68,68,0.15)"
              icon={<MdCreditCard className="text-[20px]" />}
              label="Aadhar Linked"
              value={formatAadhar(profile?.adharNumber)}
            />
          )}
        </div>

        {/* Delete Account Button */}
        <div className="h-px bg-slate-800/80 mx-6 sm:mx-8" />
        <div className="px-6 sm:px-8 py-6">
          <button
            onClick={() => setShowDeleteModal(true)}
            className="w-full py-3.5 rounded-xl text-red-400 font-bold border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 active:scale-95 transition-all shadow-md shadow-red-950/40"
          >
            Delete Account
          </button>
        </div>
      </div>

      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-sm text-center shadow-2xl text-white">
            {confirmStep === 1 ? (
              <>
                <h3 className="text-lg font-black text-white mb-2">Delete Account?</h3>
                <p className="text-sm text-slate-400 mb-6">This action cannot be undone.</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setConfirmStep(2)}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold shadow-md shadow-red-600/30 transition-all hover:scale-105"
                  >
                    Continue
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-black text-red-400 mb-2">Final Confirmation ⚠️</h3>
                <p className="text-sm text-slate-400 mb-6">Are you absolutely sure? Your account & data will be permanently deleted.</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setConfirmStep(1); setShowDeleteModal(false); }}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={loadingDelete}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors disabled:opacity-50 shadow-md shadow-red-600/40"
                  >
                    {loadingDelete ? "Deleting..." : "Delete Permanently"}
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
