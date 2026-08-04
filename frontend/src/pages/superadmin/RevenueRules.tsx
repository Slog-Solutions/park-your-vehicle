import React, { useEffect, useState } from "react";
import api from "../../utils/api";

type RuleItem = {
  type: "percentage" | "fixed" | "hybrid";
  value: number;
  minAmount?: number;
  maxAmount?: number;
};

type RevenueConfigDoc = {
  _id?: string;
  scope: "global" | "vendor_type" | "vendor" | "parking_space";
  vendorType?: "government" | "private" | "home" | null;
  vendorId?: string | null;
  parkingSpaceId?: string | null;
  commissionRule: RuleItem;
  convenienceFeeRule: RuleItem;
  gstPercent: number;
  isActive: boolean;
};

type PreviewBreakdown = {
  baseRate: number;
  parkingRevenue: number;
  platformCommission: number;
  convenienceFee: number;
  gstAmount?: number;
  vendorNetEarning: number;
  customerTotalPayable?: number;
  platformNetProfit: number;
};

const defaultRule: RuleItem = {
  type: "percentage",
  value: 0,
};

export default function RevenueRules() {
  const [configs, setConfigs] = useState<RevenueConfigDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [form, setForm] = useState<RevenueConfigDoc>({
    scope: "vendor_type",
    vendorType: "government",
    commissionRule: { type: "percentage", value: 0 },
    convenienceFeeRule: { type: "fixed", value: 10 },
    gstPercent: 18,
    isActive: true,
  });

  // Preview Calculator State
  const [previewBasePrice, setPreviewBasePrice] = useState<number>(100);
  const [previewVendorType, setPreviewVendorType] = useState<string>("government");
  const [previewVehicleType, setPreviewVehicleType] = useState<string>("car");
  const [breakdown, setBreakdown] = useState<PreviewBreakdown | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/revenue-config");
      if (res.data.success) {
        setConfigs(res.data.configs || []);
      }
    } catch (err) {
      console.error("Failed to fetch revenue configs:", err);
    } finally {
      setLoading(false);
    }
  };

  const calculatePreview = async () => {
    try {
      setPreviewLoading(true);
      const res = await api.post("/admin/revenue-config/preview", {
        basePrice: previewBasePrice,
        vendorType: previewVendorType,
        vehicleType: previewVehicleType,
        durationType: "hourly",
      });
      if (res.data.success) {
        setBreakdown(res.data.breakdown);
      }
    } catch (err) {
      console.error("Preview calculation failed:", err);
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigs();
    calculatePreview();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = { ...form };
      if (payload.scope === "global") {
        delete payload.vendorType;
        delete payload.vendorId;
        delete payload.parkingSpaceId;
      }
      const res = await api.post("/admin/revenue-config", payload);
      if (res.data.success) {
        alert("Revenue Rule Saved Successfully!");
        setShowModal(false);
        fetchConfigs();
        calculatePreview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to save rule");
    }
  };

  const handleDelete = async (id?: string, scope?: string) => {
    if (!id) return;
    if (scope === "global") {
      alert("Cannot delete the Global Default rule. You can edit it instead.");
      return;
    }
    if (!window.confirm("Are you sure you want to delete this revenue rule override?")) return;
    try {
      const res = await api.delete(`/admin/revenue-config/${id}`);
      if (res.data.success) {
        alert("Rule override deleted!");
        fetchConfigs();
        calculatePreview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to delete rule");
    }
  };

  const startEdit = (cfg: RevenueConfigDoc) => {
    setEditingId(cfg._id || null);
    setForm({
      _id: cfg._id,
      scope: cfg.scope,
      vendorType: cfg.vendorType || "government",
      vendorId: cfg.vendorId || "",
      parkingSpaceId: cfg.parkingSpaceId || "",
      commissionRule: { ...cfg.commissionRule },
      convenienceFeeRule: { ...cfg.convenienceFeeRule },
      gstPercent: cfg.gstPercent ?? 18,
      isActive: cfg.isActive ?? true,
    });
    setShowModal(true);
  };

  const startCreate = () => {
    setEditingId(null);
    setForm({
      scope: "vendor_type",
      vendorType: "government",
      commissionRule: { type: "percentage", value: 5 },
      convenienceFeeRule: { type: "fixed", value: 10 },
      gstPercent: 18,
      isActive: true,
    });
    setShowModal(true);
  };

  const getScopeBadgeColor = (scope: string) => {
    switch (scope) {
      case "global":
        return "bg-purple-100 text-purple-800 border-purple-300";
      case "vendor_type":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "vendor":
        return "bg-amber-100 text-amber-800 border-amber-300";
      case "parking_space":
        return "bg-emerald-100 text-emerald-800 border-emerald-300";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      {/* Page Title & Philosophy header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            ⚡ Central Revenue & Settlement Engine
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            4-Tier Configuration Hierarchy (Global → Vendor Type → Specific Vendor → Parking Space). Zero hardcoded commissions or fees.
          </p>
        </div>
        <button
          onClick={startCreate}
          className="mt-4 md:mt-0 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg shadow font-medium flex items-center transition"
        >
          + Add Override Rule
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Configured Rules Table */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
            <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center justify-between">
              <span>Active Revenue Configuration Hierarchy</span>
              <span className="text-xs font-normal text-gray-500">
                {configs.length} rules loaded
              </span>
            </h2>

            {loading ? (
              <div className="py-12 text-center text-gray-500">Loading rules...</div>
            ) : configs.length === 0 ? (
              <div className="py-12 text-center text-gray-500">No revenue rules found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b bg-gray-100 text-xs text-gray-600 uppercase">
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Target</th>
                      <th className="py-3 px-4">Platform Commission</th>
                      <th className="py-3 px-4">Convenience Fee</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-sm">
                    {configs.map((cfg) => (
                      <tr key={cfg._id} className="hover:bg-gray-50 transition">
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getScopeBadgeColor(
                              cfg.scope
                            )}`}
                          >
                            {cfg.scope.replace("_", " ").toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-gray-800">
                          {cfg.scope === "global" && "Default (All Vendors)"}
                          {cfg.scope === "vendor_type" && (
                            <span className="capitalize">{cfg.vendorType} Parking</span>
                          )}
                          {cfg.scope === "vendor" && `Vendor #${cfg.vendorId?.slice(-6)}`}
                          {cfg.scope === "parking_space" &&
                            `Space #${cfg.parkingSpaceId?.slice(-6)}`}
                        </td>
                        <td className="py-3 px-4 text-purple-700 font-semibold">
                          {cfg.commissionRule.value}
                          {cfg.commissionRule.type === "percentage" ? "%" : " ₹"}
                          <span className="text-xs text-gray-500 block font-normal capitalize">
                            ({cfg.commissionRule.type})
                          </span>
                        </td>
                        <td className="py-3 px-4 text-blue-700 font-semibold">
                          {cfg.convenienceFeeRule.type === "percentage"
                            ? `${cfg.convenienceFeeRule.value}%`
                            : `₹${cfg.convenienceFeeRule.value}`}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-medium ${
                              cfg.isActive
                                ? "bg-green-100 text-green-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {cfg.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            onClick={() => startEdit(cfg)}
                            className="text-purple-600 hover:text-purple-800 font-medium text-xs"
                          >
                            Edit
                          </button>
                          {cfg.scope !== "global" && (
                            <button
                              onClick={() => handleDelete(cfg._id, cfg.scope)}
                              className="text-red-600 hover:text-red-800 font-medium text-xs ml-2"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Interactive Rule Preview Calculator */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-purple-900 to-indigo-800 text-white rounded-xl shadow-lg p-6 border border-purple-700">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <span>🧮 Rule Preview Calculator</span>
              </h2>
              <span className="text-xs bg-purple-500 px-2 py-0.5 rounded-full uppercase font-bold">
                Live
              </span>
            </div>
            <p className="text-xs text-purple-200 mb-6">
              Test how the 4-tier engine resolves commissions, GST, and seller net payouts in real-time.
            </p>

            {/* Controls */}
            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-purple-200 mb-1">
                  Vendor Type (Scope to Test)
                </label>
                <select
                  value={previewVendorType}
                  onChange={(e) => {
                    setPreviewVendorType(e.target.value);
                    setTimeout(calculatePreview, 50);
                  }}
                  className="w-full bg-purple-950/80 border border-purple-600 rounded px-3 py-2 text-white focus:outline-none"
                >
                  <option value="government">Government (Seeded 0% Commission)</option>
                  <option value="private">Private (Seeded 5% Commission)</option>
                  <option value="home">Home Owner (Seeded 8% Commission)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-purple-200 mb-1">
                    Base Parking Rate (₹)
                  </label>
                  <input
                    type="number"
                    value={previewBasePrice}
                    onChange={(e) => setPreviewBasePrice(Number(e.target.value))}
                    onBlur={calculatePreview}
                    className="w-full bg-purple-950/80 border border-purple-600 rounded px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-purple-200 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={previewVehicleType}
                    onChange={(e) => {
                      setPreviewVehicleType(e.target.value);
                      setTimeout(calculatePreview, 50);
                    }}
                    className="w-full bg-purple-950/80 border border-purple-600 rounded px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="car">Car / 4W</option>
                    <option value="bike">Bike / 2W</option>
                    <option value="truck">Truck / Heavy</option>
                  </select>
                </div>
              </div>

              <button
                onClick={calculatePreview}
                disabled={previewLoading}
                className="w-full bg-purple-500 hover:bg-purple-600 font-bold py-2.5 rounded shadow text-white transition flex justify-center items-center mt-2"
              >
                {previewLoading ? "Calculating..." : "Recalculate Breakdown"}
              </button>
            </div>

            {/* Result Display */}
            {breakdown && (
              <div className="mt-6 pt-4 border-t border-purple-700/60 space-y-2.5 text-xs">
                <div className="flex justify-between text-purple-200">
                  <span>Base Parking Price:</span>
                  <span className="font-semibold text-white">₹{breakdown.baseRate}</span>
                </div>
                <div className="flex justify-between text-red-300">
                  <span>(-) Platform Commission:</span>
                  <span className="font-semibold">-₹{breakdown.platformCommission}</span>
                </div>
                <div className="flex justify-between text-emerald-300 font-bold text-sm bg-emerald-950/40 p-2 rounded">
                  <span>Vendor Net Earning:</span>
                  <span>₹{breakdown.vendorNetEarning}</span>
                </div>
                <div className="flex justify-between text-purple-200">
                  <span>(+) Customer Convenience Fee:</span>
                  <span className="font-semibold">₹{breakdown.convenienceFee}</span>
                </div>
                <div className="flex justify-between text-purple-200">
                  <span>(+) GST Amount:</span>
                  <span className="font-semibold">
                    ₹{breakdown.gstAmount ?? Number(((breakdown.convenienceFee * 18) / 100).toFixed(2))}
                  </span>
                </div>
                <div className="flex justify-between text-white font-bold text-sm bg-purple-950/60 p-2 rounded mt-2">
                  <span>Platform Net Profit:</span>
                  <span className="text-yellow-300">₹{breakdown.platformNetProfit}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal for Creating / Editing Rule */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 relative">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              {editingId ? "Edit Revenue Rule" : "Add Revenue Rule Override"}
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-gray-700 mb-1">Scope</label>
                <select
                  value={form.scope}
                  disabled={form.scope === "global"}
                  onChange={(e) =>
                    setForm({ ...form, scope: e.target.value as any })
                  }
                  className="w-full border rounded px-3 py-2 bg-gray-50 focus:outline-none"
                >
                  <option value="global">Global Default (All Vendors)</option>
                  <option value="vendor_type">Vendor Type Override</option>
                  <option value="vendor">Specific Vendor Override</option>
                  <option value="parking_space">Specific Parking Space Override</option>
                </select>
              </div>

              {form.scope === "vendor_type" && (
                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Vendor Type
                  </label>
                  <select
                    value={form.vendorType || "government"}
                    onChange={(e) =>
                      setForm({ ...form, vendorType: e.target.value as any })
                    }
                    className="w-full border rounded px-3 py-2 bg-white focus:outline-none"
                  >
                    <option value="government">Government</option>
                    <option value="private">Private</option>
                    <option value="home">Home Owner</option>
                  </select>
                </div>
              )}

              {form.scope === "vendor" && (
                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Vendor ID
                  </label>
                  <input
                    type="text"
                    value={form.vendorId || ""}
                    onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
                    placeholder="MongoDB ObjectId of seller"
                    required
                    className="w-full border rounded px-3 py-2 focus:outline-none"
                  />
                </div>
              )}

              {form.scope === "parking_space" && (
                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Parking Space ID
                  </label>
                  <input
                    type="text"
                    value={form.parkingSpaceId || ""}
                    onChange={(e) =>
                      setForm({ ...form, parkingSpaceId: e.target.value })
                    }
                    placeholder="MongoDB ObjectId of parking space"
                    required
                    className="w-full border rounded px-3 py-2 focus:outline-none"
                  />
                </div>
              )}

              {/* Commission Rule */}
              <div className="border-t pt-3">
                <label className="block font-bold text-gray-800 mb-2">
                  Platform Commission
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Type</label>
                    <select
                      value={form.commissionRule.type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          commissionRule: {
                            ...form.commissionRule,
                            type: e.target.value as any,
                          },
                        })
                      }
                      className="w-full border rounded px-3 py-1.5 focus:outline-none"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Flat (₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      Value ({form.commissionRule.type === "percentage" ? "%" : "₹"})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={form.commissionRule.value}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          commissionRule: {
                            ...form.commissionRule,
                            value: Number(e.target.value),
                          },
                        })
                      }
                      required
                      className="w-full border rounded px-3 py-1.5 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Convenience Fee Rule */}
              <div className="border-t pt-3">
                <label className="block font-bold text-gray-800 mb-2">
                  Customer Convenience Fee
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Type</label>
                    <select
                      value={form.convenienceFeeRule.type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          convenienceFeeRule: {
                            ...form.convenienceFeeRule,
                            type: e.target.value as any,
                          },
                        })
                      }
                      className="w-full border rounded px-3 py-1.5 focus:outline-none"
                    >
                      <option value="fixed">Fixed Flat (₹)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      Value ({form.convenienceFeeRule.type === "percentage" ? "%" : "₹"})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={form.convenienceFeeRule.value}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          convenienceFeeRule: {
                            ...form.convenienceFeeRule,
                            value: Number(e.target.value),
                          },
                        })
                      }
                      required
                      className="w-full border rounded px-3 py-1.5 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="rounded text-purple-600 focus:ring-purple-500"
                />
                <label htmlFor="isActive" className="text-gray-700">
                  Rule Active
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border rounded text-gray-600 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded font-medium shadow"
                >
                  Save Revenue Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
