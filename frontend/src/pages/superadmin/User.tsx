import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function Users() {
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // 🔍 Search states
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // 🔁 Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // reset page on new search
    }, 500);

    return () => clearTimeout(timer);
  }, [search]);

  // 📡 Fetch users
  const fetchData = async (pageNumber = 1) => {
    try {
      setLoading(true);

      const res = await api.get(
        `/admin/get-users?page=${pageNumber}&limit=9&search=${debouncedSearch}`
      );

      setUsers(res.data.users);
      setPage(res.data.page);
      setPages(res.data.pages);

    } catch (err) {
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  // 🔄 Trigger fetch
  useEffect(() => {
    fetchData(page);
  }, [page, debouncedSearch]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-purple-700 mb-6">
        Users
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
      ) : (
        <>
          {/* 🔥 User Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {users.map((user) => (
              <div
                key={user._id}
                className="bg-white shadow-md rounded-xl p-4 border hover:shadow-lg transition"
              >
                <h2 className="text-lg font-semibold">{user.name}</h2>
                <p className="text-sm text-gray-500">{user.email}</p>

                {/* Roles */}
                <div className="mt-2 flex gap-2 flex-wrap">
                  {user.isSuperAdmin && (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
                      Super Admin
                    </span>
                  )}
                  {user.isAdmin && !user.isSuperAdmin && (
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
                      Admin
                    </span>
                  )}
                  {user.isCaptain && (
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">
                      Captain
                    </span>
                  )}
                </div>

                {/* Status */}
                <div className="mt-3 flex justify-between items-center text-sm">
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      user.isActive
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {user.isActive ? "Active" : "Disabled"}
                  </span>

                  <span className="text-xs text-gray-400">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </span>
                </div>

                {/* Disable Request Status */}
                {user.disableRequest?.status === "pending" && (
                  <p className="text-yellow-600 text-xs mt-2">
                    ⏳ Pending Disable Request
                  </p>
                )}

                {user.disableRequest?.status === "approved" && (
                  <p className="text-red-600 text-xs mt-2">
                    🚫 Disabled by Admin
                  </p>
                )}

                {user.disableRequest?.status === "rejected" && (
                  <p className="text-gray-500 text-xs mt-2">
                    ❌ Request Rejected
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* 🔥 Pagination */}
          <div className="flex justify-center mt-6 gap-2 flex-wrap">
            
            {/* Prev */}
            <button
              onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
              disabled={page === 1}
              className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            >
              Prev
            </button>

            {/* Page Numbers */}
            {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`px-3 py-1 rounded ${
                  page === p
                    ? "bg-purple-600 text-white"
                    : "bg-gray-200"
                }`}
              >
                {p}
              </button>
            ))}

            {/* Next */}
            <button
              onClick={() =>
                setPage((prev) => Math.min(prev + 1, pages))
              }
              disabled={page === pages}
              className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            >
              Next
            </button>

          </div>
        </>
      )}
    </div>
  );
}