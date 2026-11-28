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
  MdCheck,
  MdClose,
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
  role?: "buyer" | "seller" | "none" | "operator" | string;
  isSeller?: boolean;
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  isCaptain?: boolean;
  isPolice?: boolean;
  isActive?: boolean;
  isVerified?: boolean;
  phoneVerified?: boolean;
  onlineStatus?: boolean;
  disabledAt?: string | null;
  disabledUntil?: string | null;
  disableReason?: string | null;
  disableRequest?: {
    status?: "none" | "pending" | "approved" | "rejected";
    reason?: string;
    requestedAt?: string;
    disableHours?: number;
  };
  kycStatus?: "pending" | "submitted" | "approved" | "rejected" | string;
  kycMethod?: string | null;
  kycSubmittedAt?: string | null;
  kycApprovedAt?: string | null;
  kycData?: {
    drivingLicense?: {
      fullName?: string;
      licenseNumber?: string;
      dob?: string;
      bloodGroup?: string;
      validFrom?: string;
      validTo?: string;
      fatherName?: string;
      gender?: string;
      rto?: string;
      address?: string;
    };
    digilocker?: any;
    state?: string;
    city?: string;
  };
  userAddress?: {
    fullAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  userAddressStatus?: boolean;
  termsAccepted?: boolean;
  termsAcceptedAt?: string | null;
  vehicles?: Array<{
    vehicleType?: string;
    make?: string;
    model?: string;
    year?: number;
    licensePlate?: string;
  }>;
  createdAt: string;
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

  // Handle KYC Status Moderation
  const handleUpdateKycStatus = async (userId: string, newKycStatus: string, verified: boolean) => {
    try {
      await api.patch(`/admin/users/${userId}/verify`, {
        kycStatus: newKycStatus,
        isVerified: verified,
      });
      alert(`User KYC status updated to ${newKycStatus}!`);
      fetchUsers();
      if (selectedUser && selectedUser._id === userId) {
        setSelectedUser((prev) =>
          prev ? { ...prev, kycStatus: newKycStatus, isVerified: verified } : null
        );
      }
    } catch (err: any) {
      console.error("Error updating KYC:", err);
      alert(err?.response?.data?.message || "Failed to update KYC status");
    }
  };

  // Handle Account Suspension / Reactivation
  const handleToggleAccountActive = async (user: UserRecord) => {
    const willActivate = user.isActive === false;
    if (willActivate) {
      try {
        await api.put(`/admin/users/${user._id}`, {
          isActive: true,
          disabledAt: null,
          disabledUntil: null,
          disableReason: null,
        });
        alert("Account has been re-activated successfully!");
        fetchUsers();
        setSelectedUser((prev) =>
          prev
            ? {
                ...prev,
                isActive: true,
                disabledAt: null,
                disabledUntil: null,
                disableReason: null,
                disableRequest: { ...prev.disableRequest, status: "none" },
              }
            : null
        );
      } catch (err: any) {
        console.error("Error activating account:", err);
        alert(err?.response?.data?.message || "Failed to re-activate account");
      }
    } else {
      const reason = window.prompt("Enter reason for suspending this user account:", "Administrative policy moderation");
      if (!reason) return;
      try {
        await api.put(`/admin/users/${user._id}`, {
          isActive: false,
          disabledAt: new Date().toISOString(),
          disableReason: reason,
        });
        alert("Account has been suspended.");
        fetchUsers();
        setSelectedUser((prev) =>
          prev
            ? {
                ...prev,
                isActive: false,
                disabledAt: new Date().toISOString(),
                disableReason: reason,
              }
            : null
        );
      } catch (err: any) {
        console.error("Error suspending account:", err);
        alert(err?.response?.data?.message || "Failed to suspend account");
      }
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
        : u.isPolice
        ? "Police"
        : u.role === "seller" || u.isSeller
        ? "Seller"
        : u.role === "operator"
        ? "Operator"
        : u.role === "buyer"
        ? "Buyer"
        : "User";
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
      cell: (item) => {
        const isSuperAdmin = !!item.isSuperAdmin;
        const isAdmin = !!item.isAdmin && !isSuperAdmin;
        const isCaptain = !!item.isCaptain;
        const isPolice = !!item.isPolice;
        const isSeller = item.role === "seller" || !!item.isSeller;
        const isOperator = item.role === "operator";
        const isBuyer = item.role === "buyer" && !isSeller;
        const isDefaultUser =
          !isSuperAdmin &&
          !isAdmin &&
          !isCaptain &&
          !isPolice &&
          !isSeller &&
          !isOperator &&
          !isBuyer;

        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            {isSuperAdmin && (
              <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-extrabold uppercase">
                Super Admin
              </span>
            )}
            {isAdmin && (
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-extrabold uppercase">
                Admin
              </span>
            )}
            {isCaptain && (
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-extrabold uppercase">
                Captain
              </span>
            )}
            {isPolice && (
              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-extrabold uppercase">
                Police
              </span>
            )}
            {isSeller && (
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                Seller
              </span>
            )}
            {isOperator && (
              <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-extrabold uppercase">
                Operator
              </span>
            )}
            {isBuyer && (
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-extrabold uppercase">
                Buyer
              </span>
            )}
            {isDefaultUser && (
              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-bold uppercase">
                User
              </span>
            )}
          </div>
        );
      },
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
        { label: "Police Officers", value: "police" },
        { label: "Parking Sellers", value: "seller" },
        { label: "Gate Operators", value: "operator" },
        { label: "Standard Buyers", value: "buyer" },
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
                      selectedUser.isAdmin && !selectedUser.isSuperAdmin
                        ? "border-blue-300 bg-blue-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Platform Admin
                      </span>
                      {selectedUser.isAdmin && !selectedUser.isSuperAdmin && (
                        <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Operational management, analytics, user support, and moderation.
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
                        Parking Captain
                      </span>
                      {selectedUser.isCaptain && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Area management, field audits, and parking operations supervision.
                    </p>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.role === "seller" || selectedUser.isSeller
                        ? "border-amber-300 bg-amber-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Parking Space Seller
                      </span>
                      {(selectedUser.role === "seller" || selectedUser.isSeller) && (
                        <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Owns or lists parking spaces, accepts bookings, and earns payouts.
                    </p>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.role === "operator"
                        ? "border-teal-300 bg-teal-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Gate Operator
                      </span>
                      {selectedUser.role === "operator" && (
                        <span className="px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Manages daily check-in, check-out, and on-site gate access.
                    </p>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.isPolice
                        ? "border-indigo-300 bg-indigo-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Police Officer
                      </span>
                      {selectedUser.isPolice && (
                        <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Enforcement officer with access to incident reporting and traffic monitoring.
                    </p>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border ${
                      selectedUser.role === "buyer" || (!selectedUser.isSuperAdmin && !selectedUser.isAdmin && !selectedUser.isCaptain && !selectedUser.isPolice && selectedUser.role !== "seller" && !selectedUser.isSeller && selectedUser.role !== "operator")
                        ? "border-sky-300 bg-sky-50/50"
                        : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-800">
                        Standard Buyer / User
                      </span>
                      {(selectedUser.role === "buyer" || (!selectedUser.isSuperAdmin && !selectedUser.isAdmin && !selectedUser.isCaptain && !selectedUser.isPolice && selectedUser.role !== "seller" && !selectedUser.isSeller && selectedUser.role !== "operator")) && (
                        <span className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Searches for parking, creates vehicle reservations, and completes payments.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Moderation & Status */}
            {drawerTab === "moderation" && (
              <div className="space-y-5">
                {/* 1. Account Standing & Suspension Banner */}
                {selectedUser.disableRequest?.status === "pending" ? (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                        <MdOutlineWarning className="text-lg text-amber-600" />
                        <span>Pending Account Disable Request</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-extrabold uppercase">
                        Action Required
                      </span>
                    </div>
                    <p className="text-xs text-amber-800">
                      <span className="font-semibold">Reason:</span>{" "}
                      {selectedUser.disableRequest.reason || "Flagged by administration"}
                    </p>
                    <div className="text-[11px] text-amber-700 flex flex-wrap gap-4">
                      {selectedUser.disableRequest.disableHours && (
                        <span>
                          <strong className="font-semibold">Duration:</strong> {selectedUser.disableRequest.disableHours} hours
                        </span>
                      )}
                      {selectedUser.disableRequest.requestedAt && (
                        <span>
                          <strong className="font-semibold">Requested:</strong> {new Date(selectedUser.disableRequest.requestedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          api
                            .post(`/admin/users/${selectedUser._id}/approve-disable`)
                            .then(() => {
                              alert("Disable request approved and account suspended.");
                              fetchUsers();
                              setSelectedUser((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      isActive: false,
                                      disabledAt: new Date().toISOString(),
                                      disableRequest: { ...prev.disableRequest, status: "approved" },
                                    }
                                  : null
                              );
                            })
                            .catch((err) => alert(err.response?.data?.message || "Failed to approve"));
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors"
                      >
                        Approve Disable
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          api
                            .post(`/admin/users/${selectedUser._id}/reject-disable`)
                            .then(() => {
                              alert("Disable request rejected.");
                              fetchUsers();
                              setSelectedUser((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      disableRequest: { ...prev.disableRequest, status: "rejected" },
                                    }
                                  : null
                              );
                            })
                            .catch((err) => alert(err.response?.data?.message || "Failed to reject"));
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-semibold shadow-xs transition-colors"
                      >
                        Reject Request
                      </button>
                    </div>
                  </div>
                ) : selectedUser.isActive === false ? (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                        <MdBlock className="text-lg text-rose-600" />
                        <span>Account is Suspended / Disabled</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-rose-200/80 text-rose-900 text-[10px] font-extrabold uppercase">
                        Suspended
                      </span>
                    </div>
                    {selectedUser.disableReason && (
                      <p className="text-xs text-rose-800">
                        <span className="font-semibold">Suspension Reason:</span> {selectedUser.disableReason}
                      </p>
                    )}
                    <div className="text-[11px] text-rose-700 flex flex-wrap gap-4">
                      {selectedUser.disabledAt && (
                        <span>
                          <strong className="font-semibold">Disabled At:</strong> {new Date(selectedUser.disabledAt).toLocaleString()}
                        </span>
                      )}
                      {selectedUser.disabledUntil && (
                        <span>
                          <strong className="font-semibold">Suspended Until:</strong> {new Date(selectedUser.disabledUntil).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggleAccountActive(selectedUser)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <MdCheck className="text-sm" />
                        <span>Restore & Reactivate Account</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <MdCheckCircle className="text-lg" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-emerald-900">
                          Account is Active & in Good Standing
                        </h4>
                        <p className="text-[11px] text-emerald-700">
                          No active account suspensions or pending moderation flags.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleAccountActive(selectedUser)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 hover:border-rose-300 text-xs font-semibold transition-colors shrink-0 flex items-center gap-1"
                    >
                      <MdBlock className="text-sm" />
                      <span>Suspend Account</span>
                    </button>
                  </div>
                )}

                {/* 2. KYC Verification & Document Moderation */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <MdVerifiedUser className="text-lg text-purple-600" />
                      <h4 className="text-xs font-bold text-gray-900">
                        KYC Verification & Document Moderation
                      </h4>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        selectedUser.kycStatus === "approved" || selectedUser.isVerified
                          ? "bg-emerald-100 text-emerald-700"
                          : selectedUser.kycStatus === "submitted"
                          ? "bg-blue-100 text-blue-700"
                          : selectedUser.kycStatus === "rejected"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {selectedUser.kycStatus === "approved" || selectedUser.isVerified
                        ? "Approved & Verified"
                        : selectedUser.kycStatus === "submitted"
                        ? "Submitted / Under Review"
                        : selectedUser.kycStatus === "rejected"
                        ? "Rejected"
                        : "Pending Submission"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-[11px] text-gray-500 block">Verification Method</span>
                      <span className="font-semibold text-gray-800 capitalize">
                        {selectedUser.kycMethod === "drivingLicense"
                          ? "Driving License"
                          : selectedUser.kycMethod === "digilocker"
                          ? "DigiLocker"
                          : "Not submitted"}
                      </span>
                    </div>
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-[11px] text-gray-500 block">Identity Status</span>
                      <span className="font-semibold text-gray-800">
                        {selectedUser.isVerified ? "Verified Identity" : "Unverified"}
                      </span>
                    </div>
                    {selectedUser.kycSubmittedAt && (
                      <div className="p-2.5 bg-gray-50 rounded-xl">
                        <span className="text-[11px] text-gray-500 block">Submitted On</span>
                        <span className="font-medium text-gray-800">
                          {new Date(selectedUser.kycSubmittedAt).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                    {selectedUser.kycApprovedAt && (
                      <div className="p-2.5 bg-gray-50 rounded-xl">
                        <span className="text-[11px] text-gray-500 block">Approved On</span>
                        <span className="font-medium text-gray-800">
                          {new Date(selectedUser.kycApprovedAt).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Driving License KYC Details if available */}
                  {selectedUser.kycData?.drivingLicense && (
                    <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 text-xs space-y-1.5">
                      <span className="text-[11px] font-bold text-purple-900 uppercase tracking-wide block">
                        Submitted Driving License Details
                      </span>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-gray-700">
                        <div>
                          <span className="text-gray-500 text-[10px]">License Number:</span>{" "}
                          <span className="font-mono font-bold text-purple-950">
                            {selectedUser.kycData.drivingLicense.licenseNumber || "-"}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-500 text-[10px]">Name on License:</span>{" "}
                          <span className="font-semibold">
                            {selectedUser.kycData.drivingLicense.fullName || selectedUser.name}
                          </span>
                        </div>
                        {selectedUser.kycData.drivingLicense.rto && (
                          <div>
                            <span className="text-gray-500 text-[10px]">RTO:</span>{" "}
                            <span>{selectedUser.kycData.drivingLicense.rto}</span>
                          </div>
                        )}
                        {selectedUser.kycData.drivingLicense.bloodGroup && (
                          <div>
                            <span className="text-gray-500 text-[10px]">Blood Group:</span>{" "}
                            <span>{selectedUser.kycData.drivingLicense.bloodGroup}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* KYC Moderation Controls */}
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                    {selectedUser.kycStatus === "approved" || selectedUser.isVerified ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateKycStatus(selectedUser._id, "pending", false)}
                        className="px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-semibold transition-colors flex items-center gap-1"
                      >
                        <span>Reset to Pending</span>
                      </button>
                    ) : selectedUser.kycStatus === "rejected" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleUpdateKycStatus(selectedUser._id, "approved", true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1"
                        >
                          <MdCheck className="text-sm" />
                          <span>Approve KYC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateKycStatus(selectedUser._id, "pending", false)}
                          className="px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          <span>Reset to Pending</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleUpdateKycStatus(selectedUser._id, "approved", true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1"
                        >
                          <MdCheck className="text-sm" />
                          <span>Approve KYC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateKycStatus(selectedUser._id, "rejected", false)}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          <MdClose className="text-sm" />
                          <span>Reject KYC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateKycStatus(selectedUser._id, "pending", false)}
                          className="px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          <span>Reset to Pending</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* 3. Security & Verification Signals */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3">
                  <h4 className="text-xs font-bold text-gray-900 border-b border-gray-100 pb-2">
                    Security & Verification Signals
                  </h4>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 bg-gray-50 rounded-xl flex items-center justify-between">
                      <span className="text-gray-600">Email Verification</span>
                      <span className={`font-bold ${selectedUser.isVerified ? "text-emerald-600" : "text-amber-600"}`}>
                        {selectedUser.isVerified ? "Verified" : "Pending"}
                      </span>
                    </div>

                    <div className="p-2.5 bg-gray-50 rounded-xl flex items-center justify-between">
                      <span className="text-gray-600">Phone Verification</span>
                      <span className={`font-bold ${selectedUser.phoneVerified ? "text-emerald-600" : selectedUser.phone ? "text-gray-700" : "text-gray-400"}`}>
                        {selectedUser.phoneVerified ? "Verified" : selectedUser.phone ? "Added" : "Not Provided"}
                      </span>
                    </div>

                    <div className="p-2.5 bg-gray-50 rounded-xl flex items-center justify-between">
                      <span className="text-gray-600">Terms of Service</span>
                      <span className={`font-bold ${selectedUser.termsAccepted ? "text-emerald-600" : "text-amber-600"}`}>
                        {selectedUser.termsAccepted ? "Accepted" : "Not Accepted"}
                      </span>
                    </div>

                    <div className="p-2.5 bg-gray-50 rounded-xl flex items-center justify-between">
                      <span className="text-gray-600">Online Status</span>
                      <span className={`font-bold ${selectedUser.onlineStatus ? "text-emerald-600" : "text-gray-500"}`}>
                        {selectedUser.onlineStatus ? "Online" : "Offline"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Compliance & Profile Records */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3">
                  <h4 className="text-xs font-bold text-gray-900 border-b border-gray-100 pb-2">
                    Profile & Compliance Records
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-gray-50">
                      <span className="text-gray-500">Residential Address</span>
                      <span className="font-medium text-gray-800 text-right max-w-[65%] truncate">
                        {selectedUser.userAddress?.fullAddress
                          ? `${selectedUser.userAddress.fullAddress}, ${selectedUser.userAddress.city || ""} ${selectedUser.userAddress.pincode || ""}`
                          : "No address registered"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-50">
                      <span className="text-gray-500">Registered Vehicles</span>
                      <span className="font-semibold text-gray-800">
                        {selectedUser.vehicles?.length ? `${selectedUser.vehicles.length} vehicle(s)` : "None"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-gray-500">Account Role</span>
                      <span className="font-semibold text-purple-700 uppercase text-[10px]">
                        {selectedUser.role || "User"}
                      </span>
                    </div>
                  </div>
                </div>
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