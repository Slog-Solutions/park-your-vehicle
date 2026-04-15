import React, { useEffect, useState } from "react";
import { api } from "../../../config/api";
import SpaceEditModal from "./SpaceEditModel";

function CaptainsData() {
  const [data, setData] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedSpace, setSelectedSpace] = useState(null);

  const fetchData = async () => {
    try {
      const res = await api.get("/api/hired-captain/captains-data");

      if (res.data?.success) {
        setData(res.data.data || []);
      }
    } catch (err) {
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ✅ Correct filtering based on your API
  const filteredData = data.filter((item) =>
    (item?.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (item?.owner?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (item?.address?.city || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-6 space-y-6">
        {selectedSpace && (
  <SpaceEditModal
    space={selectedSpace}
    onClose={() => setSelectedSpace(null)}
    onSave={fetchData}
  />
)}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Parking Spaces
          </h2>
          <p className="text-gray-600">
            {filteredData.length} spaces found
          </p>
        </div>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search parking..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 pr-4 py-2 border rounded-lg w-full sm:w-64 focus:ring-2 focus:ring-blue-500"
          />
          <span className="absolute left-3 top-2 text-gray-400">🔍</span>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <p className="text-center text-gray-500">Loading...</p>
      )}

      {/* Cards */}
{/* Cards */}
{!loading && (
  <div className="flex flex-wrap gap-6">
    {filteredData.map((item) => (
      <div
        key={item._id}
        className="w-full sm:w-[48%] lg:w-[30%] bg-white rounded-xl shadow-md border overflow-hidden hover:shadow-xl transition"
      >
        {/* Image */}
        <img
          src={item?.photos?.[0]}
          alt={item?.title}
          className="w-full h-40 object-cover"
        />

        {/* Content */}
        <div className="p-4">
          <h3 className="text-lg font-semibold text-gray-800">
            {item?.title}
          </h3>

          <p className="text-sm text-gray-500">
            Owner: {item?.owner?.name}
          </p>

          <div className="mt-2 text-sm text-gray-600 space-y-1">
            <p>📍 {item?.address?.city}, {item?.address?.state}</p>
            <p>💰 ₹{item?.pricePerHour}/hr</p>
            <p>🅿️ Available: {item?.availableSpots}</p>
          </div>

          {/* Amenities */}
          <div className="flex flex-wrap gap-1 mt-2">
            {item?.amenities?.slice(0, 3).map((a, i) => (
              <span
                key={i}
                className="text-xs bg-gray-100 px-2 py-1 rounded"
              >
                {a}
              </span>
            ))}
          </div>

          {/* ✅ Edit Button */}
          <button
            onClick={() => setSelectedSpace(item)}
            className="mt-4 w-full bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 transition"
          >
            Edit
          </button>
        </div>
      </div>
    ))}
  </div>
)}

      {/* Empty */}
      {!loading && filteredData.length === 0 && (
        <p className="text-center text-gray-500">
          No parking found
        </p>
      )}
    </div>
  );
}

export default CaptainsData;