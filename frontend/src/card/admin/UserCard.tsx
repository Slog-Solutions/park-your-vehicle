import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { 
  User, Mail, Phone, Shield, ShieldCheck, CheckCircle2, XCircle, 
  Trash2, Edit, Calendar, DollarSign, MapPin, Clock, Info, Sparkles,
  Car, Compass, Check
} from 'lucide-react';

// ==========================================
// 1. STAT CARD
// ==========================================
const StatCard = ({ title, value, icon, gradient, change }: any) => (
  <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-white/50 dark:bg-slate-900/40 p-6 shadow-xl backdrop-blur-md transition-all duration-300 hover:border-slate-350 dark:hover:border-slate-800 hover:-translate-y-1">
    <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-rose-500/5 dark:bg-white/5 rounded-full blur-xl" />
    <div className="flex items-center justify-between relative z-10">
      <div>
        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5">{title}</p>
        <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">{value}</p>
        {change && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-2 flex items-center gap-1">
            <span>↑ {change}%</span>
            <span className="text-slate-400 dark:text-slate-500 font-normal text-[10px]">vs last month</span>
          </p>
        )}
      </div>
      <div className={`p-4 rounded-2xl bg-gradient-to-br ${gradient} shadow-lg text-white`}>
        {icon}
      </div>
    </div>
  </div>
);

// ==========================================
// 2. USER CARD
// ==========================================
const UserCard = ({ 
  user, 
  onEdit, 
  selected, 
  onSelect, 
  onDisable,
  handleVerifyPhone,
  handleUnverifyPhone,
  handleEnableUser
}: any) => {
  const isPending = user.disableRequest?.status === 'pending';
  const isRejected = user.disableRequest?.status === 'rejected';

  // Fallback handlers if they aren't globally bound
  const onVerifyPhone = handleVerifyPhone || (async (id: string) => {
    try {
      await api.put(`/admin/users/${id}`, { phoneVerified: true });
      alert("Phone marked as verified.");
      window.location.reload();
    } catch {
      alert("Failed to verify phone");
    }
  });

  const onUnverifyPhone = handleUnverifyPhone || (async (id: string) => {
    try {
      await api.put(`/admin/users/${id}`, { phoneVerified: false });
      alert("Phone marked as unverified.");
      window.location.reload();
    } catch {
      alert("Failed to unverify phone");
    }
  });

  const onEnableUser = handleEnableUser || (async (id: string) => {
    try {
      await api.put(`/admin/users/${id}`, { isActive: true });
      alert("User enabled successfully");
      window.location.reload();
    } catch {
      alert("Failed to enable user");
    }
  });

  return (
    <div className={`relative overflow-hidden rounded-3xl border transition-all duration-300 backdrop-blur-md p-6 ${
      selected 
        ? "border-rose-500 bg-rose-500/5 shadow-[0_0_20px_rgba(239,68,68,0.06)]" 
        : "border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/35 hover:border-slate-350 dark:hover:border-white/20 hover:bg-white dark:hover:bg-slate-900/50"
    }`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-extrabold text-lg shadow-md">
            {(user.name || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <h3 className="font-extrabold text-slate-800 dark:text-white text-base flex items-center gap-1.5">
              {user.name || "Unknown"}
              {user.isAdmin && (
                <span className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  Admin
                </span>
              )}
            </h3>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 line-clamp-1 flex items-center gap-1">
              <Mail className="w-3 h-3 text-slate-400 dark:text-slate-500" />
              {user.email}
            </p>
          </div>
        </div>

        <input
          type="checkbox"
          checked={!!selected}
          onChange={onSelect}
          className="w-5 h-5 rounded-lg border-slate-300 dark:border-white/20 bg-white dark:bg-slate-950 text-rose-500 focus:ring-rose-500/30 transition cursor-pointer"
        />
      </div>

      {/* Info Grid */}
      <div className="grid grid-cols-2 gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/30 rounded-2xl p-4 mb-5 border border-slate-100 dark:border-white/5">
        <div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">Phone</span>
          <p className="font-bold text-slate-800 dark:text-white flex items-center gap-1">
            <Phone className="w-3.5 h-3.5 text-slate-400" />
            {user.phone || "—"}
          </p>
        </div>

        <div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">KYC Status</span>
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
            user.kycStatus === 'approved' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" :
            user.kycStatus === 'submitted' ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" :
            user.kycStatus === 'rejected' ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" :
            "bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20"
          }`}>
            {user.kycStatus || 'pending'}
          </span>
        </div>

        <div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">Email Verified</span>
          <span className={`flex items-center gap-1 text-[11px] ${user.isVerified ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
            {user.isVerified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {user.isVerified ? "Verified" : "Pending"}
          </span>
        </div>

        <div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">Phone Verified</span>
          <span className={`flex items-center gap-1 text-[11px] ${user.phoneVerified ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
            {user.phoneVerified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {user.phoneVerified ? "Verified" : "Pending"}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onEdit(user)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition"
            >
              <Edit className="w-3.5 h-3.5" />
              Edit
            </button>

            {user.phone && (
              user.phoneVerified ? (
                <button
                  onClick={() => onUnverifyPhone(user._id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition"
                >
                  Unverify
                </button>
              ) : (
                <button
                  onClick={() => onVerifyPhone(user._id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition"
                >
                  Verify
                </button>
              )
            )}
          </div>

          <div>
            {isPending && (
              <span className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                Pending Approval
              </span>
            )}

            {isRejected && (
              <button
                onClick={() => onDisable(user)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition"
              >
                Disable Again
              </button>
            )}

            {!isPending && !isRejected && (
              user.isActive ? (
                <button
                  onClick={() => onDisable(user)}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-md shadow-rose-600/10"
                >
                  Disable
                </button>
              ) : (
                <button
                  onClick={() => onEnableUser(user._id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md shadow-emerald-600/10"
                >
                  Enable
                </button>
              )
            )}
          </div>
        </div>

        {/* Footer Meta */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/5 text-[10px] text-slate-400 dark:text-slate-500 font-bold">
          <div className="flex items-center gap-1.5">
            <span>Status:</span>
            <span className={`px-2 py-0.5 rounded-full border ${
              user.isActive 
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" 
                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
            }`}>
              {user.isActive ? "Active" : "Disabled"}
            </span>
          </div>

          <span>
            Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "N/A"}
          </span>
        </div>

        {isRejected && (
          <p className="text-[11px] font-semibold text-rose-500 dark:text-rose-400 mt-1">
            * Disabling request was rejected by Super Admin.
          </p>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 3. BOOKING CARD
// ==========================================
const BookingCard = ({ booking, onEdit, selected, onSelect }: any) => {
  const status = (booking.status || "").toLowerCase();
  return (
    <div className={`relative overflow-hidden rounded-3xl border transition-all duration-300 backdrop-blur-md p-6 ${
      selected 
        ? "border-rose-500 bg-rose-500/5 shadow-[0_0_20px_rgba(239,68,68,0.06)]" 
        : "border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/35 hover:border-slate-350 dark:hover:border-white/20 hover:bg-white dark:hover:bg-slate-900/50"
    }`}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-extrabold text-slate-855 dark:text-white text-base leading-snug line-clamp-1">
            {booking.parkingSpace?.title || "Untitled Parking"}
          </h3>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
            <User className="w-3 h-3 text-slate-400" />
            {booking.user?.name || "Unknown Driver"}
          </p>
        </div>
        <input
          type="checkbox"
          checked={!!selected}
          onChange={onSelect}
          className="w-5 h-5 rounded-lg border-slate-300 dark:border-white/20 bg-white dark:bg-slate-950 text-rose-500 focus:ring-rose-500/30 transition cursor-pointer"
        />
      </div>

      <div className="space-y-3 font-semibold text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/30 rounded-2xl p-4 mb-5 border border-slate-100 dark:border-white/5">
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Date & Time</span>
          <span className="text-slate-800 dark:text-white font-bold flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {booking.startTime ? new Date(booking.startTime).toLocaleString([], {month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit'}) : "N/A"}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Amount Paid</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">
            ₹{booking.totalPrice || 0}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Status</span>
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border capitalize ${
            status === 'confirmed' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" :
            status === 'completed' ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" :
            status === 'pending' ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" :
            status === 'cancelled' ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" :
            "bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20"
          }`}>
            {booking.status}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Location</span>
          <span className="text-slate-800 dark:text-white font-bold flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            {booking.parkingSpace?.address?.city || "No City"}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5">
        <button
          onClick={() => onEdit(booking)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit Booking
        </button>
        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">
          Created {booking.createdAt ? new Date(booking.createdAt).toLocaleDateString() : "N/A"}
        </span>
      </div>
    </div>
  );
};

// ==========================================
// 4. SPACE CARD
// ==========================================
const SpaceCard = ({ space, onEdit, selected, onSelect }: any) => {
  const status = (space.status || "").toLowerCase();
  return (
    <div className={`relative overflow-hidden rounded-3xl border transition-all duration-300 backdrop-blur-md p-6 ${
      selected 
        ? "border-rose-500 bg-rose-500/5 shadow-[0_0_20px_rgba(239,68,68,0.06)]" 
        : "border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/35 hover:border-slate-350 dark:hover:border-white/20 hover:bg-white dark:hover:bg-slate-900/50"
    }`}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-extrabold text-slate-855 dark:text-white text-base leading-snug line-clamp-1">
            {space.title || "Untitled Space"}
          </h3>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
            <User className="w-3 h-3 text-slate-400" />
            {space.owner?.name || "Unknown Provider"}
          </p>
        </div>
        <input
          type="checkbox"
          checked={!!selected}
          onChange={onSelect}
          className="w-5 h-5 rounded-lg border-slate-300 dark:border-white/20 bg-white dark:bg-slate-950 text-rose-500 focus:ring-rose-500/30 transition cursor-pointer"
        />
      </div>

      <div className="space-y-3 font-semibold text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/30 rounded-2xl p-4 mb-5 border border-slate-100 dark:border-white/5">
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Price / Hour</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">
            ₹{space.pricePerHour || 0}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Status</span>
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border capitalize ${
            status === 'active' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" :
            status === 'pending' ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" :
            status === 'submitted' ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" :
            "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
          }`}>
            {space.status}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400 dark:text-slate-500">Location</span>
          <span className="text-slate-800 dark:text-white font-bold flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            {space.address?.city || "No City"}{space.address?.state ? `, ${space.address.state}` : ""}
          </span>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] font-medium text-slate-500 dark:text-slate-400 line-clamp-2">
          {space.description || "No description provided."}
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5">
        <button
          onClick={() => onEdit(space)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit Space
        </button>
        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">
          Created {space.createdAt ? new Date(space.createdAt).toLocaleDateString() : "N/A"}
        </span>
      </div>
    </div>
  );
};

// ==========================================
// 5. GRID VIEW WRAPPER
// ==========================================
const GridView = ({ data, cardComponent, selectedItems, toggleSelection, onEdit, emptyMessage, onDisable, handleVerifyPhone, handleUnverifyPhone, handleEnableUser }: any) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
    {data.length === 0 ? (
      <div className="col-span-full text-center py-16 border-2 border-dashed border-slate-200 dark:border-white/15 rounded-3xl bg-slate-100/50 dark:bg-slate-900/10">
        <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 dark:bg-white/5 rounded-2xl flex items-center justify-center text-slate-400 dark:text-slate-550 border border-slate-200 dark:border-white/10">
          <Info className="w-8 h-8" />
        </div>
        <p className="text-slate-500 dark:text-slate-400 text-base font-semibold">{emptyMessage}</p>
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
        handleVerifyPhone,
        handleUnverifyPhone,
        handleEnableUser
      }))
    )}
  </div>
);

// ==========================================
// 6. PAGINATION
// ==========================================
const Pagination = ({ page, totalPages, setPage }: any) => {
  if (totalPages <= 1) return null;

  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= page - 2 && i <= page + 2)) {
      pages.push(i);
    } else if (i === page - 3 || i === page + 3) {
      pages.push("...");
    }
  }

  return (
    <div className="flex items-center justify-center mt-8 gap-2 flex-wrap pb-8">
      <button
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
        className={`px-4 py-2 text-xs font-bold rounded-xl border transition ${
          page === 1
            ? "border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed"
            : "border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-900/70"
        }`}
      >
        Prev
      </button>

      {pages.map((p, index) =>
        p === "..." ? (
          <span key={index} className="px-2 text-slate-400 dark:text-slate-500 font-bold">...</span>
        ) : (
          <button
            key={p}
            onClick={() => setPage(p)}
            className={`w-9 h-9 flex items-center justify-center text-xs font-extrabold rounded-xl border transition ${
              page === p
                ? "bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-500/20"
                : "border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/70"
            }`}
          >
            {p}
          </button>
        )
      )}

      <button
        disabled={page === totalPages}
        onClick={() => setPage(page + 1)}
        className={`px-4 py-2 text-xs font-bold rounded-xl border transition ${
          page === totalPages
            ? "border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed"
            : "border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-900/70"
        }`}
      >
        Next
      </button>
    </div>
  );
};

// ==========================================
// 7. EDIT MODAL: USER
// ==========================================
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
    if (window.confirm("Are you sure you want to delete this user? This action cannot be undone.")) {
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
    <div className="fixed inset-0 bg-slate-950/60 dark:bg-slate-955/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="glass-modal rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/90 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl relative">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between bg-slate-50 dark:bg-slate-950/30">
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-rose-500 animate-pulse" />
              Edit Profile
            </h3>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Manage user attributes, roles, and status tags.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition">
            ✕
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Name</label>
              <input
                name="name"
                value={formData.name || ""}
                onChange={handleChange}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Email</label>
              <input
                name="email"
                value={formData.email || ""}
                onChange={handleChange}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Phone</label>
              <input
                name="phone"
                value={formData.phone || ""}
                onChange={handleChange}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Phone Verified</label>
              <select
                value={formData.phoneVerified ? "true" : "false"}
                onChange={(e) => handleDropdownChange("phoneVerified", e.target.value === "true")}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              >
                <option value="true" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Verified</option>
                <option value="false" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Not Verified</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Email Verification</label>
              <select
                value={formData.isVerified ? "true" : "false"}
                onChange={(e) => handleDropdownChange("isVerified", e.target.value === "true")}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              >
                <option value="true" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Verified</option>
                <option value="false" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Not Verified</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">KYC Status</label>
              <select
                value={formData.kycStatus || "pending"}
                onChange={(e) => handleDropdownChange("kycStatus", e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              >
                <option value="pending" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Pending KYC</option>
                <option value="submitted" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Submitted KYC</option>
                <option value="approved" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Approved KYC</option>
                <option value="rejected" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Rejected KYC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Is Captain</label>
              <select
                value={formData.isCaptain ? "true" : "false"}
                onChange={(e) => handleDropdownChange("isCaptain", e.target.value === "true")}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              >
                <option value="true" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Yes</option>
                <option value="false" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">No</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Region</label>
              <input
                name="region"
                value={formData.region || ""}
                onChange={handleChange}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Captain Areas (comma separated)</label>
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
              className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
            />
          </div>

          <div className="flex space-x-4 pt-6 border-t border-slate-100 dark:border-white/5">
            <button
              type="submit"
              disabled={!hasChanges}
              className={`flex-1 py-3 px-6 rounded-2xl font-bold transition text-sm ${
                hasChanges
                  ? "bg-rose-600 text-white hover:bg-rose-700 shadow-lg shadow-rose-600/10 active:scale-[0.98]"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-100 dark:border-white/5"
              }`}
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex-1 bg-rose-500/10 dark:bg-rose-955/30 hover:bg-rose-500/20 dark:hover:bg-rose-955/50 border border-rose-500/30 text-rose-500 dark:text-rose-400 py-3 px-6 rounded-2xl font-bold transition text-sm"
            >
              Delete User
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 8. EDIT MODAL: BOOKING
// ==========================================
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
    if (window.confirm("Delete this booking permanently?")) {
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

  const toDateTimeLocal = (val: any) => {
    if (!val) return "";
    try {
      const dt = new Date(val);
      if (isNaN(dt.getTime())) return "";
      const offset = dt.getTimezoneOffset();
      const local = new Date(dt.getTime() - (offset * 60000));
      return local.toISOString().slice(0, 16);
    } catch {
      return "";
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-955/60 dark:bg-slate-955/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="glass-modal rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/90 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl relative">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between bg-slate-50 dark:bg-slate-950/30">
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-rose-500" />
              Edit Booking
            </h3>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Adjust booking dates, status tags, and payments.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition">
            ✕
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 mb-2">Start Time</label>
              <input
                name="startTime"
                type="datetime-local"
                value={toDateTimeLocal(formData.startTime)}
                onChange={(e) => {
                  setFormData({ ...formData, startTime: e.target.value });
                  setHasChanges(true);
                }}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 mb-2">End Time</label>
              <input
                name="endTime"
                type="datetime-local"
                value={toDateTimeLocal(formData.endTime)}
                onChange={(e) => {
                  setFormData({ ...formData, endTime: e.target.value });
                  setHasChanges(true);
                }}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 mb-2">Total Price (₹)</label>
              <input
                name="totalPrice"
                type="number"
                value={formData.totalPrice || ""}
                onChange={handleChange}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 mb-2">Status</label>
              <select
                value={formData.status || "pending"}
                onChange={(e) => handleDropdownChange("status", e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              >
                <option value="pending" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Pending</option>
                <option value="confirmed" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Confirmed</option>
                <option value="completed" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Completed</option>
                <option value="cancelled" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="flex space-x-4 pt-6 border-t border-slate-100 dark:border-white/5">
            <button
              type="submit"
              disabled={!hasChanges}
              className={`flex-1 py-3 px-6 rounded-2xl font-bold transition text-sm ${
                hasChanges
                  ? "bg-rose-600 text-white hover:bg-rose-700 shadow-lg shadow-rose-600/10 active:scale-[0.98]"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-100 dark:border-white/5"
              }`}
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex-1 bg-rose-500/10 dark:bg-rose-955/30 hover:bg-rose-500/20 dark:hover:bg-rose-955/50 border border-rose-500/30 text-rose-500 dark:text-rose-400 py-3 px-6 rounded-2xl font-bold transition text-sm"
            >
              Delete Booking
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 9. EDIT MODAL: PARKING SPACE
// ==========================================
const SpaceEditModal = ({ space, onClose, onSave }: any) => {
  const [formData, setFormData] = useState<any>(space || {});
  const [hasChanges, setHasChanges] = useState(false);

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

  const handleChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setHasChanges(true);
  };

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

  const setField = (field: string, val: any) => {
    setFormData({ ...formData, [field]: val });
    setHasChanges(true);
  };

  const updateNested = (parent: string, field: string, value: any) => {
    setFormData((prev: any) => ({
      ...prev,
      [parent]: {
        ...prev[parent],
        [field]: Number(value),
      },
    }));
    setHasChanges(true);
  };

  const updateCoords = (index: number, val: any) => {
    const coords = [...(formData.location?.coordinates || [0, 0])];
    coords[index] = Number(val);
    setFormData({
      ...formData,
      location: { ...formData.location, coordinates: coords }
    });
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
    if (!window.confirm("Delete this parking space? This action is permanent.")) return;
    try {
      await api.delete(`/admin/parkingspaces/${space._id}`);
      alert("Deleted successfully");
      onSave();
      onClose();
    } catch {
      alert("Delete failed");
    }
  };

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

<<<<<<< HEAD
  const updateSlab = (vehicle: string, index: number, field: string, value: any) => {
    const slabs = [...(formData.pricing.hourly[vehicle].slabs || [])];
    slabs[index] = { ...slabs[index], [field]: field === "type" ? value : Number(value) };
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
=======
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
              <select
                value={slab.type}
                onChange={(e) =>
                  updateSlab(vehicle, index, "type", e.target.value)
                }
                className="p-2 border rounded-lg w-full"
              >
                <option value="fixed">Fixed</option>
                <option value="increment">Increment</option>
              </select>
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
>>>>>>> origin/devops
    setHasChanges(true);
  };

  const removeSlab = (vehicle: string, index: number) => {
    const slabs = formData.pricing.hourly[vehicle].slabs.filter((_: any, i: number) => i !== index);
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

  const updatePricing = (path: string, value: any) => {
    const keys = path.split(".");
    let updated = { ...formData };
    let current = updated.pricing;

    keys.forEach((k, i) => {
      if (i === keys.length - 1) {
        current[k] = Number(value);
      } else {
        current[k] = { ...current[k] };
        current = current[k];
      }
    });

    setFormData(updated);
    setHasChanges(true);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 dark:bg-slate-955/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="glass-modal rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/95 w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl relative">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between bg-slate-50 dark:bg-slate-950/30">
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-rose-500" />
              Edit Parking Space
            </h3>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Configure pricing slabs, spots capacity, and address details.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition">
            ✕
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-8">
          
          {/* Basics */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Basic Info</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Input label="Title" name="title" value={formData.title || ""} onChange={handleChange} />
              <Input label="Description" name="description" value={formData.description || ""} onChange={handleChange} />
              <Input label="Base Price / Hour (₹)" name="pricePerHour" type="number" value={formData.pricePerHour || ""} onChange={handleChange} />
              <Input label="Parking Booking Price (₹)" name="priceParking" type="number" value={formData.priceParking || ""} onChange={handleChange} />
              <Input label="Late Fee / Hour (₹)" name="lateFeePerHour" type="number" value={formData.lateFeePerHour || ""} onChange={handleChange} />
              <Input label="Total Spots Count" name="totalSpots" type="number" value={formData.totalSpots || ""} onChange={handleChange} />
              <Input label="Available Spots" name="availableSpots" type="number" value={formData.availableSpots || ""} onChange={handleChange} />
              <Input label="Discount Percentage (%)" name="discount" type="number" value={formData.discount || ""} onChange={handleChange} />
            </div>
          </div>

          {/* Vehicle Spots Details */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Spot Allocations</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                <div key={v} className="bg-slate-50 dark:bg-slate-950/20 rounded-2xl p-4 border border-slate-100 dark:border-white/5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 block capitalize">
                    {v.replace(/([A-Z])/g, ' $1')} Spots
                  </label>
                  <input
                    type="number"
                    value={formData.vehicleSpots?.[v] || 0}
                    onChange={(e) => updateNested("vehicleSpots", v, e.target.value)}
                    className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-sm font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Status & Type */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Status & Timing Rules</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Select label="Listing Status" value={formData.status || "pending"} onChange={(v: any) => setField("status", v)}>
                <option value="pending" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Pending Approval</option>
                <option value="submitted" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Submitted</option>
                <option value="active" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Active</option>
                <option value="inactive" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Inactive</option>
              </Select>
              <Select label="Registration Type" value={formData.registrationType || "permanent"} onChange={(v: any) => setField("registrationType", v)}>
                <option value="permanent" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Permanent Listing</option>
                <option value="duration" className="bg-white dark:bg-slate-900 text-slate-850 dark:text-white">Fixed Duration</option>
              </Select>
            </div>
          </div>

          {/* Address Details */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Address Details</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-955/20 rounded-3xl p-6 border border-slate-100 dark:border-white/5">
              <Input label="Street Address" name="address.street" value={formData.address?.street || ""} onChange={handleNestedChange} />
              <Input label="City" name="address.city" value={formData.address?.city || ""} onChange={handleNestedChange} />
              <Input label="State" name="address.state" value={formData.address?.state || ""} onChange={handleNestedChange} />
              <Input label="Zip Code" name="address.zipCode" value={formData.address?.zipCode || ""} onChange={handleNestedChange} />
            </div>
          </div>

          {/* GPS Coordinates */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">GPS Coordinates (Map Pin)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-955/20 rounded-3xl p-6 border border-slate-100 dark:border-white/5">
              <Input
                label="Latitude"
                type="number"
                step="any"
                value={formData.location?.coordinates?.[1] || ""}
                onChange={(e: any) => updateCoords(1, e.target.value)}
              />
              <Input
                label="Longitude"
                type="number"
                step="any"
                value={formData.location?.coordinates?.[0] || ""}
                onChange={(e: any) => updateCoords(0, e.target.value)}
              />
            </div>
          </div>

          {/* Hourly Pricing Slabs */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Hourly Pricing Slabs</h4>
            {["twoWheeler", "fourWheeler", "heavyWheeler"].map((vehicle) => (
              <div key={vehicle} className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-white/5 rounded-3xl p-6">
                <h5 className="font-bold text-sm text-slate-800 dark:text-white mb-4 capitalize flex items-center gap-1.5">
                  <span className="w-2 h-4 rounded-full bg-rose-500" />
                  {vehicle.replace(/([A-Z])/g, ' $1')} hourly slabs
                </h5>

                <div className="space-y-3">
                  {(formData.pricing?.hourly?.[vehicle]?.slabs || []).map((slab: any, index: number) => (
                    <div key={index} className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold block mb-1">From Hour</label>
                        <input
                          type="number"
                          value={slab.fromHour}
                          onChange={(e) => updateSlab(vehicle, index, "fromHour", e.target.value)}
                          className="w-full bg-white dark:bg-slate-955/60 border border-slate-200 dark:border-white/10 rounded-xl p-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold block mb-1">To Hour</label>
                        <input
                          type="number"
                          value={slab.toHour}
                          onChange={(e) => updateSlab(vehicle, index, "toHour", e.target.value)}
                          className="w-full bg-white dark:bg-slate-955/60 border border-slate-200 dark:border-white/10 rounded-xl p-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold block mb-1">Price (₹)</label>
                        <input
                          type="number"
                          value={slab.price}
                          onChange={(e) => updateSlab(vehicle, index, "price", e.target.value)}
                          className="w-full bg-white dark:bg-slate-955/60 border border-slate-200 dark:border-white/10 rounded-xl p-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold block mb-1">Type</label>
                        <select
                          value={slab.type}
                          onChange={(e) => updateSlab(vehicle, index, "type", e.target.value)}
                          className="w-full bg-white dark:bg-slate-955/60 border border-slate-200 dark:border-white/10 rounded-xl p-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
                        >
                          <option value="fixed" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Fixed</option>
                          <option value="increment" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Increment</option>
                        </select>
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => removeSlab(vehicle, index)}
                          className="w-full py-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-500 dark:text-rose-400 rounded-xl text-xs font-bold transition"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addSlab(vehicle)}
                  className="mt-4 px-3.5 py-1.5 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition"
                >
                  + Add Slab
                </button>
              </div>
            ))}
          </div>

          {/* Day Pricing */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Day Pricing (Flat Booking)</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-white/5 rounded-3xl p-6">
              {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                <div key={v}>
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 block capitalize">
                    {v.replace(/([A-Z])/g, ' $1')} Per Day (₹)
                  </label>
                  <input
                    type="number"
                    value={formData.pricing?.day?.[v] || ""}
                    onChange={(e) => updatePricing(`day.${v}`, e.target.value)}
                    className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-sm font-semibold text-slate-850 dark:text-white outline-none focus:border-rose-500 transition"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Pass Pricing */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Pass Pricing Rules</h4>
            <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-white/5 rounded-3xl p-6 space-y-6">
              
              {/* Weekly */}
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-white mb-3">Weekly Pass Options (₹)</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                    <div key={v}>
                      <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold block mb-1.5 uppercase capitalize">{v}</label>
                      <input
                        type="number"
                        value={formData.pricing?.pass?.weekly?.[v] || ""}
                        onChange={(e) => updatePricing(`pass.weekly.${v}`, e.target.value)}
                        className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-850 dark:text-white outline-none focus:border-rose-500 transition"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Monthly */}
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-white mb-3">Monthly Pass Options (₹)</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                    <div key={v}>
                      <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold block mb-1.5 uppercase capitalize">{v}</label>
                      <input
                        type="number"
                        value={formData.pricing?.pass?.monthly?.[v] || ""}
                        onChange={(e) => updatePricing(`pass.monthly.${v}`, e.target.value)}
                        className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-850 dark:text-white outline-none focus:border-rose-500 transition"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Amenities */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Amenities (comma-separated tags)</h4>
            <input
              value={formData.amenities?.join(", ") || ""}
              onChange={(e) => {
                setFormData({
                  ...formData,
                  amenities: e.target.value.split(",").map((a: any) => a.trim()),
                });
                setHasChanges(true);
              }}
              className="w-full bg-white dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 transition"
            />
          </div>

          {/* Image Previews */}
          {formData.photos?.length > 0 && (
            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">Uploaded Photos Gallery</h4>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
                {formData.photos.map((img: any, i: number) => (
                  <div key={i} className="relative aspect-square border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-950">
                    <img src={img} className="w-full h-full object-cover" alt="" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Buttons */}
          <div className="flex space-x-4 pt-6 border-t border-slate-100 dark:border-white/5">
            <button
              type="submit"
              disabled={!hasChanges}
              className={`flex-1 py-3.5 rounded-2xl font-bold transition text-sm ${
                hasChanges
                  ? "bg-rose-600 text-white hover:bg-rose-700 shadow-lg shadow-rose-600/10"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-100 dark:border-white/5"
              }`}
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex-1 bg-rose-500/10 dark:bg-rose-955/30 hover:bg-rose-500/20 dark:hover:bg-rose-955/50 border border-rose-500/30 text-rose-500 dark:text-rose-400 py-3.5 rounded-2xl font-bold transition text-sm"
            >
              Delete Space
            </button>
          </div>
        </form>

        {/* Footer */}
        <div className="p-6 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/30 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white rounded-2xl font-bold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// FORM UTILS
// ==========================================
const Input = ({ label, ...props }: any) => (
  <div>
    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">{label}</label>
    <input
      {...props}
      className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
    />
  </div>
);

const Select = ({ label, children, onChange, value }: any) => (
  <div>
    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
    >
      {children}
    </select>
  </div>
);

// Sidebar elements used by the primary admin dashboard template
const sidebarItems = [
  { id: "dashboard", label: "Dashboard", icon: (<Clock className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "users", label: "Users", icon: (<User className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "captains", label: "Captains", icon: (<Compass className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "bookings", label: "Bookings", icon: (<Calendar className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "parkingspaces", label: "Parking Spaces", icon: (<Car className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "notification", label: "Notification", icon: (<Shield className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
  { id: "bannerupload", label: "Banner Upload", icon: (<Sparkles className="w-5 h-5" />), gradient: "from-rose-600 to-pink-600" },
];

<<<<<<< HEAD
export {
  UserCard,
  BookingCard,
  SpaceCard,
  GridView,
  Pagination,
  UserEditModal,
  BookingEditModal,
  SpaceEditModal,
  sidebarItems,
  StatCard
};
=======
const Grid = ({ children }: any) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">{children}</div>
);
  const sidebarItems = [
    { id: "dashboard", label: "Dashboard", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>), gradient: "from-blue-500 to-purple-600" },
    { id: "users", label: "Users", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" /></svg>), gradient: "from-emerald-500 to-teal-600" },
    { id: "captains", label: "Captains", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>), gradient: "from-indigo-500 to-blue-600" },
    { id: "bookings", label: "Bookings", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-orange-500 to-red-600" },
    { id: "parkingspaces", label: "Parking Spaces", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>), gradient: "from-purple-500 to-pink-600" },
    { id: "coupon", label: "Coupons", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>), gradient: "from-pink-500 to-rose-600" },
    { id: "banners", label: "Banners", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-cyan-500 to-blue-600" },
    { id: "statepricing", label: "State Pricing", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>), gradient: "from-green-500 to-emerald-600" },
    { id: "tickets", label: "Support Tickets", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" /></svg>), gradient: "from-purple-600 to-indigo-700" },
    { id: "action", label: "Suspicious Actions", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>), gradient: "from-red-500 to-rose-700" },
    { id: "makecaptain", label: "Make Captain", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>), gradient: "from-amber-500 to-yellow-600" },
    { id: "notification", label: "Notifications", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V4a2 2 0 10-4 0v1.341C8.67 6.165 8 7.388 8 9v5.159c0 .538-.214 1.055-.595 1.436L6 17h5m4 0v1a3 3 0 11-6 0v-1h6z" /></svg>), gradient: "from-yellow-500 to-orange-600" },
    { id: "payin", label: "Pay-In & Payouts", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>), gradient: "from-teal-500 to-emerald-600" },
    { id: "paymentdetail", label: "Payment Details", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>), gradient: "from-indigo-500 to-purple-600" },
    { id: "partners", label: "API Partners", icon: (<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>), gradient: "from-violet-600 to-purple-700" },
  ];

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
  export  {UserCard, BookingCard, SpaceCard, GridView, Pagination, UserEditModal,BookingEditModal, SpaceEditModal, sidebarItems, StatCard }
>>>>>>> origin/devops
