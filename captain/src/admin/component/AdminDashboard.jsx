import React, { useState, useEffect } from "react";
import { api } from "../../config/api";

function AdminDashboard() {
  const [data, setData]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  const fetchAdminData = async () => {
    try {
      const res = await api.get("/admin-data");
      setData(res.data.data || []);
    } catch (err) {
      setError("Failed to fetch data");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAdminData(); }, []);

  const roleColor = (role) => {
    const r = (role || "").toLowerCase();
    if (r === "admin")   return "bg-purple-50 text-purple-700 border-purple-200";
    if (r === "captain") return "bg-teal-50 text-teal-700 border-teal-200";
    return "bg-gray-100 text-gray-600 border-gray-200";
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Loading dashboard...</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="bg-red-50 border border-red-200 rounded-2xl px-8 py-6 text-center">
        <p className="text-red-600 font-semibold">{error}</p>
        <button onClick={fetchAdminData} className="mt-3 text-sm text-red-500 underline">Retry</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">All registered admin users</p>
          </div>
          <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2">
            <span className="w-2 h-2 bg-teal-500 rounded-full animate-pulse" />
            <span className="text-xs font-bold text-teal-700">{data.length} users</span>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {[
            { label: "Total Users", value: data.length, color: "from-teal-500 to-cyan-500", icon: "👥" },
            { label: "Admins", value: data.filter(d => (d.role || "").toLowerCase() === "admin").length, color: "from-purple-500 to-violet-500", icon: "🛡️" },
            { label: "Captains", value: data.filter(d => (d.role || "").toLowerCase() === "captain").length, color: "from-blue-500 to-indigo-500", icon: "⚓" },
          ].map(s => (
            <div key={s.label} className={`bg-linear-to-r ${s.color} rounded-2xl p-4 text-white shadow-md`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs opacity-80 font-medium">{s.label}</p>
                  <p className="text-2xl font-bold">{s.value}</p>
                </div>
                <span className="text-2xl">{s.icon}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-sm font-bold text-gray-700">User List</h2>
          </div>

          {data.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-4xl mb-3">👤</p>
              <p className="text-gray-500 font-medium">No users found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {["#", "Name", "Email", "Role"].map(h => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((item, i) => (
                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4 text-sm text-gray-400 font-mono">{String(i + 1).padStart(2, "0")}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-linear-to-br from-teal-400 to-cyan-500 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0">
                            {((item.firstName || item.name || "?")[0]).toUpperCase()}
                          </div>
                          <span className="text-sm font-semibold text-gray-800">
                            {item.firstName && item.lastName
                              ? `${item.firstName} ${item.lastName}`
                              : item.name || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600">{item.email || "—"}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${roleColor(item.role)}`}>
                          {item.role || "user"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export { AdminDashboard };
