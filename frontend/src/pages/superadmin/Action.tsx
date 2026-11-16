import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function Action() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSuspiciousUsers = async () => {
    try {
      setLoading(true);

      const res = await api.get("/admin/fetch-suspicious-user");
      setUsers(res.data.users);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuspiciousUsers();
  }, []);

  const handleApprove = async (id: string) => {
    try {
      await api.post(`/admin/users/${id}/approve-disable`);
      alert("User disable request approved successfully.");
      fetchSuspiciousUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to approve disable request. (Super Admin access required)");
    }
  };

  const handleReject = async (id: string) => {
    try {
      await api.post(`/admin/users/${id}/reject-disable`);
      alert("User disable request rejected.");
      fetchSuspiciousUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to reject disable request. (Super Admin access required)");
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-red-600 mb-6">
        🚨 Suspicious User Actions
      </h1>

      {loading ? (
        <p>Loading...</p>
      ) : users.length === 0 ? (
        <p className="text-gray-500">No pending requests</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

          {users.map((user) => (
            <div
              key={user._id}
              className="bg-red-50 border border-red-200 rounded-xl p-4 shadow-md hover:shadow-lg transition"
            >
              {/* 🔹 User Info */}
              <h2 className="text-lg font-semibold text-gray-800">
                {user.name}
              </h2>
              <p className="text-sm text-gray-500">{user.email}</p>

              {/* 🔥 Suspicious Tag */}
              <span className="inline-block mt-2 text-xs bg-red-100 text-red-700 px-2 py-1 rounded">
                Suspicious Activity
              </span>

              {/* 🔹 Reason */}
              <div className="mt-3 text-sm">
                <p className="text-gray-500">Reason:</p>
                <p className="text-red-600 font-medium">
                  {user.disableRequest?.reason || "No reason provided"}
                </p>
              </div>

              {/* 🔹 Requested Time */}
              <div className="mt-2 text-xs text-gray-400">
                Requested At:{" "}
                {user.disableRequest?.requestedAt
                  ? new Date(user.disableRequest.requestedAt).toLocaleString()
                  : "N/A"}
              </div>

              {/* 🔹 Action Buttons */}
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => handleApprove(user._id)}
                  className="flex-1 bg-green-600 text-white px-3 py-2 rounded hover:bg-green-700 text-sm"
                >
                  Approve
                </button>

                <button
                  onClick={() => handleReject(user._id)}
                  className="flex-1 bg-gray-600 text-white px-3 py-2 rounded hover:bg-gray-700 text-sm"
                >
                  Reject
                </button>
              </div>

              {/* 🔹 Helper Text */}
              <p className="mt-3 text-xs text-gray-500">
                Review carefully before taking action. This will impact user access.
              </p>
            </div>
          ))}

        </div>
      )}
    </div>
  );
}