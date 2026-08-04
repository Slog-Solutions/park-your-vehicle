import React, { useEffect, useState } from "react";
import api from "../../utils/api";

type RuleItem = {
  type: "percentage" | "fixed" | "hybrid";
  value: number;
  minAmount?: number;
  maxAmount?: number;
};

type WithdrawalRule = {
  holdPeriodHours: number;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  settlementCycle: "weekly" | "biweekly" | "monthly";
  requireAdminApproval: boolean;
};

type CancellationTier = {
  hoursBeforeStart: number;
  refundPercent: number;
  platformRetainFee: number;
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
  withdrawalRule?: WithdrawalRule;
  cancellationRules?: {
    enabled: boolean;
    tiers: CancellationTier[];
  };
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

type PaymentManagementHubProps = {
  onNavigateToTab?: (tab: string) => void;
};

export default function PaymentManagementHub({ onNavigateToTab }: PaymentManagementHubProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    "hierarchy" | "preview" | "settlement" | "cancellation" | "operations"
  >("hierarchy");

  const [configs, setConfigs] = useState<RevenueConfigDoc[]>([]);
  const [globalConfig, setGlobalConfig] = useState<RevenueConfigDoc | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Modal State for Rule Editor
  const [showRuleModal, setShowRuleModal] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ruleForm, setRuleForm] = useState<RevenueConfigDoc>({
    scope: "vendor_type",
    vendorType: "government",
    commissionRule: { type: "percentage", value: 0 },
    convenienceFeeRule: { type: "fixed", value: 10 },
    gstPercent: 18,
    isActive: true,
  });

  // Rule Preview Calculator State
  const [previewBasePrice, setPreviewBasePrice] = useState<number>(100);
  const [previewVendorType, setPreviewVendorType] = useState<string>("government");
  const [previewVehicleType, setPreviewVehicleType] = useState<string>("car");
  const [breakdown, setBreakdown] = useState<PreviewBreakdown | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);

  // Fetch all RevenueConfig documents
  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/revenue-config");
      if (res.data.success) {
        const loaded: RevenueConfigDoc[] = res.data.configs || [];
        setConfigs(loaded);
        const globalDoc = loaded.find((c) => c.scope === "global");
        if (globalDoc) setGlobalConfig(globalDoc);
      }
    } catch (err) {
      console.error("Failed to fetch revenue configs:", err);
    } finally {
      setLoading(false);
    }
  };

  // Calculate breakdown preview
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

  // Save Revenue Rule (Add or Edit)
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = { ...ruleForm };
      if (payload.scope === "global") {
        delete payload.vendorType;
        delete payload.vendorId;
        delete payload.parkingSpaceId;
      }
      const res = await api.post("/admin/revenue-config", payload);
      if (res.data.success) {
        alert("Revenue rule successfully saved and cache invalidated!");
        setShowRuleModal(false);
        fetchConfigs();
        calculatePreview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to save revenue rule");
    } finally {
      setSaving(false);
    }
  };

  // Delete Revenue Rule Override
  const handleDeleteRule = async (id?: string, scope?: string) => {
    if (!id) return;
    if (scope === "global") {
      alert("The Global Default rule cannot be deleted. You can edit its commission or fee values instead.");
      return;
    }
    if (!window.confirm("Are you sure you want to delete this rule override?")) return;
    try {
      const res = await api.delete(`/admin/revenue-config/${id}`);
      if (res.data.success) {
        alert("Rule override deleted successfully!");
        fetchConfigs();
        calculatePreview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to delete rule");
    }
  };

  // Save Global Settlement / Withdrawal / Cancellation Rules
  const handleSaveGlobalPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalConfig) return;
    try {
      setSaving(true);
      const res = await api.post("/admin/revenue-config", {
        ...globalConfig,
        scope: "global",
      });
      if (res.data.success) {
        alert("Settlement, Withdrawal & Cancellation policy updated successfully across the platform!");
        fetchConfigs();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to save global policy");
    } finally {
      setSaving(false);
    }
  };

  const updateWithdrawalField = (field: keyof WithdrawalRule, val: any) => {
    if (!globalConfig || !globalConfig.withdrawalRule) return;
    setGlobalConfig({
      ...globalConfig,
      withdrawalRule: {
        ...globalConfig.withdrawalRule,
        [field]: val,
      },
    });
  };

  const updateTier = (index: number, field: keyof CancellationTier, val: number) => {
    if (!globalConfig || !globalConfig.cancellationRules) return;
    const nextTiers = globalConfig.cancellationRules.tiers.map((t, i) => {
      if (i === index) return { ...t, [field]: val };
      return t;
    });
    setGlobalConfig({
      ...globalConfig,
      cancellationRules: {
        ...globalConfig.cancellationRules,
        tiers: nextTiers,
      },
    });
  };

  const addTier = () => {
    if (!globalConfig || !globalConfig.cancellationRules) return;
    setGlobalConfig({
      ...globalConfig,
      cancellationRules: {
        ...globalConfig.cancellationRules,
        tiers: [
          ...globalConfig.cancellationRules.tiers,
          { hoursBeforeStart: 12, refundPercent: 20, platformRetainFee: 10 },
        ],
      },
    });
  };

  const removeTier = (index: number) => {
    if (!globalConfig || !globalConfig.cancellationRules) return;
    const nextTiers = globalConfig.cancellationRules.tiers.filter((_, i) => i !== index);
    setGlobalConfig({
      ...globalConfig,
      cancellationRules: {
        ...globalConfig.cancellationRules,
        tiers: nextTiers,
      },
    });
  };

  const startEditRule = (cfg: RevenueConfigDoc) => {
    setEditingId(cfg._id || null);
    setRuleForm({
      _id: cfg._id,
      scope: cfg.scope,
      vendorType: cfg.vendorType || "government",
      vendorId: cfg.vendorId || "",
      parkingSpaceId: cfg.parkingSpaceId || "",
      commissionRule: cfg.commissionRule
        ? { ...cfg.commissionRule }
        : { type: "percentage", value: 5 },
      convenienceFeeRule: cfg.convenienceFeeRule
        ? { ...cfg.convenienceFeeRule }
        : { type: "fixed", value: 10 },
      gstPercent: cfg.gstPercent ?? 18,
      isActive: cfg.isActive ?? true,
    });
    setShowRuleModal(true);
  };

  const startCreateRule = () => {
    setEditingId(null);
    setRuleForm({
      scope: "vendor_type",
      vendorType: "government",
      commissionRule: { type: "percentage", value: 5 },
      convenienceFeeRule: { type: "fixed", value: 10 },
      gstPercent: 18,
      isActive: true,
    });
    setShowRuleModal(true);
  };

  const getScopeBadgeStyle = (scope: string) => {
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
        return "bg-gray-100 text-gray-800 border-gray-300";
    }
  };

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      {/* ── TOP HERO HEADER ──────────────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 rounded-2xl shadow-xl p-6 mb-8 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-purple-500 text-white text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                PAYMENT MANAGEMENT HUB
              </span>
              <span className="text-purple-200 text-xs">
                Centralized Revenue & Settlement Engine
              </span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
              ⚡ Central Revenue, Commission & Settlement Control
            </h1>
            <p className="text-purple-200 text-sm mt-1 max-w-2xl">
              Dynamically control all marketplace commissions, convenience fees, GST rules, seller payout hold periods, and refund policies across a 4-Tier Hierarchy without restarting servers.
            </p>
          </div>

          {/* Quick Stats Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10 text-center">
              <div className="text-xs text-purple-200">Global Default</div>
              <div className="text-lg font-bold text-yellow-300">
                {globalConfig?.commissionRule?.value ?? 10}%
              </div>
              <div className="text-[10px] text-gray-300">Commission</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10 text-center">
              <div className="text-xs text-purple-200">Settlement Hold</div>
              <div className="text-lg font-bold text-emerald-300">
                {globalConfig?.withdrawalRule?.holdPeriodHours ?? 48}h
              </div>
              <div className="text-[10px] text-gray-300">Hold Period</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10 text-center">
              <div className="text-xs text-purple-200">Active Rules</div>
              <div className="text-lg font-bold text-white">
                {configs.length}
              </div>
              <div className="text-[10px] text-gray-300">Configured Tiers</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10 text-center">
              <div className="text-xs text-purple-200">Data Privacy</div>
              <div className="text-lg font-bold text-cyan-300">100%</div>
              <div className="text-[10px] text-gray-300">Customer Fees Hidden</div>
            </div>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-white/10">
          {[
            { id: "hierarchy", label: "🏢 4-Tier Hierarchy & Rules", desc: "Manage scopes & fees" },
            { id: "preview", label: "⚡ Rule Preview Calculator", desc: "Live instant test bench" },
            { id: "settlement", label: "💰 Settlement & Payout Policy", desc: "Hold period & limits" },
            { id: "cancellation", label: "🔄 Cancellation & Refund Policy", desc: "Refund % by time" },
            { id: "operations", label: "💳 Payment Operations Ecosystem", desc: "Transactions & Pay-Ins" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex flex-col items-start ${
                activeSubTab === tab.id
                  ? "bg-purple-600 text-white shadow-lg border border-purple-400"
                  : "bg-white/5 hover:bg-white/10 text-gray-200 border border-white/5"
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] text-purple-200/80 font-normal">{tab.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: 4-TIER HIERARCHY & RULES ─────────────────────────────────── */}
      {activeSubTab === "hierarchy" && (
        <div className="space-y-6">
          {/* Visual Precedence Guide Card */}
          <div className="bg-white rounded-2xl shadow p-6 border border-gray-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 pb-3 border-b">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  4-Tier Revenue Configuration Hierarchy
                </h2>
                <p className="text-xs text-gray-600 mt-0.5">
                  When a booking occurs, the revenue engine merges rules bottom-up. Higher tiers override lower tiers automatically.
                </p>
              </div>
              <button
                onClick={startCreateRule}
                className="mt-3 md:mt-0 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow flex items-center gap-1.5 transition"
              >
                <span>+ Add Override Rule</span>
              </button>
            </div>

            {/* Visual Step Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
              <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200">
                <div className="text-xs font-bold text-purple-700 mb-1">1️⃣ TIER 4 (Base)</div>
                <div className="font-bold text-gray-900 text-sm">Global Default</div>
                <div className="text-xs text-gray-600 mt-1">
                  Fallback for all vendors. Seeded at 10% commission.
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-xs font-bold text-blue-700 mb-1">2️⃣ TIER 3 (Category)</div>
                <div className="font-bold text-gray-900 text-sm">Vendor Type</div>
                <div className="text-xs text-gray-600 mt-1">
                  Gov (0%), Private (5%), Home Owner (8%). Overrides Global.
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-xs font-bold text-amber-700 mb-1">3️⃣ TIER 2 (Partner)</div>
                <div className="font-bold text-gray-900 text-sm">Specific Vendor</div>
                <div className="text-xs text-gray-600 mt-1">
                  Custom rates for a VIP or special seller account.
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-xs font-bold text-emerald-700 mb-1">4️⃣ TIER 1 (Highest)</div>
                <div className="font-bold text-gray-900 text-sm">Parking Space</div>
                <div className="text-xs text-gray-600 mt-1">
                  Top-priority rule overriding everything for a specific location.
                </div>
              </div>
            </div>

            {/* Rules Table */}
            {loading ? (
              <div className="py-16 text-center text-gray-500">Loading active configuration hierarchy...</div>
            ) : configs.length === 0 ? (
              <div className="py-16 text-center text-gray-500">No revenue rules found in DB.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b bg-gray-100/80 text-xs font-bold text-gray-600 uppercase tracking-wider">
                      <th className="py-3 px-4">Scope Tier</th>
                      <th className="py-3 px-4">Target Identity</th>
                      <th className="py-3 px-4">Platform Commission</th>
                      <th className="py-3 px-4">Convenience Fee</th>
                      <th className="py-3 px-4">GST Rate</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-sm">
                    {configs.map((cfg) => (
                      <tr key={cfg._id} className="hover:bg-gray-50 transition">
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-md text-xs font-bold border ${getScopeBadgeStyle(
                              cfg.scope
                            )}`}
                          >
                            {cfg.scope.replace("_", " ").toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-gray-900">
                          {cfg.scope === "global" && (
                            <span className="flex items-center gap-1.5">
                              <span>🌐 Platform Global Default</span>
                            </span>
                          )}
                          {cfg.scope === "vendor_type" && (
                            <span className="capitalize text-blue-700 font-bold">
                              🏢 {cfg.vendorType} Parking Sellers
                            </span>
                          )}
                          {cfg.scope === "vendor" && (
                            <span className="text-amber-700">
                              👤 Vendor #{cfg.vendorId?.slice(-8)}
                            </span>
                          )}
                          {cfg.scope === "parking_space" && (
                            <span className="text-emerald-700">
                              🅿️ Space #{cfg.parkingSpaceId?.slice(-8)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-purple-700">
                          {cfg.commissionRule ? (
                            <>
                              {cfg.commissionRule.value}
                              {cfg.commissionRule.type === "percentage" ? "%" : " ₹"}
                              <span className="text-xs font-normal text-gray-500 block capitalize">
                                ({cfg.commissionRule.type})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-medium text-gray-400 italic bg-gray-100 px-2 py-0.5 rounded">
                              Inherited
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-blue-700">
                          {cfg.convenienceFeeRule ? (
                            <>
                              {cfg.convenienceFeeRule.type === "percentage"
                                ? `${cfg.convenienceFeeRule.value}%`
                                : `₹${cfg.convenienceFeeRule.value}`}
                              <span className="text-xs font-normal text-gray-500 block capitalize">
                                ({cfg.convenienceFeeRule.type})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-medium text-gray-400 italic bg-gray-100 px-2 py-0.5 rounded">
                              Inherited
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-gray-700 font-medium">
                          {cfg.gstPercent !== undefined ? `${cfg.gstPercent}%` : <span className="text-xs text-gray-400 italic">18% (Inherited)</span>}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              cfg.isActive
                                ? "bg-green-100 text-green-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {cfg.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-3">
                          <button
                            onClick={() => startEditRule(cfg)}
                            className="text-purple-600 hover:text-purple-800 font-bold text-xs"
                          >
                            Edit
                          </button>
                          {cfg.scope !== "global" && (
                            <button
                              onClick={() => handleDeleteRule(cfg._id, cfg.scope)}
                              className="text-red-600 hover:text-red-800 font-bold text-xs"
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
      )}

      {/* ── TAB 2: LIVE RULE PREVIEW CALCULATOR ───────────────────────────── */}
      {activeSubTab === "preview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Controls Panel */}
          <div className="bg-white rounded-2xl shadow p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-4 pb-3 border-b">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>⚡ Test Bench Parameters</span>
              </h2>
              <span className="text-xs bg-purple-100 text-purple-800 font-bold px-2.5 py-1 rounded-full uppercase">
                60s TTL
              </span>
            </div>
            <p className="text-xs text-gray-600 mb-6">
              Simulate any booking scenario. Changes made in the rules tab reflect instantly without server restarts.
            </p>

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Vendor Category (Scope Tier 3)
                </label>
                <select
                  value={previewVendorType}
                  onChange={(e) => {
                    setPreviewVendorType(e.target.value);
                    setTimeout(calculatePreview, 50);
                  }}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 bg-gray-50 font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="government">Government (Seeded 0% Commission)</option>
                  <option value="private">Private (Seeded 5% Commission)</option>
                  <option value="home">Home Owner (Seeded 8% Commission)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Base Parking Rate (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={previewBasePrice}
                  onChange={(e) => setPreviewBasePrice(Number(e.target.value))}
                  onBlur={calculatePreview}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 bg-white font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Vehicle Type
                </label>
                <select
                  value={previewVehicleType}
                  onChange={(e) => {
                    setPreviewVehicleType(e.target.value);
                    setTimeout(calculatePreview, 50);
                  }}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 bg-gray-50 font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="car">Car / 4W</option>
                  <option value="bike">Bike / 2W</option>
                  <option value="truck">Truck / Heavy</option>
                </select>
              </div>

              <button
                onClick={calculatePreview}
                disabled={previewLoading}
                className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 font-bold py-3 rounded-xl shadow-lg text-white transition flex justify-center items-center mt-4"
              >
                {previewLoading ? "Calculating..." : "⚡ Recalculate Breakdown"}
              </button>
            </div>
          </div>

          {/* Breakdown Results */}
          <div className="lg:col-span-2 space-y-6">
            {/* Customer vs Seller Breakdown Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Card 1: Customer Snapshot (Full) */}
              <div className="bg-white rounded-2xl shadow p-6 border border-gray-200">
                <div className="flex items-center justify-between mb-3 pb-2 border-b">
                  <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                    <span>🛒 Customer Payable Snapshot</span>
                  </h3>
                  <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-semibold">
                    Full Snapshot
                  </span>
                </div>

                {breakdown ? (
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Base Parking Price:</span>
                      <span className="font-semibold text-gray-900">₹{breakdown.baseRate}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>(+) Convenience Fee:</span>
                      <span className="font-semibold text-blue-600">₹{breakdown.convenienceFee}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>(+) GST (18% on fees):</span>
                      <span className="font-semibold text-gray-700">
                        ₹{breakdown.gstAmount ?? ((breakdown.convenienceFee * 18) / 100).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-gray-900 pt-2 border-t bg-gray-50 p-2.5 rounded-xl">
                      <span>Customer Total Payable:</span>
                      <span className="text-purple-700">
                        ₹{breakdown.customerTotalPayable ?? (
                          breakdown.baseRate +
                          breakdown.convenienceFee +
                          (breakdown.gstAmount ?? Number(((breakdown.convenienceFee * 18) / 100).toFixed(2)))
                        ).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center text-gray-400 text-xs">No preview calculated</div>
                )}
              </div>

              {/* Card 2: Seller Privacy-Stripped View */}
              <div className="bg-white rounded-2xl shadow p-6 border border-purple-200">
                <div className="flex items-center justify-between mb-3 pb-2 border-b">
                  <h3 className="font-bold text-purple-900 text-sm flex items-center gap-1.5">
                    <span>👤 Seller Wallet View (Privacy Protected)</span>
                  </h3>
                  <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                    Customer Fees Hidden
                  </span>
                </div>

                {breakdown ? (
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Gross Parking Revenue:</span>
                      <span className="font-semibold text-gray-900">₹{breakdown.parkingRevenue}</span>
                    </div>
                    <div className="flex justify-between text-red-600">
                      <span>(-) Platform Commission:</span>
                      <span className="font-semibold">-₹{breakdown.platformCommission}</span>
                    </div>
                    <div className="flex justify-between text-gray-400 text-xs italic">
                      <span>Customer Convenience Fee:</span>
                      <span>[Hidden from Seller]</span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-emerald-800 pt-2 border-t bg-emerald-50 p-2.5 rounded-xl">
                      <span>Seller Net Earning:</span>
                      <span className="text-emerald-700">₹{breakdown.vendorNetEarning}</span>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center text-gray-400 text-xs">No preview calculated</div>
                )}
              </div>
            </div>

            {/* Platform Net Profit Summary Bar */}
            {breakdown && (
              <div className="bg-gradient-to-r from-purple-900 to-indigo-900 text-white rounded-2xl shadow p-6 border border-purple-700 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-purple-200 uppercase font-bold tracking-wider">
                    PLATFORM OPERATIONAL REVENUE
                  </div>
                  <div className="text-sm text-gray-300 mt-0.5">
                    Platform Net Revenue = Commission (₹{breakdown.platformCommission}) + Customer Fee (₹{breakdown.convenienceFee})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold text-yellow-300">
                    ₹{breakdown.platformNetProfit}
                  </div>
                  <div className="text-xs text-purple-200">Total Net Profit Generated</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: SETTLEMENT & PAYOUT POLICY ─────────────────────────────── */}
      {activeSubTab === "settlement" && (
        <div className="bg-white rounded-2xl shadow p-6 border border-gray-200 max-w-4xl">
          <div className="mb-6 pb-4 border-b">
            <h2 className="text-lg font-bold text-gray-900">
              💰 Seller Payout Hold Period & Settlement Cycle
            </h2>
            <p className="text-xs text-gray-600 mt-1">
              Configure how long funds remain in 'in_hold_period' before becoming eligible for withdrawal, along with minimum and maximum payout limits.
            </p>
          </div>

          {globalConfig && globalConfig.withdrawalRule ? (
            <form onSubmit={handleSaveGlobalPolicy} className="space-y-6 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Settlement Hold Period (Hours)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={globalConfig.withdrawalRule.holdPeriodHours}
                    onChange={(e) =>
                      updateWithdrawalField("holdPeriodHours", Number(e.target.value))
                    }
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-gray-50 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-gray-500 mt-1 block">
                    Time after booking completion before seller can withdraw funds (default: 48 hrs).
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Settlement Cycle Frequency
                  </label>
                  <select
                    value={globalConfig.withdrawalRule.settlementCycle}
                    onChange={(e) =>
                      updateWithdrawalField("settlementCycle", e.target.value)
                    }
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-gray-50 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="weekly">Weekly (Monday - Sunday)</option>
                    <option value="biweekly">Bi-weekly (Every 2 Weeks)</option>
                    <option value="monthly">Monthly Cycle</option>
                  </select>
                  <span className="text-xs text-gray-500 mt-1 block">
                    Default schedule for bulk/automated seller payout runs.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Minimum Withdrawal Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={globalConfig.withdrawalRule.minWithdrawalAmount}
                    onChange={(e) =>
                      updateWithdrawalField("minWithdrawalAmount", Number(e.target.value))
                    }
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-gray-50 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Maximum Withdrawal Limit (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={globalConfig.withdrawalRule.maxWithdrawalAmount}
                    onChange={(e) =>
                      updateWithdrawalField("maxWithdrawalAmount", Number(e.target.value))
                    }
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-gray-50 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="pt-4 border-t flex items-center gap-3">
                <input
                  type="checkbox"
                  id="reqAdminApproval"
                  checked={globalConfig.withdrawalRule.requireAdminApproval}
                  onChange={(e) =>
                    updateWithdrawalField("requireAdminApproval", e.target.checked)
                  }
                  className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                />
                <label
                  htmlFor="reqAdminApproval"
                  className="text-sm font-semibold text-gray-800"
                >
                  Require Super Admin manual approval before seller payout release
                </label>
              </div>

              <div className="flex justify-end pt-4 border-t">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-lg transition"
                >
                  {saving ? "Saving Policy..." : "Save Settlement & Hold Period Policy"}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-12 text-center text-gray-500">
              Loading Global config...
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: CANCELLATION & REFUND TIERS ────────────────────────────── */}
      {activeSubTab === "cancellation" && (
        <div className="bg-white rounded-2xl shadow p-6 border border-gray-200 max-w-4xl">
          <div className="flex items-center justify-between mb-6 pb-4 border-b">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                🔄 Customer Cancellation & Tiered Refund Percentage Rules
              </h2>
              <p className="text-xs text-gray-600 mt-1">
                Define customer refund percentages and platform retention fees based on hours remaining before booking start.
              </p>
            </div>
            <button
              type="button"
              onClick={addTier}
              className="bg-purple-100 hover:bg-purple-200 text-purple-700 px-3.5 py-2 rounded-xl text-xs font-bold transition"
            >
              + Add Tier
            </button>
          </div>

          {globalConfig && globalConfig.cancellationRules ? (
            <form onSubmit={handleSaveGlobalPolicy} className="space-y-6">
              <div className="space-y-3">
                {globalConfig.cancellationRules.tiers.map((tier, index) => (
                  <div
                    key={index}
                    className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <span className="text-xs font-bold text-purple-800 bg-purple-100 px-2.5 py-1 rounded-md">
                        Tier {index + 1}
                      </span>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600">
                          Hours Before Start
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={tier.hoursBeforeStart}
                          onChange={(e) =>
                            updateTier(index, "hoursBeforeStart", Number(e.target.value))
                          }
                          className="border rounded-lg px-3 py-1.5 text-sm font-bold w-28 bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-600">
                          Customer Refund (%)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={tier.refundPercent}
                          onChange={(e) =>
                            updateTier(index, "refundPercent", Number(e.target.value))
                          }
                          className="border rounded-lg px-3 py-1.5 text-sm font-bold text-emerald-700 w-28 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600">
                          Platform Retain (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={tier.platformRetainFee}
                          onChange={(e) =>
                            updateTier(index, "platformRetainFee", Number(e.target.value))
                          }
                          className="border rounded-lg px-3 py-1.5 text-sm font-bold text-purple-700 w-28 bg-white"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => removeTier(index)}
                        className="text-red-500 hover:text-red-700 text-xs font-bold px-2 pt-4"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-4 border-t">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-lg transition"
                >
                  {saving ? "Saving Policy..." : "Save Cancellation Tiers Platform-Wide"}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-12 text-center text-gray-500">
              Loading cancellation policy...
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5: PAYMENT OPERATIONS ECOSYSTEM ───────────────────────────── */}
      {activeSubTab === "operations" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow p-6 border border-gray-200">
            <h2 className="text-lg font-bold text-gray-900 mb-2">
              💳 Payment Operations Ecosystem
            </h2>
            <p className="text-xs text-gray-600 mb-6">
              Quickly jump to transaction inspection, seller pay-in disbursements, or regional state convenience fee pricing.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div
                onClick={() => onNavigateToTab && onNavigateToTab("paymendetail")}
                className="p-6 rounded-2xl bg-purple-50 hover:bg-purple-100/80 border border-purple-200 cursor-pointer transition group"
              >
                <div className="text-2xl mb-2">🔍</div>
                <div className="font-bold text-purple-900 text-base group-hover:text-purple-700">
                  Payment Transactions
                </div>
                <div className="text-xs text-gray-600 mt-1">
                  Inspect UPI VPAs, Razorpay RRNs, Bank names, and verify customer payment records.
                </div>
              </div>

              <div
                onClick={() => onNavigateToTab && onNavigateToTab("payin")}
                className="p-6 rounded-2xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200 cursor-pointer transition group"
              >
                <div className="text-2xl mb-2">💸</div>
                <div className="font-bold text-blue-900 text-base group-hover:text-blue-700">
                  Pay-In & Disbursements
                </div>
                <div className="text-xs text-gray-600 mt-1">
                  Review seller wallet balances, approve withdrawal requests, and process bank payouts.
                </div>
              </div>

              <div
                onClick={() => onNavigateToTab && onNavigateToTab("statepricing")}
                className="p-6 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 cursor-pointer transition group"
              >
                <div className="text-2xl mb-2">🗺️</div>
                <div className="font-bold text-emerald-900 text-base group-hover:text-emerald-700">
                  State Pricing Rules
                </div>
                <div className="text-xs text-gray-600 mt-1">
                  Configure state-level convenience fees, handling charges, and GST percentages.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD / EDIT REVENUE RULE ───────────────────────────────── */}
      {showRuleModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 relative animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              {editingId ? "Edit Revenue Rule Override" : "Add Revenue Rule Override"}
            </h3>

            <form onSubmit={handleSaveRule} className="space-y-4 text-sm">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Scope Tier</label>
                <select
                  value={ruleForm.scope}
                  disabled={ruleForm.scope === "global"}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, scope: e.target.value as any })
                  }
                  className="w-full border rounded-xl px-3.5 py-2.5 bg-gray-50 font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="global">Tier 4: Global Default (All Vendors)</option>
                  <option value="vendor_type">Tier 3: Vendor Type Override</option>
                  <option value="vendor">Tier 2: Specific Vendor Override</option>
                  <option value="parking_space">Tier 1: Specific Parking Space Override</option>
                </select>
              </div>

              {ruleForm.scope === "vendor_type" && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Vendor Category
                  </label>
                  <select
                    value={ruleForm.vendorType || "government"}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, vendorType: e.target.value as any })
                    }
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="government">Government (Seeded 0%)</option>
                    <option value="private">Private (Seeded 5%)</option>
                    <option value="home">Home Owner (Seeded 8%)</option>
                  </select>
                </div>
              )}

              {ruleForm.scope === "vendor" && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Seller / Vendor MongoDB ID
                  </label>
                  <input
                    type="text"
                    value={ruleForm.vendorId || ""}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, vendorId: e.target.value })
                    }
                    placeholder="24-char ObjectId"
                    required
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              {ruleForm.scope === "parking_space" && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Parking Space MongoDB ID
                  </label>
                  <input
                    type="text"
                    value={ruleForm.parkingSpaceId || ""}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, parkingSpaceId: e.target.value })
                    }
                    placeholder="24-char ObjectId"
                    required
                    className="w-full border rounded-xl px-3.5 py-2.5 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              {/* Commission Rule Configuration */}
              <div className="border-t pt-3">
                <label className="block font-bold text-gray-900 mb-2">
                  Platform Commission Rule
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Type</label>
                    <select
                      value={ruleForm.commissionRule.type}
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          commissionRule: {
                            ...ruleForm.commissionRule,
                            type: e.target.value as any,
                          },
                        })
                      }
                      className="w-full border rounded-lg px-3 py-2 bg-white font-medium focus:outline-none"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Flat (₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      Value ({ruleForm.commissionRule.type === "percentage" ? "%" : "₹"})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={ruleForm.commissionRule.value}
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          commissionRule: {
                            ...ruleForm.commissionRule,
                            value: Number(e.target.value),
                          },
                        })
                      }
                      required
                      className="w-full border rounded-lg px-3 py-2 bg-white font-bold focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Convenience Fee Configuration */}
              <div className="border-t pt-3">
                <label className="block font-bold text-gray-900 mb-2">
                  Customer Convenience Fee Rule
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Type</label>
                    <select
                      value={ruleForm.convenienceFeeRule.type}
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          convenienceFeeRule: {
                            ...ruleForm.convenienceFeeRule,
                            type: e.target.value as any,
                          },
                        })
                      }
                      className="w-full border rounded-lg px-3 py-2 bg-white font-medium focus:outline-none"
                    >
                      <option value="fixed">Fixed Flat (₹)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      Value ({ruleForm.convenienceFeeRule.type === "percentage" ? "%" : "₹"})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={ruleForm.convenienceFeeRule.value}
                      onChange={(e) =>
                        setRuleForm({
                          ...ruleForm,
                          convenienceFeeRule: {
                            ...ruleForm.convenienceFeeRule,
                            value: Number(e.target.value),
                          },
                        })
                      }
                      required
                      className="w-full border rounded-lg px-3 py-2 bg-white font-bold focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="ruleActive"
                  checked={ruleForm.isActive}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, isActive: e.target.checked })
                  }
                  className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                />
                <label htmlFor="ruleActive" className="text-sm font-semibold text-gray-800">
                  Rule Active (Enabled in 4-Tier Resolution)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setShowRuleModal(false)}
                  className="px-4 py-2 border rounded-xl text-gray-600 hover:bg-gray-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-lg transition"
                >
                  {saving ? "Saving..." : "Save Rule Override"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
