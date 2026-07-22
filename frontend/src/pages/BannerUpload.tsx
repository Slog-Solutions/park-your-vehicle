import React, { useState, useEffect } from "react";
import api from "../utils/api";
import { Upload, Trash2, Image, Sparkles, Check, AlertCircle, RefreshCw, Layers } from "lucide-react";

interface BannerItem {
  _id: string;
  title: string;
  description: string;
  image: string;
  isActive: boolean;
  order: number;
}

export default function BannerUpload() {
  // Normal Banners State
  const [normalBanners, setNormalBanners] = useState<BannerItem[]>([]);
  const [normalTitle, setNormalTitle] = useState("");
  const [normalDesc, setNormalDesc] = useState("");
  const [normalOrder, setNormalOrder] = useState("0");
  const [normalFile, setNormalFile] = useState<File | null>(null);
  const [normalUploading, setNormalUploading] = useState(false);
  const [normalLoading, setNormalLoading] = useState(false);
  const [normalError, setNormalError] = useState("");
  const [normalSuccess, setNormalSuccess] = useState("");

  // Partnership Banners State
  const [partnershipBanners, setPartnershipBanners] = useState<BannerItem[]>([]);
  const [partnershipTitle, setPartnershipTitle] = useState("");
  const [partnershipDesc, setPartnershipDesc] = useState("");
  const [partnershipOrder, setPartnershipOrder] = useState("0");
  const [partnershipFile, setPartnershipFile] = useState<File | null>(null);
  const [partnershipUploading, setPartnershipUploading] = useState(false);
  const [partnershipLoading, setPartnershipLoading] = useState(false);
  const [partnershipError, setPartnershipError] = useState("");
  const [partnershipSuccess, setPartnershipSuccess] = useState("");

  // Temp Orders State for direct inline updates
  const [tempOrders, setTempOrders] = useState<Record<string, number>>({});

  const handleOrderChange = (id: string, value: string) => {
    const numericVal = parseInt(value, 10);
    setTempOrders((prev) => ({
      ...prev,
      [id]: isNaN(numericVal) ? 0 : numericVal,
    }));
  };

  const saveOrder = async (id: string, isPartnership: boolean) => {
    const newOrder = tempOrders[id];
    if (newOrder === undefined) return;

    try {
      const endpoint = isPartnership ? `/partnership-banner/${id}/order` : `/banner/${id}/order`;
      const res = await api.patch(endpoint, { order: newOrder });
      if (res.data && res.data.success) {
        if (isPartnership) {
          setPartnershipBanners((prev) =>
            prev.map((b) => (b._id === id ? { ...b, order: newOrder } : b))
          );
        } else {
          setNormalBanners((prev) =>
            prev.map((b) => (b._id === id ? { ...b, order: newOrder } : b))
          );
        }
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update order");
    }
  };

  const fetchNormalBanners = async () => {
    setNormalLoading(true);
    setNormalError("");
    try {
      const res = await api.get("/banner/admin");
      if (res.data && res.data.success) {
        setNormalBanners(res.data.data);
      }
    } catch (err: any) {
      console.error(err);
      setNormalError("Failed to fetch normal banners");
    } finally {
      setNormalLoading(false);
    }
  };

  const fetchPartnershipBanners = async () => {
    setPartnershipLoading(true);
    setPartnershipError("");
    try {
      const res = await api.get("/partnership-banner/admin");
      if (res.data && res.data.success) {
        setPartnershipBanners(res.data.data);
      }
    } catch (err: any) {
      console.error(err);
      setPartnershipError("Failed to fetch partnership banners");
    } finally {
      setPartnershipLoading(false);
    }
  };

  useEffect(() => {
    fetchNormalBanners();
    fetchPartnershipBanners();
  }, []);

  const handleNormalUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalTitle || !normalFile) {
      setNormalError("Title and image are required");
      return;
    }
    setNormalUploading(true);
    setNormalError("");
    setNormalSuccess("");

    const formData = new FormData();
    formData.append("title", normalTitle);
    formData.append("description", normalDesc);
    formData.append("order", normalOrder);
    formData.append("image", normalFile);

    try {
      const res = await api.post("/banner/create-banner", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data && res.data.success) {
        setNormalSuccess("Normal banner uploaded successfully!");
        setNormalTitle("");
        setNormalDesc("");
        setNormalOrder("0");
        setNormalFile(null);
        fetchNormalBanners();
      }
    } catch (err: any) {
      console.error(err);
      setNormalError(err.response?.data?.message || "Failed to upload normal banner");
    } finally {
      setNormalUploading(false);
    }
  };

  const handlePartnershipUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnershipTitle || !partnershipFile) {
      setPartnershipError("Title and image are required");
      return;
    }
    setPartnershipUploading(true);
    setPartnershipError("");
    setPartnershipSuccess("");

    const formData = new FormData();
    formData.append("title", partnershipTitle);
    formData.append("description", partnershipDesc);
    formData.append("order", partnershipOrder);
    formData.append("image", partnershipFile);

    try {
      const res = await api.post("/partnership-banner/create-banner", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data && res.data.success) {
        setPartnershipSuccess("Partnership banner uploaded successfully!");
        setPartnershipTitle("");
        setPartnershipDesc("");
        setPartnershipOrder("0");
        setPartnershipFile(null);
        fetchPartnershipBanners();
      }
    } catch (err: any) {
      console.error(err);
      setPartnershipError(err.response?.data?.message || "Failed to upload partnership banner");
    } finally {
      setPartnershipUploading(false);
    }
  };

  const handleToggleNormal = async (id: string) => {
    try {
      const res = await api.patch(`/banner/${id}/toggle`);
      if (res.data && res.data.success) {
        setNormalBanners((prev) =>
          prev.map((b) => (b._id === id ? { ...b, isActive: !b.isActive } : b))
        );
      }
    } catch (err) {
      console.error(err);
      alert("Failed to toggle banner status");
    }
  };

  const handleTogglePartnership = async (id: string) => {
    try {
      const res = await api.patch(`/partnership-banner/${id}/toggle`);
      if (res.data && res.data.success) {
        setPartnershipBanners((prev) =>
          prev.map((b) => (b._id === id ? { ...b, isActive: !b.isActive } : b))
        );
      }
    } catch (err) {
      console.error(err);
      alert("Failed to toggle banner status");
    }
  };

  const handleDeleteNormal = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this normal banner?")) return;
    try {
      const res = await api.delete(`/banner/${id}`);
      if (res.data && res.data.success) {
        setNormalBanners((prev) => prev.filter((b) => b._id !== id));
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete banner");
    }
  };

  const handleDeletePartnership = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this partnership banner?")) return;
    try {
      const res = await api.delete(`/partnership-banner/${id}`);
      if (res.data && res.data.success) {
        setPartnershipBanners((prev) => prev.filter((b) => b._id !== id));
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete banner");
    }
  };

  return (
    <div className="space-y-12 animate-in fade-in duration-300">
      
      {/* Header Panel */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-white/40 dark:bg-slate-900/25 p-8 shadow-2xl backdrop-blur-md">
        <div className="absolute -right-32 -top-32 w-96 h-96 bg-rose-600/10 rounded-full blur-[100px]" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Asset Manager</span>
            </div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight mb-2 flex items-center gap-2.5">
              Banner Management
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
              Upload and manage marketing hero banners and promotional partnerships banners. Uploads are stored securely on Cloudinary.
            </p>
          </div>
          <button
            onClick={() => {
              fetchNormalBanners();
              fetchPartnershipBanners();
            }}
            className="w-12 h-12 bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 rounded-2xl flex items-center justify-center text-slate-800 dark:text-white transition self-start md:self-center shadow-sm dark:shadow-none"
            title="Refresh banners lists"
          >
            <RefreshCw className="w-5 h-5 text-slate-500 dark:text-slate-300" />
          </button>
        </div>
      </div>

      {/* Normal Banners Section */}
      <div className="glass-card rounded-3xl border border-slate-200 dark:border-white/10 overflow-hidden shadow-2xl bg-white dark:bg-slate-900/20">
        <div className="border-b border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-slate-950/20 px-6 py-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 uppercase tracking-wider">
            <span className="w-2 h-4 rounded bg-rose-500" />
            Home Screen Slider Banners
          </h2>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 px-2.5 py-1 rounded-full">
            {normalBanners.length} Banners Listed
          </span>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Upload Form */}
          <div className="lg:col-span-4 lg:border-r lg:border-slate-200 lg:dark:border-white/5 pr-0 lg:pr-8">
            <h3 className="text-xs font-bold text-slate-550 dark:text-slate-400 uppercase tracking-wider mb-4">Upload Banner Image</h3>
            <form onSubmit={handleNormalUpload} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Banner Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Save 50% on First Ride"
                  value={normalTitle}
                  onChange={(e) => setNormalTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Caption / Details</label>
                <textarea
                  placeholder="e.g. Max discount up to ₹100"
                  value={normalDesc}
                  onChange={(e) => setNormalDesc(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Sort Order (index)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={normalOrder}
                  onChange={(e) => setNormalOrder(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Select Banner File *</label>
                <div className="relative border border-dashed border-slate-350 dark:border-white/10 hover:border-rose-500/50 dark:hover:border-rose-500/50 rounded-2xl transition duration-200 bg-slate-50/50 dark:bg-slate-900/30 p-5 flex flex-col items-center justify-center cursor-pointer group">
                  <input
                    type="file"
                    required
                    accept="image/*"
                    onChange={(e) => setNormalFile(e.target.files?.[0] || null)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <Upload className="w-8 h-8 text-slate-400 dark:text-slate-500 group-hover:text-rose-500 transition mb-2" />
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 text-center line-clamp-1">
                    {normalFile ? normalFile.name : "Select Image Asset"}
                  </span>
                  <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-1">Supports PNG, JPG, WEBP</span>
                </div>
              </div>

              {normalError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <span>{normalError}</span>
                </div>
              )}

              {normalSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>{normalSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={normalUploading}
                className="w-full bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white py-3 rounded-2xl font-bold text-xs shadow-lg shadow-rose-600/15 transition active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {normalUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {normalUploading ? "Uploading Asset..." : "Submit Normal Banner"}
              </button>
            </form>
          </div>

          {/* Gallery */}
          <div className="lg:col-span-8">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Active Slider Gallery</h3>
            {normalLoading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-500 animate-pulse">
                <RefreshCw className="w-8 h-8 animate-spin mb-2" />
                <span className="text-xs font-semibold">Syncing normal slider...</span>
              </div>
            ) : normalBanners.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-slate-900/20 text-slate-400 dark:text-slate-500">
                <Image className="w-10 h-10 mb-3 text-slate-350 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-750 dark:text-slate-400">No active banners on home screen</p>
                <p className="text-[10px] text-slate-450 dark:text-slate-600 mt-1">Upload a banner using the form to publish it.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {normalBanners.map((banner) => (
                  <div key={banner._id} className="group border border-slate-205 dark:border-white/5 rounded-2xl overflow-hidden hover:border-slate-350 dark:hover:border-white/10 transition bg-slate-50/50 dark:bg-slate-900/40 flex flex-col shadow-sm">
                    <div className="relative aspect-[21/9] bg-slate-100 dark:bg-slate-950 overflow-hidden border-b border-slate-200 dark:border-white/5">
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition duration-500"
                      />
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between bg-white dark:bg-transparent">
                      <div>
                        <h4 className="font-extrabold text-slate-800 dark:text-white text-xs line-clamp-1">{banner.title}</h4>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 min-h-[2rem]">
                          {banner.description || "No caption text"}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
                        <label className="relative inline-flex items-center cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={banner.isActive}
                            onChange={() => handleToggleNormal(banner._id)}
                            className="sr-only peer"
                          />
                          <div className="w-8 h-4.5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-emerald-500"></div>
                          <span className="ml-2 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {banner.isActive ? "Active" : "Inactive"}
                          </span>
                        </label>

                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-0.5 text-[10px] text-slate-550 dark:text-slate-500 font-bold">
                          <span>Sort:</span>
                          <input
                            type="number"
                            value={tempOrders[banner._id] !== undefined ? tempOrders[banner._id] : banner.order}
                            onChange={(e) => handleOrderChange(banner._id, e.target.value)}
                            onBlur={() => saveOrder(banner._id, false)}
                            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                            className="w-8 bg-transparent text-slate-800 dark:text-white text-center outline-none border-b border-slate-300 dark:border-white/20 font-black p-0 text-[10px]"
                          />
                        </div>

                        <button
                          onClick={() => handleDeleteNormal(banner._id)}
                          className="p-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition"
                          title="Remove Banner"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Partnership Banners Section */}
      <div className="glass-card rounded-3xl border border-slate-200 dark:border-white/10 overflow-hidden shadow-2xl bg-white dark:bg-slate-900/20">
        <div className="border-b border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-slate-900/20 px-6 py-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 uppercase tracking-wider">
            <span className="w-2 h-4 rounded bg-rose-500" />
            Partnership Promotional Banners
          </h2>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 px-2.5 py-1 rounded-full">
            {partnershipBanners.length} Active Promos
          </span>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Upload Form */}
          <div className="lg:col-span-4 lg:border-r lg:border-slate-200 lg:dark:border-white/5 pr-0 lg:pr-8">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Upload Partner Promo</h3>
            <form onSubmit={handlePartnershipUpload} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Partner Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. IOCL Fuel Voucher"
                  value={partnershipTitle}
                  onChange={(e) => setPartnershipTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Promo Offer Description</label>
                <textarea
                  placeholder="e.g. Save ₹50 on fuel refills"
                  value={partnershipDesc}
                  onChange={(e) => setPartnershipDesc(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Sort Order (index)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={partnershipOrder}
                  onChange={(e) => setPartnershipOrder(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Select Promo Banner File *</label>
                <div className="relative border border-dashed border-slate-350 dark:border-white/10 hover:border-rose-500/50 dark:hover:border-rose-500/50 rounded-2xl transition duration-200 bg-slate-50/50 dark:bg-slate-900/30 p-5 flex flex-col items-center justify-center cursor-pointer group">
                  <input
                    type="file"
                    required
                    accept="image/*"
                    onChange={(e) => setPartnershipFile(e.target.files?.[0] || null)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <Upload className="w-8 h-8 text-slate-400 dark:text-slate-500 group-hover:text-rose-500 transition mb-2" />
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 text-center line-clamp-1">
                    {partnershipFile ? partnershipFile.name : "Select Image Asset"}
                  </span>
                  <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-1">Supports PNG, JPG, WEBP</span>
                </div>
              </div>

              {partnershipError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <span>{partnershipError}</span>
                </div>
              )}

              {partnershipSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>{partnershipSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={partnershipUploading}
                className="w-full bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white py-3 rounded-2xl font-bold text-xs shadow-lg shadow-rose-600/15 transition active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {partnershipUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {partnershipUploading ? "Uploading Asset..." : "Submit Promo Banner"}
              </button>
            </form>
          </div>

          {/* Gallery */}
          <div className="lg:col-span-8">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Partnership Promos Gallery</h3>
            {partnershipLoading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-550 animate-pulse">
                <RefreshCw className="w-8 h-8 animate-spin mb-2" />
                <span className="text-xs font-semibold">Syncing partnership directory...</span>
              </div>
            ) : partnershipBanners.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-slate-900/20 text-slate-400 dark:text-slate-550">
                <Layers className="w-10 h-10 mb-3 text-slate-350 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-755 dark:text-slate-400">No active partnership promos found</p>
                <p className="text-[10px] text-slate-450 dark:text-slate-600 mt-1">Upload an image to start marketing custom vouchers.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {partnershipBanners.map((banner) => (
                  <div key={banner._id} className="group border border-slate-200 dark:border-white/5 rounded-2xl overflow-hidden hover:border-slate-350 dark:hover:border-white/10 transition bg-slate-50/50 dark:bg-slate-900/40 flex flex-col shadow-sm">
                    <div className="relative aspect-[21/9] bg-slate-100 dark:bg-slate-950 overflow-hidden border-b border-slate-200 dark:border-white/5">
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition duration-500"
                      />
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between bg-white dark:bg-transparent">
                      <div>
                        <h4 className="font-extrabold text-slate-800 dark:text-white text-xs line-clamp-1">{banner.title}</h4>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 min-h-[2rem]">
                          {banner.description || "No caption text"}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
                        <label className="relative inline-flex items-center cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={banner.isActive}
                            onChange={() => handleTogglePartnership(banner._id)}
                            className="sr-only peer"
                          />
                          <div className="w-8 h-4.5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-emerald-500"></div>
                          <span className="ml-2 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {banner.isActive ? "Active" : "Inactive"}
                          </span>
                        </label>

                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-955 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-0.5 text-[10px] text-slate-550 dark:text-slate-500 font-bold">
                          <span>Sort:</span>
                          <input
                            type="number"
                            value={tempOrders[banner._id] !== undefined ? tempOrders[banner._id] : banner.order}
                            onChange={(e) => handleOrderChange(banner._id, e.target.value)}
                            onBlur={() => saveOrder(banner._id, true)}
                            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                            className="w-8 bg-transparent text-slate-800 dark:text-white text-center outline-none border-b border-slate-300 dark:border-white/20 font-black p-0 text-[10px]"
                          />
                        </div>

                        <button
                          onClick={() => handleDeletePartnership(banner._id)}
                          className="p-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition"
                          title="Remove Banner"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
