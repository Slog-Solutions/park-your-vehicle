import React, { useEffect, useState } from "react";
import api from "../utils/api";
import { Pencil, Trash2, Image as ImageIcon, Upload, X, RefreshCw } from "lucide-react";

interface BannerItem {
  _id: string;
  title: string;
  description: string;
  image: string;
  isActive: boolean;
  order: number;
  createdAt: string;
}

type BannerType = "normal" | "partnership";

interface EditState {
  banner: BannerItem;
  type: BannerType;
}

// ─── Shared Banner Card ──────────────────────────────────────────────────────
function BannerCard({
  banner,
  type,
  onToggle,
  onDelete,
  onEdit,
}: {
  banner: BannerItem;
  type: BannerType;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (banner: BannerItem, type: BannerType) => void;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
      <div className="relative h-44 bg-gray-100">
        <img
          src={banner.image}
          alt={banner.title}
          className="w-full h-full object-cover"
        />
        <span
          className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow ${
            banner.isActive ? "bg-green-600" : "bg-gray-500"
          }`}
        >
          {banner.isActive ? "Active" : "Inactive"}
        </span>
        <span className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-md font-medium">
          Order: #{banner.order}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-gray-900 text-base mb-1">{banner.title}</h3>
          <p className="text-sm text-gray-600 line-clamp-2">{banner.description || "No description provided."}</p>
        </div>

        <div className="mt-4 pt-3 border-t flex items-center justify-between gap-2 flex-wrap">
          <button
            onClick={() => onToggle(banner._id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              banner.isActive
                ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                : "bg-green-100 text-green-800 hover:bg-green-200"
            }`}
          >
            {banner.isActive ? "Deactivate" : "Activate"}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onEdit(banner, type)}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition flex items-center gap-1"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={() => onDelete(banner._id)}
              className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-xs font-semibold transition flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Create / Upload Modal ────────────────────────────────────────────────────
function CreateModal({
  type,
  onClose,
  onSuccess,
}: {
  type: BannerType;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [order, setOrder] = useState(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const label = type === "normal" ? "Promotional" : "Partnership";
  const endpoint =
    type === "normal" ? "/banner/create-banner" : "/partnership-banner/create-banner";

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageFile) {
      alert("Please provide both a Title and an Image file.");
      return;
    }
    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("order", String(order));
      formData.append("image", imageFile);
      await api.post(endpoint, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || `Failed to create ${label} banner`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border">
        <div className="p-5 border-b bg-gray-50 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Add {label} Banner</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Banner Title *
            </label>
            <input
              type="text"
              required
              placeholder={
                type === "normal"
                  ? "e.g. Summer Discount Offer 20%"
                  : "e.g. IOCL Fuel Voucher"
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              placeholder={
                type === "normal"
                  ? "e.g. Get 20% off on all monthly passes"
                  : "e.g. Save ₹50 on fuel refills"
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Display Order
            </label>
            <input
              type="number"
              placeholder="0"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Banner Image *
            </label>
            <input
              type="file"
              accept="image/*"
              required
              onChange={handleImageChange}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {imagePreview && (
            <div className="relative rounded-lg overflow-hidden border h-36">
              <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}

          <div className="pt-4 border-t flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50 flex items-center gap-2"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {submitting ? "Uploading..." : "Save Banner"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────
function EditModal({
  editState,
  onClose,
  onSuccess,
}: {
  editState: EditState;
  onClose: () => void;
  onSuccess: (updated: BannerItem, type: BannerType) => void;
}) {
  const { banner, type } = editState;
  const [title, setTitle] = useState(banner.title);
  const [description, setDescription] = useState(banner.description || "");
  const [order, setOrder] = useState(banner.order);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState(banner.image);
  const [submitting, setSubmitting] = useState(false);

  const endpoint =
    type === "normal"
      ? `/banner/${banner._id}`
      : `/partnership-banner/${banner._id}`;

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("Title is required.");
      return;
    }
    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("order", String(order));
      if (imageFile) formData.append("image", imageFile);

      const res = await api.put(endpoint, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data?.success) {
        onSuccess(res.data.data, type);
        onClose();
      }
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to update banner");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border">
        <div className="p-5 border-b bg-gray-50 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Edit Banner</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {type === "normal" ? "Home Slider" : "Partnership"} Banner
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Banner Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Display Order
            </label>
            <input
              type="number"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Replace Image{" "}
              <span className="text-gray-400 font-normal">(leave blank to keep current)</span>
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {/* Image preview */}
          <div className="relative rounded-lg overflow-hidden border h-36 bg-gray-100">
            {imagePreview ? (
              <img
                src={imagePreview}
                alt="Current / Preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400">
                <ImageIcon className="w-8 h-8" />
              </div>
            )}
            {imageFile && (
              <span className="absolute top-2 right-2 bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                New Image
              </span>
            )}
          </div>

          <div className="pt-4 border-t flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50 flex items-center gap-2"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Pencil className="w-4 h-4" />
              )}
              {submitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main Banners Page ────────────────────────────────────────────────────────
export default function BannerUpload() {
  const [normalBanners, setNormalBanners] = useState<BannerItem[]>([]);
  const [partnershipBanners, setPartnershipBanners] = useState<BannerItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [createModalType, setCreateModalType] = useState<BannerType | null>(null);
  const [editState, setEditState] = useState<EditState | null>(null);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchAll = async () => {
    try {
      setLoading(true);
      const [normalRes, partnerRes] = await Promise.allSettled([
        (async () => {
          try {
            return await api.get("/banner/all");
          } catch {
            return api.get("/banner/admin");
          }
        })(),
        api.get("/partnership-banner/admin"),
      ]);

      if (normalRes.status === "fulfilled") {
        setNormalBanners(normalRes.value.data?.data || []);
      }
      if (partnerRes.status === "fulfilled") {
        setPartnershipBanners(partnerRes.value.data?.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // ── Toggle ─────────────────────────────────────────────────────────────────
  const handleToggle = async (id: string, type: BannerType) => {
    try {
      const endpoint =
        type === "normal"
          ? `/banner/${id}/toggle`
          : `/partnership-banner/${id}/toggle`;
      await api.patch(endpoint);
      if (type === "normal") {
        setNormalBanners((prev) =>
          prev.map((b) => (b._id === id ? { ...b, isActive: !b.isActive } : b))
        );
      } else {
        setPartnershipBanners((prev) =>
          prev.map((b) => (b._id === id ? { ...b, isActive: !b.isActive } : b))
        );
      }
    } catch (err) {
      console.error(err);
      alert("Failed to toggle banner status");
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const handleDelete = async (id: string, type: BannerType) => {
    if (!window.confirm("Are you sure you want to delete this banner?")) return;
    try {
      const endpoint =
        type === "normal" ? `/banner/${id}` : `/partnership-banner/${id}`;
      await api.delete(endpoint);
      if (type === "normal") {
        setNormalBanners((prev) => prev.filter((b) => b._id !== id));
      } else {
        setPartnershipBanners((prev) => prev.filter((b) => b._id !== id));
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete banner");
    }
  };

  // ── Edit success ───────────────────────────────────────────────────────────
  const handleEditSuccess = (updated: BannerItem, type: BannerType) => {
    if (type === "normal") {
      setNormalBanners((prev) =>
        prev.map((b) => (b._id === updated._id ? updated : b))
      );
    } else {
      setPartnershipBanners((prev) =>
        prev.map((b) => (b._id === updated._id ? updated : b))
      );
    }
  };

  // ── Section renderer ───────────────────────────────────────────────────────
  const renderSection = (type: BannerType, banners: BannerItem[]) => {
    const isNormal = type === "normal";
    const label = isNormal ? "Promotional Banners" : "Partnership Banners";
    const emptyMsg = isNormal
      ? "No home screen banners found."
      : "No partnership promo banners found.";
    const addLabel = isNormal ? "+ Add Banner" : "+ Add Partnership Banner";

    return (
      <div className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{label}</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {isNormal
                ? "Manage home page carousel slides"
                : "Manage partner promotional banners shown in the app"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchAll}
              className="p-2 rounded-lg border text-gray-400 hover:bg-gray-50 hover:text-gray-600 transition"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCreateModalType(type)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg shadow-sm transition text-sm"
            >
              {addLabel}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center p-12">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : banners.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">
            <ImageIcon className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="text-base font-medium mb-1">{emptyMsg}</p>
            <p className="text-sm">
              Click &ldquo;{addLabel.slice(2)}&rdquo; to create your first banner.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {banners.map((banner) => (
              <BannerCard
                key={banner._id}
                banner={banner}
                type={type}
                onToggle={(id) => handleToggle(id, type)}
                onDelete={(id) => handleDelete(id, type)}
                onEdit={(b, t) => setEditState({ banner: b, type: t })}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-6">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Banner Management</h1>
        <p className="text-sm text-gray-500 mt-1">
          Upload and manage marketing banners. Images are stored securely on Cloudinary.
        </p>
      </div>

      {renderSection("normal", normalBanners)}
      <hr className="border-gray-200 my-8" />
      {renderSection("partnership", partnershipBanners)}

      {/* Create Modal */}
      {createModalType && (
        <CreateModal
          type={createModalType}
          onClose={() => setCreateModalType(null)}
          onSuccess={fetchAll}
        />
      )}

      {/* Edit Modal */}
      {editState && (
        <EditModal
          editState={editState}
          onClose={() => setEditState(null)}
          onSuccess={handleEditSuccess}
        />
      )}
    </div>
  );
}
