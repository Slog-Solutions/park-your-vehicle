import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import {
  MdSupervisorAccount,
  MdVerifiedUser,
  MdLocationOn,
  MdStar,
  MdFileDownload,
  MdOutlineRefresh,
  MdCheckCircle,
  MdOutlineWarning,
  MdBusiness,
  MdAttachMoney,
} from "react-icons/md";

// Enterprise Common Component System
import {
  PageHeader,
  KPIGrid,
  StatsCard,
  DataTable,
  ColumnDef,
  FilterPanel,
  FilterField,
  SearchToolbar,
  StatusBadge,
  DetailDrawer,
  ConfirmationModal,
} from "../../components/superadmin/common";

interface CaptainRecord {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  region?: string;
  captainAreas?: string[];
  kycStatus?: "approved" | "submitted" | "rejected" | "not_submitted" | string;
  isActive?: boolean;
  isVerified?: boolean;
  avgRating?: number;
  ratingsCount?: number;
  totalParkings?: number;
  createdAt: string;
  disableRequest?: {
    status?: "pending" | "approved" | "rejected";
    reason?: string;
  };
}

export default function Captains() {
  const [captains, setCaptains] = useState<CaptainRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({
    kyc: "",
    status: "",
  });

  // Drawer Inspection State (360° View)
  const [selectedCaptain, setSelectedCaptain] = useState<CaptainRecord | null>(
    null
  );
  const [drawerTab, setDrawerTab] = useState("overview");

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch Captains
  const fetchCaptainsList = () => {
    setLoading(true);
    const queryParams = new URLSearchParams({
      search: debouncedSearch,
    });

    api
      .get(`/admin/fetch-captains?${queryParams.toString()}`)
      .then((res) => {
        let list: CaptainRecord[] = res.data?.captains || [];

        // Apply client-side filters if backend doesn't filter directly
        if (filters.kyc) {
          list = list.filter(
            (c) => (c.kycStatus || "not_submitted") === filters.kyc
          );
        }
        if (filters.status === "active") {
          list = list.filter((c) => c.isActive !== false);
        } else if (filters.status === "disabled") {
          list = list.filter((c) => c.isActive === false);
        }

        setCaptains(list);
      })
      .catch((err) => {
        console.error("Error loading captains:", err);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCaptainsList();
  }, [debouncedSearch, filters]);

  // Handle Toggle Verification
  const handleToggleVerify = async (id: string) => {
    try {
      await api.patch(`/admin/users/${id}/verify`);
      alert("Captain verification status updated!");
      fetchCaptainsList();
      if (selectedCaptain && selectedCaptain._id === id) {
        setSelectedCaptain((prev) =>
          prev
            ? {
                ...prev,
                isVerified: !prev.isVerified,
                kycStatus: !prev.isVerified ? "approved" : "submitted",
              }
            : null
        );
      }
    } catch (e: any) {
      console.error("Failed to verify captain:", e);
      alert(e?.response?.data?.message || "Failed to update verify status");
    }
  };

  // Export CSV
  const exportCsv = () => {
    const headers = [
      "Captain ID",
      "Name",
      "Email",
      "Phone",
      "Region",
      "KYC Status",
      "Rating",
      "Status",
      "Joined Date",
    ];
    const rows = captains.map((c) => [
      c._id,
      c.name,
      c.email,
      c.phone || "-",
      c.region || "All Regions",
      c.kycStatus || "not_submitted",
      c.avgRating ? `${c.avgRating} (${c.ratingsCount})` : "0 (0)",
      c.isActive !== false ? "Active" : "Disabled",
      new Date(c.createdAt).toLocaleDateString(),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Enterprise_Captains_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // KPI Calculations
  const totalCount = captains.length;
  const verifiedCount = captains.filter(
    (c) => c.kycStatus === "approved" || c.isVerified
  ).length;
  const pendingKyc = captains.filter(
    (c) => c.kycStatus === "submitted"
  ).length;
  const activeSellers = captains.filter((c) => c.isActive !== false).length;

  // Table Columns Definition
  const columns: ColumnDef<CaptainRecord>[] = [
    {
      header: "Captain Profile",
      accessorKey: "name",
      cell: (item) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-linear-to-tr from-emerald-600 to-teal-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
            {item.name ? item.name.charAt(0).toUpperCase() : "C"}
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
      header: "Contact & Region",
      accessorKey: "region",
      cell: (item) => (
        <div className="flex flex-col">
          <span className="font-mono text-xs text-gray-800">
            {item.phone || "No phone"}
          </span>
          <span className="text-[10px] text-gray-400 flex items-center gap-1">
            <MdLocationOn className="text-emerald-600" />
            <span>{item.region || "All Regions"}</span>
          </span>
        </div>
      ),
    },
    {
      header: "Operating Areas",
      cell: (item) => (
        <div className="flex items-center gap-1 flex-wrap max-w-[180px]">
          {item.captainAreas && item.captainAreas.length > 0 ? (
            item.captainAreas.slice(0, 2).map((a, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold truncate max-w-[80px]"
              >
                {a}
              </span>
            ))
          ) : (
            <span className="text-gray-400 text-xs">Unassigned</span>
          )}
          {item.captainAreas && item.captainAreas.length > 2 && (
            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-bold">
              +{item.captainAreas.length - 2}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "KYC Status",
      align: "center",
      cell: (item) => (
        <StatusBadge
          status={item.kycStatus || "pending_verification"}
          showDot={true}
        />
      ),
    },
    {
      header: "Rating & Reviews",
      align: "center",
      cell: (item) => (
        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200">
          <MdStar className="text-amber-500 text-sm" />
          <span>{item.avgRating ? item.avgRating.toFixed(1) : "5.0"}</span>
          <span className="text-[10px] text-amber-600">
            ({item.ratingsCount || 0})
          </span>
        </div>
      ),
    },
    {
      header: "Account Status",
      align: "center",
      cell: (item) => (
        <StatusBadge
          status={item.isActive !== false ? "active_user" : "disabled"}
          showDot={true}
        />
      ),
    },
    {
      header: "Joined Date",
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
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedCaptain(item);
            setDrawerTab("overview");
          }}
          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors"
        >
          Inspect
        </button>
      ),
    },
  ];

  // Filter fields definition
  const filterFields: FilterField[] = [
    {
      key: "kyc",
      label: "KYC Verification",
      type: "select",
      options: [
        { label: "Approved & Verified", value: "approved" },
        { label: "Submitted (Pending Approval)", value: "submitted" },
        { label: "Rejected / Incomplete", value: "rejected" },
      ],
    },
    {
      key: "status",
      label: "Seller Status",
      type: "select",
      options: [
        { label: "Active Captains", value: "active" },
        { label: "Disabled / Suspended", value: "disabled" },
      ],
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <PageHeader
        title="Verified Captain & Seller Directory"
        subtitle="Manage parking space sellers, review KYC submissions, verify operating areas, and monitor seller performance"
        icon={<MdSupervisorAccount className="text-2xl" />}
        badge="OWNER MODULE"
        badgeColor="bg-emerald-100 text-emerald-800 border-emerald-300"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors"
            >
              <MdFileDownload className="text-base text-emerald-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchCaptainsList}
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

      {/* KPI Summary Grid */}
      <KPIGrid cols={4}>
        <StatsCard
          title="Total Registered Captains"
          value={totalCount}
          subValue="All seller accounts"
          icon={<MdSupervisorAccount />}
          color="emerald"
        />
        <StatsCard
          title="Verified KYC Sellers"
          value={verifiedCount}
          subValue="Approved KYC documents"
          icon={<MdVerifiedUser />}
          color="purple"
        />
        <StatsCard
          title="Pending KYC Review"
          value={pendingKyc}
          subValue="Awaiting verification"
          icon={<MdCheckCircle />}
          color="amber"
        />
        <StatsCard
          title="Active Operating Sellers"
          value={activeSellers}
          subValue="Currently enabled accounts"
          icon={<MdBusiness />}
          color="blue"
        />
      </KPIGrid>

      {/* Filter Bar */}
      <FilterPanel
        fields={filterFields}
        values={filters}
        onChange={(newVals) => setFilters(newVals)}
        onReset={() => setFilters({ kyc: "", status: "" })}
        isOpenDefault={false}
      />

      {/* Search Toolbar */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={(q) => setSearchQuery(q)}
        searchPlaceholder="Search captain by name, email, phone, or region..."
        onRefresh={fetchCaptainsList}
        isLoading={loading}
        onExportCsv={exportCsv}
      />

      {/* Enterprise Data Table */}
      <DataTable
        columns={columns}
        data={captains}
        isLoading={loading}
        emptyMessage="No verified captains found matching your filters."
        onRowClick={(item) => {
          setSelectedCaptain(item);
          setDrawerTab("overview");
        }}
      />

      {/* =========================================================================
          360° CAPTAIN DETAIL DRAWER
          ========================================================================= */}
      <DetailDrawer
        isOpen={!!selectedCaptain}
        onClose={() => setSelectedCaptain(null)}
        title={selectedCaptain?.name || "Captain Profile"}
        subtitle={selectedCaptain?.email || "-"}
        badge={
          selectedCaptain && (
            <StatusBadge
              status={selectedCaptain.kycStatus || "pending_verification"}
              showDot={true}
            />
          )
        }
        tabs={[
          {
            id: "overview",
            label: "Profile Overview",
            icon: <MdSupervisorAccount />,
          },
          {
            id: "kyc",
            label: "Operating Areas & KYC",
            icon: <MdLocationOn />,
          },
          {
            id: "metrics",
            label: "Seller Metrics",
            icon: <MdAttachMoney />,
          },
        ]}
        activeTab={drawerTab}
        onTabChange={(t) => setDrawerTab(t)}
        footer={
          selectedCaptain && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleVerify(selectedCaptain._id)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <MdVerifiedUser className="text-base" />
                <span>
                  {selectedCaptain.kycStatus === "approved" ||
                  selectedCaptain.isVerified
                    ? "Revoke Verification"
                    : "Approve KYC & Verify"}
                </span>
              </button>
            </div>
          )
        }
      >
        {selectedCaptain && (
          <div className="space-y-6">
            {/* Tab 1: Profile Overview */}
            {drawerTab === "overview" && (
              <div className="space-y-4">
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-linear-to-tr from-emerald-600 to-teal-600 text-white font-extrabold text-xl flex items-center justify-center shrink-0 shadow-md">
                    {selectedCaptain.name
                      ? selectedCaptain.name.charAt(0).toUpperCase()
                      : "C"}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-gray-900 truncate">
                      {selectedCaptain.name}
                    </h3>
                    <p className="text-xs text-gray-500 truncate">
                      {selectedCaptain.email}
                    </p>
                    <p className="text-xs font-mono text-emerald-600 mt-0.5">
                      {selectedCaptain.phone || "No phone added"}
                    </p>
                  </div>
                </div>

                <div className="border border-gray-200 rounded-2xl overflow-hidden divide-y divide-gray-100 text-xs">
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">System User ID</span>
                    <span className="font-mono font-bold text-gray-900">
                      {selectedCaptain._id}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Operating Region</span>
                    <span className="font-semibold text-gray-900">
                      {selectedCaptain.region || "All Regions"}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Average Customer Rating</span>
                    <span className="font-bold text-amber-600 flex items-center gap-1">
                      <MdStar />{" "}
                      {selectedCaptain.avgRating
                        ? `${selectedCaptain.avgRating.toFixed(1)} (${
                            selectedCaptain.ratingsCount || 0
                          } ratings)`
                        : "5.0 (0 ratings)"}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Joined Timestamp</span>
                    <span className="font-medium text-gray-900">
                      {new Date(selectedCaptain.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: KYC & Operating Areas */}
            {drawerTab === "kyc" && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-gray-200 space-y-3">
                  <h4 className="text-xs font-bold text-gray-700 uppercase">
                    Assigned Operating Areas
                  </h4>
                  {selectedCaptain.captainAreas &&
                  selectedCaptain.captainAreas.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedCaptain.captainAreas.map((area, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold text-xs border border-blue-200"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 italic">
                      No specific operating areas assigned to this captain.
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                  <h4 className="text-xs font-bold text-emerald-900 uppercase">
                    KYC Verification Compliance
                  </h4>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-700 font-medium">
                      Current Document Status:
                    </span>
                    <span className="font-bold text-emerald-800 uppercase">
                      {selectedCaptain.kycStatus || "Not Submitted"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Seller Metrics */}
            {drawerTab === "metrics" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-2xl border border-gray-200">
                    <span className="text-gray-500">Account Status</span>
                    <div
                      className={`text-sm font-bold mt-1 ${
                        selectedCaptain.isActive === false
                          ? "text-rose-600"
                          : selectedCaptain.kycStatus === "approved" ||
                            selectedCaptain.isVerified
                          ? "text-gray-900"
                          : "text-amber-600"
                      }`}
                    >
                      {selectedCaptain.isActive === false
                        ? "Disabled"
                        : selectedCaptain.kycStatus === "approved" ||
                          selectedCaptain.isVerified
                        ? "Active & Enabled"
                        : "Pending Verification"}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl border border-gray-200">
                    <span className="text-gray-500">Commission Tier</span>
                    <div
                      className={`text-sm font-bold mt-1 ${
                        selectedCaptain.kycStatus === "approved" ||
                        selectedCaptain.isVerified
                          ? "text-purple-600"
                          : "text-amber-600"
                      }`}
                    >
                      {selectedCaptain.kycStatus === "approved" ||
                      selectedCaptain.isVerified
                        ? "Standard Platform Split (18% GST)"
                        : "On Hold (Awaiting Verification)"}
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </DetailDrawer>
    </div>
  );
}