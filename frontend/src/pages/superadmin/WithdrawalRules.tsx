import React, { useEffect, useState } from "react";
import api from "../../utils/api";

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

type GlobalConfigDoc = {
  _id?: string;
  scope: "global";
  withdrawalRule: WithdrawalRule;
  cancellationRules: {
    enabled: boolean;
    tiers: CancellationTier[];
  };
  isActive: boolean;
};

export default function WithdrawalRules() {
  const [config, setConfig] = useState<GlobalConfigDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchGlobalConfig = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/revenue-config", {
        params: { scope: "global" },
      });
      if (res.data.success && res.data.configs.length > 0) {
        setConfig(res.data.configs[0]);
      }
    } catch (err) {
      console.error("Failed to fetch global withdrawal rules:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGlobalConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    try {
      setSaving(true);
      const res = await api.post("/admin/revenue-config", {
        ...config,
        scope: "global",
      });
      if (res.data.success) {
        alert("Withdrawal & Settlement Rules Updated Successfully!");
        fetchGlobalConfig();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to update rules");
    } finally {
      setSaving(false);
    }
  };

  const updateWithdrawalField = (field: keyof WithdrawalRule, val: any) => {
    if (!config) return;
    setConfig({
      ...config,
      withdrawalRule: {
        ...config.withdrawalRule,
        [field]: val,
      },
    });
  };

  const addTier = () => {
    if (!config) return;
    setConfig({
      ...config,
      cancellationRules: {
        ...config.cancellationRules,
        tiers: [
          ...config.cancellationRules.tiers,
          { hoursBeforeStart: 12, refundPercent: 20, platformRetainFee: 10 },
        ],
      },
    });
  };

  const removeTier = (index: number) => {
    if (!config) return;
    const nextTiers = config.cancellationRules.tiers.filter(
      (_, i) => i !== index
    );
    setConfig({
      ...config,
      cancellationRules: {
        ...config.cancellationRules,
        tiers: nextTiers,
      },
    });
  };

  const updateTier = (index: number, field: keyof CancellationTier, val: number) => {
    if (!config) return;
    const nextTiers = config.cancellationRules.tiers.map((t, i) => {
      if (i === index) return { ...t, [field]: val };
      return t;
    });
    setConfig({
      ...config,
      cancellationRules: {
        ...config.cancellationRules,
        tiers: nextTiers,
      },
    });
  };

  if (loading || !config) {
    return (
      <div className="p-12 text-center text-gray-500">
        Loading settlement & withdrawal configuration...
      </div>
    );
  }

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="mb-8 pb-4 border-b">
        <h1 className="text-2xl font-bold text-gray-900">
          💰 Seller Settlement & Withdrawal Cycle Rules
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Configure payout hold periods, settlement cycles, minimum withdrawal limits, and refund cancellation tiers dynamically.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
        {/* Card 1: Settlement & Hold Period Settings */}
        <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
          <h2 className="text-lg font-bold text-gray-800 mb-4 pb-2 border-b">
            1. Payout Hold Period & Cycle Configuration
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <label className="block font-medium text-gray-700 mb-1">
                Settlement Hold Period (Hours)
              </label>
              <input
                type="number"
                min="0"
                value={config.withdrawalRule.holdPeriodHours}
                onChange={(e) =>
                  updateWithdrawalField("holdPeriodHours", Number(e.target.value))
                }
                className="w-full border rounded px-3 py-2 bg-white focus:outline-none focus:border-purple-600"
              />
              <span className="text-xs text-gray-500 mt-1 block">
                Time after booking end before funds exit 'in_hold_period' status (default: 48 hrs).
              </span>
            </div>

            <div>
              <label className="block font-medium text-gray-700 mb-1">
                Settlement Batch Cycle
              </label>
              <select
                value={config.withdrawalRule.settlementCycle}
                onChange={(e) =>
                  updateWithdrawalField("settlementCycle", e.target.value)
                }
                className="w-full border rounded px-3 py-2 bg-white focus:outline-none focus:border-purple-600"
              >
                <option value="weekly">Weekly (Monday - Sunday)</option>
                <option value="biweekly">Bi-weekly (Every 2 Weeks)</option>
                <option value="monthly">Monthly</option>
              </select>
              <span className="text-xs text-gray-500 mt-1 block">
                Frequency of automated/bulk seller payout runs.
              </span>
            </div>

            <div>
              <label className="block font-medium text-gray-700 mb-1">
                Minimum Withdrawal Amount (₹)
              </label>
              <input
                type="number"
                min="0"
                value={config.withdrawalRule.minWithdrawalAmount}
                onChange={(e) =>
                  updateWithdrawalField(
                    "minWithdrawalAmount",
                    Number(e.target.value)
                  )
                }
                className="w-full border rounded px-3 py-2 bg-white focus:outline-none focus:border-purple-600"
              />
            </div>

            <div>
              <label className="block font-medium text-gray-700 mb-1">
                Maximum Withdrawal Limit (₹)
              </label>
              <input
                type="number"
                min="0"
                value={config.withdrawalRule.maxWithdrawalAmount}
                onChange={(e) =>
                  updateWithdrawalField(
                    "maxWithdrawalAmount",
                    Number(e.target.value)
                  )
                }
                className="w-full border rounded px-3 py-2 bg-white focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          <div className="mt-4 pt-4 border-t flex items-center gap-3">
            <input
              type="checkbox"
              id="requireAdminApproval"
              checked={config.withdrawalRule.requireAdminApproval}
              onChange={(e) =>
                updateWithdrawalField("requireAdminApproval", e.target.checked)
              }
              className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
            />
            <label
              htmlFor="requireAdminApproval"
              className="text-sm font-medium text-gray-700"
            >
              Require Super Admin manual approval before seller payout release
            </label>
          </div>
        </div>

        {/* Card 2: Dynamic Cancellation & Refund Rules */}
        <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4 pb-2 border-b">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                2. Customer Cancellation & Refund Percentages
              </h2>
              <span className="text-xs text-gray-500">
                Tiered rules determining refund percent based on time remaining before booking start.
              </span>
            </div>
            <button
              type="button"
              onClick={addTier}
              className="text-xs bg-purple-100 hover:bg-purple-200 text-purple-700 px-3 py-1.5 rounded font-semibold transition"
            >
              + Add Tier
            </button>
          </div>

          <div className="space-y-3">
            {config.cancellationRules.tiers.map((tier, index) => (
              <div
                key={index}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-3.5 bg-gray-50 rounded-lg border"
              >
                <div className="flex items-center gap-3 flex-1">
                  <span className="text-xs font-bold text-purple-800 bg-purple-100 px-2 py-1 rounded">
                    Tier {index + 1}
                  </span>
                  <div>
                    <label className="block text-xs font-medium text-gray-600">
                      Hours Before Start
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={tier.hoursBeforeStart}
                      onChange={(e) =>
                        updateTier(
                          index,
                          "hoursBeforeStart",
                          Number(e.target.value)
                        )
                      }
                      className="border rounded px-2.5 py-1 text-sm font-semibold w-24 bg-white"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600">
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
                      className="border rounded px-2.5 py-1 text-sm font-semibold text-emerald-700 w-24 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-600">
                      Platform Retain (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={tier.platformRetainFee}
                      onChange={(e) =>
                        updateTier(
                          index,
                          "platformRetainFee",
                          Number(e.target.value)
                        )
                      }
                      className="border rounded px-2.5 py-1 text-sm font-semibold text-purple-700 w-24 bg-white"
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
        </div>

        {/* Submit */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-6 py-2.5 rounded-lg shadow-lg transition"
          >
            {saving ? "Saving Changes..." : "Save Settlement & Withdrawal Rules"}
          </button>
        </div>
      </form>
    </div>
  );
}
