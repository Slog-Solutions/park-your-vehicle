import React, { useState, useEffect } from "react";
import api from "../../utils/api";

function getInitials(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const KYC_STYLES: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  submitted: "bg-blue-50 text-blue-700 border-blue-200/80",
  rejected:  "bg-rose-50 text-rose-700 border-rose-200/80",
  pending:   "bg-amber-50 text-amber-700 border-amber-200/80",
};
const KYC_LABEL: Record<string, string> = {
  approved: "KYC Approved",
  submitted: "KYC Submitted",
  rejected:  "KYC Rejected",
  pending:   "KYC Pending",
};

const AVATAR_GRADIENTS = [
  "from-rose-500 to-red-600 shadow-rose-500/25",
  "from-indigo-500 to-blue-600 shadow-indigo-500/25",
  "from-violet-500 to-purple-600 shadow-purple-500/25",
  "from-emerald-500 to-teal-600 shadow-emerald-500/25",
  "from-amber-500 to-orange-600 shadow-orange-500/25",
  "from-cyan-500 to-sky-600 shadow-cyan-500/25",
];

function getAvatarGradient(str: string = "") {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[index];
}

const UserCard = ({
  user,
  onEdit,
  selected,
  onSelect,
  onDisable,
  onTogglePolice,
  onVerifyPhone,
  onUnverifyPhone,
  onEnable,
}: any) => {
  const initials = getInitials(user.name);
  const reqStatus = user.disableRequest?.status;
  const avatarGradient = getAvatarGradient(user.name || user.email || "user");

  return (
    <div
      className={`group relative bg-white rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
        selected
          ? "border-[#E01E42] bg-[#E01E42]/[0.02] ring-2 ring-[#E01E42]/20 shadow-lg shadow-[#E01E42]/10"
          : "border-slate-200/90 hover:border-slate-300 shadow-[0_2px_10px_-2px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_32px_-6px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.05)] hover:-translate-y-1"
      }`}
    >
      {/* ── Top Header Section ── */}
      <div className="p-5 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Avatar with Active / Inactive Color Circle */}
            <div className="relative shrink-0">
              <div
                className={`w-12 h-12 bg-gradient-to-br ${avatarGradient} rounded-2xl flex items-center justify-center text-white font-bold text-base shadow-md ring-2 ring-white select-none transition-transform group-hover:scale-105 duration-200`}
              >
                {initials}
              </div>
              {/* Color Circle Indicator (Active vs Inactive) */}
              <span
                title={user.isActive ? "Active User" : "Inactive / Disabled User"}
                className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                  user.isActive
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                    : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"
                }`}
              />
            </div>

            {/* Name & Role */}
            <div className="min-w-0 flex-1">
              <h3
                className="font-bold text-slate-900 text-[15px] leading-snug truncate group-hover:text-[#E01E42] transition-colors"
                title={user.name || "Unknown"}
              >
                {user.name || "Unknown"}
              </h3>

              {/* Role Badges */}
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                {user.isSuperAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs">
                    <svg className="w-3 h-3 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                    </svg>
                    Superadmin
                  </span>
                ) : user.isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200/80 shadow-2xs">
                    <svg className="w-3 h-3 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    Admin
                  </span>
                ) : null}

                {/* Captain badge (if captain, only show Captain not buyer) */}
                {user.isCaptain ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200/80 shadow-2xs">
                    <svg className="w-3 h-3 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                    Captain
                  </span>
                ) : (
                  /* Account / Platform Role: Seller / Buyer / Operator (for non-captains) */
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${
                    user.role === "seller"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200/90"
                      : user.role === "operator"
                      ? "bg-slate-100 text-slate-700 border-slate-200/90"
                      : "bg-blue-50 text-blue-700 border-blue-200/90"
                  }`}>
                    {user.role === "seller" ? "Seller" : user.role === "operator" ? "Operator" : "Buyer"}
                  </span>
                )}

                {user.isPolice && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200/80 shadow-2xs">
                    Police
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Header: Info Hover Button + Checkbox */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Info Hover Button */}
            <div className="relative group/info">
              <button
                type="button"
                aria-label="View user details & status"
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>

              {/* Hover Popover Box (Light Grayish Theme) */}
              <div className="absolute right-0 top-full mt-2 w-64 p-3.5 bg-slate-50/95 backdrop-blur-md text-slate-800 rounded-xl shadow-xl shadow-slate-900/10 border border-slate-200/90 opacity-0 pointer-events-none group-hover/info:opacity-100 group-hover/info:pointer-events-auto transition-all duration-200 z-50 scale-95 group-hover/info:scale-100 origin-top-right">
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Account Overview</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        user.isActive
                          ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse"
                          : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
                      }`}
                    />
                    <span className={user.isActive ? "text-emerald-700" : "text-rose-600"}>
                      {user.isActive ? "Active" : "Disabled"}
                    </span>
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {/* Account / System Role */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Role:</span>
                    <span className="font-semibold text-slate-800">
                      {[
                        user.isSuperAdmin ? "Superadmin" : user.isAdmin ? "Admin" : null,
                        user.isCaptain ? "Captain" : (user.role === "seller" ? "Seller" : user.role === "operator" ? "Operator" : "Buyer"),
                        user.isPolice ? "Police" : null,
                      ].filter(Boolean).join(" · ")}
                    </span>
                  </div>

                  {/* KYC Status */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">KYC Status:</span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      user.kycStatus === "approved"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : user.kycStatus === "rejected"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : user.kycStatus === "submitted"
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {user.kycStatus ? KYC_LABEL[user.kycStatus] || user.kycStatus : "KYC Pending"}
                    </span>
                  </div>

                  {/* Email Verification */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Email:</span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      user.isVerified ? "text-emerald-700" : "text-amber-600"
                    }`}>
                      {user.isVerified ? "✓ Verified" : "✕ Unverified"}
                    </span>
                  </div>

                  {/* Phone Verification */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Phone:</span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      user.phoneVerified ? "text-emerald-700" : "text-amber-600"
                    }`}>
                      {user.phoneVerified ? "✓ Verified" : "✕ Unverified"}
                    </span>
                  </div>

                  {/* Disable Request status if any */}
                  {reqStatus && (
                    <div className="pt-2 mt-1 border-t border-slate-200 text-[10px] text-amber-700 bg-amber-50/60 p-1.5 rounded-lg border border-amber-200/60 flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>Disable Request: <strong className="uppercase">{reqStatus}</strong></span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Selection Checkbox */}
            <input
              type="checkbox"
              checked={!!selected}
              onChange={onSelect}
              aria-label={`Select ${user.name || user.email || "user"}`}
              className="w-4 h-4 accent-[#E01E42] rounded border-slate-300 focus:ring-[#E01E42]/30 cursor-pointer transition-transform active:scale-90"
            />
          </div>
        </div>
      </div>

      {/* ── Contact Info & Join Date Section ── */}
      <div className="px-5 py-3 bg-slate-50/70 border-t border-b border-slate-100/90 space-y-2 text-xs">
        {/* Email */}
        <div className="flex items-center gap-2 text-slate-600">
          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          <span className="truncate" title={user.email}>{user.email || "No email provided"}</span>
        </div>

        {/* Contact Phone */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-700 font-semibold truncate" title={user.phone || undefined}>
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <span className="truncate">{user.phone || <span className="text-slate-400 font-normal">No phone</span>}</span>
          </div>
          {/* Small Phone Status Indicator */}
          {user.phone && (
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                user.phoneVerified
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              }`}
            >
              {user.phoneVerified ? "Verified" : "Unverified"}
            </span>
          )}
        </div>

        {/* Joined Date */}
        <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-0.5">
          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>
            Joined: {user.createdAt
              ? new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
              : "—"}
          </span>
        </div>
      </div>

      {/* ── Action Buttons Row ── */}
      <div className="p-4 pt-3 flex flex-wrap items-center gap-2">
        {/* Edit Button */}
        <button
          onClick={() => onEdit(user)}
          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Edit
        </button>

        {/* Phone verify / unverify */}
        {user.phone && onVerifyPhone && !user.phoneVerified && (
          <button
            onClick={() => onVerifyPhone(user._id)}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 active:scale-95 rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-1 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Verify
          </button>
        )}
        {user.phone && onUnverifyPhone && user.phoneVerified && (
          <button
            onClick={() => onUnverifyPhone(user._id)}
            className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-600 hover:text-slate-800 border border-slate-200 rounded-xl text-xs font-medium transition-all cursor-pointer"
          >
            Unverify
          </button>
        )}

        {/* Police toggle */}
        {onTogglePolice && (
          <button
            onClick={() => onTogglePolice(user._id, !user.isPolice)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-xs ${
              user.isPolice
                ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200"
                : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200"
            }`}
          >
            <svg className="w-3.5 h-3.5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span>{user.isPolice ? "Revoke Police" : "Make Police"}</span>
          </button>
        )}

        {/* Disable / Enable / Pending */}
        {reqStatus === "pending" ? (
          <span className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Pending
          </span>
        ) : reqStatus === "rejected" && onDisable ? (
          <button
            onClick={() => onDisable(user)}
            className="ml-auto px-3.5 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 active:scale-95 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            Retry Disable
          </button>
        ) : user.isActive && onDisable ? (
          <button
            onClick={() => onDisable(user)}
            className="ml-auto px-3.5 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 active:scale-95 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            Disable
          </button>
        ) : !user.isActive && onEnable ? (
          <button
            onClick={() => onEnable(user._id)}
            className="ml-auto px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 active:scale-95 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            Enable
          </button>
        ) : null}
      </div>
    </div>
  );
};

const BookingCard = ({ booking, onEdit, selected, onSelect }: any) => {
  const status = (booking.status || "").toLowerCase();
  const spaceImage =
    booking.parkingSpace?.photos?.[0] ||
    booking.parkingSpace?.images?.[0] ||
    (Array.isArray(booking.parkingSpace?.photos) ? booking.parkingSpace.photos[0] : null);

  const isConfirmedOrActive = status === "confirmed" || status === "active";
  const isPending = status === "pending";
  const isCancelled = status === "cancelled" || status === "rejected";

  return (
    <div
      className={`group relative bg-white rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
        selected
          ? "border-[#E01E42] bg-[#E01E42]/[0.02] ring-2 ring-[#E01E42]/20 shadow-lg shadow-[#E01E42]/10"
          : "border-slate-200/90 hover:border-slate-300 shadow-[0_2px_10px_-2px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_32px_-6px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.05)] hover:-translate-y-1"
      }`}
    >
      {/* ── Top Header Section ── */}
      <div className="p-5 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Space Image / Booking Icon with Status Circle */}
            <div className="relative shrink-0">
              <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-md ring-2 ring-white bg-slate-100 flex items-center justify-center select-none transition-transform group-hover:scale-105 duration-200">
                {spaceImage ? (
                  <img
                    src={spaceImage}
                    alt={booking.parkingSpace?.title || "Parking space"}
                    className="w-full h-full object-contain p-0.5"
                    onError={(e: any) => {
                      e.target.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                    </svg>
                  </div>
                )}
              </div>
              {/* Color Circle Indicator (Booking Status) */}
              <span
                title={`Status: ${booking.status || "Unknown"}`}
                className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                  isConfirmedOrActive
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                    : isPending
                    ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]"
                    : isCancelled
                    ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"
                    : "bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.7)]"
                }`}
              />
            </div>

            {/* Title & IDs */}
            <div className="min-w-0 flex-1">
              <h3
                className="font-bold text-slate-900 text-[15px] leading-snug truncate group-hover:text-[#E01E42] transition-colors"
                title={booking.parkingSpace?.title || "Unknown Space"}
              >
                {booking.parkingSpace?.title || "Unknown Space"}
              </h3>

              {/* Badges: Booking Code / PassCode & Parking ID */}
              <div className="flex items-center gap-1.5 mt-1.5 overflow-hidden">
                {booking.passCode ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wider bg-slate-100 text-slate-800 border border-slate-200/90 shadow-2xs shrink-0">
                    {booking.passCode}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold tracking-wider bg-slate-100 text-slate-600 border border-slate-200/80 shrink-0">
                    #{booking._id ? booking._id.slice(-6).toUpperCase() : "—"}
                  </span>
                )}

                {booking.parkingSpace?.parkingId && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold tracking-wider bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs shrink-0">
                    {booking.parkingSpace.parkingId}
                  </span>
                )}

                {/* Status Pill */}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border capitalize shrink-0 ${
                  isConfirmedOrActive ? "bg-emerald-50 text-emerald-700 border-emerald-200/80" :
                  isPending ? "bg-amber-50 text-amber-700 border-amber-200/80" :
                  isCancelled ? "bg-rose-50 text-rose-700 border-rose-200/80" :
                  "bg-slate-100 text-slate-700 border-slate-200/80"
                }`}>
                  {booking.status || "Pending"}
                </span>
              </div>
            </div>
          </div>

          {/* Right Header: Info Hover Button + Checkbox */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Info Hover Button */}
            <div className="relative group/info">
              <button
                type="button"
                aria-label="View booking details"
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>

              {/* Hover Popover Box (Light Grayish Theme) */}
              <div className="absolute right-0 top-full mt-2 w-68 p-3.5 bg-slate-50/95 backdrop-blur-md text-slate-800 rounded-xl shadow-xl shadow-slate-900/10 border border-slate-200/90 opacity-0 pointer-events-none group-hover/info:opacity-100 group-hover/info:pointer-events-auto transition-all duration-200 z-50 scale-95 group-hover/info:scale-100 origin-top-right">
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Booking Summary</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isConfirmedOrActive ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" :
                        isPending ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" :
                        "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
                      }`}
                    />
                    <span className="capitalize">{booking.status}</span>
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {/* PassCode */}
                  {booking.passCode && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Pass Code:</span>
                      <span className="font-mono font-bold text-slate-800 bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                        {booking.passCode}
                      </span>
                    </div>
                  )}

                  {/* Customer */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Customer:</span>
                    <span className="font-semibold text-slate-800 truncate max-w-[140px]" title={booking.customerName || booking.user?.name}>
                      {booking.customerName || booking.user?.name || "Unknown"}
                    </span>
                  </div>

                  {/* Payment */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Payment:</span>
                    <span className={`font-semibold capitalize ${booking.paymentStatus === "completed" || booking.paymentStatus === "paid" ? "text-emerald-700" : "text-amber-600"}`}>
                      {booking.paymentStatus || (booking.isPaid ? "Paid" : "Pending")}
                    </span>
                  </div>

                  {/* Total Amount */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-500 font-medium">Total Amount:</span>
                    <span className="font-bold text-slate-900 text-sm">
                      ₹{booking.totalPrice ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Selection Checkbox */}
            <input
              type="checkbox"
              checked={!!selected}
              onChange={onSelect}
              aria-label={`Select booking ${booking.passCode || booking._id}`}
              className="w-4 h-4 accent-[#E01E42] rounded border-slate-300 focus:ring-[#E01E42]/30 cursor-pointer transition-transform active:scale-90"
            />
          </div>
        </div>
      </div>

      {/* ── Middle Details Section (Light Grayish Theme, strictly 3 lines to match UserCard) ── */}
      <div className="px-5 py-3 bg-slate-50/70 border-t border-b border-slate-100/90 space-y-2 text-xs">
        {/* Customer / Booked By */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-700 font-semibold truncate" title={booking.customerName || booking.user?.name || undefined}>
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="truncate">{booking.customerName || booking.user?.name || "Guest Customer"}</span>
          </div>
          {booking.contactNumber || booking.user?.phone ? (
            <span className="text-[11px] text-slate-500 font-medium shrink-0">
              {booking.contactNumber || booking.user?.phone}
            </span>
          ) : null}
        </div>

        {/* Location */}
        <div className="flex items-center gap-2 text-slate-600">
          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="truncate">
            {[booking.parkingSpace?.address?.city, booking.parkingSpace?.address?.state].filter(Boolean).join(", ") || "No city specified"}
          </span>
        </div>

        {/* Schedule Timing on left + Total on right */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
          <div className="flex items-center gap-1.5 truncate">
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="truncate">
              {booking.startTime ? new Date(booking.startTime).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "N/A"}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-slate-400">Total:</span>
            <span className="font-bold text-slate-900 text-xs">
              ₹{booking.totalPrice ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* ── Action Buttons Row ── */}
      <div className="p-4 pt-3 flex items-center justify-between gap-2">
        <button
          onClick={() => onEdit(booking)}
          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Edit
        </button>

        <span className="text-[11px] text-slate-400 font-medium">
          {booking.createdAt
            ? new Date(booking.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
            : "—"}
        </span>
      </div>
    </div>
  );
};

const SpaceCard = ({ space, onEdit, selected, onSelect }: any) => {
  const status = (space.status || "").toLowerCase();
  const spaceImage =
    space.photos?.[0] ||
    space.images?.[0] ||
    (Array.isArray(space.photos) ? space.photos[0] : null);

  const isApproved = status === "approved" || status === "active";
  const isPending = status === "pending";

  return (
    <div
      className={`group relative bg-white rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
        selected
          ? "border-[#E01E42] bg-[#E01E42]/[0.02] ring-2 ring-[#E01E42]/20 shadow-lg shadow-[#E01E42]/10"
          : "border-slate-200/90 hover:border-slate-300 shadow-[0_2px_10px_-2px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_32px_-6px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.05)] hover:-translate-y-1"
      }`}
    >
      {/* ── Top Header Section ── */}
      <div className="p-5 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Space Image / Icon with Online/Status Circle */}
            <div className="relative shrink-0">
              <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-md ring-2 ring-white bg-slate-100 flex items-center justify-center select-none transition-transform group-hover:scale-105 duration-200">
                {spaceImage ? (
                  <img
                    src={spaceImage}
                    alt={space.title || "Parking Space"}
                    className="w-full h-full object-contain p-0.5"
                    onError={(e: any) => {
                      e.target.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </div>
                )}
              </div>
              {/* Color Circle Indicator (Approval / Online Status) */}
              <span
                title={space.isOnline ? "Space is Online" : "Space is Offline"}
                className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                  space.isOnline
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                    : isApproved
                    ? "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.7)]"
                    : isPending
                    ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]"
                    : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"
                }`}
              />
            </div>

            {/* Title & IDs */}
            <div className="min-w-0 flex-1">
              <h3
                className="font-bold text-slate-900 text-[15px] leading-snug truncate group-hover:text-[#E01E42] transition-colors"
                title={space.title || "Untitled Space"}
              >
                {space.title || "Untitled Space"}
              </h3>

              {/* Badges: Parking ID & Online Pill */}
              <div className="flex items-center gap-1.5 mt-1.5 overflow-hidden">
                {space.parkingId ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wider bg-slate-100 text-slate-800 border border-slate-200/90 shadow-2xs shrink-0">
                    {space.parkingId}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold tracking-wider bg-slate-100 text-slate-600 border border-slate-200/80 shrink-0">
                    #{space._id ? space._id.slice(-6).toUpperCase() : "—"}
                  </span>
                )}

                {/* Online / Offline status */}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                  space.isOnline
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                    : "bg-slate-100 text-slate-600 border-slate-200/80"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${space.isOnline ? "bg-emerald-500" : "bg-slate-400"}`} />
                  {space.isOnline ? "Online" : "Offline"}
                </span>

                {/* Approval Status */}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border capitalize shrink-0 ${
                  isApproved ? "bg-emerald-50 text-emerald-700 border-emerald-200/80" :
                  isPending ? "bg-amber-50 text-amber-700 border-amber-200/80" :
                  "bg-rose-50 text-rose-700 border-rose-200/80"
                }`}>
                  {space.status || "Pending"}
                </span>
              </div>
            </div>
          </div>

          {/* Right Header: Info Hover Button + Checkbox */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Info Hover Button */}
            <div className="relative group/info">
              <button
                type="button"
                aria-label="View space details"
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>

              {/* Hover Popover Box (Light Grayish Theme) */}
              <div className="absolute right-0 top-full mt-2 w-68 p-3.5 bg-slate-50/95 backdrop-blur-md text-slate-800 rounded-xl shadow-xl shadow-slate-900/10 border border-slate-200/90 opacity-0 pointer-events-none group-hover/info:opacity-100 group-hover/info:pointer-events-auto transition-all duration-200 z-50 scale-95 group-hover/info:scale-100 origin-top-right">
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Space Overview</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isApproved ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" :
                        isPending ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" :
                        "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
                      }`}
                    />
                    <span className="capitalize">{space.status}</span>
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {/* Space ID */}
                  {space.parkingId && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Parking ID:</span>
                      <span className="font-mono font-bold text-slate-800 bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                        {space.parkingId}
                      </span>
                    </div>
                  )}

                  {/* Owner */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Host / Owner:</span>
                    <span className="font-semibold text-slate-800 truncate max-w-[140px]" title={space.owner?.name}>
                      {space.owner?.name || "Unknown Owner"}
                    </span>
                  </div>

                  {/* Total Spots */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Spots:</span>
                    <span className="font-semibold text-slate-800">
                      {space.availableSpots !== undefined && space.totalSpots !== undefined
                        ? `${space.availableSpots} / ${space.totalSpots} Available`
                        : `${space.totalSpots || 0} Total`}
                    </span>
                  </div>

                  {/* Rate */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-500 font-medium">Rate:</span>
                    <span className="font-bold text-slate-900 text-sm">
                      ₹{space.pricePerHour || 0} / hr
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Selection Checkbox */}
            <input
              type="checkbox"
              checked={!!selected}
              onChange={onSelect}
              aria-label={`Select space ${space.title || space._id}`}
              className="w-4 h-4 accent-[#E01E42] rounded border-slate-300 focus:ring-[#E01E42]/30 cursor-pointer transition-transform active:scale-90"
            />
          </div>
        </div>
      </div>

      {/* ── Middle Details Section (Light Grayish Theme, strictly 3 lines to match UserCard) ── */}
      <div className="px-5 py-3 bg-slate-50/70 border-t border-b border-slate-100/90 space-y-2 text-xs">
        {/* Owner */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-700 font-semibold truncate" title={space.owner?.name || undefined}>
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="truncate">{space.owner?.name || "Unknown Owner"}</span>
          </div>
          {space.owner?.email ? (
            <span className="text-[11px] text-slate-400 truncate max-w-[130px]" title={space.owner.email}>
              {space.owner.email}
            </span>
          ) : null}
        </div>

        {/* Location */}
        <div className="flex items-center gap-2 text-slate-600">
          <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="truncate">
            {[space.address?.city, space.address?.state].filter(Boolean).join(", ") || space.address?.street || "No city specified"}
          </span>
        </div>

        {/* Spots on left + Hourly Rate on right */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
          <div className="flex items-center gap-1.5 truncate">
            <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
            </svg>
            <span className="font-semibold text-slate-800">
              {space.availableSpots !== undefined && space.totalSpots !== undefined
                ? `${space.availableSpots}/${space.totalSpots}`
                : (space.totalSpots || 0)}
            </span>
            <span className="text-[11px] text-slate-400">spots</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-slate-400">Rate:</span>
            <span className="font-bold text-slate-900 text-xs">
              ₹{space.pricePerHour || 0}/hr
            </span>
          </div>
        </div>
      </div>

      {/* ── Action Buttons Row ── */}
      <div className="p-4 pt-3 flex items-center justify-between gap-2">
        <button
          onClick={() => onEdit(space)}
          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Edit
        </button>

        <span className="text-[11px] text-slate-400 font-medium">
          {space.createdAt
            ? new Date(space.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
            : "—"}
        </span>
      </div>
    </div>
  );
};

      const GridView = ({ data, cardComponent, selectedItems, toggleSelection, onEdit, emptyMessage, onDisable, onTogglePolice, onVerifyPhone, onUnverifyPhone, onEnable }: any) => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
      {data.length === 0 ? (
        <div className="col-span-full text-center py-12">
          <div className="w-24 h-24 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
            <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
            </svg>
          </div>
          <p className="text-gray-500 text-lg font-medium">{emptyMessage}</p>
        </div>
      ) : (
data.map((item: any) => React.createElement(cardComponent, {
  key: item._id,
  [cardComponent === UserCard ? "user" :
   cardComponent === BookingCard ? "booking" : "space"]: item,
  onEdit,
  selected: selectedItems.includes(item._id),
  onSelect: () => toggleSelection(item._id),
   onDisable,
   onTogglePolice,
   onVerifyPhone,
   onUnverifyPhone,
   onEnable,
}))
      )}
    </div>
  );

// ── UserListView (Table / List View for Users & Captains) ──
const UserListView = ({
  data = [],
  selectedItems = [],
  toggleSelection,
  onSelectAll,
  onEdit,
  emptyMessage = "No users found matching your criteria",
  onDisable,
  onTogglePolice,
  onVerifyPhone,
  onUnverifyPhone,
  onEnable,
}: any) => {
  const allSelected = data.length > 0 && data.every((u: any) => selectedItems.includes(u._id));
  const someSelected = data.length > 0 && !allSelected && data.some((u: any) => selectedItems.includes(u._id));

  const handleSelectAll = () => {
    if (onSelectAll) {
      onSelectAll(!allSelected);
    } else if (toggleSelection) {
      if (allSelected) {
        data.forEach((u: any) => {
          if (selectedItems.includes(u._id)) toggleSelection(u._id);
        });
      } else {
        data.forEach((u: any) => {
          if (!selectedItems.includes(u._id)) toggleSelection(u._id);
        });
      }
    }
  };

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm">
        <div className="w-20 h-20 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center">
          <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
        <p className="text-slate-600 text-base font-semibold">{emptyMessage}</p>
        <p className="text-slate-400 text-xs mt-1">Try adjusting your filters or search keywords.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 select-none">
              <th className="py-3.5 pl-5 pr-3 w-12 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected; }}
                  onChange={handleSelectAll}
                  aria-label="Select all users"
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                />
              </th>
              <th className="py-3.5 px-3 min-w-[200px]">User</th>
              <th className="py-3.5 px-3 min-w-[130px]">Phone</th>
              <th className="py-3.5 px-3 min-w-[140px]">Role</th>
              <th className="py-3.5 px-3 text-center min-w-[110px]">Email</th>
              <th className="py-3.5 px-3 text-center min-w-[110px]">Phone</th>
              <th className="py-3.5 px-3 min-w-[120px]">KYC</th>
              <th className="py-3.5 px-3 min-w-[110px]">Account</th>
              <th className="py-3.5 px-3 min-w-[120px]">Joined</th>
              <th className="py-3.5 pl-3 pr-5 text-right min-w-[240px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {data.map((u: any) => {
              const isSelected = selectedItems.includes(u._id);
              const initials = getInitials(u.name);
              const avatarGradient = getAvatarGradient(u.name || u.email || "user");
              const reqStatus = u.disableRequest?.status;
              const kycStyle = u.kycStatus ? KYC_STYLES[u.kycStatus] : null;

              return (
                <tr
                  key={u._id}
                  className={`transition-colors ${
                    isSelected
                      ? "bg-blue-50/60 hover:bg-blue-50/80"
                      : "hover:bg-slate-50/80"
                  }`}
                >
                  {/* Checkbox */}
                  <td className="py-3.5 pl-5 pr-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelection(u._id)}
                      aria-label={`Select ${u.name || u.email || "user"}`}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                    />
                  </td>

                  {/* User Profile */}
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <div
                          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${avatarGradient} text-white font-bold text-xs flex items-center justify-center shadow-xs ring-2 ring-white select-none`}
                        >
                          {initials}
                        </div>
                        <span
                          title={u.isActive ? "Active User" : "Inactive / Disabled User"}
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                            u.isActive
                              ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]"
                              : "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.7)]"
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate max-w-[180px]" title={u.name || "Unknown"}>
                          {u.name || "Unknown"}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate max-w-[180px]" title={u.email}>
                          {u.email || "—"}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* Phone */}
                  <td className="py-3.5 px-3">
                    <span className="font-medium text-slate-800">{u.phone || "—"}</span>
                  </td>

                  {/* Role */}
                  <td className="py-3.5 px-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {u.isSuperAdmin ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                          Superadmin
                        </span>
                      ) : u.isAdmin ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200/80">
                          Admin
                        </span>
                      ) : null}
                      {u.isCaptain ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                          Captain
                        </span>
                      ) : (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          u.role === "seller"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200/90"
                            : u.role === "operator"
                            ? "bg-slate-100 text-slate-700 border-slate-200/90"
                            : "bg-blue-50 text-blue-700 border-blue-200/90"
                        }`}>
                          {u.role === "seller" ? "Seller" : u.role === "operator" ? "Operator" : "Buyer"}
                        </span>
                      )}
                      {u.isPolice && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                          Police
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Email Verified */}
                  <td className="py-3.5 px-3 text-center">
                    <span className={`inline-flex items-center gap-1 font-semibold ${
                      u.isVerified ? "text-emerald-600" : "text-rose-500"
                    }`}>
                      {u.isVerified ? "✓ Yes" : "✗ No"}
                    </span>
                  </td>

                  {/* Phone Verified */}
                  <td className="py-3.5 px-3 text-center">
                    <span className={`inline-flex items-center gap-1 font-semibold ${
                      u.phoneVerified ? "text-emerald-600" : "text-rose-500"
                    }`}>
                      {u.phoneVerified ? "✓ Yes" : "✗ No"}
                    </span>
                  </td>

                  {/* KYC */}
                  <td className="py-3.5 px-3">
                    {kycStyle && u.kycStatus ? (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${kycStyle}`}>
                        {KYC_LABEL[u.kycStatus]}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  {/* Account Status */}
                  <td className="py-3.5 px-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      u.isActive
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                        : "bg-rose-50 text-rose-700 border-rose-200/80"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? "bg-emerald-500" : "bg-rose-500"}`} />
                      {u.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>

                  {/* Joined */}
                  <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                    {u.createdAt
                      ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      {/* Edit */}
                      <button
                        onClick={() => onEdit(u)}
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        title="Edit User"
                      >
                        Edit
                      </button>

                      {/* Verify / Unverify */}
                      {u.phone && onVerifyPhone && !u.phoneVerified && (
                        <button
                          onClick={() => onVerifyPhone(u._id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-medium shadow-xs transition-all cursor-pointer"
                          title="Verify Phone"
                        >
                          Verify
                        </button>
                      )}
                      {u.phone && onUnverifyPhone && u.phoneVerified && (
                        <button
                          onClick={() => onUnverifyPhone(u._id)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 border border-slate-200/80 rounded-lg text-xs font-medium transition-all cursor-pointer"
                          title="Unverify Phone"
                        >
                          Unverify
                        </button>
                      )}

                      {/* Police toggle */}
                      {onTogglePolice && (
                        <button
                          onClick={() => onTogglePolice(u._id, !u.isPolice)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all border active:scale-95 cursor-pointer ${
                            u.isPolice
                              ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200"
                              : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200"
                          }`}
                          title={u.isPolice ? "Remove Police Role" : "Make Police Role"}
                        >
                          🛡 {u.isPolice ? "Police" : "Make Police"}
                        </button>
                      )}

                      {/* Disable / Enable / Pending */}
                      {reqStatus === "pending" ? (
                        <span className="px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-xs font-medium">
                          Pending…
                        </span>
                      ) : reqStatus === "rejected" && onDisable ? (
                        <button
                          onClick={() => onDisable(u)}
                          className="px-2.5 py-1 bg-rose-500 hover:bg-rose-600 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                          Disable Again
                        </button>
                      ) : u.isActive && onDisable ? (
                        <button
                          onClick={() => onDisable(u)}
                          className="px-2.5 py-1 bg-rose-500 hover:bg-rose-600 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                          Disable
                        </button>
                      ) : !u.isActive && onEnable ? (
                        <button
                          onClick={() => onEnable(u._id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                          Enable
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── BookingListView (Table / List View for Bookings) ──
const BOOKING_STATUS_STYLES: Record<string, string> = {
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  active: "bg-blue-50 text-blue-700 border-blue-200/80",
  completed: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  pending: "bg-amber-50 text-amber-700 border-amber-200/80",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200/80",
  rejected: "bg-rose-50 text-rose-700 border-rose-200/80",
  overdue: "bg-orange-50 text-orange-700 border-orange-200/80",
};

const BookingListView = ({
  data = [],
  selectedItems = [],
  toggleSelection,
  onSelectAll,
  onEdit,
  emptyMessage = "No bookings found matching your criteria",
}: any) => {
  const allSelected = data.length > 0 && data.every((b: any) => selectedItems.includes(b._id));
  const someSelected = data.length > 0 && !allSelected && data.some((b: any) => selectedItems.includes(b._id));

  const handleSelectAll = () => {
    if (onSelectAll) {
      onSelectAll(!allSelected);
    } else if (toggleSelection) {
      if (allSelected) {
        data.forEach((b: any) => {
          if (selectedItems.includes(b._id)) toggleSelection(b._id);
        });
      } else {
        data.forEach((b: any) => {
          if (!selectedItems.includes(b._id)) toggleSelection(b._id);
        });
      }
    }
  };

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-xs">
        <div className="w-20 h-20 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center">
          <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
        <p className="text-slate-600 text-base font-semibold">{emptyMessage}</p>
        <p className="text-slate-400 text-xs mt-1">Try adjusting your filters or search keywords.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 select-none">
              <th className="py-3.5 pl-5 pr-3 w-12 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected; }}
                  onChange={handleSelectAll}
                  aria-label="Select all bookings"
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                />
              </th>
              <th className="py-3.5 px-3 min-w-[140px]">Booking Code</th>
              <th className="py-3.5 px-3 min-w-[200px]">Parking Space</th>
              <th className="py-3.5 px-3 min-w-[180px]">Customer</th>
              <th className="py-3.5 px-3 min-w-[130px]">Vehicle</th>
              <th className="py-3.5 px-3 min-w-[180px]">Schedule</th>
              <th className="py-3.5 px-3 min-w-[110px]">Amount</th>
              <th className="py-3.5 px-3 min-w-[120px]">Status</th>
              <th className="py-3.5 px-3 min-w-[110px]">Created</th>
              <th className="py-3.5 pl-3 pr-5 text-right min-w-[100px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {data.map((b: any) => {
              const isSelected = selectedItems.includes(b._id);
              const statusKey = (b.status || "").toLowerCase();
              const badgeStyle = BOOKING_STATUS_STYLES[statusKey] || "bg-slate-100 text-slate-700 border-slate-200/80";

              return (
                <tr
                  key={b._id}
                  className={`transition-colors ${
                    isSelected
                      ? "bg-blue-50/60 hover:bg-blue-50/80"
                      : "hover:bg-slate-50/80"
                  }`}
                >
                  {/* Checkbox */}
                  <td className="py-3.5 pl-5 pr-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelection(b._id)}
                      aria-label={`Select booking ${b.passCode || b._id}`}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                    />
                  </td>

                  {/* Booking Code / ID */}
                  <td className="py-3.5 px-3">
                    <div className="flex flex-col items-start gap-1">
                      {b.passCode ? (
                        <span className="font-mono font-bold text-[12px] text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded tracking-wide">
                          {b.passCode}
                        </span>
                      ) : (
                        <span className="font-mono font-semibold text-[11px] text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                          #{b._id ? b._id.slice(-6).toUpperCase() : "—"}
                        </span>
                      )}
                      {b._id && (
                        <span className="text-[10px] font-mono text-slate-400">
                          ID: {b._id.slice(-8)}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Parking Space */}
                  <td className="py-3.5 px-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate max-w-[200px]" title={b.parkingSpace?.title || "Unknown Space"}>
                        {b.parkingSpace?.title || "Unknown Space"}
                      </p>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate max-w-[200px]">
                        <svg className="w-3 h-3 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span>{[b.parkingSpace?.address?.city, b.parkingSpace?.address?.state].filter(Boolean).join(", ") || "No location"}</span>
                      </p>
                    </div>
                  </td>

                  {/* Customer */}
                  <td className="py-3.5 px-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate max-w-[170px]" title={b.customerName || b.user?.name || "Unknown"}>
                        {b.customerName || b.user?.name || "Unknown"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate max-w-[170px]">
                        {b.contactNumber || b.user?.phone || b.user?.email || "—"}
                      </p>
                    </div>
                  </td>

                  {/* Vehicle */}
                  <td className="py-3.5 px-3">
                    {b.vehicleNumber ? (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 font-mono font-semibold text-slate-800 text-[11px]">
                        <svg className="w-3 h-3 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h8m-9 4h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {b.vehicleNumber}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  {/* Schedule */}
                  <td className="py-3.5 px-3">
                    <div className="text-[11px] space-y-0.5">
                      <div className="font-medium text-slate-800">
                        {b.startTime ? new Date(b.startTime).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                      </div>
                      {b.endTime && (
                        <div className="text-slate-400 text-[10px]">
                          to {new Date(b.endTime).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Amount */}
                  <td className="py-3.5 px-3">
                    <div>
                      <span className="font-bold text-slate-900 text-sm">
                        ₹{b.totalPrice ?? 0}
                      </span>
                      {b.paymentStatus && (
                        <p className={`text-[10px] font-semibold uppercase mt-0.5 ${
                          b.paymentStatus === "completed" || b.paymentStatus === "paid" ? "text-emerald-600" : "text-amber-600"
                        }`}>
                          {b.paymentStatus}
                        </p>
                      )}
                    </div>
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border capitalize ${badgeStyle}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        statusKey === "confirmed" || statusKey === "active" ? "bg-emerald-500" :
                        statusKey === "pending" ? "bg-amber-500" :
                        statusKey === "cancelled" || statusKey === "rejected" ? "bg-rose-500" :
                        "bg-slate-400"
                      }`} />
                      {b.status || "Unknown"}
                    </span>
                  </td>

                  {/* Created */}
                  <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                    {b.createdAt
                      ? new Date(b.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <button
                      onClick={() => onEdit(b)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1"
                      title="Edit Booking"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Edit
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── SpaceListView (Table / List View for Parking Spaces) ──
const SPACE_STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  pending: "bg-amber-50 text-amber-700 border-amber-200/80",
  rejected: "bg-rose-50 text-rose-700 border-rose-200/80",
};

const SpaceListView = ({
  data = [],
  selectedItems = [],
  toggleSelection,
  onSelectAll,
  onEdit,
  emptyMessage = "No parking spaces found matching your criteria",
}: any) => {
  const allSelected = data.length > 0 && data.every((s: any) => selectedItems.includes(s._id));
  const someSelected = data.length > 0 && !allSelected && data.some((s: any) => selectedItems.includes(s._id));

  const handleSelectAll = () => {
    if (onSelectAll) {
      onSelectAll(!allSelected);
    } else if (toggleSelection) {
      if (allSelected) {
        data.forEach((s: any) => {
          if (selectedItems.includes(s._id)) toggleSelection(s._id);
        });
      } else {
        data.forEach((s: any) => {
          if (!selectedItems.includes(s._id)) toggleSelection(s._id);
        });
      }
    }
  };

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-xs">
        <div className="w-20 h-20 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center">
          <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <p className="text-slate-600 text-base font-semibold">{emptyMessage}</p>
        <p className="text-slate-400 text-xs mt-1">Try adjusting your filters or search keywords.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 select-none">
              <th className="py-3.5 pl-5 pr-3 w-12 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected; }}
                  onChange={handleSelectAll}
                  aria-label="Select all parking spaces"
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                />
              </th>
              <th className="py-3.5 px-3 min-w-[220px]">Space & ID</th>
              <th className="py-3.5 px-3 min-w-[180px]">Host / Owner</th>
              <th className="py-3.5 px-3 min-w-[180px]">Location</th>
              <th className="py-3.5 px-3 min-w-[120px]">Spots</th>
              <th className="py-3.5 px-3 min-w-[100px]">Rate</th>
              <th className="py-3.5 px-3 min-w-[110px]">Status</th>
              <th className="py-3.5 px-3 min-w-[100px]">Visibility</th>
              <th className="py-3.5 px-3 min-w-[110px]">Created</th>
              <th className="py-3.5 pl-3 pr-5 text-right min-w-[100px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {data.map((s: any) => {
              const isSelected = selectedItems.includes(s._id);
              const statusKey = (s.status || "").toLowerCase();
              const badgeStyle = SPACE_STATUS_STYLES[statusKey] || "bg-slate-100 text-slate-700 border-slate-200/80";

              return (
                <tr
                  key={s._id}
                  className={`transition-colors ${
                    isSelected
                      ? "bg-blue-50/60 hover:bg-blue-50/80"
                      : "hover:bg-slate-50/80"
                  }`}
                >
                  {/* Checkbox */}
                  <td className="py-3.5 pl-5 pr-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelection(s._id)}
                      aria-label={`Select space ${s.title || s._id}`}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                    />
                  </td>

                  {/* Space Title & ID */}
                  <td className="py-3.5 px-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate max-w-[220px]" title={s.title || "Untitled Space"}>
                        {s.title || "Untitled Space"}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        {s.parkingId ? (
                          <span className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                            {s.parkingId}
                          </span>
                        ) : null}
                        {s._id && !s.parkingId && (
                          <span className="font-mono text-[10px] text-slate-400">
                            #{s._id.slice(-6).toUpperCase()}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Owner */}
                  <td className="py-3.5 px-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate max-w-[170px]" title={s.owner?.name || "Unknown Owner"}>
                        {s.owner?.name || "Unknown Owner"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate max-w-[170px]" title={s.owner?.email}>
                        {s.owner?.email || "—"}
                      </p>
                    </div>
                  </td>

                  {/* Location */}
                  <td className="py-3.5 px-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate max-w-[170px]">
                        {[s.address?.city, s.address?.state].filter(Boolean).join(", ") || "—"}
                      </p>
                      {s.address?.street && (
                        <p className="text-[10px] text-slate-400 truncate max-w-[170px]" title={s.address.street}>
                          {s.address.street}
                        </p>
                      )}
                    </div>
                  </td>

                  {/* Spots */}
                  <td className="py-3.5 px-3">
                    <div>
                      <span className="font-semibold text-slate-800">
                        {s.availableSpots !== undefined && s.totalSpots !== undefined
                          ? `${s.availableSpots} / ${s.totalSpots}`
                          : (s.totalSpots ?? 1)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">spots</span>
                      {s.vehicleSpots && (s.vehicleSpots.twoWheeler > 0 || s.vehicleSpots.fourWheeler > 0) && (
                        <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-500">
                          {s.vehicleSpots.twoWheeler > 0 && <span>2W: {s.vehicleSpots.twoWheeler}</span>}
                          {s.vehicleSpots.fourWheeler > 0 && <span>4W: {s.vehicleSpots.fourWheeler}</span>}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Rate */}
                  <td className="py-3.5 px-3">
                    <span className="font-bold text-slate-900 text-sm">
                      ₹{s.pricePerHour ?? 0}
                    </span>
                    <span className="text-[10px] text-slate-400 block">/ hour</span>
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border capitalize ${badgeStyle}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        statusKey === "approved" || statusKey === "active" ? "bg-emerald-500" :
                        statusKey === "pending" ? "bg-amber-500" :
                        "bg-rose-500"
                      }`} />
                      {s.status || "Pending"}
                    </span>
                  </td>

                  {/* Online / Visibility */}
                  <td className="py-3.5 px-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                      s.isOnline
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                        : "bg-slate-100 text-slate-600 border-slate-200/80"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${s.isOnline ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {s.isOnline ? "Online" : "Offline"}
                    </span>
                  </td>

                  {/* Created */}
                  <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                    {s.createdAt
                      ? new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <button
                      onClick={() => onEdit(s)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1"
                      title="Edit Space"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Edit
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── Modern SaaS Pagination Component ──
const Pagination = ({
  page = 1,
  totalPages = 1,
  setPage,
  totalItems,
  limit = 20,
  onLimitChange,
}: {
  page: number;
  totalPages: number;
  setPage: (p: number) => void;
  totalItems?: number;
  limit?: number;
  onLimitChange?: (newLimit: number) => void;
}) => {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.max(1, Math.min(page, safeTotalPages));

  // Compute item range display
  const startItem = totalItems !== undefined
    ? totalItems === 0 ? 0 : (safePage - 1) * limit + 1
    : undefined;
  const endItem = totalItems !== undefined
    ? Math.min(safePage * limit, totalItems)
    : undefined;

  // Build page numbers array with ellipsis
  const getPages = () => {
    const pages: (number | "...")[] = [];
    if (safeTotalPages <= 7) {
      for (let i = 1; i <= safeTotalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push("...");
      const start = Math.max(2, safePage - 1);
      const end = Math.min(safeTotalPages - 1, safePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safePage < safeTotalPages - 2) pages.push("...");
      pages.push(safeTotalPages);
    }
    return pages;
  };

  const pages = getPages();

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-5 py-3.5 flex flex-col md:flex-row items-center justify-between gap-4 w-full select-none">
      {/* Left: Results Info / Range */}
      <div className="flex items-center gap-3 text-xs text-slate-500">
        {totalItems !== undefined ? (
          <div>
            Showing{" "}
            <span className="font-semibold text-slate-800">
              {totalItems === 0 ? 0 : `${startItem}-${endItem}`}
            </span>{" "}
            of <span className="font-semibold text-slate-800">{totalItems}</span> results
          </div>
        ) : (
          <div>
            Page <span className="font-semibold text-slate-800">{safePage}</span> of{" "}
            <span className="font-semibold text-slate-800">{safeTotalPages}</span>
          </div>
        )}

        {/* Optional Page Size Selector */}
        {onLimitChange && (
          <div className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-slate-200">
            <span className="text-[11px] text-slate-400">Per page:</span>
            <select
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              aria-label="Items per page"
              className="bg-slate-50 border border-slate-200 rounded-lg text-xs py-1 px-2 text-slate-700 font-medium focus:ring-2 focus:ring-red-500/20 focus:border-red-500 cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </div>
        )}
      </div>

      {/* Right: Modern Pagination Controls */}
      <div className="flex items-center gap-1">
        {/* First Page button */}
        <button
          disabled={safePage === 1}
          onClick={() => setPage(1)}
          title="First Page"
          className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
          </svg>
        </button>

        {/* Prev Page button */}
        <button
          disabled={safePage === 1}
          onClick={() => setPage(safePage - 1)}
          title="Previous Page"
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-all flex items-center gap-1 shadow-xs active:scale-95 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          <span className="hidden sm:inline">Prev</span>
        </button>

        {/* Numbered Page Buttons */}
        <div className="flex items-center gap-1 mx-1">
          {pages.map((p, idx) =>
            p === "..." ? (
              <span key={`dots-${idx}`} className="w-7 text-center text-slate-400 font-bold tracking-widest text-xs select-none">
                …
              </span>
            ) : (
              <button
                key={p}
                onClick={() => setPage(Number(p))}
                className={`min-w-8 h-8 px-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center active:scale-95 cursor-pointer ${
                  safePage === p
                    ? "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md shadow-red-500/25 ring-2 ring-red-500/20 font-bold"
                    : "text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200"
                }`}
              >
                {p}
              </button>
            )
          )}
        </div>

        {/* Next Page button */}
        <button
          disabled={safePage >= safeTotalPages}
          onClick={() => setPage(safePage + 1)}
          title="Next Page"
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-all flex items-center gap-1 shadow-xs active:scale-95 cursor-pointer"
        >
          <span className="hidden sm:inline">Next</span>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>

        {/* Last Page button */}
        <button
          disabled={safePage >= safeTotalPages}
          onClick={() => setPage(safeTotalPages)}
          title="Last Page"
          className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
};


// ── Skeleton UI Components for Admin with Flicker & Shimmer ──
const ShimmerStyles = () => (
  <style>{`
    @keyframes shimmerMove {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(100%); }
    }
    @keyframes snappyFlicker {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    .skeleton-shimmer {
      position: relative;
      overflow: hidden;
      background-color: #f1f5f9;
    }
    .skeleton-shimmer::after {
      position: absolute;
      top: 0; right: 0; bottom: 0; left: 0;
      transform: translateX(-100%);
      background-image: linear-gradient(
        90deg,
        rgba(255, 255, 255, 0) 0,
        rgba(255, 255, 255, 0.65) 20%,
        rgba(255, 255, 255, 0.95) 50%,
        rgba(255, 255, 255, 0) 100%
      );
      animation: shimmerMove 1.3s cubic-bezier(0.4, 0, 0.6, 1) infinite;
      content: '';
    }
    .skeleton-flicker {
      animation: snappyFlicker 1.2s ease-in-out infinite;
    }
  `}</style>
);

const CardSkeleton = () => (
  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] flex flex-col space-y-4">
    <ShimmerStyles />
    {/* Header */}
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-xl skeleton-shimmer shrink-0" />
        <div className="space-y-2">
          <div className="h-4 w-28 skeleton-shimmer rounded-md" />
          <div className="h-3 w-36 skeleton-shimmer rounded-md" />
        </div>
      </div>
      <div className="w-4 h-4 skeleton-shimmer rounded" />
    </div>

    {/* Divider */}
    <div className="h-px bg-slate-100" />

    {/* 2x2 micro-tile grid */}
    <div className="grid grid-cols-2 gap-2.5">
      <div className="h-14 bg-slate-50 border border-slate-100/90 rounded-xl p-2.5 flex flex-col justify-between">
        <div className="h-2.5 w-10 skeleton-shimmer rounded" />
        <div className="h-3 w-20 skeleton-shimmer rounded" />
      </div>
      <div className="h-14 bg-slate-50 border border-slate-100/90 rounded-xl p-2.5 flex flex-col justify-between">
        <div className="h-2.5 w-10 skeleton-shimmer rounded" />
        <div className="h-3 w-16 skeleton-shimmer rounded-full" />
      </div>
      <div className="h-14 bg-slate-50 border border-slate-100/90 rounded-xl p-2.5 flex flex-col justify-between">
        <div className="h-2.5 w-12 skeleton-shimmer rounded" />
        <div className="h-3 w-14 skeleton-shimmer rounded" />
      </div>
      <div className="h-14 bg-slate-50 border border-slate-100/90 rounded-xl p-2.5 flex flex-col justify-between">
        <div className="h-2.5 w-12 skeleton-shimmer rounded" />
        <div className="h-3 w-14 skeleton-shimmer rounded" />
      </div>
    </div>

    {/* Divider */}
    <div className="h-px bg-slate-100" />

    {/* Actions */}
    <div className="flex items-center gap-2 pt-0.5">
      <div className="h-8 w-14 skeleton-shimmer rounded-lg" />
      <div className="h-8 w-24 skeleton-shimmer rounded-lg" />
      <div className="h-8 w-16 skeleton-shimmer rounded-lg ml-auto" />
    </div>

    {/* Footer */}
    <div className="pt-2.5 border-t border-slate-100 flex justify-between items-center">
      <div className="h-4 w-20 skeleton-shimmer rounded-full" />
      <div className="h-3 w-24 skeleton-shimmer rounded" />
    </div>
  </div>
);

const GridSkeleton = ({ count = 8 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
    <ShimmerStyles />
    {Array.from({ length: count }).map((_, i) => (
      <CardSkeleton key={i} />
    ))}
  </div>
);

const TableSkeleton = ({ rows = 8 }: { rows?: number }) => (
  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.04)] overflow-hidden">
    <ShimmerStyles />
    <div className="bg-slate-50/90 border-b border-slate-200 h-11" />
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 flex items-center justify-between gap-4">
          <div className="w-4 h-4 skeleton-shimmer rounded shrink-0" />
          <div className="flex items-center gap-3 flex-1 min-w-[180px]">
            <div className="w-9 h-9 skeleton-shimmer rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 bg-slate-200 skeleton-shimmer rounded w-28" />
              <div className="h-2.5 bg-slate-100 skeleton-shimmer rounded w-36" />
            </div>
          </div>
          <div className="h-4 skeleton-shimmer rounded w-24 hidden md:block" />
          <div className="h-5 skeleton-shimmer rounded-full w-16" />
          <div className="h-4 skeleton-shimmer rounded w-14 hidden sm:block" />
          <div className="h-4 skeleton-shimmer rounded w-14 hidden sm:block" />
          <div className="h-5 skeleton-shimmer rounded-full w-16" />
          <div className="h-4 skeleton-shimmer rounded w-20 hidden lg:block" />
          <div className="flex items-center gap-2">
            <div className="h-7 w-12 skeleton-shimmer rounded-lg" />
            <div className="h-7 w-16 skeleton-shimmer rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const BookingSkeleton = ({ count = 8 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
    <ShimmerStyles />
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
        <div className="flex justify-between items-start">
          <div className="space-y-2 flex-1">
            <div className="h-4 w-36 skeleton-shimmer rounded-md" />
            <div className="h-3 w-24 skeleton-shimmer rounded-md" />
          </div>
          <div className="w-5 h-5 skeleton-shimmer rounded" />
        </div>
        <div className="space-y-3 pt-2">
          <div className="flex justify-between items-center">
            <div className="h-3 w-20 skeleton-shimmer rounded" />
            <div className="h-3 w-28 skeleton-shimmer rounded" />
          </div>
          <div className="flex justify-between items-center">
            <div className="h-3 w-16 skeleton-shimmer rounded" />
            <div className="h-3 w-16 skeleton-shimmer rounded" />
          </div>
          <div className="flex justify-between items-center">
            <div className="h-3 w-16 skeleton-shimmer rounded" />
            <div className="h-5 w-20 skeleton-shimmer rounded-full" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 flex justify-end">
          <div className="h-8 w-20 skeleton-shimmer rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

const SpaceSkeleton = ({ count = 8 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
    <ShimmerStyles />
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
        <div className="flex justify-between items-start">
          <div className="space-y-2 flex-1">
            <div className="h-4 w-40 skeleton-shimmer rounded-md" />
            <div className="h-3 w-28 skeleton-shimmer rounded-md" />
            <div className="h-4 w-20 skeleton-shimmer rounded" />
          </div>
          <div className="w-5 h-5 skeleton-shimmer rounded" />
        </div>
        <div className="space-y-3 pt-2">
          <div className="flex justify-between items-center">
            <div className="h-3 w-16 skeleton-shimmer rounded" />
            <div className="h-3 w-28 skeleton-shimmer rounded" />
          </div>
          <div className="flex justify-between items-center">
            <div className="h-3 w-20 skeleton-shimmer rounded" />
            <div className="h-3 w-16 skeleton-shimmer rounded" />
          </div>
          <div className="flex justify-between items-center">
            <div className="h-3 w-16 skeleton-shimmer rounded" />
            <div className="h-5 w-16 skeleton-shimmer rounded-full" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
          <div className="h-8 w-16 skeleton-shimmer rounded-lg" />
          <div className="h-8 w-16 skeleton-shimmer rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

  const UserEditModal = ({ user, onClose, onSave }: any) => {
    const [formData, setFormData] = useState<any>(user || {});
    const [hasChanges, setHasChanges] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
      setFormData(user || {});
      setHasChanges(false);
    }, [user]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFormData({ ...formData, [e.target.name]: e.target.value });
      setHasChanges(true);
    };

    const handleDropdownChange = (field: string, value: any) => {
      setFormData({ ...formData, [field]: value });
      setHasChanges(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!hasChanges) {
        alert("No changes to save");
        return;
      }
      setIsSubmitting(true);
      try {
        await api.put(`/admin/users/${user._id}`, formData);
        alert("User updated successfully");
        onSave();
        onClose();
      } catch (err) {
        console.error("Error updating user:", err);
        alert("Failed to update user");
      } finally {
        setIsSubmitting(false);
      }
    };

    const handleDelete = async () => {
      if (window.confirm("Are you sure you want to delete this user?")) {
        setIsDeleting(true);
        try {
          await api.delete(`/admin/users/${user._id}`);
          alert("User deleted successfully");
          onSave();
          onClose();
        } catch (err) {
          console.error("Error deleting user:", err);
          alert("Failed to delete user");
        } finally {
          setIsDeleting(false);
        }
      }
    };

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">Edit User</h3>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
                <input
                  name="name"
                  value={formData.name || ""}
                  onChange={handleChange}
                  placeholder="Name"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                <input
                  name="email"
                  value={formData.email || ""}
                  onChange={handleChange}
                  placeholder="Email"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Phone</label>
                <input
                  name="phone"
                  value={formData.phone || ""}
                  onChange={handleChange}
                  placeholder="+91 9876543210"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Phone Verified</label>
                <AdminSelect
                  value={formData.phoneVerified ? "true" : "false"}
                  onChange={(e) => handleDropdownChange("phoneVerified", e.target.value === "true")}
                  className="py-3"
                >
                  <option value="true">Verified</option>
                  <option value="false">Not Verified</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email Verification</label>
                <AdminSelect
                  value={formData.isVerified ? "true" : "false"}
                  onChange={(e) => handleDropdownChange("isVerified", e.target.value === "true")}
                  className="py-3"
                >
                  <option value="true">Verified</option>
                  <option value="false">Not Verified</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">KYC Status</label>
                <AdminSelect
                  value={formData.kycStatus || "pending"}
                  onChange={(e) => handleDropdownChange("kycStatus", e.target.value)}
                  className="py-3"
                >
                  <option value="pending">Pending KYC</option>
                  <option value="submitted">Submitted KYC</option>
                  <option value="approved">Approved KYC</option>
                  <option value="rejected">Rejected KYC</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Is Captain</label>
                <AdminSelect
                  value={formData.isCaptain ? "true" : "false"}
                  onChange={(e) => handleDropdownChange("isCaptain", e.target.value === "true")}
                  className="py-3"
                >
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Is Police</label>
                <AdminSelect
                  value={formData.isPolice ? "true" : "false"}
                  onChange={(e) => handleDropdownChange("isPolice", e.target.value === "true")}
                  className="py-3 focus:ring-red-500"
                >
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Platform Role</label>
                <AdminSelect
                  value={formData.role || "buyer"}
                  onChange={(e) => handleDropdownChange("role", e.target.value)}
                  className="py-3"
                >
                  <option value="buyer">Buyer</option>
                  <option value="seller">Seller</option>
                  <option value="operator">Operator</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Admin Status</label>
                <AdminSelect
                  value={formData.isSuperAdmin ? "superadmin" : formData.isAdmin ? "admin" : "user"}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData({
                      ...formData,
                      isSuperAdmin: val === "superadmin",
                      isAdmin: val === "admin" || val === "superadmin",
                    });
                    setHasChanges(true);
                  }}
                  className="py-3"
                >
                  <option value="user">Regular User</option>
                  <option value="admin">Admin</option>
                  <option value="superadmin">Superadmin</option>
                </AdminSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Region</label>
                <input
                  name="region"
                  value={formData.region || ""}
                  onChange={handleChange}
                  placeholder="Region"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Captain Areas (comma separated)
              </label>
              <input
                name="captainAreas"
                value={Array.isArray(formData.captainAreas) ? formData.captainAreas.join(", ") : (formData.captainAreas || "")}
                onChange={(e) => {
                  setFormData({
                    ...formData,
                    captainAreas: e.target.value
                      .split(",")
                      .map((a: string) => a.trim())
                      .filter((a: string) => a),
                  });
                  setHasChanges(true);
                }}
                placeholder="Area1, Area2"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="flex space-x-4 pt-6">
              <button
                type="submit"
                disabled={!hasChanges || isSubmitting || isDeleting}
                className={`flex-1 py-3 px-6 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-sm ${
                  !hasChanges || isSubmitting || isDeleting
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                    : "bg-blue-600 text-white hover:bg-blue-700 active:scale-95 shadow-blue-500/25 cursor-pointer"
                }`}
              >
                {isSubmitting ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Saving Changes…
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
              <button
                type="button"
                disabled={isSubmitting || isDeleting}
                onClick={handleDelete}
                className="flex-1 bg-rose-600 hover:bg-rose-700 active:scale-95 disabled:opacity-50 text-white py-3 px-6 rounded-xl font-semibold text-sm transition-all shadow-sm shadow-rose-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Deleting…
                  </>
                ) : (
                  "Delete User"
                )}
              </button>
            </div>
          </form>

          <div className="p-6 border-t border-gray-200">
            <button
              onClick={onClose}
              className="w-full bg-gray-300 text-gray-800 py-3 rounded-lg hover:bg-gray-400 transition-colors font-medium"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };


    const BookingEditModal = ({ booking, onClose, onSave }: any) => {
      const [formData, setFormData] = useState<any>(booking || {});
      const [hasChanges, setHasChanges] = useState(false);
      const [isSubmitting, setIsSubmitting] = useState(false);
      const [isDeleting, setIsDeleting] = useState(false);
  
      useEffect(() => {
        setFormData(booking || {});
        setHasChanges(false);
      }, [booking]);
  
      const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setHasChanges(true);
      };
  
      const handleDropdownChange = (field: string, value: any) => {
        setFormData({ ...formData, [field]: value });
        setHasChanges(true);
      };
  
      const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!hasChanges) {
          alert("No changes to save");
          return;
        }
        setIsSubmitting(true);
        try {
          await api.put(`/admin/bookings/${booking._id}`, formData);
          alert("Booking updated successfully");
          onSave();
          onClose();
        } catch (err) {
          console.error("Error updating booking:", err);
          alert("Failed to update booking");
        } finally {
          setIsSubmitting(false);
        }
      };
  
      const handleDelete = async () => {
        if (window.confirm("Are you sure you want to delete this booking?")) {
          setIsDeleting(true);
          try {
            await api.delete(`/admin/bookings/${booking._id}`);
            alert("Booking deleted successfully");
            onSave();
            onClose();
          } catch (err) {
            console.error("Error deleting booking:", err);
            alert("Failed to delete booking");
          } finally {
            setIsDeleting(false);
          }
        }
      };
  
      // Helper to convert ISO-ish to datetime-local safely (fallbacks added)
      const toDateTimeLocal = (val: any) => {
        if (!val) return "";
        try {
          const dt = new Date(val);
          if (isNaN(dt.getTime())) return "";
          // produce local YYYY-MM-DDTHH:mm
          const offset = dt.getTimezoneOffset();
          const local = new Date(dt.getTime() - (offset * 60000));
          return local.toISOString().slice(0, 16);
        } catch {
          return "";
        }
      };
  
      return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-gray-900">Edit Booking</h3>
                <button
                  onClick={onClose}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
  
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Start Time</label>
                  <input
                    name="startTime"
                    type="datetime-local"
                    value={toDateTimeLocal(formData.startTime)}
                    onChange={(e) => {
                      setFormData({ ...formData, startTime: e.target.value });
                      setHasChanges(true);
                    }}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">End Time</label>
                  <input
                    name="endTime"
                    type="datetime-local"
                    value={toDateTimeLocal(formData.endTime)}
                    onChange={(e) => {
                      setFormData({ ...formData, endTime: e.target.value });
                      setHasChanges(true);
                    }}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Total Price</label>
                  <input
                    name="totalPrice"
                    type="number"
                    value={formData.totalPrice || ""}
                    onChange={handleChange}
                    placeholder="Total Price"
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                  <AdminSelect
                    value={formData.status || "pending"}
                    onChange={(e) => handleDropdownChange("status", e.target.value)}
                    className="py-3"
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </AdminSelect>
                </div>
              </div>
  
              <div className="flex space-x-4 pt-6">
                <button
                  type="submit"
                  disabled={!hasChanges}
                  className={`flex-1 py-3 px-6 rounded-lg font-medium transition-colors ${
                    hasChanges
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "bg-gray-300 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex-1 bg-red-600 text-white py-3 px-6 rounded-lg hover:bg-red-700 transition-colors font-medium"
                >
                  Delete Booking
                </button>
              </div>
            </form>
  
            <div className="p-6 border-t border-gray-200">
              <button
                onClick={onClose}
                className="w-full bg-gray-300 text-gray-800 py-3 rounded-lg hover:bg-gray-400 transition-colors font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      );
    };

const SpaceEditModal = ({ space, onClose, onSave }: any) => {
  function updateNested(parent: string, field: string, value: any) {
  setFormData((prev: any) => ({
    ...prev,
    [parent]: {
      ...prev[parent],
      [field]: Number(value),
    },
  }));
  setHasChanges(true);
}
  const [formData, setFormData] = useState<any>(space || {});
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    setFormData(space || {});
    setHasChanges(false);
  }, [space]);

  // ✅ basic change
  const handleChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setHasChanges(true);
  };

  // ✅ nested change
  const handleNestedChange = (e: any) => {
    const { name, value } = e.target;
    const keys = name.split(".");
    let updated = { ...formData };
    let current = updated;

    for (let i = 0; i < keys.length - 1; i++) {
      current[keys[i]] = { ...current[keys[i]] };
      current = current[keys[i]];
    }

    current[keys[keys.length - 1]] = value;

    setFormData(updated);
    setHasChanges(true);
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!hasChanges) return alert("No changes to save");

    setIsSubmitting(true);
    try {
      await api.put(`/admin/parkingspaces/${space._id}`, formData);
      alert("Updated successfully");
      onSave();
      onClose();
    } catch {
      alert("Update failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this parking space?")) return;
    setIsDeleting(true);
    try {
      await api.delete(`/admin/parkingspaces/${space._id}`);
      alert("Deleted successfully");
      onSave();
      onClose();
    } catch {
      alert("Delete failed");
    } finally {
      setIsDeleting(false);
    }
  };

  // ✅ Add slab
const addSlab = (vehicle: string) => {
  const slabs = formData.pricing?.hourly?.[vehicle]?.slabs || [];

  const updated = [...slabs, { fromHour: 0, toHour: 1, price: 0, type: "fixed" }];

  setFormData({
    ...formData,
    pricing: {
      ...formData.pricing,
      hourly: {
        ...formData.pricing?.hourly,
        [vehicle]: { slabs: updated },
      },
    },
  });

  setHasChanges(true);
};

// ✅ Update slab
const updateSlab = (vehicle: string, index: number, field: string, value: any) => {
  const slabs = [...formData.pricing.hourly[vehicle].slabs];
  slabs[index][field] = value;

  setFormData({
    ...formData,
    pricing: {
      ...formData.pricing,
      hourly: {
        ...formData.pricing.hourly,
        [vehicle]: { slabs },
      },
    },
  });

  setHasChanges(true);
};

// ✅ Remove slab
const removeSlab = (vehicle: string, index: number) => {
  const slabs = formData.pricing.hourly[vehicle].slabs.filter((_:any,i:number)=>i!==index);

  setFormData({
    ...formData,
    pricing: {
      ...formData.pricing,
      hourly: {
        ...formData.pricing.hourly,
        [vehicle]: { slabs },
      },
    },
  });

  setHasChanges(true);
};

// ✅ Update pricing (deep)
const updatePricing = (path: string, value: any) => {
  const keys = path.split(".");
  let updated = { ...formData };

  let current = updated.pricing;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) {
      current[k] = value;
    } else {
      current[k] = { ...current[k] };
      current = current[k];
    }
  });

  setFormData(updated);
  setHasChanges(true);
};
useEffect(() => {
  if (!space) return;

  const normalized = {
    ...space,

    vehicleSpots: {
      twoWheeler: space?.vehicleSpots?.twoWheeler || 0,
      fourWheeler: space?.vehicleSpots?.fourWheeler || 0,
      heavyWheeler: space?.vehicleSpots?.heavyWheeler || 0,
    },

    availableVehicleSpots: {
      twoWheeler: space?.availableVehicleSpots?.twoWheeler || 0,
      fourWheeler: space?.availableVehicleSpots?.fourWheeler || 0,
      heavyWheeler: space?.availableVehicleSpots?.heavyWheeler || 0,
    },
  };

  setFormData(normalized);
  setHasChanges(false);
}, [space]);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">

        {/* HEADER */}
        <div className="p-6 border-b flex justify-between items-center">
          <h3 className="text-xl font-bold">Edit Parking Space</h3>
          <button onClick={onClose}>✕</button>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">

          {/* BASIC */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input label="Title" name="title" value={formData.title} onChange={handleChange} />
            <Input label="Description" name="description" value={formData.description} onChange={handleChange} />
            <Input label="Late Fee / Hour" name="lateFeePerHour" type="number" value={formData.lateFeePerHour} onChange={handleChange} />
            <Input label="Total Spots" name="totalSpots" type="number" value={formData.totalSpots} onChange={handleChange} />
            <Input label="Available Spots" name="availableSpots" type="number" value={formData.availableSpots} onChange={handleChange} />
            <Input label="Walk-In Reserve Quota (%)" name="walkInReservePercent" type="number" min="10" max="100" value={formData.walkInReservePercent ?? 10} onChange={handleChange} />
            <Input label="Discount (%)" name="discount" type="number" value={formData.discount} onChange={handleChange} />
          </div>

          {/* ================= VEHICLE SPOTS ================= */}
<Section title="Vehicle Spots">
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

    {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
      <div key={v}>
        <label className="text-sm mb-1 block capitalize">
          {v} Total
        </label>
        <input
          type="number"
          value={formData.vehicleSpots?.[v] || 0}
          onChange={(e) =>
            updateNested("vehicleSpots", v, e.target.value)
          }
          className="w-full p-3 border rounded-lg"
        />
      </div>
    ))}

  </div>
</Section>

          {/* STATUS + TYPE */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Select label="Status" value={formData.status} onChange={(v:any)=>setField("status",v)}>
              <option value="pending">Pending</option>
              <option value="submitted">Submitted</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>

            <Select label="Registration Type" value={formData.registrationType} onChange={(v:any)=>setField("registrationType",v)}>
              <option value="permanent">Permanent</option>
              <option value="duration">Duration</option>
            </Select>
          </div>

          {/* ADDRESS */}
          <Section title="Address">
            <Grid>
              <Input label="Street" name="address.street" value={formData.address?.street} onChange={handleNestedChange} />
              <Input label="City" name="address.city" value={formData.address?.city} onChange={handleNestedChange} />
              <Input label="State" name="address.state" value={formData.address?.state} onChange={handleNestedChange} />
              <Input label="Zip Code" name="address.zipCode" value={formData.address?.zipCode} onChange={handleNestedChange} />
            </Grid>
          </Section>

          {/* LOCATION */}
          <Section title="Location">
            <Grid>
              <Input
                label="Latitude"
                value={formData.location?.coordinates?.[1]}
                onChange={(e:any)=>updateCoords(1,e.target.value)}
              />
              <Input
                label="Longitude"
                value={formData.location?.coordinates?.[0]}
                onChange={(e:any)=>updateCoords(0,e.target.value)}
              />
            </Grid>
          </Section>

          {/* PRICING */}
          <Grid>
  <Input
    label="Start Date & Time"
    type="datetime-local"
    value={formData.startDateTime?.slice(0, 16)}
    onChange={(e: any) => setField("startDateTime", e.target.value)}
  />

  <Input
    label="End Date & Time"
    type="datetime-local"
    value={formData.endDateTime?.slice(0, 16)}
    onChange={(e: any) => setField("endDateTime", e.target.value)}
  />
</Grid>
{/* ================= PRICING - HOURLY SLABS ================= */}
<div>
  <h4 className="font-semibold text-lg mb-4">Hourly Pricing (Time Slabs)</h4>

  {["twoWheeler", "fourWheeler", "heavyWheeler"].map((vehicle) => (
    <div key={vehicle} className="mb-6">
      <h5 className="font-medium mb-3 capitalize">{vehicle}</h5>

      {(formData.pricing?.hourly?.[vehicle]?.slabs || []).map(
        (slab: any, index: number) => (
          <div key={index} className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-3">

            {/* FROM TIME */}
            <div>
              <label className="text-xs mb-1 block">From Hour</label>
              <input
                type="number"
                value={slab.fromHour}
                onChange={(e) =>
                  updateSlab(vehicle, index, "fromHour", e.target.value)
                }
                className="p-2 border rounded-lg w-full"
              />
            </div>

            {/* TO TIME */}
            <div>
              <label className="text-xs mb-1 block">To Hour</label>
              <input
                type="number"
                value={slab.toHour}
                onChange={(e) =>
                  updateSlab(vehicle, index, "toHour", e.target.value)
                }
                className="p-2 border rounded-lg w-full"
              />
            </div>

            {/* PRICE */}
            <div>
              <label className="text-xs mb-1 block">Price</label>
              <input
                type="number"
                value={slab.price}
                onChange={(e) =>
                  updateSlab(vehicle, index, "price", e.target.value)
                }
                className="p-2 border rounded-lg w-full"
              />
            </div>

            {/* TYPE */}
            <div>
              <label className="text-xs mb-1 block">Type</label>
              <AdminSelect
                value={slab.type}
                onChange={(e) =>
                  updateSlab(vehicle, index, "type", e.target.value)
                }
                className="py-2 text-sm"
              >
                <option value="fixed">Fixed</option>
                <option value="increment">Increment</option>
              </AdminSelect>
            </div>

            {/* DELETE */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => removeSlab(vehicle, index)}
                className="bg-red-500 text-white rounded-lg px-3 py-2 w-full"
              >
                Remove
              </button>
            </div>
          </div>
        )
      )}

      <button
        type="button"
        onClick={() => addSlab(vehicle)}
        className="text-sm bg-blue-600 text-white px-3 py-1 rounded"
      >
        + Add Slab
      </button>
    </div>
  ))}
</div>

{/* ================= DAY PRICING ================= */}
<div>
  <h4 className="font-semibold text-lg mb-4">Day Pricing</h4>

  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
    {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
      <div key={v}>
        <label className="text-sm mb-1 block capitalize">
          {v} Price (Per Day)
        </label>
        <input
          type="number"
          value={formData.pricing?.day?.[v] || ""}
          onChange={(e) => updatePricing(`day.${v}`, e.target.value)}
          className="w-full p-3 border rounded-lg"
        />
      </div>
    ))}
  </div>
</div>

{/* ================= PASS PRICING ================= */}
<div>
  <h4 className="font-semibold text-lg mb-4">Pass Pricing</h4>

  {/* WEEKLY */}
  <p className="font-medium mb-2">Weekly Pass</p>
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
    {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
      <div key={v}>
        <label className="text-sm mb-1 block capitalize">{v}</label>
        <input
          type="number"
          value={formData.pricing?.pass?.weekly?.[v] || ""}
          onChange={(e) =>
            updatePricing(`pass.weekly.${v}`, e.target.value)
          }
          className="p-3 border rounded-lg w-full"
        />
      </div>
    ))}
  </div>

  {/* MONTHLY */}
  <p className="font-medium mb-2">Monthly Pass</p>
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
    {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
      <div key={v}>
        <label className="text-sm mb-1 block capitalize">{v}</label>
        <input
          type="number"
          value={formData.pricing?.pass?.monthly?.[v] || ""}
          onChange={(e) =>
            updatePricing(`pass.monthly.${v}`, e.target.value)
          }
          className="p-3 border rounded-lg w-full"
        />
      </div>
    ))}
  </div>
</div>



          {/* AMENITIES */}
          <Section title="Amenities">
            <input
              value={formData.amenities?.join(", ") || ""}
              onChange={(e) => {
                setFormData({
                  ...formData,
                  amenities: e.target.value.split(",").map((a:any) => a.trim()),
                });
                setHasChanges(true);
              }}
              className="w-full p-3 border rounded-lg"
            />
          </Section>

          {/* DATE */}
          <Grid>
            <Input label="Start Date" type="datetime-local" value={formData.startDateTime?.slice(0,16)} onChange={(e:any)=>setField("startDateTime",e.target.value)} />
            <Input label="End Date" type="datetime-local" value={formData.endDateTime?.slice(0,16)} onChange={(e:any)=>setField("endDateTime",e.target.value)} />
          </Grid>

          {/* IMAGES */}
          {formData.photos?.length > 0 && (
            <Section title="Images">
              <div className="grid grid-cols-3 gap-4">
                {formData.photos.map((img:any,i:number)=>(
                  <img key={i} src={img} className="h-24 w-full object-cover rounded-lg border"/>
                ))}
              </div>
            </Section>
          )}

          {/* BUTTONS */}
          <div className="flex space-x-4">
            <button type="submit" disabled={!hasChanges} className={`flex-1 py-3 rounded-lg ${hasChanges ? "bg-blue-600 text-white":"bg-gray-300"}`}>
              Save Changes
            </button>
            <button type="button" onClick={handleDelete} className="flex-1 bg-red-600 text-white py-3 rounded-lg">
              Delete Space
            </button>
          </div>

        </form>

        {/* FOOTER */}
        <div className="p-6 border-t">
          <button onClick={onClose} className="w-full bg-gray-300 py-3 rounded-lg">Close</button>
        </div>

      </div>
    </div>
  );

  // 🔧 helpers
  function setField(field:any,val:any){
    setFormData({...formData,[field]:val});
    setHasChanges(true);
  }

  function updateCoords(index:number,val:any){
    const coords = [...(formData.location?.coordinates || [0,0])];
    coords[index] = val;
    setFormData({...formData,location:{...formData.location,coordinates:coords}});
    setHasChanges(true);
  }

  function setPricing(path:string,val:any){
    const keys = path.split(".");
    let updated = {...formData};
    let cur = updated.pricing || {};

    updated.pricing = {...cur};
    cur = updated.pricing;

    keys.forEach((k,i)=>{
      if(i===keys.length-1){
        cur[k]=val;
      }else{
        cur[k]={...cur[k]};
        cur=cur[k];
      }
    });

    setFormData(updated);
    setHasChanges(true);
  }
};

const Input = ({ label, ...props }: any) => (
  <div>
    <label className="block text-sm mb-2">{label}</label>
    <input {...props} className="w-full p-3 border rounded-lg" />
  </div>
);

type AdminSelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  wrapperClassName?: string;
};

/** Styled select with explicit right padding so option text never overlaps the dropdown chevron. */
const AdminSelect = ({
  wrapperClassName = "relative w-full",
  className = "",
  children,
  ...props
}: AdminSelectProps) => (
  <div className={wrapperClassName}>
    <select
      {...props}
      className={`w-full appearance-none bg-white pl-3.5 pr-10 border border-gray-300 rounded-lg text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </select>
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
  </div>
);

const Select = ({ label, children, onChange, value }: any) => (
  <div>
    <label className="block text-sm mb-2">{label}</label>
    <AdminSelect value={value} onChange={(e) => onChange(e.target.value)} className="py-3">
      {children}
    </AdminSelect>
  </div>
);

const Section = ({ title, children }: any) => (
  <div>
    <h4 className="font-semibold mb-3">{title}</h4>
    {children}
  </div>
);

const Grid = ({ children }: any) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">{children}</div>
);
  const sidebarSections = [
    {
      section: "Overview",
      items: [
        {
          id: "dashboard",
          label: "Dashboard",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 14a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1v-5zM14 17a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1v-2z" />
            </svg>
          ),
          gradient: "from-red-600 to-rose-700",
        },
      ],
    },
    {
      section: "User Management",
      items: [
        {
          id: "users",
          label: "Users",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H3v-2a4 4 0 014-4h4a4 4 0 014 4v2zm-2-12a4 4 0 11-8 0 4 4 0 018 0zm10 0a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          ),
          gradient: "from-red-500 to-rose-600",
        },
        {
          id: "customercare",
          label: "Manage Customer Care",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 18v-6a9 9 0 0118 0v6" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z" />
            </svg>
          ),
          gradient: "from-blue-600 to-indigo-600",
        },
        {
          id: "captains",
          label: "Captains",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <circle cx="12" cy="12" r="9" strokeWidth={1.8} />
              <circle cx="12" cy="12" r="3.5" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v5.5m0 7V21M3 12h5.5m7 0H21" />
            </svg>
          ),
          gradient: "from-rose-500 to-red-600",
        },
        {
          id: "makecaptain",
          label: "Make Captain",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 8l1.5 1.5L23.5 6.5" />
            </svg>
          ),
          gradient: "from-amber-600 to-red-600",
        },
      ],
    },
    {
      section: "Operations",
      items: [
        {
          id: "bookings",
          label: "Bookings",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 002 2 2 2 0 00-2 2v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 00-2-2 2 2 0 002-2V7a2 2 0 00-2-2H5z" />
            </svg>
          ),
          gradient: "from-red-600 to-orange-600",
        },
        {
          id: "parkingspaces",
          label: "Parking Spaces",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <rect x="3" y="3" width="18" height="18" rx="4" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7h4.5a3.5 3.5 0 010 7H9" />
            </svg>
          ),
          gradient: "from-rose-600 to-pink-600",
        },
        {
          id: "vehicletracker",
          label: "Vehicle Tracker",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10M13 8h4l3 3v5h-2m-8 0h6" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 2a4 4 0 014 4" />
            </svg>
          ),
          gradient: "from-red-600 to-rose-600",
        },
        {
          id: "action",
          label: "Suspicious Actions",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 3h.01" />
            </svg>
          ),
          gradient: "from-red-500 to-rose-700",
        },
      ],
    },
    {
      section: "Finance",
      items: [
        {
          id: "statepricing",
          label: "State Pricing",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7h3m-3 3h2" />
            </svg>
          ),
          gradient: "from-red-600 to-emerald-600",
        },
        {
          id: "coupon",
          label: "Coupons",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 7h.01M3 11l8.586-8.586a2 2 0 012.828 0L20 8a2 2 0 010 2.828l-8.586 8.586a2 2 0 01-2.828 0L3 13.828A2 2 0 013 11z" />
              <circle cx="8" cy="8" r="1.5" fill="currentColor" />
            </svg>
          ),
          gradient: "from-rose-500 to-red-600",
        },
        {
          id: "paymentdetail",
          label: "Payment Details",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <rect x="2" y="5" width="20" height="14" rx="3" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2 10h20M6 15h4m4 0h4" />
            </svg>
          ),
          gradient: "from-rose-600 to-red-700",
        },
        {
          id: "partners",
          label: "API Partners",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <circle cx="6" cy="6" r="3" strokeWidth={1.8} />
              <circle cx="18" cy="6" r="3" strokeWidth={1.8} />
              <circle cx="12" cy="18" r="3" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8.5 7.5L10 16m5.5-8.5L14 16M9 6h6" />
            </svg>
          ),
          gradient: "from-red-600 to-rose-700",
        },
      ],
    },
    {
      section: "Content & System",
      items: [
        {
          id: "banners",
          label: "App Banners",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <rect x="2" y="4" width="20" height="12" rx="2" strokeWidth={1.8} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 20h10M12 16v4M7 10l3-3 4 4 3-2" />
            </svg>
          ),
          gradient: "from-red-500 to-rose-600",
        },
        {
          id: "partnershipbanners",
          label: "Partnership Banners",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          ),
          gradient: "from-rose-600 to-red-600",
        },
        {
          id: "notification",
          label: "Notifications",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V4a2 2 0 10-4 0v1.341C8.67 6.165 8 7.388 8 9v5.159c0 .538-.214 1.055-.595 1.436L6 17h5m4 0v1a3 3 0 11-6 0v-1h6z" />
            </svg>
          ),
          gradient: "from-red-500 to-orange-600",
        },
        {
          id: "terms",
          label: "Terms & Conditions",
          icon: (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 2v4a1 1 0 001 1h4" />
            </svg>
          ),
          gradient: "from-rose-600 to-red-700",
        },
      ],
    },
  ];

  const sidebarItems = sidebarSections.flatMap((s) => s.items);

  const StatCard = ({ title, value, icon, gradient, change }: any) => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow duration-300">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600 mb-1">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
          {change && (
            <p className="text-sm text-green-600 font-medium mt-1">
              ↑ {change}% from last month
            </p>
          )}
        </div>
        <div className={`p-3 rounded-xl bg-gradient-to-br ${gradient} shadow-sm`}>
          {icon}
        </div>
      </div>
    </div>
  );
  export {
    AdminSelect,
    UserCard,
    BookingCard,
    SpaceCard,
    GridView,
    UserListView,
    BookingListView,
    SpaceListView,
    Pagination,
    GridSkeleton,
    TableSkeleton,
    BookingSkeleton,
    SpaceSkeleton,
    UserEditModal,
    BookingEditModal,
    SpaceEditModal,
    sidebarItems,
    sidebarSections,
    StatCard,
  };