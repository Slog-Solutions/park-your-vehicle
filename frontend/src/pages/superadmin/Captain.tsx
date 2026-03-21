import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function Captain() {
  const [captains, setCaptains] = useState([]);
  const [loading, setLoading] = useState(false);

  // 🔍 Search state
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // 🔁 Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 500);

    return () => clearTimeout(timer);
  }, [search]);

  // 📡 Fetch captains
  const fetchCaptains = async () => {
    try {
      setLoading(true);

      const res = await api.get(
        `/admin/fetch-captains?search=${debouncedSearch}`
      );

      setCaptains(res.data.captains);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 🔄 Fetch on load + search change
  useEffect(() => {
    fetchCaptains();
  }, [debouncedSearch]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-purple-700 mb-6">
        Captains
      </h1>

      {/* 🔍 Search Bar */}
      <div className="mb-4 flex items-center gap-2">
        <input
          type="text"
          placeholder="Search by name, email, phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full md:w-80 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
        />

        {search && (
          <button
            onClick={() => setSearch("")}
            className="px-3 py-2 bg-red-100 text-red-600 rounded-lg text-sm"
          >
            Clear
          </button>
        )}
      </div>

      {/* 🔄 Loading */}
      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : captains.length === 0 ? (
        <p className="text-gray-500">No captains found</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          
          {captains.map((captain) => (
            <div
              key={captain._id}
              className="bg-white shadow-md rounded-xl p-4 border hover:shadow-lg transition"
            >
              {/* 🔹 Name */}
              <h2 className="text-lg font-semibold">
                {captain.name}
              </h2>

              {/* 🔹 Email */}
              <p className="text-sm text-gray-500">
                {captain.email}
              </p>

              {/* 🔹 Phone */}
              {captain.phone && (
                <p className="text-xs text-gray-400 mt-1">
                  📞 {captain.phone}
                </p>
              )}

              {/* 🔹 Region */}
              {captain.region && (
                <p className="text-xs text-gray-500 mt-2">
                  Region: <span className="font-medium">{captain.region}</span>
                </p>
              )}

              {/* 🔹 Areas */}
              {captain.captainAreas?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {captain.captainAreas.map((area, i) => (
                    <span
                      key={i}
                      className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded"
                    >
                      {area}
                    </span>
                  ))}
                </div>
              )}

              {/* 🔹 KYC Status */}
              <div className="mt-3">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    captain.kycStatus === "approved"
                      ? "bg-green-100 text-green-700"
                      : captain.kycStatus === "submitted"
                      ? "bg-yellow-100 text-yellow-700"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  KYC: {captain.kycStatus}
                </span>
              </div>

              {/* 🔹 Active Status */}
              <div className="mt-3 flex justify-between items-center">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    captain.isActive
                      ? "bg-green-100 text-green-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {captain.isActive ? "Active" : "Disabled"}
                </span>

                {/* ⭐ Rating */}
                {captain.avgRating !== undefined && (
                  <span className="text-xs text-gray-500">
                    ⭐ {captain.avgRating || 0} ({captain.ratingsCount || 0})
                  </span>
                )}
              </div>

              {/* 🔹 Disable Request */}
              {captain.disableRequest?.status === "pending" && (
                <p className="text-yellow-600 text-xs mt-2">
                  ⏳ Pending Disable Request
                </p>
              )}

              {/* 🔹 Created Date */}
              <p className="text-xs text-gray-400 mt-3">
                Joined: {new Date(captain.createdAt).toLocaleDateString()}
              </p>
            </div>
          ))}

        </div>
      )}
    </div>
  );
}