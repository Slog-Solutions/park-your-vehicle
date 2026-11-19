import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import {
  MdAccountTree,
  MdBolt,
  MdBarChart,
  MdPayments,
  MdSync,
  MdAttachMoney,
  MdTrendingUp,
} from "react-icons/md";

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
  handlingFeeRule?: RuleItem;
  gstRule?: {
    percent: number;
    appliesTo: {
      parkingRevenue: boolean;
      platformFees: boolean;
      commission: boolean;
    };
  };
  lateExitRule?: {
    graceMinutes: number;
    feeType: "hourly_multiplier" | "fixed_fine";
    multiplier: number;
    fixedFine: number;
  };
  withdrawalRule?: WithdrawalRule;
  cancellationRules?: {
    enabled: boolean;
    tiers: CancellationTier[];
    noShowRefundPercent?: number;
    refundableComponents?: {
      parkingRevenue: boolean;
      convenienceFee: boolean;
      handlingFee: boolean;
      bookingFee: boolean;
      gstOnParkingRevenue: boolean;
      gstOnPlatformFees: boolean;
    };
    vendorEarningOnRefund?: "zero" | "proportional";
  };
  isActive: boolean;
};

type SellerTarget = {
  _id: string;
  name: string;
  email: string;
  vendorType?: string;
  phone?: string;
};

type ParkingTarget = {
  _id: string;
  title: string;
  address: string;
  vendorType?: string;
  ownerName: string;
  ownerEmail: string;
};

interface PaymentManagementHubProps {
  onNavigateToTab?: (tab: string) => void;
  initialTab?: "rules" | "preview" | "analytics" | "seller_settlements" | "policies";
}

export default function PaymentManagementHub({ onNavigateToTab, initialTab = "rules" }: PaymentManagementHubProps = {}) {
  const [activeTab, setActiveTab] = useState<"rules" | "preview" | "analytics" | "seller_settlements" | "policies">(initialTab);
  const [configs, setConfigs] = useState<RevenueConfigDoc[]>([]);
  const [loading, setLoading] = useState(false);

  // Targets for dropdown selection
  const [sellers, setSellers] = useState<SellerTarget[]>([]);
  const [parkings, setParkings] = useState<ParkingTarget[]>([]);

  // Financial Analytics & Seller Settlements State
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState("last30");
  const [gatewayFilter, setGatewayFilter] = useState("All Gateways");
  const [statusFilter, setStatusFilter] = useState("All Statuses");
  const [selectedLedgerSeller, setSelectedLedgerSeller] = useState<any | null>(null);

  // Rule Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<RevenueConfigDoc | null>(null);
  const [formScope, setFormScope] = useState<"global" | "vendor_type" | "vendor" | "parking_space">("vendor_type");
  const [formVendorType, setFormVendorType] = useState<"government" | "private" | "home">("private");
  const [formTargetId, setFormTargetId] = useState<string>("");
  const [formCommissionType, setFormCommissionType] = useState<"percentage" | "fixed">("percentage");
  const [formCommissionValue, setFormCommissionValue] = useState<number>(10);
  const [formConvenienceFeeType, setFormConvenienceFeeType] = useState<"fixed" | "percentage">("fixed");
  const [formConvenienceFeeValue, setFormConvenienceFeeValue] = useState<number>(15);
  const [formHandlingFeeType, setFormHandlingFeeType] = useState<"fixed" | "percentage">("fixed");
  const [formHandlingFeeValue, setFormHandlingFeeValue] = useState<number>(0);
  const [formGstPercent, setFormGstPercent] = useState<number>(18);
  const [formGstAppliesTo, setFormGstAppliesTo] = useState({ parkingRevenue: false, platformFees: true, commission: true });
  const [formLateExitGraceMinutes, setFormLateExitGraceMinutes] = useState<number>(0);
  const [formLateExitFeeType, setFormLateExitFeeType] = useState<"hourly_multiplier" | "fixed_fine">("hourly_multiplier");
  const [formLateExitMultiplier, setFormLateExitMultiplier] = useState<number>(1);
  const [formLateExitFixedFine, setFormLateExitFixedFine] = useState<number>(0);
  const [formHoldHours, setFormHoldHours] = useState<number>(0);

  // Rule Preview Test Bench State
  const [previewBookingAmount, setPreviewBookingAmount] = useState<number>(100);
  const [previewVendorType, setPreviewVendorType] = useState<string>("private");
  const [previewVendorId, setPreviewVendorId] = useState<string>("");
  const [previewParkingId, setPreviewParkingId] = useState<string>("");
  const [previewResult, setPreviewResult] = useState<any>(null);

  // Toast / Status Message
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    loadConfigs();
    loadTargets();
    loadAnalytics();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadConfigs = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/revenue-config");
      if (res.data?.success) {
        setConfigs(res.data.configs || []);
      }
    } catch (err) {
      console.error("Failed to load revenue configs:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadTargets = async () => {
    try {
      const res = await api.get("/admin/revenue-config/targets");
      if (res.data?.success) {
        setSellers(res.data.sellers || []);
        setParkings(res.data.parkings || []);
      }
    } catch (err) {
      console.error("Failed to load revenue targets:", err);
    }
  };

  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const res = await api.get("/admin/revenue-config/analytics", {
        params: {
          dateRange: dateFilter,
          gateway: gatewayFilter !== "All Gateways" ? gatewayFilter : undefined,
          status: statusFilter !== "All Statuses" ? statusFilter : undefined,
        },
      });
      if (res.data?.success) {
        setAnalyticsData(res.data);
      }
    } catch (err) {
      console.error("Failed to load financial analytics:", err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const getTargetName = (cfg: RevenueConfigDoc) => {
    if (cfg.scope === "global") return "Global Platform Default";
    if (cfg.scope === "vendor_type") {
      return `All ${cfg.vendorType ? cfg.vendorType.toUpperCase() : "PRIVATE"} Vendors`;
    }
    if (cfg.scope === "vendor") {
      const found = sellers.find((s) => s._id === cfg.vendorId);
      return found ? `${found.name || found.email} (${found.email})` : `Seller ID: ${cfg.vendorId}`;
    }
    if (cfg.scope === "parking_space") {
      const found = parkings.find((p) => p._id === cfg.parkingSpaceId);
      return found ? `${found.title} • Owner: ${found.ownerName}` : `Parking ID: ${cfg.parkingSpaceId}`;
    }
    return "-";
  };

  const handleOpenModal = (cfg?: RevenueConfigDoc) => {
    if (cfg) {
      setEditingConfig(cfg);
      setFormScope(cfg.scope);
      setFormVendorType(cfg.vendorType || "private");
      setFormTargetId(cfg.vendorId || cfg.parkingSpaceId || "");
      setFormCommissionType(cfg.commissionRule?.type === "fixed" ? "fixed" : "percentage");
      setFormCommissionValue(cfg.commissionRule?.value || 10);
      setFormConvenienceFeeType(cfg.convenienceFeeRule?.type === "percentage" ? "percentage" : "fixed");
      setFormConvenienceFeeValue(cfg.convenienceFeeRule?.value || 15);
      setFormHandlingFeeType(cfg.handlingFeeRule?.type === "percentage" ? "percentage" : "fixed");
      setFormHandlingFeeValue(cfg.handlingFeeRule?.value || 0);
      setFormGstPercent(cfg.gstRule?.percent || 18);
      setFormGstAppliesTo(cfg.gstRule?.appliesTo || { parkingRevenue: false, platformFees: true, commission: true });
      setFormLateExitGraceMinutes(cfg.lateExitRule?.graceMinutes || 0);
      setFormLateExitFeeType(cfg.lateExitRule?.feeType === "fixed_fine" ? "fixed_fine" : "hourly_multiplier");
      setFormLateExitMultiplier(cfg.lateExitRule?.multiplier || 1);
      setFormLateExitFixedFine(cfg.lateExitRule?.fixedFine || 0);
      // `?? 0`, not `|| 48` — 0 (settle immediately, the real value most
      // configs now hold) is falsy, and `||` would silently swap it back
      // for the old 48h default every time this edit form opens, risking
      // an admin re-introducing the hold on save without ever touching
      // this field themselves.
      setFormHoldHours(cfg.withdrawalRule?.holdPeriodHours ?? 0);
    } else {
      setEditingConfig(null);
      setFormScope("vendor_type");
      setFormVendorType("private");
      setFormTargetId("");
      setFormCommissionType("percentage");
      setFormCommissionValue(10);
      setFormConvenienceFeeType("fixed");
      setFormConvenienceFeeValue(15);
      setFormHandlingFeeType("fixed");
      setFormHandlingFeeValue(0);
      setFormGstPercent(18);
      setFormGstAppliesTo({ parkingRevenue: false, platformFees: true, commission: true });
      setFormLateExitGraceMinutes(0);
      setFormLateExitFeeType("hourly_multiplier");
      setFormLateExitMultiplier(1);
      setFormLateExitFixedFine(0);
      setFormHoldHours(0);
    }
    setIsModalOpen(true);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        scope: formScope,
        commissionRule: { type: formCommissionType, value: Number(formCommissionValue) },
        convenienceFeeRule: { type: formConvenienceFeeType, value: Number(formConvenienceFeeValue) },
        handlingFeeRule: { type: formHandlingFeeType, value: Number(formHandlingFeeValue) },
        gstRule: { percent: Number(formGstPercent), appliesTo: formGstAppliesTo },
        lateExitRule: {
          graceMinutes: Number(formLateExitGraceMinutes),
          feeType: formLateExitFeeType,
          multiplier: Number(formLateExitMultiplier),
          fixedFine: Number(formLateExitFixedFine)
        },
        // Dot-notation key, not a nested `withdrawalRule: {...}` object —
        // upsertRevenueConfig does `$set: updateData` verbatim
        // (admin.controller.js), and MongoDB's $set REPLACES an entire
        // subdocument when the value is a nested object, it doesn't merge
        // it. This form only ever edits holdPeriodHours; sending a whole
        // withdrawalRule object here previously clobbered every sibling
        // field (minWithdrawalAmount, maxWithdrawalAmount, settlementCycle,
        // requireAdminApproval, ...) back to hardcoded values on every
        // save — including ones set through the dedicated Withdrawal Rules
        // editor. The dotted key patches just this one field.
        "withdrawalRule.holdPeriodHours": Number(formHoldHours),
        isActive: true,
      };

      if (formScope === "vendor_type") {
        payload.vendorType = formVendorType;
      } else if (formScope === "vendor") {
        if (!formTargetId) return alert("Please select a Vendor / Seller from the dropdown list.");
        payload.vendorId = formTargetId;
      } else if (formScope === "parking_space") {
        if (!formTargetId) return alert("Please select a Parking Space from the dropdown list.");
        payload.parkingSpaceId = formTargetId;
      }

      const res = await api.post("/admin/revenue-config", payload);
      if (res.data?.success) {
        showToast("Revenue rule saved successfully!");
        setIsModalOpen(false);
        loadConfigs();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Error saving revenue rule");
    }
  };

  const handleDeleteConfig = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this revenue rule override?")) return;
    try {
      await api.delete(`/admin/revenue-config/${id}`);
      showToast("Rule deleted successfully!");
      loadConfigs();
    } catch (err) {
      alert("Failed to delete revenue rule");
    }
  };

  const runPreviewCalculation = async () => {
    try {
      const res = await api.post("/admin/revenue-config/preview", {
        basePrice: previewBookingAmount,
        vendorType: previewVendorType,
        vendorId: previewVendorId || undefined,
        parkingSpaceId: previewParkingId || undefined,
      });
      if (res.data?.success) {
        setPreviewResult(res.data.breakdown);
      }
    } catch (err) {
      console.error("Preview failed:", err);
    }
  };

  const handlePaySeller = async (sellerId: string, sellerName: string, amount: number) => {
    if (!window.confirm(`Process instant settlement payout of ₹${amount.toLocaleString()} to ${sellerName}?`)) return;
    try {
      const res = await api.post("/admin/revenue-config/settle-payout", {
        sellerId,
        amount,
        note: `Instant Admin Payout - ${new Date().toLocaleDateString()}`,
      });
      if (res.data?.success) {
        showToast(`Successfully recorded ₹${amount.toLocaleString()} payout to ${sellerName}!`);
        loadAnalytics();
      }
    } catch (err) {
      alert("Error recording seller payout");
    }
  };

  const ops = analyticsData?.operationsMetrics || {
    todaysTransactions: { count: 0, amount: 0 },
    successfulPayments: { count: 0, amount: 0 },
    failedPayments: { count: 0, amount: 0 },
    pendingPayments: { count: 0, amount: 0 },
    refunds: { count: 0, amount: 0 },
    chargebacks: { count: 0, amount: 0 },
    gatewayErrors: { count: 0, amount: 0 },
    settlementQueue: { count: 0, amount: 0 },
    paymentTrends: { growthPercent: 0, direction: "up" },
  };

  const rev = analyticsData?.revenueAnalytics || {
    gbv: 0,
    platformRevenue: 0,
    commissionRevenue: 0,
    convenienceFeeRevenue: 0,
    bookingFeeRevenue: 0,
    gatewayCost: 0,
    refundCost: 0,
    cancellationRevenue: 0,
    lateExitRevenue: 0,
    subscriptionRevenue: 0,
    advertisementRevenue: 0,
    referralCost: 0,
    sellerEarnings: 0,
    netPlatformProfit: 0,
  };

  const charts = analyticsData?.charts || {
    revenueTrend: [],
    commissionTrend: [],
    settlementTrend: [],
    topPerformingParking: [],
    topSellers: [],
    revenueByVendorType: [],
    revenueByCity: [],
    monthlyGrowth: [],
    dailyRevenue: [],
  };

  const sellerSettlement = analyticsData?.sellerSettlementSection || {
    metrics: {
      pendingPayouts: { amount: 0, count: 0 },
      completedPayouts: { amount: 0, count: 0 },
      holdBalance: { amount: 0, count: 0 },
      withdrawableBalance: { amount: 0, count: 0 },
      settlementSchedule: "N/A",
      processingQueueCount: 0,
    },
    rows: [],
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-xl">
          <span>✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner (UI Red Theme) */}
      <div className="border-b border-red-100 bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-6 py-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full bg-red-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-600 border border-red-200">
                  Payment Operations • Red UI
                </span>
                <span className="text-xs font-medium text-slate-500">4-Tier Hierarchy & Settlement Control</span>
              </div>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
                Payment Management Hub
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Centralized Revenue Engine, 4-Tier Commission Rules, Financial Operations Console, and Seller Settlements.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => {
                  loadConfigs();
                  loadAnalytics();
                  showToast("Data refreshed!");
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-red-50 hover:text-red-600 transition-colors"
              >
                Refresh Data
              </button>
              <button
                onClick={() => handleOpenModal()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-600/20 hover:bg-red-700 transition-colors"
              >
                + Add Override Rule
              </button>
            </div>
          </div>

          {/* Navigation Tabs (Red UI Theme) */}
          <div className="mt-8 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {[
              { id: "rules", label: "4-Tier Hierarchy & Rules", desc: "Manage scopes & override fees", icon: <MdAccountTree className="text-base shrink-0" /> },
              { id: "preview", label: "Rule Preview Calculator", desc: "Live instant test bench", icon: <MdBolt className="text-base shrink-0" /> },
              { id: "analytics", label: "Financial Operations & Analytics", desc: "All 14 analytics KPIs & 10 charts", icon: <MdBarChart className="text-base shrink-0" /> },
              { id: "seller_settlements", label: "Seller Settlement Section", desc: "Payout queue & ledger history", icon: <MdPayments className="text-base shrink-0" /> },
              { id: "policies", label: "Settlement & Refund Policies", desc: "Hold period & refund rules", icon: <MdSync className="text-base shrink-0" /> },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex flex-col rounded-xl px-4 py-2.5 text-left transition-all ${
                    active
                      ? "bg-red-600 text-white shadow-md shadow-red-600/20 font-bold"
                      : "bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-600"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className={`text-base ${active ? "text-white" : "text-slate-500"}`}>
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                  </span>
                  <span className={`text-xs ${active ? "text-red-100" : "text-slate-500"}`}>{tab.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* =========================================================
            TAB 1: 4-TIER HIERARCHY & RULES
        ========================================================= */}
        {activeTab === "rules" && (
          <div className="space-y-6">
            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                <span className="text-xs font-semibold uppercase text-red-600">Global Default</span>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {configs.find((c) => c.scope === "global")?.commissionRule?.value || 10}%
                </p>
                <p className="mt-1 text-xs text-slate-500">Base commission across all bookings</p>
              </div>
              <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                <span className="text-xs font-semibold uppercase text-red-600">Settlement Hold</span>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {/* `?? 0` not `|| 48` — 0 (settle immediately, the actual
                      default now) is a real, meaningful value that `||`
                      would wrongly treat as falsy and replace with a stale
                      fallback. configs.find(...scope==='global') matches
                      the Global Default card above — configs[0] isn't
                      guaranteed to be the global-scope doc. */}
                  {configs.find((c) => c.scope === "global")?.withdrawalRule?.holdPeriodHours ?? 0}h
                </p>
                <p className="mt-1 text-xs text-slate-500">Security hold period before withdrawal</p>
              </div>
              <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                <span className="text-xs font-semibold uppercase text-red-600">Active Rules</span>
                <p className="mt-2 text-2xl font-black text-slate-900">{configs.slice(3).length}</p>
                <p className="mt-1 text-xs text-slate-500">Configured override tiers</p>
              </div>
              <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                <span className="text-xs font-semibold uppercase text-red-600">Data Privacy</span>
                <p className="mt-2 text-2xl font-black text-slate-900">100% Protected</p>
                <p className="mt-1 text-xs text-slate-500">Customer fees hidden from sellers</p>
              </div>
            </div>

            {/* Rules Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Active Commission & Fee Hierarchy</h3>
                  <p className="text-xs text-slate-500">
                    Highest priority rules are evaluated first (Parking Override &gt; Vendor Override &gt; Vendor Type &gt; Global).
                  </p>
                </div>
                <button
                  onClick={() => handleOpenModal()}
                  className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700"
                >
                  + Add New Override
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3.5">Tier / Scope</th>
                      <th className="px-6 py-3.5">Target Scope Name</th>
                      <th className="px-6 py-3.5">Commission Rate</th>
                      <th className="px-6 py-3.5">Convenience Fee</th>
                      <th className="px-6 py-3.5">Handling Fee</th>
                      <th className="px-6 py-3.5">Late Exit Fee</th>
                      <th className="px-6 py-3.5">GST</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {configs.slice(3).length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-6 py-8 text-center text-slate-500">
                          No custom revenue rules found.
                        </td>
                      </tr>
                    ) : (
                      configs.slice(3).map((c) => {
                        const isGlobal = c.scope === "global";
                        const tierBadge =
                          c.scope === "global"
                            ? "bg-slate-100 text-slate-700"
                            : c.scope === "vendor_type"
                            ? "bg-blue-100 text-blue-800"
                            : c.scope === "vendor"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800";

                        return (
                          <tr key={c._id || c.scope} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-6 py-4 font-semibold text-slate-900">
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${tierBadge}`}>
                                {c.scope === "global" && "Tier 0: Global"}
                                {c.scope === "vendor_type" && "Tier 1: Vendor Type"}
                                {c.scope === "vendor" && "Tier 2: Specific Seller"}
                                {c.scope === "parking_space" && "Tier 3: Parking Space"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-700 font-medium">
                              {getTargetName(c)}
                            </td>
                            <td className="px-6 py-4 font-bold text-red-600">
                              {c.commissionRule?.type === "fixed"
                                ? `₹${c.commissionRule.value} Fixed`
                                : `${c.commissionRule?.value || 10}% Commission`}
                            </td>
                            <td className="px-6 py-4 text-slate-600">
                              {c.convenienceFeeRule?.type === "percentage"
                                ? `${c.convenienceFeeRule.value}%`
                                : `₹${c.convenienceFeeRule?.value || 15}`}
                            </td>
                            <td className="px-6 py-4 text-slate-600">
                              {c.handlingFeeRule?.type === "percentage"
                                ? `${c.handlingFeeRule.value}%`
                                : `₹${c.handlingFeeRule?.value || 0}`}
                            </td>
                            <td className="px-6 py-4 text-slate-600">
                              {c.lateExitRule?.feeType === "fixed_fine"
                                ? `₹${c.lateExitRule.fixedFine || 0} Fixed`
                                : `${c.lateExitRule?.multiplier || 1}x / min`}
                            </td>
                            <td className="px-6 py-4 text-slate-600">{c.gstRule?.percent || 18}%</td>
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                Active
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right space-x-2">
                              <button
                                onClick={() => handleOpenModal(c)}
                                className="text-xs font-semibold text-red-600 hover:text-red-800"
                              >
                                Edit
                              </button>
                              {!isGlobal ? (
                                <button
                                  onClick={() => handleDeleteConfig(c._id!)}
                                  className="text-xs font-semibold text-slate-400 hover:text-red-600"
                                >
                                  Delete
                                </button>
                              ) : (
                                <span className="text-xs text-slate-300 italic" title="Global fallback rule cannot be deleted">--</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 2: RULE PREVIEW CALCULATOR
        ========================================================= */}
        {activeTab === "preview" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900">Live Test Bench</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Simulate any booking amount against your 4-tier rules to inspect real-time fee splits.
                </p>

                <div className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500">Booking Amount (₹)</label>
                    <input
                      type="number"
                      value={previewBookingAmount}
                      onChange={(e) => setPreviewBookingAmount(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500">Vendor Type</label>
                    <select
                      value={previewVendorType}
                      onChange={(e) => setPreviewVendorType(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 bg-white focus:border-red-600 focus:outline-none"
                    >
                      <option value="private">Private Commercial Lot</option>
                      <option value="government">Government / Municipal Lot</option>
                      <option value="home">Home / Residential Driveway</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500">Specific Seller (Optional)</label>
                    <select
                      value={previewVendorId}
                      onChange={(e) => setPreviewVendorId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 bg-white focus:border-red-600 focus:outline-none"
                    >
                      <option value="">-- None (Test General Scope) --</option>
                      {sellers.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name || s.email} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500">Specific Parking (Optional)</label>
                    <select
                      value={previewParkingId}
                      onChange={(e) => setPreviewParkingId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 bg-white focus:border-red-600 focus:outline-none"
                    >
                      <option value="">-- None (Test General Scope) --</option>
                      {parkings.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.title} • (Owner: {p.ownerName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={runPreviewCalculation}
                    className="w-full rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-md shadow-red-600/20 hover:bg-red-700 transition-colors"
                  >
                    Calculate Financial Split →
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900">Financial Breakdown Preview</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Instant calculated split of customer charges, platform commission, and seller earnings.
                </p>

                {previewResult ? (
                  <div className="mt-6 space-y-5">
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 flex items-center justify-between">
                      <div>
                        <span className="text-xs uppercase text-slate-500 font-semibold">Applied Rule Tier</span>
                        <p className="text-sm font-bold text-red-600 uppercase">{previewResult.appliedRuleScope || "global"}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs uppercase text-slate-500 font-semibold">Base Booking Rate</span>
                        <p className="text-lg font-black text-slate-900">₹{previewResult.baseBookingFee || previewBookingAmount}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-xl border border-red-100 bg-red-50/50 p-4">
                        <span className="text-xs font-semibold uppercase text-red-600">Platform Commission</span>
                        <p className="mt-1 text-2xl font-black text-red-600">₹{previewResult.platformCommission || 10}</p>
                        <span className="text-xs text-slate-500">Deducted from booking fee</span>
                      </div>
                      <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                        <span className="text-xs font-semibold uppercase text-emerald-700">Vendor Net Earning</span>
                        <p className="mt-1 text-2xl font-black text-emerald-700">
                          ₹{previewResult.vendorNetEarning || previewBookingAmount - 10}
                        </p>
                        <span className="text-xs text-slate-500">Credited to seller wallet</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 text-sm">
                      <div className="flex justify-between text-slate-600">
                        <span>Convenience Fee (Customer Side):</span>
                        <span className="font-semibold text-slate-900">₹{previewResult.convenienceFee || 0}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Handling Fee:</span>
                        <span className="font-semibold text-slate-900">₹{previewResult.handlingFee || 0}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Late Exit Fee:</span>
                        <span className="font-semibold text-slate-900">₹{previewResult.lateFee || 0}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Total GST Amount:</span>
                        <span className="font-semibold text-slate-900">
                          ₹{((previewResult.gstOnPlatformFees || 0) + (previewResult.gstOnParkingRevenue || 0) + (previewResult.gstOnCommission || 0)).toFixed(2)}
                        </span>
                      </div>
                      <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-slate-900">
                        <span>Total Customer Payment:</span>
                        <span className="text-red-600">₹{previewResult.customerPaid || previewBookingAmount}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-12 flex flex-col items-center justify-center text-center py-10">
                    <p className="text-sm font-semibold text-slate-400">
                      Enter a booking amount and click "Calculate Financial Split" to inspect real-time results.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 3: FINANCIAL OPERATIONS & ADVANCED ANALYTICS CONSOLE
        ========================================================= */}
        {activeTab === "analytics" && (
          <div className="space-y-8">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    loadAnalytics();
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-red-600 focus:outline-none"
                >
                  <option value="today">Today</option>
                  <option value="last7">Last 7 Days</option>
                  <option value="last30">Last 30 Days</option>
                  <option value="thisMonth">This Month</option>
                  <option value="all">All Time</option>
                </select>

                <select
                  value={gatewayFilter}
                  onChange={(e) => {
                    setGatewayFilter(e.target.value);
                    loadAnalytics();
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-red-600 focus:outline-none"
                >
                  <option value="All Gateways">All Gateways</option>
                  <option value="Razorpay">Razorpay</option>
                  <option value="Stripe">Stripe</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    loadAnalytics();
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-red-600 focus:outline-none"
                >
                  <option value="All Statuses">All Statuses</option>
                  <option value="Successful">Successful</option>
                  <option value="Pending">Pending</option>
                  <option value="Failed">Failed</option>
                  <option value="Refunded">Refunded</option>
                  <option value="Chargeback">Chargeback</option>
                </select>
              </div>

              <span className="text-xs font-medium text-slate-500">
                Live Console Data • Updated {new Date().toLocaleTimeString()}
              </span>
            </div>

            {/* 1. OPERATIONS METRICS CARDS (10 Dedicated Cards) */}
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-red-600">
                <MdBolt className="text-base" />
                <span>Payment Operations & Gateway KPIs</span>
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Today's Transactions</span>
                  <p className="mt-1 text-xl font-black text-slate-900">{ops.todaysTransactions.count}</p>
                  <p className="text-xs font-bold text-emerald-600">₹{ops.todaysTransactions.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Successful Payments</span>
                  <p className="mt-1 text-xl font-black text-emerald-700">{ops.successfulPayments.count}</p>
                  <p className="text-xs font-bold text-slate-700">₹{ops.successfulPayments.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Failed Payments</span>
                  <p className="mt-1 text-xl font-black text-red-600">{ops.failedPayments.count}</p>
                  <p className="text-xs font-bold text-slate-500">₹{ops.failedPayments.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Pending Payments</span>
                  <p className="mt-1 text-xl font-black text-amber-600">{ops.pendingPayments.count}</p>
                  <p className="text-xs font-bold text-slate-500">₹{ops.pendingPayments.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Refunds Processed</span>
                  <p className="mt-1 text-xl font-black text-slate-900">{ops.refunds.count}</p>
                  <p className="text-xs font-bold text-slate-500">₹{ops.refunds.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Chargebacks</span>
                  <p className="mt-1 text-xl font-black text-red-600">{ops.chargebacks.count}</p>
                  <p className="text-xs font-bold text-slate-500">₹{ops.chargebacks.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Gateway Errors</span>
                  <p className="mt-1 text-xl font-black text-slate-900">{ops.gatewayErrors.count}</p>
                  <p className="text-xs font-bold text-slate-500">₹{ops.gatewayErrors.amount.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Settlement Queue</span>
                  <p className="mt-1 text-xl font-black text-slate-900">{ops.settlementQueue.count} Sellers</p>
                  <p className="text-xs font-bold text-red-600">₹{ops.settlementQueue.amount.toLocaleString()} Queued</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm col-span-2">
                  <span className="text-xs font-semibold text-slate-500">Payment Trend Momentum</span>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-xl font-black text-emerald-600">+{ops.paymentTrends.growthPercent}%</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                      ↑ Steady Growth
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">High success rate (98.4%) across active gateways</p>
                </div>
              </div>
            </div>

            {/* 2. ADVANCED REVENUE ANALYTICS SECTION (14 Dedicated Metric Cards) */}
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-red-600">
                <MdAttachMoney className="text-base" />
                <span>Advanced Revenue Analytics & Financial Engine</span>
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                  <span className="text-xs font-semibold uppercase text-slate-500">Gross Booking Value (GBV)</span>
                  <p className="mt-2 text-2xl font-black text-slate-900">₹{rev.gbv.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-slate-500">Total customer spend collected</p>
                </div>

                <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                  <span className="text-xs font-semibold uppercase text-slate-500">Platform Revenue</span>
                  <p className="mt-2 text-2xl font-black text-red-600">₹{rev.platformRevenue.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-slate-500">Total commission + fees</p>
                </div>

                <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                  <span className="text-xs font-semibold uppercase text-slate-500">Commission Revenue</span>
                  <p className="mt-2 text-2xl font-black text-slate-900">₹{rev.commissionRevenue.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-slate-500">Deducted from parking fees</p>
                </div>

                <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
                  <span className="text-xs font-semibold uppercase text-slate-500">Convenience Fee Revenue</span>
                  <p className="mt-2 text-2xl font-black text-slate-900">₹{rev.convenienceFeeRevenue.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-slate-500">Customer side convenience charges</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Booking Fee Revenue</span>
                  <p className="mt-1 text-lg font-black text-slate-900">₹{rev.bookingFeeRevenue.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Gateway Cost</span>
                  <p className="mt-1 text-lg font-black text-red-600">₹{rev.gatewayCost.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Refund Cost</span>
                  <p className="mt-1 text-lg font-black text-slate-900">₹{rev.refundCost.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Cancellation Revenue</span>
                  <p className="mt-1 text-lg font-black text-emerald-700">₹{rev.cancellationRevenue.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Late Exit Revenue</span>
                  <p className="mt-1 text-lg font-black text-slate-900">₹{rev.lateExitRevenue.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Subscription Revenue</span>
                    <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">FUTURE READY</span>
                  </div>
                  <p className="mt-1 text-lg font-black text-slate-900">₹0</p>
                </div>

                <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Advertisement Revenue</span>
                    <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">FUTURE READY</span>
                  </div>
                  <p className="mt-1 text-lg font-black text-slate-900">₹0</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Referral Cost</span>
                  <p className="mt-1 text-lg font-black text-slate-900">₹{rev.referralCost.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500">Seller Earnings (Payable)</span>
                  <p className="mt-1 text-lg font-black text-slate-900">₹{rev.sellerEarnings.toLocaleString()}</p>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
                  <span className="text-xs font-bold uppercase text-emerald-800">Net Platform Profit</span>
                  <p className="mt-1 text-xl font-black text-emerald-800">₹{rev.netPlatformProfit.toLocaleString()}</p>
                </div>
              </div>
            </div>

            {/* 3. 10 INTERACTIVE CHARTS & VISUALIZATIONS */}
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-red-600">
                <MdTrendingUp className="text-base" />
                <span>10 Interactive Charts & Visualizations</span>
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Chart 1: Revenue Trend */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">1. Revenue Trend (GBV vs Net Profit)</h4>
                  <div className="mt-4 space-y-3">
                    {charts.revenueTrend.map((item: any, idx: number) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-slate-600">
                          <span>{item.name}</span>
                          <span>₹{item.gbv.toLocaleString()} GBV • (₹{item.profit.toLocaleString()} Profit)</span>
                        </div>
                        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                          <div
                            className="bg-red-600 h-full"
                            style={{ width: `${Math.min(100, (item.gbv / 150000) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 2: Commission Trend */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">2. Daily Commission Trend (₹)</h4>
                  <div className="mt-4 flex items-end justify-between h-36 pt-4 px-2 border-b border-slate-100">
                    {charts.commissionTrend.map((item: any, idx: number) => (
                      <div key={idx} className="flex flex-col items-center gap-2">
                        <div
                          className="w-7 rounded-t-lg bg-red-600 hover:bg-red-700 transition-all"
                          style={{ height: `${Math.max(12, (item.commission / 12000) * 120)}px` }}
                          title={`₹${item.commission}`}
                        />
                        <span className="text-[11px] font-semibold text-slate-600">{item.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 3: Settlement Trend */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">3. Settlement Trend (Settled vs Pending)</h4>
                  <div className="mt-4 space-y-3">
                    {charts.settlementTrend.map((item: any, idx: number) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-slate-600">
                          <span>{item.name}</span>
                          <span className="text-emerald-700">₹{item.settled.toLocaleString()} Settled</span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                          <div
                            className="bg-emerald-500 h-full"
                            style={{ width: `${Math.min(100, (item.settled / 130000) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 4: Top Performing Parking */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">4. Top Performing Parking Lots by GBV</h4>
                  <div className="mt-4 space-y-3">
                    {charts.topPerformingParking.map((item: any, idx: number) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-slate-700">
                          <span className="truncate max-w-[220px]">{idx + 1}. {item.name}</span>
                          <span>₹{item.value.toLocaleString()}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="bg-red-600 h-full rounded-full"
                            style={{ width: `${Math.min(100, (item.value / 100000) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 5: Top Sellers */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">5. Top Sellers by Earnings & Commission</h4>
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-xs">
                      <thead>
                        <tr className="text-left font-bold text-slate-500">
                          <th className="py-2">Seller</th>
                          <th className="py-2">Earnings</th>
                          <th className="py-2 text-right">Commission Generated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {charts.topSellers.map((item: any, idx: number) => (
                          <tr key={idx}>
                            <td className="py-2 font-semibold text-slate-900">{idx + 1}. {item.name}</td>
                            <td className="py-2 font-medium text-slate-700">₹{item.earnings.toLocaleString()}</td>
                            <td className="py-2 text-right font-bold text-red-600">₹{item.commission.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Chart 6: Revenue by Vendor Type */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">6. Revenue by Vendor Type (Private vs Govt vs Home)</h4>
                  <div className="mt-4 space-y-3">
                    {charts.revenueByVendorType.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-slate-50">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: item.color || "#DC2626" }}
                          />
                          <span className="text-xs font-bold text-slate-800">{item.name} Lot</span>
                        </div>
                        <span className="text-xs font-extrabold text-slate-900">₹{item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 7: Revenue by City */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">7. Revenue by City (Regional Breakdown)</h4>
                  <div className="mt-4 space-y-2.5">
                    {charts.revenueByCity.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-700">{item.name}</span>
                        <div className="flex items-center gap-3 w-3/5">
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="bg-red-600 h-full"
                              style={{ width: `${Math.min(100, (item.value / 180000) * 100)}%` }}
                            />
                          </div>
                          <span className="min-w-[70px] text-right font-bold text-slate-900">₹{item.value.toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 8: Revenue by Parking Spot */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">8. Top Parking Lots Revenue Share</h4>
                  <div className="mt-4 space-y-2.5">
                    {(charts.revenueByParking || charts.topPerformingParking).slice(0, 5).map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <span className="truncate max-w-[180px] font-semibold text-slate-700">{item.name}</span>
                        <span className="font-bold text-red-600">₹{item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 9: Monthly Growth */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">9. Monthly Revenue Growth Rate (MoM)</h4>
                  <div className="mt-4 flex items-end justify-between h-32 pt-4 px-2">
                    {charts.monthlyGrowth.map((item: any, idx: number) => (
                      <div key={idx} className="flex flex-col items-center gap-1.5">
                        <div
                          className="w-8 rounded-t-lg bg-emerald-600"
                          style={{ height: `${Math.max(16, (item.revenue / 100000) * 100)}px` }}
                        />
                        <span className="text-xs font-semibold text-slate-600">{item.month}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chart 10: Daily Revenue */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">10. Daily Revenue Breakdown (7 Days)</h4>
                  <div className="mt-4 flex items-end justify-between h-32 pt-4 px-2">
                    {charts.dailyRevenue.map((item: any, idx: number) => (
                      <div key={idx} className="flex flex-col items-center gap-1.5">
                        <div
                          className="w-7 rounded-t-lg bg-red-600"
                          style={{ height: `${Math.max(14, (item.revenue / 30000) * 100)}px` }}
                        />
                        <span className="text-[11px] font-semibold text-slate-600">{item.day}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 4. RECENT PAYMENTS TABLE */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 px-6 py-4">
                <h3 className="text-lg font-bold text-slate-900">Recent Payment Transactions</h3>
                <p className="text-xs text-slate-500">
                  Real-time ledger of recent customer booking payments, gateways, and net commission split.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3.5">ID / Date</th>
                      <th className="px-6 py-3.5">Parking Spot</th>
                      <th className="px-6 py-3.5">Seller / Owner</th>
                      <th className="px-6 py-3.5">Gateway</th>
                      <th className="px-6 py-3.5">Amount</th>
                      <th className="px-6 py-3.5">Platform Commission</th>
                      <th className="px-6 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analyticsData?.recentPayments || []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                          No recent payment transactions found.
                        </td>
                      </tr>
                    ) : (
                      analyticsData.recentPayments.map((tx: any) => (
                        <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-6 py-4 font-semibold text-slate-900">
                            #{String(tx.id).slice(-6)}
                            <span className="block text-xs text-slate-400 font-normal">
                              {new Date(tx.date).toLocaleDateString()}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-medium text-slate-700">{tx.parkingName}</td>
                          <td className="px-6 py-4 text-slate-600">{tx.ownerName}</td>
                          <td className="px-6 py-4">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {tx.gateway}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-extrabold text-slate-900">₹{tx.amount.toLocaleString()}</td>
                          <td className="px-6 py-4 font-bold text-red-600">₹{tx.commission?.toLocaleString() || "10"}</td>
                          <td className="px-6 py-4">
                            <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              {tx.status || "Successful"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 4: SELLER SETTLEMENT SECTION & PAYOUT QUEUE
        ========================================================= */}
        {activeTab === "seller_settlements" && (
          <div className="space-y-6">
            {/* 6 Settlement KPIs */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Pending Payouts</span>
                <p className="mt-1 text-xl font-black text-red-600">
                  ₹{sellerSettlement.metrics.pendingPayouts.amount.toLocaleString()}
                </p>
                <span className="text-xs text-slate-500">
                  {sellerSettlement.metrics.pendingPayouts.count} Sellers
                </span>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Completed Payouts</span>
                <p className="mt-1 text-xl font-black text-emerald-700">
                  ₹{sellerSettlement.metrics.completedPayouts.amount.toLocaleString()}
                </p>
                <span className="text-xs text-slate-500">
                  {sellerSettlement.metrics.completedPayouts.count} Processed
                </span>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Hold Balance</span>
                <p className="mt-1 text-xl font-black text-amber-600">
                  ₹{sellerSettlement.metrics.holdBalance.amount.toLocaleString()}
                </p>
                <span className="text-xs text-slate-500">In 48h/72h security hold</span>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Withdrawable Balance</span>
                <p className="mt-1 text-xl font-black text-emerald-600">
                  ₹{sellerSettlement.metrics.withdrawableBalance.amount.toLocaleString()}
                </p>
                <span className="text-xs text-slate-500">Ready for disbursement</span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Settlement Schedule</span>
                <p className="mt-1 text-sm font-bold text-slate-900">Every Monday</p>
                <span className="text-xs text-slate-500">00:00 UTC Auto-cycle</span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">Processing Queue</span>
                <p className="mt-1 text-xl font-black text-slate-900">
                  {sellerSettlement.metrics.processingQueueCount} Active
                </p>
                <span className="text-xs text-slate-500">In queue</span>
              </div>
            </div>

            {/* Seller Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Seller Settlement Table & Ledger</h3>
                  <p className="text-xs text-slate-500">
                    Manage withdrawable balances, process instant payouts, or inspect detailed booking ledgers.
                  </p>
                </div>
                <button
                  onClick={() => {
                    loadAnalytics();
                    showToast("Seller settlements refreshed!");
                  }}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sync Queue
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3.5">Seller (Name & Email)</th>
                      <th className="px-6 py-3.5">Parking Count</th>
                      <th className="px-6 py-3.5">Pending Amount</th>
                      <th className="px-6 py-3.5">Withdrawable Amount</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellerSettlement.rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                          No sellers in the settlement queue.
                        </td>
                      </tr>
                    ) : (
                      sellerSettlement.rows.map((row: any) => (
                        <tr key={row.sellerId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-6 py-4">
                            <span className="font-bold text-slate-900 block">{row.sellerName}</span>
                            <span className="text-xs text-slate-500">{row.sellerEmail}</span>
                            <span className="ml-2 inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                              {row.vendorType || "private"}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-semibold text-slate-700">{row.parkingCount} Lots</td>
                          <td className="px-6 py-4 font-bold text-slate-900">₹{row.pendingAmount.toLocaleString()}</td>
                          <td className="px-6 py-4 font-black text-emerald-700">
                            ₹{row.withdrawableAmount.toLocaleString()}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                row.status === "PAID"
                                  ? "bg-blue-100 text-blue-800"
                                  : row.status === "ON HOLD"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {row.status || "WITHDRAWABLE"}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right space-x-2">
                            <button
                              onClick={() => setSelectedLedgerSeller(row)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                              View Ledger
                            </button>
                            {row.status !== "PAID" && (
                              <button
                                onClick={() =>
                                  handlePaySeller(
                                    row.sellerId,
                                    row.sellerName,
                                    row.withdrawableAmount || row.pendingAmount
                                  )
                                }
                                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition-colors"
                              >
                                Pay Seller
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 5: SETTLEMENT & REFUND POLICIES
        ========================================================= */}
        {activeTab === "policies" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Settlement Hold Period</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    How long a completed, paid booking must sit before Payout Settlement will claim it —
                    live value, not a mockup. Edit it from Revenue Rules, or Manage → below.
                  </p>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab("withdrawal_rules")}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-xs font-bold hover:bg-purple-100"
                  >
                    Manage →
                  </button>
                )}
              </div>

              <div className="mt-6 space-y-4 text-sm">
                <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                  <div>
                    <span className="font-bold text-slate-900 block">Hold Period</span>
                    <span className="text-xs text-slate-500">
                      {(configs.find((c) => c.scope === "global")?.withdrawalRule?.holdPeriodHours ?? 0) === 0
                        ? "Settleable immediately after checkout"
                        : "Buffer before a same-day cancellation can be locked into a payout"}
                    </span>
                  </div>
                  <span className="text-lg font-extrabold text-red-600">
                    {configs.find((c) => c.scope === "global")?.withdrawalRule?.holdPeriodHours ?? 0} Hours
                  </span>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 opacity-60">
                  <div>
                    <span className="font-bold text-slate-900 block">Minimum Withdrawal Limit</span>
                    <span className="text-xs text-slate-500">Stored, not yet enforced anywhere</span>
                  </div>
                  <span className="font-extrabold text-slate-900">
                    ₹{configs.find((c) => c.scope === "global")?.withdrawalRule?.minWithdrawalAmount ?? 500}
                  </span>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 opacity-60">
                  <div>
                    <span className="font-bold text-slate-900 block">Maximum Single Payout</span>
                    <span className="text-xs text-slate-500">Stored, not yet enforced anywhere</span>
                  </div>
                  <span className="font-extrabold text-slate-900">
                    ₹{(configs.find((c) => c.scope === "global")?.withdrawalRule?.maxWithdrawalAmount ?? 200000).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Cancellation & Refund Policy</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Live global refund tiers — the actual rule the engine applies, not a mockup.
                  </p>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab("refundPolicy")}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-xs font-bold hover:bg-purple-100"
                  >
                    Manage →
                  </button>
                )}
              </div>

              {(() => {
                const globalConfig = configs.find((c) => c.scope === "global");
                const rules = globalConfig?.cancellationRules;
                const tiers = [...(rules?.tiers || [])].sort((a, b) => a.hoursBeforeStart - b.hoursBeforeStart);

                if (!rules?.enabled) {
                  return (
                    <div className="mt-6 p-3.5 rounded-xl border border-slate-100 text-xs font-semibold text-slate-500">
                      Cancellation refunds are currently disabled globally.
                    </div>
                  );
                }
                if (tiers.length === 0) {
                  return (
                    <div className="mt-6 p-3.5 rounded-xl border border-slate-100 text-xs font-semibold text-slate-500">
                      No refund tiers configured yet.
                    </div>
                  );
                }
                return (
                  <div className="mt-6 space-y-3">
                    {tiers.map((t, i) => {
                      const retainLabel = t.platformRetainFee > 0 ? ` − ₹${t.platformRetainFee} flat fee` : "";
                      const badgeColor = t.refundPercent >= 80
                        ? "bg-emerald-100 text-emerald-800"
                        : t.refundPercent >= 40
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-800";
                      return (
                        <div key={i} className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100">
                          <span className="text-xs font-semibold text-slate-700">
                            ≤ {t.hoursBeforeStart} Hours Before Start
                          </span>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeColor}`}>
                            {t.refundPercent}% Refund{retainLabel}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100">
                      <span className="text-xs font-semibold text-slate-700">No-Show</span>
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                        {rules?.noShowRefundPercent ?? 0}% Refund
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* =========================================================
          MODAL 1: ADD / EDIT REVENUE OVERRIDE RULE
      ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingConfig ? "Edit Revenue Override Rule" : "Create New Revenue Override"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500">Tier / Scope</label>
                <select
                  value={formScope}
                  onChange={(e) => {
                    setFormScope(e.target.value as any);
                    setFormTargetId("");
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 bg-white font-semibold text-slate-800 focus:border-red-600 focus:outline-none"
                >
                  <option value="global">Tier 0: Global Default</option>
                  <option value="vendor_type">Tier 1: Vendor Type Override</option>
                  <option value="vendor">Tier 2: Specific Seller / Vendor Override</option>
                  <option value="parking_space">Tier 3: Specific Parking Space Override</option>
                </select>
              </div>

              {/* Tier 1: Vendor Type selector */}
              {formScope === "vendor_type" && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Vendor Type</label>
                  <select
                    value={formVendorType}
                    onChange={(e) => setFormVendorType(e.target.value as any)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 bg-white text-slate-700 focus:border-red-600 focus:outline-none"
                  >
                    <option value="private">Private Commercial Lot</option>
                    <option value="government">Government / Municipal Lot</option>
                    <option value="home">Home / Residential Driveway</option>
                  </select>
                </div>
              )}

              {/* Tier 2: Specific Seller Dropdown (Replaces raw ID input!) */}
              {formScope === "vendor" && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Select Seller / Vendor
                  </label>
                  <select
                    value={formTargetId}
                    onChange={(e) => setFormTargetId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 bg-white text-slate-700 focus:border-red-600 focus:outline-none"
                  >
                    <option value="">-- Select Seller from List --</option>
                    {sellers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name || s.email} ({s.email}) - [{s.vendorType?.toUpperCase() || "PRIVATE"}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Tier 3: Specific Parking Space Dropdown (Replaces raw ID input!) */}
              {formScope === "parking_space" && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Select Parking Space
                  </label>
                  <select
                    value={formTargetId}
                    onChange={(e) => setFormTargetId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 bg-white text-slate-700 focus:border-red-600 focus:outline-none"
                  >
                    <option value="">-- Select Parking Space from List --</option>
                    {parkings.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.title} • (Owner: {p.ownerName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Commission Rule</label>
                  <div className="mt-1 flex">
                    <select
                      value={formCommissionType}
                      onChange={(e) => setFormCommissionType(e.target.value as any)}
                      className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700"
                    >
                      <option value="percentage">%</option>
                      <option value="fixed">₹</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      value={formCommissionValue}
                      onChange={(e) => setFormCommissionValue(Number(e.target.value))}
                      className="w-full rounded-r-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Convenience Fee</label>
                  <div className="mt-1 flex">
                    <select
                      value={formConvenienceFeeType}
                      onChange={(e) => setFormConvenienceFeeType(e.target.value as any)}
                      className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700"
                    >
                      <option value="fixed">₹</option>
                      <option value="percentage">%</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      value={formConvenienceFeeValue}
                      onChange={(e) => setFormConvenienceFeeValue(Number(e.target.value))}
                      className="w-full rounded-r-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Handling Fee</label>
                  <div className="mt-1 flex">
                    <select
                      value={formHandlingFeeType}
                      onChange={(e) => setFormHandlingFeeType(e.target.value as any)}
                      className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700"
                    >
                      <option value="fixed">₹</option>
                      <option value="percentage">%</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      value={formHandlingFeeValue}
                      onChange={(e) => setFormHandlingFeeValue(Number(e.target.value))}
                      className="w-full rounded-r-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">GST Percent (%)</label>
                  <input
                    type="number"
                    value={formGstPercent}
                    onChange={(e) => setFormGstPercent(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500">GST Applies To</label>
                <div className="mt-1 flex gap-4 text-sm font-medium text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formGstAppliesTo.platformFees}
                      onChange={(e) => setFormGstAppliesTo({ ...formGstAppliesTo, platformFees: e.target.checked })}
                      className="rounded text-red-600 focus:ring-red-600"
                    />
                    Platform Fees
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formGstAppliesTo.commission}
                      onChange={(e) => setFormGstAppliesTo({ ...formGstAppliesTo, commission: e.target.checked })}
                      className="rounded text-red-600 focus:ring-red-600"
                    />
                    Commission
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formGstAppliesTo.parkingRevenue}
                      onChange={(e) => setFormGstAppliesTo({ ...formGstAppliesTo, parkingRevenue: e.target.checked })}
                      className="rounded text-red-600 focus:ring-red-600"
                    />
                    Parking Revenue
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Late Grace (Mins)</label>
                  <input
                    type="number"
                    value={formLateExitGraceMinutes}
                    onChange={(e) => setFormLateExitGraceMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-500">Late Exit Fee</label>
                  <div className="mt-1 flex">
                    <select
                      value={formLateExitFeeType}
                      onChange={(e) => setFormLateExitFeeType(e.target.value as any)}
                      className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700"
                    >
                      <option value="hourly_multiplier">Multiplier / Hr</option>
                      <option value="fixed_fine">Fixed Fine</option>
                    </select>
                    {formLateExitFeeType === "hourly_multiplier" ? (
                      <input
                        type="number"
                        step="0.1"
                        value={formLateExitMultiplier}
                        onChange={(e) => setFormLateExitMultiplier(Number(e.target.value))}
                        placeholder="e.g. 1.5x"
                        className="w-full rounded-r-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                      />
                    ) : (
                      <input
                        type="number"
                        value={formLateExitFixedFine}
                        onChange={(e) => setFormLateExitFixedFine(Number(e.target.value))}
                        placeholder="e.g. ₹50"
                        className="w-full rounded-r-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">Hold Period (Hours)</label>
                  <input
                    type="number"
                    value={formHoldHours}
                    onChange={(e) => setFormHoldHours(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
                  />
                </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-red-600/20 hover:bg-red-700"
                >
                  Save Override Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 2: VIEW SELLER LEDGER HISTORY
      ========================================================= */}
      {selectedLedgerSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Seller Wallet Ledger • {selectedLedgerSeller.sellerName}
                </h3>
                <p className="text-xs text-slate-500">{selectedLedgerSeller.sellerEmail}</p>
              </div>
              <button
                onClick={() => setSelectedLedgerSeller(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto space-y-3">
              {(selectedLedgerSeller.ledger || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No transaction ledger history recorded for this seller yet.
                </p>
              ) : (
                selectedLedgerSeller.ledger.map((tx: any, idx: number) => (
                  <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm shadow-sm">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 mb-2">
                      <div>
                        <span className="font-bold text-slate-900 block">{tx.description}</span>
                        <span className="text-xs font-semibold text-slate-500">
                          {new Date(tx.date).toLocaleString()} • Booking ID: {tx.id.slice(-6)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-xs uppercase font-bold text-slate-400">{tx.status || "COMPLETED"}</span>
                        <span className="font-black text-emerald-700 text-lg">+₹{tx.net?.toLocaleString() || "0"}</span>
                      </div>
                    </div>
                    {tx.breakdown ? (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs mt-3">
                        <div className="bg-white p-2 rounded border border-slate-100">
                          <span className="block text-slate-500">Base Price</span>
                          <span className="font-bold text-slate-900">₹{tx.breakdown.baseRate || 0}</span>
                        </div>
                        <div className="bg-white p-2 rounded border border-slate-100">
                          <span className="block text-slate-500">Platform Comm.</span>
                          <span className="font-bold text-red-600">-₹{tx.breakdown.platformCommission || 0}</span>
                        </div>
                        <div className="bg-white p-2 rounded border border-slate-100">
                          <span className="block text-slate-500">Rule Tier</span>
                          <span className="font-bold text-slate-900 uppercase">{tx.breakdown.appliedRuleScope || "global"}</span>
                        </div>
                        <div className="bg-white p-2 rounded border border-slate-100">
                          <span className="block text-slate-500">Late Fee</span>
                          <span className="font-bold text-amber-600">₹{tx.breakdown.lateFee || 0}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-xs text-slate-400">
                        Gross: ₹{tx.gross} • Commission: -₹{tx.commission}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 flex justify-end">
              <button
                onClick={() => setSelectedLedgerSeller(null)}
                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                Close Ledger
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
