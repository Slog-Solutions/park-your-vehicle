import React, { useEffect, useState } from "react";
import { api } from "../../../config/api";
import SpaceEditModal from "./SpaceEditModel";

function CaptainsData() {
  const [data, setData]               = useState([]);
  const [searchTerm, setSearchTerm]   = useState("");
  const [loading, setLoading]         = useState(true);
  const [selectedSpace, setSelectedSpace] = useState(null);
  const [activeFilter, setActiveFilter]   = useState("all");

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/hired-captain/captains-data");
      if (res.data?.success) setData(res.data.data || []);
    } catch (err) {
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const statusOf = (item) => (item?.status || "pending").toLowerCase();

  const filteredData = data.filter((item) => {
    const matchSearch =
      (item?.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item?.owner?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item?.address?.city || "").toLowerCase().includes(searchTerm.toLowerCase());
    const matchFilter = activeFilter === "all" || statusOf(item) === activeFilter;
    return matchSearch && matchFilter;
  });

  const counts = {
    all:      data.length,
    pending:  data.filter(d => statusOf(d) === "pending").length,
    approved: data.filter(d => statusOf(d) === "approved" || statusOf(d) === "submitted").length,
    rejected: data.filter(d => statusOf(d) === "rejected").length,
  };

  const statusStyle = (status) => {
    const s = (status || "").toLowerCase();
    if (s === "approved" || s === "submitted") return { bg: "bg-green-50 text-green-700 border-green-200", dot: "bg-green-500", label: "Approved" };
    if (s === "rejected") return { bg: "bg-red-50 text-red-600 border-red-200", dot: "bg-red-500", label: "Rejected" };
    return { bg: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-400", label: "Pending" };
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Parking Spaces</h1>
            <p className="text-sm text-gray-500 mt-0.5">{filteredData.length} spaces in your area</p>
          </div>

          {/* Search */}
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Search spaces, owners, cities..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent bg-white"
            />
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-2 flex-wrap">
          {[
            { key: "all",      label: "All" },
            { key: "pending",  label: "Pending" },
            { key: "approved", label: "Approved" },
            { key: "rejected", label: "Rejected" },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveFilter(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                activeFilter === key
                  ? "bg-teal-600 text-white border-teal-600 shadow-md"
                  : "bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-600"
              }`}
            >
              {label}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeFilter === key ? "bg-white/20" : "bg-gray-100"}`}>
                {counts[key]}
              </span>
            </button>
          ))}
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex justify-center items-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-gray-500">Loading spaces...</p>
            </div>
          </div>
        )}

        {/* Cards grid */}
        {!loading && filteredData.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredData.map((item) => {
              const st = statusStyle(item?.status);
              return (
                <div key={item._id} className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-lg transition-all duration-300 overflow-hidden group">

                  {/* Image */}
                  <div className="relative h-44 bg-gray-100 overflow-hidden">
                    {item?.photos?.[0] ? (
                      <img
                        src={item.photos[0]}
                        alt={item?.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={e => { e.target.style.display = "none"; }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-4xl text-gray-300">🅿️</div>
                    )}
                    {/* Status badge overlay */}
                    <div className="absolute top-3 right-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border backdrop-blur-sm bg-white/90 ${st.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-4 space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-gray-900 truncate">{item?.title || "Untitled Space"}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">Owner: <span className="font-semibold text-gray-700">{item?.owner?.name || "—"}</span></p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm">📍</span>
                        <span className="truncate">{item?.address?.city || "—"}{item?.address?.state ? `, ${item.address.state}` : ""}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm">💰</span>
                        <span className="font-semibold text-gray-800">₹{item?.pricePerHour || item?.priceParking || "—"}/hr</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm">🅿️</span>
                        <span>{item?.availableSpots ?? item?.totalSpots ?? "—"} spots</span>
                      </div>
                      {item?.address?.zipCode && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm">📮</span>
                          <span>{item.address.zipCode}</span>
                        </div>
                      )}
                    </div>

                    {/* Amenities */}
                    {item?.amenities?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.amenities.slice(0, 3).map((a, i) => (
                          <span key={i} className="text-[11px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-lg font-medium">{a}</span>
                        ))}
                        {item.amenities.length > 3 && (
                          <span className="text-[11px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded-lg">+{item.amenities.length - 3}</span>
                        )}
                      </div>
                    )}

                    {/* Edit button */}
                    <button
                      onClick={() => setSelectedSpace(item)}
                      className="w-full py-2.5 bg-linear-to-r from-teal-500 to-cyan-500 text-white text-sm font-semibold rounded-xl hover:opacity-90 active:scale-95 transition-all shadow-sm shadow-teal-200"
                    >
                      Review & Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {!loading && filteredData.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 py-20 text-center">
            <p className="text-5xl mb-4">🏢</p>
            <p className="text-gray-700 font-semibold text-lg mb-1">No spaces found</p>
            <p className="text-gray-400 text-sm">
              {searchTerm ? `No results for "${searchTerm}"` : "No parking spaces in this category"}
            </p>
          </div>
        )}

      </div>

      {/* Edit modal */}
      {selectedSpace && (
        <SpaceEditModal
          space={selectedSpace}
          onClose={() => setSelectedSpace(null)}
          onSave={fetchData}
        />
      )}
    </div>
  );
}

export default CaptainsData;
