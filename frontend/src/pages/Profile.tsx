// src/pages/Profile.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoadingScreen from "./LoadingScreen";
import {
  MdEmail, MdSecurity, MdHelp, MdNotificationsNone,
  MdChevronRight, MdRefresh, MdEdit, MdLocalParking,
  MdDashboard, MdStar, MdVerifiedUser, MdErrorOutline,
  MdBadge, MdCreditCard, MdDeleteForever,
} from "react-icons/md";
import { Sparkles, User, ShieldCheck, MapPin, Phone, AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";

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

function InfoTile({
  icon, label, value, showArrow = false, onClick,
}: {
  icon: React.ReactNode; label: string; value: string;
  showArrow?: boolean; onClick?: () => void;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      onClick={onClick}
      className={`flex items-center gap-4 p-4 rounded-2xl glass-card border border-white/50 dark:border-white/10 ${
        onClick ? "cursor-pointer hover:border-rose-500/40 transition-all active:scale-[0.99]" : ""
      }`}
    >
      <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center flex-shrink-0 text-xl font-bold">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">{value}</p>
      </div>
      {showArrow && <MdChevronRight className="text-xl text-slate-400 flex-shrink-0" />}
    </div>
  );
}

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

function Field({ label, value, colored }: { label: string; value: React.ReactNode; colored?: string }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 text-sm font-semibold truncate">
        {colored ? (
          <span className={colored}>{value}</span>
        ) : (
          <span className="text-slate-900 dark:text-white">{value || <span className="text-slate-400">-</span>}</span>
        )}
      </div>
    </div>
  );
}

export default function Profile() {
  const API_BASE = import.meta.env.VITE_BASE_URL || "";
  const navigate = useNavigate();
  useAuth();

  const [profile, setProfile] = useState<any>(null);
  const [bookingsCount, setBookingsCount] = useState("-");
  const [spacesCount, setSpacesCount] = useState("-");
  const [ratingsGiven, setRatingsGiven] = useState("-");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notifications, setNotifications] = useState(true);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmStep, setConfirmStep] = useState(1);
  const [loadingDelete, setLoadingDelete] = useState(false);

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
    } finally {
      setLoadingDelete(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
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
        const [bRes, sRes, rRes] = await Promise.allSettled([
          fetch(`${API_BASE}/api/booking/my-bookings`, { headers }),
          fetch(`${API_BASE}/api/parking/my-spaces`, { headers }),
          userId
            ? fetch(`${API_BASE}/api/ratings/user/${userId}`, { headers })
            : Promise.reject("no id"),
        ]);
        if (mounted) {
          if (bRes.status === "fulfilled" && bRes.value.ok) {
            const d = await bRes.value.json();
            setBookingsCount(String(Array.isArray(d) ? d.length : (d?.bookings?.length ?? d?.count ?? "-")));
          }
          if (sRes.status === "fulfilled" && sRes.value.ok) {
            const d = await sRes.value.json();
            setSpacesCount(String(Array.isArray(d) ? d.length : (d?.spaces?.length ?? d?.count ?? "-")));
          }
          if (rRes.status === "fulfilled" && rRes.value.ok) {
            const d = await rRes.value.json();
            setRatingsGiven(String(Array.isArray(d) ? d.length : (d?.ratings?.length ?? d?.count ?? "-")));
          }
        }
      } catch (e: any) {
        if (mounted) setError(e?.message || "Failed to load profile.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [API_BASE, refreshKey]);

  const kycRaw = (profile?.kycStatus || "").toLowerCase();
  const isVerified = ["approved", "verified", "done"].includes(kycRaw);
  const city = profile?.kycData?.city || profile?.userAddress?.city || profile?.city || "";

  const memberSince = (() => {
    const d = profile?.createdAt || profile?.updatedAt;
    if (!d) return "-";
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  })();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card variant="glass" className="max-w-sm w-full text-center p-6">
          <MdErrorOutline className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-4">{error}</p>
          <Button variant="primary" onClick={() => setRefreshKey((k) => k + 1)}>
            <MdRefresh className="mr-1" /> Retry
          </Button>
        </Card>
      </div>
    );
  }

  const stats = [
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
            </div>
          ))}
        </div>
      </div>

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
            />
            <Field label="Member Since" value={memberSince} />
            {profile?.isAdharNumberGiven && (
              <Field label="Aadhaar Number" value={formatAadhar(profile?.adharNumber)} />
            )}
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
            <InfoTile
              icon={<MdSecurity />}
              label="Terms & Conditions"
              value="Read platform terms"
              showArrow
              onClick={() => navigate("/terms")}
            />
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
        </div>
      </Dialog>
    </div>
  );
}
