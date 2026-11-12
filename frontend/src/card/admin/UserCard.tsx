import React, { useState, useEffect } from "react";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Shield,
  ShieldOff,
  UserCog,
  XCircle,
} from "lucide-react";
import api from "../../utils/api";

function getInitials(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getRoleLabel(user: any) {
  if (user.isAdmin)   return { label: "Admin",   cls: "bg-red-50 text-red-700 ring-1 ring-red-200" };
  if (user.isCaptain) return { label: "Captain", cls: "bg-orange-50 text-orange-700 ring-1 ring-orange-200" };
  return               { label: "User",          cls: "bg-gray-100 text-gray-600 ring-1 ring-gray-200" };
}

const KYC_BADGE: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  submitted: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  rejected:  "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  pending:   "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
};
const KYC_LABEL: Record<string, string> = {
  approved: "KYC ✓",
  submitted: "KYC Submitted",
  rejected:  "KYC Rejected",
  pending:   "KYC Pending",
};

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
  const role = getRoleLabel(user);
  const kycCls   = user.kycStatus ? KYC_BADGE[user.kycStatus]  : null;
  const kycLabel = user.kycStatus ? KYC_LABEL[user.kycStatus]  : null;
  const location = [user.kycData?.city, user.kycData?.state].filter(Boolean).join(", ") || user.region || "";
  const reqStatus = user.disableRequest?.status;
  const joinedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "N/A";

  return (
    <div
      className={`group flex flex-col bg-white rounded-2xl border transition-all duration-200 overflow-hidden ${
        selected
          ? "border-red-400 ring-2 ring-red-200 shadow-sm"
          : "border-gray-200 shadow-sm hover:shadow-md hover:border-red-200"
      }`}
    >
      {/* Brand accent stripe — always red/rose to match the app theme */}
      <div className="h-1 w-full bg-gradient-to-r from-red-600 to-rose-500" />

      <div className="p-5 flex flex-col flex-1 gap-4">

        {/* ── Header ── */}
        <div className="flex items-start gap-3">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-red-600 to-rose-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
              {getInitials(user.name)}
            </div>
            <span
              title={user.isActive ? "Active" : "Disabled"}
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                user.isActive ? "bg-emerald-500" : "bg-gray-400"
              }`}
            />
          </div>

          {/* Name / email */}
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-sm text-gray-900 leading-snug truncate" title={user.name || "Unknown"}>
              {user.name || "Unknown"}
            </h3>
            <p className="text-xs text-gray-500 truncate mt-0.5" title={user.email}>
              {user.email || "—"}
            </p>
          </div>

          {/* Checkbox */}
          <input
            type="checkbox"
            checked={!!selected}
            onChange={onSelect}
            aria-label={`Select ${user.name || user.email || "user"}`}
            className="mt-0.5 w-4 h-4 shrink-0 text-red-600 border-gray-300 rounded focus:ring-red-500 cursor-pointer accent-red-600"
          />
        </div>

        {/* ── Badge Row ── */}
        <div className="flex flex-wrap gap-1.5">
          {/* Account status */}
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ring-1 ${
            user.isActive
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-gray-100 text-gray-500 ring-gray-200"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${user.isActive ? "bg-emerald-500" : "bg-gray-400"}`} />
            {user.isActive ? "Active" : "Disabled"}
          </span>

          {/* Role */}
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${role.cls}`}>
            {role.label}
          </span>

          {/* Police */}
          {user.isPolice && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-orange-50 text-orange-700 ring-1 ring-orange-200">
              <Shield className="w-3 h-3" />
              Police
            </span>
          )}

          {/* KYC */}
          {kycCls && kycLabel && (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${kycCls}`}>
              {kycLabel}
            </span>
          )}
        </div>

        {/* ── Info Panel ── */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2">
          {/* Phone row */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 shrink-0">
              <Phone className="w-3.5 h-3.5 text-red-400" />
              Phone
            </span>
            <span className={`text-xs truncate font-medium ${user.phone ? "text-gray-800" : "text-gray-400 italic"}`}>
              {user.phone || "Not provided"}
            </span>
          </div>

          {/* Location row */}
          {location && (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 shrink-0">
                <MapPin className="w-3.5 h-3.5 text-red-400" />
                Location
              </span>
              <span className="text-xs font-medium text-gray-800 truncate" title={location}>
                {location}
              </span>
            </div>
          )}

          {/* Verification pills */}
          <div className="flex gap-2 pt-1 border-t border-gray-100">
            <div className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
              user.isVerified
                ? "bg-white border-emerald-200 text-emerald-700"
                : "bg-white border-gray-200 text-gray-400"
            }`}>
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3" />
                Email
              </span>
              {user.isVerified
                ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                : <XCircle     className="w-3.5 h-3.5 text-gray-300" />}
            </div>

            <div className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
              user.phoneVerified
                ? "bg-white border-emerald-200 text-emerald-700"
                : "bg-white border-gray-200 text-gray-400"
            }`}>
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3 h-3" />
                Phone
              </span>
              {user.phoneVerified
                ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                : <XCircle     className="w-3.5 h-3.5 text-gray-300" />}
            </div>
          </div>
        </div>

        {/* Reject notice */}
        {reqStatus === "rejected" && (
          <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
            Disable request rejected by Super Admin
          </p>
        )}

        {/* ── Action Buttons ── */}
        <div className="mt-auto flex flex-wrap gap-2">
          {/* Edit — primary brand button */}
          <button
            onClick={() => onEdit(user)}
            className="flex-1 min-w-[64px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-red-600 to-rose-500 hover:from-red-700 hover:to-rose-600 text-white text-xs font-semibold shadow-sm transition-all"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </button>

          {/* Phone verify/unverify */}
          {user.phone && onUnverifyPhone && user.phoneVerified && (
            <button
              onClick={() => onUnverifyPhone(user._id)}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 text-xs font-medium transition-colors"
            >
              <XCircle className="w-3.5 h-3.5" />
              Unverify
            </button>
          )}
          {user.phone && onVerifyPhone && !user.phoneVerified && (
            <button
              onClick={() => onVerifyPhone(user._id)}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verify
            </button>
          )}

          {/* Police toggle */}
          {onTogglePolice && (
            <button
              onClick={() => onTogglePolice(user._id, !user.isPolice)}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                user.isPolice
                  ? "border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700"
                  : "border-gray-200 bg-white hover:bg-gray-50 text-gray-600"
              }`}
            >
              {user.isPolice
                ? <><ShieldOff className="w-3.5 h-3.5" />Remove Police</>
                : <><Shield    className="w-3.5 h-3.5" />Make Police</>}
            </button>
          )}

          {/* Disable / enable / pending */}
          {(() => {
            if (reqStatus === "pending") return (
              <span className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium">
                <Clock className="w-3.5 h-3.5" />
                Pending
              </span>
            );
            if (reqStatus === "rejected" && onDisable) return (
              <button
                onClick={() => onDisable(user)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            );
            if (user.isActive && onDisable) return (
              <button
                onClick={() => onDisable(user)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />
                Disable
              </button>
            );
            if (!user.isActive && onEnable) return (
              <button
                onClick={() => onEnable(user._id)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Enable
              </button>
            );
            return null;
          })()}
        </div>

        {/* ── Footer ── */}
        <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] text-gray-400">
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3 text-red-300" />
            {joinedDate}
          </span>
          {user._id && (
            <span className="font-mono text-[10px] text-gray-300">#{String(user._id).slice(-6)}</span>
          )}
        </div>

      </div>
    </div>
  );
};

    const BookingCard = ({ booking, onEdit, selected, onSelect }: any) => {
      const status = (booking.status || "").toLowerCase();
      return (
        <div className={`bg-white rounded-xl border-2 transition-all duration-300 hover:shadow-lg ${
          selected ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"
        }`}>
          <div className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-gray-900">{booking.parkingSpace?.title || "Unknown Space"}</h3>
                <p className="text-sm text-gray-500">{booking.user?.name || "Unknown User"}</p>
              </div>
              <input
                type="checkbox"
                checked={!!selected}
                onChange={onSelect}
                className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
              />
            </div>
  
            <div className="space-y-3 mb-4">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Date & Time:</span>
                <span className="font-medium">
                  {booking.startTime ? new Date(booking.startTime).toLocaleString() : "N/A"}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Amount:</span>
                <span className="font-medium text-green-600">${booking.totalPrice || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Status:</span>
                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                  status === "confirmed" ? "bg-green-100 text-green-800" :
                  status === "pending" ? "bg-yellow-100 text-yellow-800" :
                  status === "cancelled" ? "bg-red-100 text-red-800" :
                  "bg-gray-100 text-gray-800"
                }`}>
                  {booking.status}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Location:</span>
                <span className="font-medium">{booking.parkingSpace?.address?.city || "No location"}</span>
              </div>
            </div>
  
            <div className="flex items-center justify-between">
              <button
                onClick={() => onEdit(booking)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                Edit Booking
              </button>
              <span className="text-xs text-gray-400">
                {booking.createdAt ? new Date(booking.createdAt).toLocaleDateString() : "N/A"}
              </span>
            </div>
          </div>
        </div>
      );
    };
  
    const SpaceCard = ({ space, onEdit, selected, onSelect }: any) => {
      const status = (space.status || "").toLowerCase();
      return (
        <div className={`bg-white rounded-xl border-2 transition-all duration-300 hover:shadow-lg ${
          selected ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-gray-300"
        }`}>
          <div className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-gray-900">{space.title || "Untitled Space"}</h3>
                <p className="text-sm text-gray-500">{space.owner?.name || "Unknown Owner"}</p>
                {space.parkingId && (
                  <span className="inline-block mt-1 font-mono text-[11px] font-semibold text-gray-500 bg-gray-100 border border-gray-200 rounded px-1.5 py-0.5">
                    {space.parkingId}
                  </span>
                )}
              </div>
              <input
                type="checkbox"
                checked={!!selected}
                onChange={onSelect}
                className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
              />
            </div>
  
            <div className="space-y-3 mb-4">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Price/Hour:</span>
                <span className="font-medium text-green-600">${space.pricePerHour || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Status:</span>
                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                  status === "active" ? "bg-green-100 text-green-800" :
                  status === "pending" ? "bg-yellow-100 text-yellow-800" :
                  "bg-red-100 text-red-800"
                }`}>
                  {space.status}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Location:</span>
                <span className="font-medium text-right">
                  {space.address?.city || "No city"}
                  {space.address?.state && `, ${space.address.state}`}
                </span>
              </div>
              <div className="text-sm text-gray-600">
                {space.description || "No description available"}
              </div>
            </div>
  
            <div className="flex items-center justify-between">
              <button
                onClick={() => onEdit(space)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                Edit Space
              </button>
              <span className="text-xs text-gray-400">
                {space.createdAt ? new Date(space.createdAt).toLocaleDateString() : "N/A"}
              </span>
            </div>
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

    // pagination
  const Pagination = ({ page, totalPages, setPage }: any) => {
  if (totalPages <= 1) return null;

  const pages = [];

  for (let i = 1; i <= totalPages; i++) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= page - 2 && i <= page + 2)
    ) {
      pages.push(i);
    } else if (i === page - 3 || i === page + 3) {
      pages.push("...");
    }
  }

  return (
    <div className="flex items-center justify-center mt-8 gap-2 flex-wrap">
      
      {/* Prev */}
      <button
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
        className={`px-4 py-2 rounded-lg border ${
          page === 1
            ? "bg-gray-100 text-gray-400"
            : "bg-white hover:bg-gray-100"
        }`}
      >
        Prev
      </button>

      {/* Page Numbers */}
      {pages.map((p, index) =>
        p === "..." ? (
          <span key={index} className="px-2 text-gray-500">...</span>
        ) : (
          <button
            key={p}
            onClick={() => setPage(p)}
            className={`px-4 py-2 rounded-lg border ${
              page === p
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white hover:bg-gray-100"
            }`}
          >
            {p}
          </button>
        )
      )}

      {/* Next */}
      <button
        disabled={page === totalPages}
        onClick={() => setPage(page + 1)}
        className={`px-4 py-2 rounded-lg border ${
          page === totalPages
            ? "bg-gray-100 text-gray-400"
            : "bg-white hover:bg-gray-100"
        }`}
      >
        Next
      </button>
    </div>
  );
};

  const UserEditModal = ({ user, onClose, onSave }: any) => {
    const [formData, setFormData] = useState<any>(user || {});
    const [hasChanges, setHasChanges] = useState(false);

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
      try {
        await api.put(`/admin/users/${user._id}`, formData);
        alert("User updated successfully");
        onSave();
        onClose();
      } catch (err) {
        console.error("Error updating user:", err);
        alert("Failed to update user");
      }
    };

    const handleDelete = async () => {
      if (window.confirm("Are you sure you want to delete this user?")) {
        try {
          await api.delete(`/admin/users/${user._id}`);
          alert("User deleted successfully");
          onSave();
          onClose();
        } catch (err) {
          console.error("Error deleting user:", err);
          alert("Failed to delete user");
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
                Delete User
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
        try {
          await api.put(`/admin/bookings/${booking._id}`, formData);
          alert("Booking updated successfully");
          onSave();
          onClose();
        } catch (err) {
          console.error("Error updating booking:", err);
          alert("Failed to update booking");
        }
      };
  
      const handleDelete = async () => {
        if (window.confirm("Are you sure you want to delete this booking?")) {
          try {
            await api.delete(`/admin/bookings/${booking._id}`);
            alert("Booking deleted successfully");
            onSave();
            onClose();
          } catch (err) {
            console.error("Error deleting booking:", err);
            alert("Failed to delete booking");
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

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!hasChanges) return alert("No changes to save");

    try {
      await api.put(`/admin/parkingspaces/${space._id}`, formData);
      alert("Updated successfully");
      onSave();
      onClose();
    } catch {
      alert("Update failed");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this parking space?")) return;
    try {
      await api.delete(`/admin/parkingspaces/${space._id}`);
      alert("Deleted successfully");
      onSave();
      onClose();
    } catch {
      alert("Delete failed");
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
        { id: "dashboard", label: "Dashboard", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>), gradient: "from-red-600 to-rose-700" },
      ],
    },
    {
      section: "User Management",
      items: [
        { id: "users", label: "Users", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" /></svg>), gradient: "from-red-500 to-rose-600" },
        { id: "customercare", label: "Manage Customer Care", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>), gradient: "from-blue-600 to-indigo-600" },
        { id: "captains", label: "Captains", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>), gradient: "from-rose-500 to-red-600" },
        { id: "makecaptain", label: "Make Captain", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>), gradient: "from-amber-600 to-red-600" },
      ],
    },
    {
      section: "Operations",
      items: [
        { id: "bookings", label: "Bookings", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-red-600 to-orange-600" },
        { id: "parkingspaces", label: "Parking Spaces", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>), gradient: "from-rose-600 to-pink-600" },
        { id: "vehicletracker", label: "Vehicle Tracker", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>), gradient: "from-red-600 to-rose-600" },
        { id: "action", label: "Suspicious Actions", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>), gradient: "from-red-500 to-rose-700" },
      ],
    },
    {
      section: "Finance",
      items: [
        { id: "statepricing", label: "State Pricing", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>), gradient: "from-red-600 to-emerald-600" },
        { id: "coupon", label: "Coupons", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>), gradient: "from-rose-500 to-red-600" },
        { id: "paymentdetail", label: "Payment Details", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>), gradient: "from-rose-600 to-red-700" },
        { id: "partners", label: "API Partners", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-red-600 to-rose-700" },
      ],
    },
    {
      section: "Content & System",
      items: [
        { id: "banners", label: "App Banners", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-red-500 to-rose-600" },
        { id: "partnershipbanners", label: "Partnership Banners", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>), gradient: "from-rose-600 to-red-600" },
        { id: "notification", label: "Notifications", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V4a2 2 0 10-4 0v1.341C8.67 6.165 8 7.388 8 9v5.159c0 .538-.214 1.055-.595 1.436L6 17h5m4 0v1a3 3 0 11-6 0v-1h6z" /></svg>), gradient: "from-red-500 to-orange-600" },
        { id: "terms", label: "Terms & Conditions", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>), gradient: "from-rose-600 to-red-700" },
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
  export  {AdminSelect, UserCard, BookingCard, SpaceCard, GridView, Pagination, UserEditModal,BookingEditModal, SpaceEditModal, sidebarItems, sidebarSections, StatCard }