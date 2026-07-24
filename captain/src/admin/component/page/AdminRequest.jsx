import React, { useState, useEffect } from "react";
import { api } from "../../../config/api";
import { toast } from "react-toastify";

// ParkingSpace.status is lowercase on the backend (models/ParkingSpace.js): 'pending' | 'approved' | 'rejected' | ...
const statusConfig = {
  pending: {
    label: "Pending",
    dot: "bg-amber-400",
    badge: "bg-amber-50 text-amber-600 border-amber-200",
  },
  approved: {
    label: "Approved",
    dot: "bg-green-400",
    badge: "bg-green-50 text-green-600 border-green-200",
  },
  rejected: {
    label: "Rejected",
    dot: "bg-red-400",
    badge: "bg-red-50 text-red-500 border-red-200",
  },
};

function AdminRequest() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("ALL");

  // Fetch data from backend
  const fetchAdminData = async () => {
    try {
      const res = await api.get("/api/get-requested-data");
      setData(res.data.data || []);
    } catch (err) {
      console.error(err);
      setError("Failed to fetch data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  // Updates the status in the local UI state before saving
  const handleLocalStatusChange = (id, newStatus) => {
    setData((prev) =>
      prev.map((item) =>
        item._id === id ? { ...item, status: newStatus } : item
      )
    );
  };

  // The Actual API Call
  const handleAdminAction = async (item) => {
    // If it's still pending, the user hasn't toggled a radio button yet
    if (item.status === "pending") {
      toast.warn("Please select 'Approve' or 'Reject' first");
      return;
    }

    setSaving(item._id);

    try {
      const res = await api.put(`/admin-action/${item._id}`, {
        status: item.status,
      });

      toast.success(res.data.message || `Request ${item.status.toLowerCase()}`);
      
      // Refresh list to move item out of "Pending" or update the UI
      await fetchAdminData();
    } catch (error) {
      console.error("API Error:", error);
      toast.error(error.response?.data?.message || "Failed to update status");
    } finally {
      setSaving(null);
    }
  };

  // Tab filtering
  const filteredData =
    activeTab === "ALL"
      ? data
      : data.filter((item) => item.status === activeTab);

  // Dynamic counts for tabs
  const counts = {
    ALL: data.length,
    pending: data.filter((d) => d.status === "pending").length,
    approved: data.filter((d) => d.status === "approved").length,
    rejected: data.filter((d) => d.status === "rejected").length,
  };

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="animate-pulse font-medium text-gray-500">Loading requests...</p>
      </div>
    );

  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-red-500 font-bold">{error}</p>
      </div>
    );

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Parking Space Requests</h2>
          <p className="text-sm text-gray-500">Review and manage registration requests</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-3 mb-6 flex-wrap">
          {["ALL", "pending", "approved", "rejected"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl border transition-all
              ${
                activeTab === tab
                  ? "bg-red-600 text-white border-red-600 shadow-md"
                  : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
              }`}
            >
              {tab === "ALL" ? "ALL" : tab.toUpperCase()}
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${activeTab === tab ? "bg-white/20" : "bg-gray-100"}`}>
                {counts[tab]}
              </span>
            </button>
          ))}
        </div>

        {/* Table Container */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {filteredData.length === 0 ? (
            <div className="py-20 text-center text-gray-400">
              <p>No requests found in this category.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-gray-50/50">
                    {["Parking Space", "Address", "Owner Contact", "Spots / Price", "Status", "Action"].map((h) => (
                      <th key={h} className="px-5 py-4 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredData.map((item) => {
                    const cfg = statusConfig[item.status] || statusConfig.pending;
                    const address = item.address
                      ? [item.address.street, item.address.city, item.address.state].filter(Boolean).join(", ")
                      : "—";

                    return (
                      <tr key={item._id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="px-5 py-4">
                          <div className="font-bold text-gray-800">{item.title}</div>
                          <div className="text-xs text-gray-400 truncate max-w-[150px]">{item.description}</div>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">{address}</td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          <div>{item.owner?.name}</div>
                          <div className="text-xs text-gray-400">{item.owner?.phone}</div>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          {item.totalSpots} spots · ₹{item.pricePerHour ?? "—"}/hr
                        </td>

                        {/* Status Column with Radio Toggles */}
                        <td className="px-5 py-4">
                          <div className="flex flex-col gap-2">
                            <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold border w-fit ${cfg.badge}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                              {cfg.label}
                            </span>

                            {/* Show decision radio buttons only if status is PENDING */}
                            {/* Note: You can change this logic if you want to allow re-editing approved ones */}
                            <div className="flex gap-3 mt-1">
                              {["approved", "rejected"].map((s) => (
                                <label key={s} className="flex items-center gap-1.5 text-[11px] cursor-pointer text-gray-500 hover:text-gray-800">
                                  <input
                                    type="radio"
                                    name={`status-${item._id}`}
                                    className="accent-red-600"
                                    checked={item.status === s}
                                    onChange={() => handleLocalStatusChange(item._id, s)}
                                  />
                                  {s === "approved" ? "Approve" : "Reject"}
                                </label>
                              ))}
                            </div>
                          </div>
                        </td>

                        {/* Action Column */}
                        <td className="px-5 py-4">
                          <button
                            onClick={() => handleAdminAction(item)}
                            disabled={saving === item._id}
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all
                              ${saving === item._id 
                                ? "bg-gray-100 text-gray-400" 
                                : "bg-gray-900 text-white hover:bg-black active:scale-95 shadow-sm"}
                            `}
                          >
                            {saving === item._id ? "Updating..." : "Update Status"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export { AdminRequest };