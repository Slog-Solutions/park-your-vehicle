import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import {
  MdPeople,
  MdPerson,
  MdVerifiedUser,
  MdBlock,
  MdDeleteOutline,
  MdFileDownload,
  MdOutlineRefresh,
  MdAdminPanelSettings,
  MdSupervisorAccount,
  MdCheckCircle,
  MdOutlineWarning,
} from "react-icons/md";

// Enterprise Common Component System
import {
  PageHeader,
  DataTable,
  ColumnDef,
  FilterPanel,
  FilterField,
  SearchToolbar,
  StatusBadge,
  DetailDrawer,
  ConfirmationModal,
} from "../../components/superadmin/common";

interface UserRecord {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  isCaptain?: boolean;
  isPolice?: boolean;
  isActive?: boolean;
  isVerified?: boolean;
  createdAt: string;
  disableRequest?: {
    status?: "pending" | "approved" | "rejected";
    reason?: string;
  };
}

export default function Users() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Filter state
  const [filters, setFilters] = useState<Record<string, string>>({
    role: "",
    status: "",
  });

  // Drawer Inspection State (360° View)
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState("profile");

  // Confirmation Modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserRecord | null>(null);
  const [processing, setProcessing] = useState(false);

  // Debounce Search Query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch Users
  const fetchUsers = () => {
    setLoading(true);
    const queryParams = new URLSearchParams({
      page: page.toString(),
      limit: pageSize.toString(),
      search: debouncedSearch,
    });

    if (filters.role) queryParams.append("role", filters.role);
    if (filters.status) queryParams.append("status", filters.status);

    api
      .get(`/admin/get-users?${queryParams.toString()}`)
      .then((res) => {
        const data = res.data || {};
        setUsers(data.users || []);
        setPage(data.page || 1);
        setTotalPages(data.pages || 1);
        setTotalRecords(data.total || (data.users || []).length);
      })
      .catch((err) => {
        console.error("Error fetching admin users:", err);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchUsers();
  }, [page, pageSize, debouncedSearch, filters]);

  // Handle Toggle Verification
  const handleToggleVerification = async (userId: string) => {
    try {
      await api.patch(`/admin/users/${userId}/verify`);
      alert("User verification status updated successfully!");
      fetchUsers();
      if (selectedUser && selectedUser._id === userId) {
        setSelectedUser((prev) =>
          prev ? { ...prev, isVerified: !prev.isVerified } : null
        );
      }
    } catch (err: any) {
      console.error("Error toggling verify:", err);
      alert(err?.response?.data?.message || "Failed to update verification");
    }
  };

  // Handle Delete User
  const handleConfirmDelete = async (reason?: string) => {
    if (!userToDelete) return;
    setProcessing(true);
    try {
      await api.delete(`/admin/users/${userToDelete._id}`, {
        data: { reason },
      });
      alert(`User ${userToDelete.name} has been deleted.`);
      setDeleteModalOpen(false);
      setUserToDelete(null);
      if (selectedUser && selectedUser._id === userToDelete._id) {
        setSelectedUser(null);
      }
      fetchUsers();
    } catch (err: any) {
      console.error("Delete user error:", err);
      alert(err?.response?.data?.message || "Failed to delete user");
    } finally {
      setProcessing(false);
    }
  };

  // Export CSV
  const exportCsv = () => {
    const headers = [
      "User ID",
      "Name",
      "Email",
      "Phone",
      "Role",
      "Status",
      "Created At",
    ];
    const rows = users.map((u) => {
      const role = u.isSuperAdmin
        ? "Super Admin"
        : u.isAdmin
        ? "Admin"
        : u.isCaptain
        ? "Captain"
        : "Buyer";
      const status = u.isActive !== false ? "Active" : "Disabled";
      return [
        u._id,
        u.name,
        u.email,
        u.phone || "-",
        role,
        status,
        new Date(u.createdAt).toLocaleDateString(),
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Enterprise_Users_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Define Table Columns
  const columns: ColumnDef<UserRecord>[] = [
    {
      header: "User Profile",
      accessorKey: "name",
      cell: (item) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-linear-to-tr from-purple-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
            {item.name ? item.name.charAt(0).toUpperCase() : "U"}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-gray-900 text-xs truncate max-w-[150px]">
              {item.name}
            </div>
            <div className="text-[11px] text-gray-500 truncate max-w-[170px]">
              {item.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: "Contact Phone",
      accessorKey: "phone",
      cell: (item) => (
        <span className="font-mono text-xs text-gray-700">
          {item.phone || "No phone listed"}
        </span>
      ),
    },
    {
      header: "Assigned Roles",
      align: "left",
      cell: (item) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {item.isSuperAdmin && (
            <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-extrabold uppercase">
              Super Admin
            </span>
          )}
          {item.isAdmin && !item.isSuperAdmin && (
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-extrabold uppercase">
              Admin
            </span>
          )}
          {item.isCaptain && (
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-extrabold uppercase">
              Captain
            </span>
          )}
          {!item.isSuperAdmin && !item.isAdmin && !item.isCaptain && (
            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-bold uppercase">
              Buyer / User
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Status & KYC",
      align: "center",
      cell: (item) => {
        const isPendingDisable = item.disableRequest?.status === "pending";
        return (
          <div className="flex items-center justify-center gap-1.5">
            <StatusBadge
              status={
                isPendingDisable
                  ? "pending_verification"
                  : item.isActive !== false
                  ? "active_user"
                  : "disabled"
              }
              showDot={true}
            />
            {item.isVerified && (
              <span
                className="text-emerald-600"
                title="KYC & Identity Verified"
              >
                <MdVerifiedUser className="text-base" />
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: "Registered",
      accessorKey: "createdAt",
      sortable: true,
      cell: (item) => (
        <span className="text-xs text-gray-600 font-medium">
          {new Date(item.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      header: "Actions",
      align: "center",
      cell: (item) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedUser(item);
              setDrawerTab("profile");
            }}
            className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold transition-colors"
          >
            Inspect
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setUserToDelete(item);
              setDeleteModalOpen(true);
            }}
            className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Delete User"
          >
            <MdDeleteOutline className="text-base" />
          </button>
        </div>
      ),
    },
  ];

  // Filter fields definition
  const filterFields: FilterField[] = [
    {
      key: "role",
      label: "User Role",
      type: "select",
      options: [
        { label: "Super Admins", value: "superadmin" },
        { label: "Platform Admins", value: "admin" },
        { label: "Verified Captains", value: "captain" },
        { label: "Standard Buyers", value: "user" },
      ],
    },
    {
      key: "status",
      label: "Account Status",
      type: "select",
      options: [
        { label: "Active Users", value: "active" },
        { label: "Disabled / Suspended", value: "disabled" },
        { label: "Pending Disable Request", value: "pending_disable" },
      ],
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <PageHeader
        title="User Management & KYC Command"
        subtitle="Manage platform administrators, verified parking captains, standard buyers, and moderation requests"
        icon={<MdPeople className="text-2xl" />}
        badge="SECURITY MODULE"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors"
            >
              <MdFileDownload className="text-base text-emerald-600" />
              <span>Export Users</span>
            </button>
            <button
              type="button"
              onClick={fetchUsers}
              disabled={loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
            >
              <MdOutlineRefresh
                className={`text-base ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh List</span>
            </button>
          </div>
        }
      />

      {/* Advanced Filter Bar */}
      <FilterPanel
        fields={filterFields}
        values={filters}
        onChange={(newVals) => {
          setFilters(newVals);
          setPage(1);
        }}
        onReset={() => {
          setFilters({ role: "", status: "" });
          setPage(1);
        }}
        isOpenDefault={false}
      />

      {/* Search Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={(q) => setSearchQuery(q)}
        searchPlaceholder="Search by name, email address, or phone number..."
        onRefresh={fetchUsers}
        isLoading={loading}
        onExportCsv={exportCsv}
      />

      {/* Enterprise Data Table */}
      <DataTable
        columns={columns}
        data={users}
        isLoading={loading}
        emptyMessage="No user accounts found matching your search or filters."
        onRowClick={(item) => {
          setSelectedUser(item);
          setDrawerTab("profile");
        }}
        currentPage={page}
        totalPages={totalPages}
        totalCount={totalRecords}
        pageSize={pageSize}
        onPageChange={(p) => setPage(p)}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(1);
        }}
      />

      {/* =========================================================================
          360° USER DETAIL DRAWER
          ========================================================================= */}
      <DetailDrawer
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        title={selectedUser?.name || "User Profile"}
        subtitle={selectedUser?.email || "-"}
        badge={
          selectedUser && (
            <StatusBadge
              status={
                selectedUser.isActive !== false ? "active_user" : "disabled"
              }
              showDot={true}
            />
          )
        }
        tabs={[
          { id: "profile", label: "Profile Overview", icon: <MdPerson /> },
          {
            id: "roles",
            label: "Roles & Permissions",
            icon: <MdAdminPanelSettings />,
          },
          {
            id: "moderation",
            label: "Moderation & Status",
            icon: <MdOutlineWarning />,
          },
        ]}
        activeTab={drawerTab}
        onTabChange={(t) => setDrawerTab(t)}
        footer={
          selectedUser && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleVerification(selectedUser._id)}
                className="px-4 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <MdVerifiedUser className="text-base" />
                <span>
                  {selectedUser.isVerified
                    ? "Revoke Verification"
                    : "Verify Identity"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUserToDelete(selectedUser);
                  setDeleteModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <MdDeleteOutline className="text-base" />
                <span>Delete Account</span>
              </button>
            </div>
          )
        }
      >
        {selectedUser && (
          <div className="space-y-6">
            {/* Tab 1: Profile Overview */}
            {drawerTab === "profile" && (
              <div className="space-y-4">
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-linear-to-tr from-purple-600 to-indigo-600 text-white font-extrabold text-xl flex items-center justify-center shrink-0 shadow-md">
                    {selectedUser.name ? selectedUser.name.charAt(0).toUpperCase() : "U"}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-gray-900 truncate">
                      {selectedUser.name}
                    </h3>
                    <p className="text-xs text-gray-500 truncate">
                      {selectedUser.email}
                    </p>
                    <p className="text-xs font-mono text-purple-600 mt-0.5">
                      {selectedUser.phone || "No phone number added"}
                    </p>
                  </div>
                </div>

                <div className="border border-gray-200 rounded-2xl overflow-hidden divide-y divide-gray-100 text-xs">
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">System User ID</span>
                    <span className="font-mono font-bold text-gray-900">
                      {selectedUser._id}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Registration Timestamp</span>
                    <span className="font-medium text-gray-900">
                      {new Date(selectedUser.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">KYC Verified Status</span>
                    <span className="font-bold">
                      {selectedUser.isVerified ? (
                        <span className="text-emerald-600 flex items-center gap-1">
                          <MdCheckCircle /> Verified
                        </span>
                      ) : (
                        <span className="text-amber-600">Unverified</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Roles & Permissions */}
            {drawerTab === "roles" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.isSuperAdmin
                        ? "border-purple-300 bg-purple-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Super Admin
                      </span>
                      {selectedUser.isSuperAdmin && (
                        <span className="px-2 py-0.5 rounded bg-purple-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Full platform ownership, system seeding, and financial control.
                    </p>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.isCaptain
                        ? "border-emerald-300 bg-emerald-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Parking Captain / Seller
                      </span>
                      {selectedUser.isCaptain && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Owns or operates parking spaces and earns commission payouts.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Moderation & Status */}
            {drawerTab === "moderation" && (
              <div className="space-y-4">
                {selectedUser.disableRequest?.status === "pending" ? (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                      <MdOutlineWarning className="text-lg" />
                      <span>Pending Disable Account Request</span>
                    </div>
                    <p className="text-xs text-amber-700">
                      Reason:{" "}
                      {selectedUser.disableRequest.reason ||
                        "Requested by moderation system"}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          // Approve disable logic
                          api
                            .post(
                              `/admin/users/${selectedUser._id}/approve-disable`
                            )
                            .then(() => {
                              alert("Disable request approved");
                              fetchUsers();
                              setSelectedUser(null);
                            });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        Approve Disable
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-xs text-gray-600">
                    No pending moderation requests for this user account.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Confirmation Modal for User Deletion */}
      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title={`Delete User: ${userToDelete?.name || ""}`}
        description="Are you sure you want to permanently delete this user account? This action will remove their access to the platform and mark their historical records as archived."
        confirmLabel="Delete User Account"
        variant="danger"
        requireReason={true}
        isLoading={processing}
      />
    </div>
  );
}