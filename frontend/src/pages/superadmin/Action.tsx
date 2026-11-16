import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function Action() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<"approve" | "reject" | null>(null);

  const fetchSuspiciousUsers = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/fetch-suspicious-user");
      setUsers(res.data?.users || []);
    } catch (err) {
      console.error("Error fetching suspicious users:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuspiciousUsers();
  }, []);

  const handleApprove = async (id: string) => {
    if (!window.confirm("Are you sure you want to approve this disable request? The user account will be restricted.")) {
      return;
    }
    setProcessingId(id);
    setActionType("approve");
    try {
      await api.post(`/admin/users/${id}/approve-disable`);
      alert("User disable request approved successfully.");
      await fetchSuspiciousUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to approve disable request. (Super Admin access required)");
    } finally {
      setProcessingId(null);
      setActionType(null);
    }
  };

  const handleReject = async (id: string) => {
    if (!window.confirm("Are you sure you want to dismiss/reject this disable request?")) {
      return;
    }
    setProcessingId(id);
    setActionType("reject");
    try {
      await api.post(`/admin/users/${id}/reject-disable`);
      alert("User disable request rejected.");
      await fetchSuspiciousUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to reject disable request. (Super Admin access required)");
    } finally {
      setProcessingId(null);
      setActionType(null);
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return "U";
    return name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shadow-sm shadow-rose-500/20 shrink-0">
            {/* Shield Alert SVG Icon */}
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v3m0 3h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Suspicious User Actions
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200/80">
                {users.length} {users.length === 1 ? "Report" : "Reports"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Review flagged security reports and pending user restriction requests.
            </p>
          </div>
        </div>

        <button
          onClick={fetchSuspiciousUsers}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 disabled:opacity-50 rounded-xl transition-all cursor-pointer self-start sm:self-auto"
        >
          <svg className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Main Content Area */}
      {loading ? (
        /* Flicker-Shimmer Skeleton List */
        <div className="space-y-4">
          <style>{`
            @keyframes shimmerWave {
              0% { transform: translateX(-100%); }
              100% { transform: translateX(100%); }
            }
            .suspicious-shimmer {
              position: relative;
              overflow: hidden;
              background-color: #f1f5f9;
            }
            .suspicious-shimmer::after {
              position: absolute;
              top: 0; right: 0; bottom: 0; left: 0;
              transform: translateX(-100%);
              background-image: linear-gradient(
                90deg,
                rgba(255, 255, 255, 0) 0,
                rgba(255, 255, 255, 0.65) 50%,
                rgba(255, 255, 255, 0) 100%
              );
              animation: shimmerWave 1.4s infinite;
              content: '';
            }
          `}</style>
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl suspicious-shimmer shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="w-44 h-4 rounded suspicious-shimmer" />
                  <div className="w-32 h-3 rounded suspicious-shimmer" />
                </div>
                <div className="w-28 h-6 rounded-full suspicious-shimmer" />
              </div>
              <div className="w-full h-16 rounded-xl suspicious-shimmer" />
              <div className="flex gap-3 pt-2">
                <div className="w-32 h-9 rounded-xl suspicious-shimmer" />
                <div className="w-32 h-9 rounded-xl suspicious-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : users.length === 0 ? (
        /* Enhanced Empty State - "No Suspicious Activity" */
        <div className="bg-white rounded-2xl border border-slate-200/90 p-12 sm:p-16 text-center shadow-xs">
          <div className="w-20 h-20 mx-auto mb-5 bg-emerald-50 border border-emerald-100 rounded-3xl flex items-center justify-center shadow-xs ring-8 ring-emerald-50/60">
            {/* Shield Check SVG Icon */}
            <svg
              className="w-10 h-10 text-emerald-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">
            No Suspicious Activity
          </h2>
          <p className="text-slate-500 text-sm max-w-md mx-auto mt-2 leading-relaxed">
            All user accounts are currently operating smoothly. There are no pending flags, restriction requests, or reported violations.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            System Monitoring Active
          </div>
        </div>
      ) : (
        /* Box List Format */
        <div className="space-y-4">
          {users.map((user) => {
            const isProcessingThis = processingId === user._id;
            const initials = getInitials(user.name);

            return (
              <div
                key={user._id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-all duration-200 p-5 sm:p-6"
              >
                {/* Header row: User Avatar + Info + Badges */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0 select-none">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-bold text-slate-900 truncate">
                          {user.name || "Unknown User"}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600">
                          {user.role || "User"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                        {user.email && (
                          <span className="inline-flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {user.email}
                          </span>
                        )}
                        {user.phone && (
                          <span className="inline-flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                            {user.phone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Suspicious Status Pill */}
                  <div className="self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                      <svg className="w-3.5 h-3.5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      Suspicious Activity
                    </span>
                  </div>
                </div>

                {/* Reason & Meta Box */}
                <div className="mt-4 bg-rose-50/60 border border-rose-100 rounded-xl p-4">
                  <div className="flex items-start gap-2.5">
                    <svg className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-rose-900 uppercase tracking-wider">
                        Reason for Restriction
                      </p>
                      <p className="text-sm font-medium text-rose-950 mt-1 break-words">
                        {user.disableRequest?.reason || "No explicit reason was documented."}
                      </p>
                    </div>
                  </div>

                  {/* Meta Chips */}
                  <div className="mt-3 pt-3 border-t border-rose-200/60 flex items-center gap-4 text-xs text-rose-700 flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Requested: {user.disableRequest?.requestedAt ? new Date(user.disableRequest.requestedAt).toLocaleString() : "N/A"}
                    </span>

                    {user.disableRequest?.disableHours ? (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <svg className="w-3.5 h-3.5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Duration: {user.disableRequest.disableHours}h restriction
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <svg className="w-3.5 h-3.5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        Duration: Permanent
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1.5">
                      Status: <span className="font-semibold capitalize">{user.disableRequest?.status || "Pending"}</span>
                    </span>
                  </div>
                </div>

                {/* Bottom Actions Row */}
                <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    Review carefully before taking action. Approving will suspend user login and active bookings.
                  </p>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      onClick={() => handleReject(user._id)}
                      disabled={isProcessingThis}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isProcessingThis && actionType === "reject" ? (
                        <>
                          <svg className="w-4 h-4 animate-spin text-slate-500" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                          </svg>
                          Rejecting...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          Dismiss / Reject
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => handleApprove(user._id)}
                      disabled={isProcessingThis}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-xs shadow-rose-600/20 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isProcessingThis && actionType === "approve" ? (
                        <>
                          <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                          </svg>
                          Approving...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Approve Restriction
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
