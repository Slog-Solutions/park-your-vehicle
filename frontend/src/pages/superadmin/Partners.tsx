import React, { useEffect, useState } from "react";
import api from "../../utils/api";

interface Partner {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  allowedIps: string[];
  scopes: string[];
  createdAt: string;
}

export default function Partners() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [credentialsModal, setCredentialsModal] = useState<any>(null);

  // Form state
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [allowedIpsInput, setAllowedIpsInput] = useState("");
  const [scopesInput, setScopesInput] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchPartners = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/partners");
      setPartners(res.data?.partners || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPartners();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      alert("Name and Code are required.");
      return;
    }

    try {
      setCreating(true);
      const allowedIps = allowedIpsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const scopes = scopesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.post("/admin/partners", {
        name,
        code,
        allowedIps,
        scopes,
      });

      setShowCreateModal(false);
      setName("");
      setCode("");
      setAllowedIpsInput("");
      setScopesInput("");
      setCredentialsModal(res.data?.credentials);
      fetchPartners();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to create partner client");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (partner: Partner) => {
    try {
      await api.patch(`/admin/partners/${partner.id}`, {
        isActive: !partner.isActive,
      });
      fetchPartners();
    } catch (err) {
      console.error(err);
      alert("Failed to update partner status");
    }
  };

  const handleRotateSecret = async (id: string) => {
    if (!window.confirm("Are you sure you want to rotate secrets for this partner client?")) return;
    try {
      const res = await api.post(`/admin/partners/${id}/rotate-secret`);
      setCredentialsModal(res.data?.credentials);
    } catch (err) {
      console.error(err);
      alert("Failed to rotate secrets");
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">API Partner Integration Clients</h1>
          <p className="text-sm text-gray-500">Manage third-party API clients, API keys, IP whitelists and permissions</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2 rounded-lg shadow-sm transition"
        >
          + Create Partner Client
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : partners.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">
          <p className="text-lg font-medium mb-2">No API Partners Configured</p>
          <p className="text-sm">Click "+ Create Partner Client" to integrate a new API client.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-xl border border-gray-200 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b font-semibold text-gray-700">
              <tr>
                <th className="p-4">Partner Name</th>
                <th className="p-4">Code</th>
                <th className="p-4">Status</th>
                <th className="p-4">Allowed IPs</th>
                <th className="p-4">Scopes</th>
                <th className="p-4">Created Date</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {partners.map((partner) => (
                <tr key={partner.id} className="hover:bg-gray-50/50">
                  <td className="p-4 font-semibold text-gray-900">{partner.name}</td>
                  <td className="p-4 text-indigo-600 font-mono">{partner.code}</td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        partner.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                      }`}
                    >
                      {partner.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="p-4 text-xs font-mono text-gray-600">
                    {partner.allowedIps?.length ? partner.allowedIps.join(", ") : "All IPs Allowed"}
                  </td>
                  <td className="p-4 text-xs text-gray-600">
                    {partner.scopes?.length ? partner.scopes.join(", ") : "Full"}
                  </td>
                  <td className="p-4 text-gray-500 text-xs">
                    {new Date(partner.createdAt).toLocaleDateString()}
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <button
                      onClick={() => handleToggleActive(partner)}
                      className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium rounded-lg"
                    >
                      {partner.isActive ? "Disable" : "Enable"}
                    </button>
                    <button
                      onClick={() => handleRotateSecret(partner.id)}
                      className="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-medium rounded-lg"
                    >
                      Rotate Secrets
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 border">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Partner Client</h2>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Partner Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Fleet Systems"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Client Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. acme"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Allowed IPs (comma separated)</label>
                <input
                  type="text"
                  placeholder="e.g. 192.168.1.1, 10.0.0.1"
                  value={allowedIpsInput}
                  onChange={(e) => setAllowedIpsInput(e.target.value)}
                  className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Scopes (comma separated)</label>
                <input
                  type="text"
                  placeholder="e.g. read:parking, write:bookings"
                  value={scopesInput}
                  onChange={(e) => setScopesInput(e.target.value)}
                  className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="pt-4 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition"
                >
                  {creating ? "Creating..." : "Create Partner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREDENTIALS DISPLAY MODAL */}
      {credentialsModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 border">
            <h2 className="text-xl font-bold text-gray-900 mb-2">🔑 Partner API Credentials</h2>
            <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200 mb-4">
              ⚠️ Copy these credentials now! The secret key will not be shown again.
            </p>

            <div className="space-y-3 font-mono text-xs">
              {credentialsModal.apiKey && (
                <div className="bg-gray-50 p-3 rounded-lg border">
                  <span className="text-gray-500 block font-sans text-xs">API Key:</span>
                  <span className="text-indigo-700 font-bold select-all break-all">{credentialsModal.apiKey}</span>
                </div>
              )}
              {credentialsModal.apiSecret && (
                <div className="bg-gray-50 p-3 rounded-lg border">
                  <span className="text-gray-500 block font-sans text-xs">API Secret:</span>
                  <span className="text-emerald-700 font-bold select-all break-all">{credentialsModal.apiSecret}</span>
                </div>
              )}
              {credentialsModal.webhookSigningSecret && (
                <div className="bg-gray-50 p-3 rounded-lg border">
                  <span className="text-gray-500 block font-sans text-xs">Webhook Signing Secret:</span>
                  <span className="text-purple-700 font-bold select-all break-all">{credentialsModal.webhookSigningSecret}</span>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setCredentialsModal(null)}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg font-medium text-sm hover:bg-indigo-700"
              >
                Close & Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
