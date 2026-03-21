import React, { useEffect, useState } from "react";
import api from "../../utils/api";

export default function Admin() {
  const [admins, setAdmins] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchAdmins = async () => {
    try {
      setLoading(true);

      const res = await api.get("/admin/fetch-admins");
      setAdmins(res.data.admins);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold text-purple-700 mb-6">
        Admins
      </h1>

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : admins.length === 0 ? (
        <p className="text-gray-500">No admins found</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

          {admins.map((admin) => (
            <div
              key={admin._id}
              className="bg-white shadow-md rounded-xl p-4 border hover:shadow-lg transition"
            >
              {/* 🔹 Name */}
              <h2 className="text-lg font-semibold">
                {admin.name}
              </h2>

              {/* 🔹 Email */}
              <p className="text-sm text-gray-500">
                {admin.email}
              </p>

              {/* 🔹 Phone */}
              {admin.phone && (
                <p className="text-xs text-gray-400 mt-1">
                  📞 {admin.phone}
                </p>
              )}

              {/* 🔹 Badge */}
              <div className="mt-2">
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
                  Admin
                </span>
              </div>

              {/* 🔹 Status */}
              <div className="mt-3 flex justify-between items-center">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    admin.isActive
                      ? "bg-green-100 text-green-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {admin.isActive ? "Active" : "Disabled"}
                </span>
              </div>

              {/* 🔹 Disable Request */}
              {admin.disableRequest?.status === "pending" && (
                <p className="text-yellow-600 text-xs mt-2">
                  ⚠ Pending Disable Request
                </p>
              )}

              {/* 🔹 Created */}
              <p className="text-xs text-gray-400 mt-3">
                Joined: {new Date(admin.createdAt).toLocaleDateString()}
              </p>
            </div>
          ))}

        </div>
      )}
    </div>
  );
}