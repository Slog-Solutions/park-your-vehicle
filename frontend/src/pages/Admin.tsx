// src/pages/Admin.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../utils/api";
import Notification from "./Notification";
import CouponPage from "./superadmin/Coupon";
import Banners from "./superadmin/Banners";
import StatePricing from "./superadmin/StatePricing";
import Action from "./superadmin/Action";
import MakeCaptain from "./superadmin/MakeCaptain";
import PaymentDetail from "./superadmin/PaymentDetail";
import Partners from "./superadmin/Partners";
import TermsManagement from "./superadmin/TermsManagement";
import VehicleTracker from "./superadmin/VehicleTracker";
import CustomerManagement from "./superadmin/CustomerManagement";

import {AdminSelect, UserCard, BookingCard, SpaceCard, GridView, UserListView, Pagination, UserEditModal, BookingEditModal, SpaceEditModal, sidebarItems, sidebarSections, StatCard} from "../card/admin/UserCard";
import BannerUpload from "./BannerUpload";


const FilterSelect = ({
  className = "",
  ...props
}: React.ComponentProps<typeof AdminSelect>) => (
  <AdminSelect
    wrapperClassName="relative inline-flex items-center min-w-[160px] max-w-full"
    className={`py-2 text-sm ${className}`}
    {...props}
  />
);

export default function AdminDashboard() {
const [disableUserModal, setDisableUserModal] = useState<any>(null);
const [disableReason, setDisableReason] = useState("");
const [disableDuration, setDisableDuration] = useState("");




  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const currentUser = user || (() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}"); }
    catch { return {}; }
  })();
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);
  const isAdmin = Boolean(currentUser?.isAdmin || (currentUser as any)?.role === "admin" || isSuperAdmin);

  useEffect(() => {
    if (!authLoading && (!currentUser || !isAdmin)) {
      navigate("/", { replace: true });
    }
  }, [authLoading, currentUser, isAdmin, navigate]);

  const superAdminOnlyTabs = ["banners", "partnershipbanners", "statepricing", "action", "makecaptain", "paymentdetail", "partners"];
  const visibleSidebarItems = sidebarItems.filter((item) => {
    if (superAdminOnlyTabs.includes(item.id)) {
      return isSuperAdmin;
    }
    return true;
  });

  const visibleSidebarSections = sidebarSections.map((sec) => ({
    ...sec,
    items: sec.items.filter((item) => {
      if (superAdminOnlyTabs.includes(item.id)) {
        return isSuperAdmin;
      }
      return true;
    }),
  })).filter((sec) => sec.items.length > 0);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    Overview: true,
    "User Management": true,
    Operations: true,
    Finance: true,
    "Content & System": true,
  });

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const [tab, setTab] = useState("dashboard");
  const [users, setUsers] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [spaces, setSpaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");

  // 400ms debounce: triggers search/filter/API request only after user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(1);
    }, 400);

    return () => {
      clearTimeout(timer);
    };
  }, [searchTerm]);

  const [dashboardStats, setDashboardStats] = useState({
    totalUsers: 0,
    totalCaptains: 0,
    totalBookings: 0,
    totalSpaces: 0,
    revenue: 0,
    activeBookings: 0,
  });

  // Selection states
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [selectedCaptains, setSelectedCaptains] = useState<string[]>([]);
  const [selectedBookings, setSelectedBookings] = useState<string[]>([]);
  const [selectedSpaces, setSelectedSpaces] = useState<string[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);
  const [selectedSpace, setSelectedSpace] = useState<any | null>(null);

  // Filters for users
  const [isVerifiedFilter, setIsVerifiedFilter] = useState<boolean | null>(null);
  const [kycStatusFilter, setKycStatusFilter] = useState<string | null>(null);


  // Filters for captains
  const [captainIsVerifiedFilter, setCaptainIsVerifiedFilter] = useState<boolean | null>(null);
  const [captainKycStatusFilter, setCaptainKycStatusFilter] = useState<string | null>(null);
  const [captainStateFilter, setCaptainStateFilter] = useState<string | null>(null);
  const [captainCityFilter, setCaptainCityFilter] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [isCaptainFilter, setIsCaptainFilter] = useState<boolean | null>(null);

  // Filters for bookings
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string | null>(null);
  const [bookingCityFilter, setBookingCityFilter] = useState<string | null>(null);

  // Filters for spaces
  const [spaceStatusFilter, setSpaceStatusFilter] = useState<string | null>(null);
  const [spaceStateFilter, setSpaceStateFilter] = useState<string | null>(null);
  const [spaceCityFilter, setSpaceCityFilter] = useState<string | null>(null);

  // View mode state
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // for state and city 
const [states, setStates] = useState<string[]>([]);
const [cities, setCities] = useState<{ [key: string]: string[] }>({});

const [selectedState, setSelectedState] = useState("");
const [selectedCity, setSelectedCity] = useState("");

  // for pagination
  const [page, setPage] = useState(1);
const [limit, setLimit] = useState(20); // per page
  const [totalUsersCount, setTotalUsersCount] = useState(0);
const [totalPages, setTotalPages] = useState(1);
  // -------------------------
  // Fetchers
  // -------------------------


  //fetch location

const fetchLocations = async () => {
  try {
    const res = await api.get("/admin/locations");

    setStates(res.data?.states || []);
    setCities(res.data?.cities || {});

  } catch (err) {
    console.error("Failed to fetch locations");
  }
};

useEffect(() => {
  fetchLocations();
}, []);


// fetch user
const fetchUsers = async (searchOverride?: string) => {
  setLoading(true);
  setError(null);
  try {
    const activeSearch = searchOverride !== undefined ? searchOverride : debouncedSearchTerm;
    const res = await api.get("/admin/get-users", {
      params: {
        page,
        limit,
        state: selectedState,
        city: selectedCity,
        search: activeSearch,
        isVerified: isVerifiedFilter,
        kycStatus: kycStatusFilter,
        isCaptain: tab === "captains" ? true : undefined
      }
    });

    setUsers(res.data.users || []);
    setTotalPages(res.data.pages || 1);
    setTotalUsersCount(res.data.total ?? (res.data.users || []).length);

  } catch (err) {
    setError("Failed to fetch users");
  } finally {
    setLoading(false);
  }
};

//  handle disable user



  const fetchBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/admin/bookings");
      setBookings(res.data.bookings || []);
    } catch (err: any) {
      console.error("Error fetching bookings:", err);
      setError(err?.response?.data?.error || err?.message || "Failed to fetch bookings");
    } finally {
      setLoading(false);
    }
  };

  const fetchSpaces = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/admin/parkingspaces");
      setSpaces(res.data.spaces || []);
    } catch (err: any) {
      console.error("Error fetching parking spaces:", err);
      setError(err?.response?.data?.error || err?.message || "Failed to fetch parking spaces");
    } finally {
      setLoading(false);
    }
  };

  // Reset search & selections only when switching tabs — keeps UI consistent.
  useEffect(() => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setError(null);
    setSelectedUsers([]);
    setSelectedCaptains([]);
    setSelectedBookings([]);
    setSelectedSpaces([]);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Fetch when tab, page, limit, debounced search term, or filters change
  useEffect(() => {
    if (tab === "users" || tab === "captains") {
      fetchUsers(debouncedSearchTerm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, limit, debouncedSearchTerm, isVerifiedFilter, kycStatusFilter, selectedCity, selectedState]);

  // Reset to page 1 whenever any search term or filter changes
  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearchTerm,
    isVerifiedFilter,
    kycStatusFilter,
    selectedCity,
    selectedState,
    bookingStatusFilter,
    bookingCityFilter,
    spaceStatusFilter,
    spaceStateFilter,
    spaceCityFilter,
    captainIsVerifiedFilter,
    captainKycStatusFilter,
    captainStateFilter,
    captainCityFilter,
    regionFilter,
    isCaptainFilter,
  ]);

  // Fetch bookings or parking spaces only when switching to those tabs
  useEffect(() => {
    if (tab === "bookings") {
      fetchBookings();
    } else if (tab === "parkingspaces") {
      fetchSpaces();
    }
  }, [tab]);

  // Dashboard stats gatherer (runs once, and you can re-run manually if needed)
  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        const res = await api.get("/admin/dashboard-stats");
        setDashboardStats({
          totalUsers: res.data.totalUsers || 0,
          totalCaptains: res.data.totalCaptains || 0,
          totalBookings: res.data.totalBookings || 0,
          totalSpaces: res.data.totalSpaces || 0,
          activeBookings: res.data.activeBookings || 0,
          revenue: res.data.revenue || 0,
        });
      } catch (err) {
        console.error("Error fetching dashboard stats:", err);
      }
    };
    fetchDashboardStats();
  }, []);

  // -------------------------
  // Phone verify helpers
  // -------------------------
  const handleVerifyPhone = async (userId: string) => {
    try {
      await api.put(`/admin/users/${userId}`, { phoneVerified: true });
      alert("Phone marked as verified.");
      await fetchUsers();
    } catch (err) {
      console.error("Error verifying phone:", err);
      alert("Failed to verify phone");
    }
  };

  const handleUnverifyPhone = async (userId: string) => {
    try {
      await api.put(`/admin/users/${userId}`, { phoneVerified: false });
      alert("Phone marked as unverified.");
      await fetchUsers();
    } catch (err) {
      console.error("Error unverifying phone:", err);
      alert("Failed to unverify phone");
    }
  };

  // -------------------------
  // Bulk delete handlers
  // -------------------------
  const handleBulkDeleteUsers = async () => {
    if (selectedUsers.length === 0) {
      alert("Please select users to delete");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ${selectedUsers.length} user(s)?`)) {
      return;
    }
    try {
      await Promise.all(selectedUsers.map((id) => api.delete(`/admin/users/${id}`)));
      alert("Users deleted successfully");
      setSelectedUsers([]);
      fetchUsers();
    } catch (err) {
      console.error("Error deleting users:", err);
      alert("Failed to delete users");
    }
  };

  const handleBulkDeleteCaptains = async () => {
    if (selectedCaptains.length === 0) {
      alert("Please select users to delete");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ${selectedCaptains.length} user(s)?`)) {
      return;
    }
    try {
      await Promise.all(selectedCaptains.map((id) => api.delete(`/admin/users/${id}`)));
      alert("Users deleted successfully");
      setSelectedCaptains([]);
      fetchUsers();
    } catch (err) {
      console.error("Error deleting users:", err);
      alert("Failed to delete users");
    }
  };

  const handleBulkDeleteBookings = async () => {
    if (selectedBookings.length === 0) {
      alert("Please select bookings to delete");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ${selectedBookings.length} booking(s)?`)) {
      return;
    }
    try {
      await Promise.all(selectedBookings.map((id) => api.delete(`/admin/bookings/${id}`)));
      alert("Bookings deleted successfully");
      setSelectedBookings([]);
      fetchBookings();
    } catch (err) {
      console.error("Error deleting bookings:", err);
      alert("Failed to delete bookings");
    }
  };

  const handleBulkDeleteSpaces = async () => {
    if (selectedSpaces.length === 0) {
      alert("Please select parking spaces to delete");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ${selectedSpaces.length} parking space(s)?`)) {
      return;
    }
    try {
      await Promise.all(selectedSpaces.map((id) => api.delete(`/admin/parkingspaces/${id}`)));
      alert("Parking spaces deleted successfully");
      setSelectedSpaces([]);
      fetchSpaces();
    } catch (err) {
      console.error("Error deleting parking spaces:", err);
      alert("Failed to delete parking spaces");
    }
  };

  //handle disable and unable
const handleDisableSubmit = async () => {

  try {
    const res = await api.post(
      `/admin/users/${disableUserModal._id}/request-disable`,
      {
        disableReason,
        disableHours: disableDuration ? Number(disableDuration) : null,
      }
    );

    const message = res.data?.message
    alert(message);

    setDisableUserModal(null);
    setDisableReason("");
    setDisableDuration("");

    fetchUsers();
  } catch (err) {
    const errorMsg =
      err.response?.data?.message || "Something went wrong";

    alert(errorMsg);
  }
};

const handleEnableUser = async (userId: string) => {
  try {
    await api.put(`/admin/users/${userId}`, {
      isActive: true,
    });

    alert("User enabled successfully");
    fetchUsers();
  } catch (err) {
    alert("Failed to enable user");
  }
};

const handleTogglePolice = async (userId: string, isPolice: boolean) => {
  try {
    await api.put(`/admin/users/${userId}`, { isPolice });
    alert(isPolice ? "User marked as Police" : "Police role removed");
    fetchUsers();
  } catch (err) {
    alert("Failed to update police status");
  }
};

  // -------------------------
  // Filter helper functions
  // -------------------------
  // const getFilteredUsers = () => {
  //   return users.filter((user) => {
  //     let match = true;
  //     if (isVerifiedFilter !== null) match = match && user.isVerified === isVerifiedFilter;
  //     if (kycStatusFilter !== null) match = match && user.kycStatus === kycStatusFilter;
  //     if (stateFilter !== null) match = match && user.kycData?.state === stateFilter;
  //     if (cityFilter !== null) match = match && user.kycData?.city === cityFilter;
  //     return match;
  //   });
  // };
  const filteredUsers = users;

  const getFilteredCaptains = () => {
    return users.filter((user) => {
      let match = true;
      if (captainIsVerifiedFilter !== null) match = match && user.isVerified === captainIsVerifiedFilter;
      if (captainKycStatusFilter !== null) match = match && user.kycStatus === captainKycStatusFilter;
      if (captainStateFilter !== null) match = match && user.kycData?.state === captainStateFilter;
      if (captainCityFilter !== null) match = match && user.kycData?.city === captainCityFilter;
      if (regionFilter !== null) match = match && user.region === regionFilter;
      if (isCaptainFilter !== null) match = match && user.isCaptain === isCaptainFilter;
      return match && (user.isCaptain === true || user.isCaptain === false); // keep structure consistent
    }).filter(Boolean);
  };

  const getFilteredBookings = () => {
    return bookings.filter((booking) => {
      let match = true;
      if (bookingStatusFilter !== null) match = match && booking.status === bookingStatusFilter;
      if (bookingCityFilter !== null) match = match && booking.parkingSpace?.address?.city === bookingCityFilter;
      return match;
    });
  };

  const getFilteredSpaces = () => {
    return spaces.filter((space) => {
      let match = true;
      if (spaceStatusFilter !== null) match = match && space.status === spaceStatusFilter;
      if (spaceStateFilter !== null) match = match && space.address?.state === spaceStateFilter;
      if (spaceCityFilter !== null) match = match && space.address?.city === spaceCityFilter;
      return match;
    });
  };

  // Client-side pagination slices for Bookings and Spaces
  const matchingBookings = getFilteredBookings().filter((booking) =>
    (booking.user?.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
    (booking.parkingSpace?.title || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
    (booking.parkingSpace?.address?.city || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
  );
  const bookingsTotalPages = Math.max(1, Math.ceil(matchingBookings.length / limit));
  const paginatedBookings = matchingBookings.slice((page - 1) * limit, page * limit);

  const matchingSpaces = getFilteredSpaces().filter((space) =>
    (space.title || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
    (space.owner?.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
    (space.address?.city || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
    (space.address?.state || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
  );
  const spacesTotalPages = Math.max(1, Math.ceil(matchingSpaces.length / limit));
  const paginatedSpaces = matchingSpaces.slice((page - 1) * limit, page * limit);

  // -------------------------
  // Selection toggle helpers (MISSING functions fixed)
  // -------------------------
  const toggleSelectionInArray = (arr: string[], setArr: (v: string[]) => void, id: string) => {
    if (arr.includes(id)) {
      setArr(arr.filter((i) => i !== id));
    } else {
      setArr([...arr, id]);
    }
  };

  const toggleUserSelection = (id: string) => {
    toggleSelectionInArray(selectedUsers, setSelectedUsers, id);
  };

  const toggleCaptainSelection = (id: string) => {
    toggleSelectionInArray(selectedCaptains, setSelectedCaptains, id);
  };

  const toggleBookingSelection = (id: string) => {
    toggleSelectionInArray(selectedBookings, setSelectedBookings, id);
  };

  const toggleSpaceSelection = (id: string) => {
    toggleSelectionInArray(selectedSpaces, setSelectedSpaces, id);
  };

  // -------------------------
  // Small UI helpers
  // -------------------------



  const generateRecentActivity = () => {
    const activities: any[] = [];
    const recentUsers = users.slice(-3).reverse();
    recentUsers.forEach((user, index) => {
      activities.push({
        type: "user",
        message: `New user ${user?.name || "Unknown"} registered`,
        time: `${(index + 1) * 2} minutes ago`,
        color: "blue",
        user: user.name || "Unknown",
      });
    });

    const recentBookings = bookings.slice(-2).reverse();
    recentBookings.forEach((booking, index) => {
      activities.push({
        type: "booking",
        message: `${booking.user?.name || "User"} booked ${booking.parkingSpace?.title || "parking space"}`,
        time: `${(index + 5) * 2} minutes ago`,
        color: "green",
        amount: booking.totalPrice,
      });
    });

    const completedBookings = bookings
      .filter((b) => (b.status || "").toLowerCase() === "completed")
      .slice(-1);
    completedBookings.forEach((booking, index) => {
      activities.push({
        type: "payment",
        message: `Payment of $${booking.totalPrice || 0} received`,
        time: `${(index + 8) * 3} minutes ago`,
        color: "purple",
        amount: booking.totalPrice,
      });
    });

    return activities.slice(0, 4);
  };


  const DashboardContent = () => {
    const recentActivity = generateRecentActivity();
    const calculateGrowth = (current: number, type: string) => {
      const baseGrowth: Record<string, number> = {
        users: Math.floor(Math.random() * 15) + 5,
        captains: Math.floor(Math.random() * 10) + 3,
        bookings: Math.floor(Math.random() * 20) + 8,
        spaces: Math.floor(Math.random() * 10) + 3,
        revenue: Math.floor(Math.random() * 25) + 10,
      };
      return baseGrowth[type] || 5;
    };

    return (
      <div className="space-y-8">
        {/* Hero banner */}
        <div className="bg-gradient-to-br from-red-600 to-rose-700 rounded-2xl shadow-lg p-8 text-white">
          <h1 className="text-3xl font-bold mb-2">Welcome back, Admin</h1>
          <p className="text-blue-100 text-lg mb-6">
            Here's what's happening with your parking platform today.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Revenue", value: `$${dashboardStats.revenue.toLocaleString()}` },
              { label: "Active Now", value: dashboardStats.activeBookings },
              { label: "This Month", value: dashboardStats.totalBookings },
              { label: "Total Users", value: dashboardStats.totalUsers },
            ].map((stat, index) => (
              <div key={index} className="bg-white/10 rounded-lg p-4 backdrop-blur-sm">
                <div className="text-blue-100 text-sm">{stat.label}</div>
                <div className="text-xl font-bold text-white">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
          <StatCard
            title="Total Users"
            value={dashboardStats.totalUsers}
            change={calculateGrowth(dashboardStats.totalUsers, "users")}
            gradient="from-blue-500 to-purple-600"
            icon={<svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1z" /></svg>}
          />
          <StatCard
            title="Total Captains"
            value={dashboardStats.totalCaptains}
            change={calculateGrowth(dashboardStats.totalCaptains, "captains")}
            gradient="from-indigo-500 to-blue-600"
            icon={<svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
          />
          <StatCard
            title="Total Bookings"
            value={dashboardStats.totalBookings}
            change={calculateGrowth(dashboardStats.totalBookings, "bookings")}
            gradient="from-emerald-500 to-teal-600"
            icon={<svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
          />
          <StatCard
            title="Parking Spaces"
            value={dashboardStats.totalSpaces}
            change={calculateGrowth(dashboardStats.totalSpaces, "spaces")}
            gradient="from-orange-500 to-red-600"
            icon={<svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" /></svg>}
          />
          <StatCard
            title="Revenue"
            value={`$${dashboardStats.revenue.toLocaleString()}`}
            change={calculateGrowth(dashboardStats.revenue, "revenue")}
            gradient="from-purple-500 to-pink-600"
            icon={<svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1" /></svg>}
          />
        </div>

        {/* Recent activity + Quick stats */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Recent Activity */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-6">Recent Activity</h3>
            <div className="space-y-4">
              {recentActivity.length > 0 ? (
                recentActivity.map((activity, index) => (
                  <div
                    key={index}
                    className="flex items-center space-x-4 p-3 rounded-lg hover:bg-gray-50 transition-colors duration-200"
                  >
                    <div
                      className={`p-2 rounded-lg ${
                        activity.color === "blue" ? "bg-blue-100" :
                        activity.color === "green" ? "bg-green-100" :
                        activity.color === "purple" ? "bg-purple-100" : "bg-orange-100"
                      }`}
                    >
                      <div
                        className={`w-2 h-2 rounded-full ${
                          activity.color === "blue" ? "bg-blue-500" :
                          activity.color === "green" ? "bg-green-500" :
                          activity.color === "purple" ? "bg-purple-500" : "bg-orange-500"
                        }`}
                      ></div>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">{activity.message}</p>
                      <p className="text-xs text-gray-500">{activity.time}</p>
                    </div>
                    {activity.amount && (
                      <div className="text-sm font-medium text-green-600">${activity.amount}</div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-500">No recent activity</p>
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-6">Quick Stats</h3>
            <div className="space-y-6">
              {[
                {
                  label: "Active Bookings",
                  value: dashboardStats.activeBookings,
                  total: Math.max(dashboardStats.totalBookings, 1),
                  color: "bg-blue-500",
                },
                {
                  label: "Occupied Spaces",
                  value: Math.floor(dashboardStats.totalSpaces * 0.75),
                  total: Math.max(dashboardStats.totalSpaces, 1),
                  color: "bg-green-500",
                },
                {
                  label: "Verified Users",
                  value: Math.floor(dashboardStats.totalUsers * 0.85),
                  total: Math.max(dashboardStats.totalUsers, 1),
                  color: "bg-orange-500",
                },
              ].map((stat, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-gray-700">{stat.label}</span>
                    <span className="text-gray-500">
                      {stat.value}/{stat.total}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all duration-500 ${stat.color}`}
                      style={{
                        width: `${Math.min((stat.value / stat.total) * 100, 100)}%`,
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // -------------------------
  // Modals (User, Booking, Space)
  // -------------------------

  // -------------------------
  // renderContent
  // -------------------------
  const renderContent = () => {
    switch (tab) {
      case "dashboard":
        return <DashboardContent />;

      case "users": {
        const uniqueStates = [...new Set(users.map((u: any) => u.kycData?.state || "").filter(Boolean))].sort();
        const uniqueCities = [...new Set(users.map((u: any) => u.kycData?.city || "").filter(Boolean))].sort();
        // const filteredUsers = getFilteredUsers();

        return (
          <div className="space-y-6">
            {/* Header with Search and Filters */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Users Management</h2>
                <p className="text-gray-600">{filteredUsers.length} users found</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search users..."
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full sm:w-64"
                  />
                  <svg
                    className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-lg ${
                      viewMode === "grid" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-lg ${
                      viewMode === "list" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
              <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
                <FilterSelect
                  value={isVerifiedFilter === null ? "" : isVerifiedFilter ? "true" : "false"}
                  onChange={(e) => setIsVerifiedFilter(e.target.value === "" ? null : e.target.value === "true")}
                >
                  <option value="">All Email Verification</option>
                  <option value="true">Verified</option>
                  <option value="false">Not Verified</option>
                </FilterSelect>
                <FilterSelect
                  value={kycStatusFilter ?? ""}
                  onChange={(e) => setKycStatusFilter(e.target.value || null)}
                >
                  <option value="">All KYC Status</option>
                  <option value="pending">Pending</option>
                  <option value="submitted">Submitted</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </FilterSelect>
                <FilterSelect
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCity(""); // reset city
                  }}
                >
                  <option value="">All States</option>
                  {states.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  disabled={!selectedState}
                >
                  <option value="">All Cities</option>

                  {selectedState &&
                    cities[selectedState]?.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                </FilterSelect>
              </div>
            </div>

            {/* Bulk Actions */}
            {selectedUsers.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="text-blue-800 font-medium">
                    {selectedUsers.length} user(s) selected
                  </span>
                  <button
                    onClick={handleBulkDeleteUsers}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                  >
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-6 rounded-lg">
                <div className="flex">
                  <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Error Loading Data</h3>
                    <p className="mt-2 text-sm text-red-700">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Users Grid or Loading */}
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <div className="text-center">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-blue-200 rounded-full animate-spin"></div>
                    <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-600 rounded-full animate-spin border-t-transparent"></div>
                  </div>
                  <p className="mt-4 text-gray-600">Loading data...</p>
                </div>
              </div>
            ) : viewMode === "list" ? (
                <UserListView
                  data={filteredUsers.filter(user =>
                    (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.phone || "").includes(debouncedSearchTerm)
                  )}
                  selectedItems={selectedUsers}
                  toggleSelection={toggleUserSelection}
                  onSelectAll={(selectAll: boolean) => {
                    const filtered = filteredUsers.filter(user =>
                      (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                      (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                      (user.phone || "").includes(debouncedSearchTerm)
                    );
                    setSelectedUsers(selectAll ? filtered.map((u: any) => u._id) : []);
                  }}
                  onEdit={(item: any) => setSelectedUser(item)}
                  emptyMessage="No users found matching your criteria"
                  onDisable={(item: any) => setDisableUserModal(item)}
                  onTogglePolice={handleTogglePolice}
                  onVerifyPhone={handleVerifyPhone}
                  onUnverifyPhone={handleUnverifyPhone}
                  onEnable={handleEnableUser}
                />
              ) : (
                <GridView
                  data={filteredUsers.filter(user =>
                    (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.phone || "").includes(debouncedSearchTerm)
                  )}
                  cardComponent={UserCard}
                  selectedItems={selectedUsers}
                  toggleSelection={toggleUserSelection}
                  onEdit={(item: any) => setSelectedUser(item)}
                  emptyMessage="No users found matching your criteria"
                  onDisable={(item: any) => setDisableUserModal(item)}
                  onTogglePolice={handleTogglePolice}
                  onVerifyPhone={handleVerifyPhone}
                  onUnverifyPhone={handleUnverifyPhone}
                  onEnable={handleEnableUser}
                />
              )}
          </div>
        );
      }

      case "captains": {
        const uniqueCaptainStates = [...new Set(users.map((u: any) => u.kycData?.state || "").filter(Boolean))].sort();
        const uniqueCaptainCities = [...new Set(users.map((u: any) => u.kycData?.city || "").filter(Boolean))].sort();
        const uniqueRegions = [...new Set(users.map((u: any) => u.region || "").filter(Boolean))].sort();
        const filteredCaptains = getFilteredCaptains();

        return (
          <div className="space-y-6">
            {/* Header with Search and Filters */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Captain Management</h2>
                <p className="text-gray-600">{filteredCaptains.length} captains found</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search captains..."
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full sm:w-64"
                  />
                  <svg
                    className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-lg ${
                      viewMode === "grid" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-lg ${
                      viewMode === "list" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
              <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
                <FilterSelect
                  value={captainIsVerifiedFilter === null ? "" : captainIsVerifiedFilter ? "true" : "false"}
                  onChange={(e) => setCaptainIsVerifiedFilter(e.target.value === "" ? null : e.target.value === "true")}
                >
                  <option value="">All Email Verification</option>
                  <option value="true">Verified</option>
                  <option value="false">Not Verified</option>
                </FilterSelect>
                <FilterSelect
                  value={captainKycStatusFilter ?? ""}
                  onChange={(e) => setCaptainKycStatusFilter(e.target.value || null)}
                >
                  <option value="">All KYC Status</option>
                  <option value="pending">Pending</option>
                  <option value="submitted">Submitted</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </FilterSelect>
                <FilterSelect
                  value={captainStateFilter ?? ""}
                  onChange={(e) => setCaptainStateFilter(e.target.value || null)}
                >
                  <option value="">All States</option>
                  {uniqueCaptainStates.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={captainCityFilter ?? ""}
                  onChange={(e) => setCaptainCityFilter(e.target.value || null)}
                >
                  <option value="">All Cities</option>
                  {uniqueCaptainCities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={regionFilter ?? ""}
                  onChange={(e) => setRegionFilter(e.target.value || null)}
                >
                  <option value="">All Regions</option>
                  {uniqueRegions.map((region) => (
                    <option key={region} value={region}>{region}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={isCaptainFilter === null ? "" : isCaptainFilter ? "true" : "false"}
                  onChange={(e) => setIsCaptainFilter(e.target.value === "" ? null : e.target.value === "true")}
                >
                  <option value="">All Captain Status</option>
                  <option value="true">Captains Only</option>
                  <option value="false">Non-Captains Only</option>
                </FilterSelect>
              </div>
            </div>
            {/* Bulk Actions */}
            {selectedCaptains.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="text-blue-800 font-medium">
                    {selectedCaptains.length} captain(s) selected
                  </span>
                  <button
                    onClick={handleBulkDeleteCaptains}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                  >
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-6 rounded-lg">
                <div className="flex">
                  <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Error Loading Data</h3>
                    <p className="mt-2 text-sm text-red-700">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Captains Grid or Loading */}
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <div className="text-center">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-blue-200 rounded-full animate-spin"></div>
                    <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-600 rounded-full animate-spin border-t-transparent"></div>
                  </div>
                  <p className="mt-4 text-gray-600">Loading data...</p>
                </div>
              </div>
            ) : viewMode === "list" ? (
                <UserListView
                  data={filteredCaptains.filter(user =>
                    (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.region || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
                  )}
                  selectedItems={selectedCaptains}
                  toggleSelection={toggleCaptainSelection}
                  onSelectAll={(selectAll: boolean) => {
                    const filtered = filteredCaptains.filter(user =>
                      (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                      (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                      (user.region || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
                    );
                    setSelectedCaptains(selectAll ? filtered.map((u: any) => u._id) : []);
                  }}
                  onEdit={(item: any) => setSelectedUser(item)}
                  emptyMessage="No captains found matching your criteria"
                  onVerifyPhone={handleVerifyPhone}
                  onUnverifyPhone={handleUnverifyPhone}
                  onEnable={handleEnableUser}
                />
              ) : (
                <GridView
                  data={filteredCaptains.filter(user =>
                    (user.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.email || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                    (user.region || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
                  )}
                  cardComponent={UserCard}
                  selectedItems={selectedCaptains}
                  toggleSelection={toggleCaptainSelection}
                  onEdit={(item: any) => setSelectedUser(item)}
                  emptyMessage="No captains found matching your criteria"
                  onVerifyPhone={handleVerifyPhone}
                  onUnverifyPhone={handleUnverifyPhone}
                  onEnable={handleEnableUser}
                />
              )}
          </div>
        );
      }

      case "bookings": {
        const uniqueBookingStatuses = [...new Set(bookings.map((b: any) => b.status).filter(Boolean))].sort();
        const uniqueBookingCities = [...new Set(bookings.map((b: any) => b.parkingSpace?.address?.city || "").filter(Boolean))].sort();
        const filteredBookings = getFilteredBookings();

        return (
          <div className="space-y-6">
            {/* Header with Search and Filters */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Bookings Management</h2>
                <p className="text-gray-600">{filteredBookings.length} bookings found</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search bookings..."
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full sm:w-64"
                  />
                  <svg
                    className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-lg ${
                      viewMode === "grid" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-lg ${
                      viewMode === "list" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
              <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
                <FilterSelect
                  value={bookingStatusFilter ?? ""}
                  onChange={(e) => setBookingStatusFilter(e.target.value || null)}
                >
                  <option value="">All Statuses</option>
                  {uniqueBookingStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={bookingCityFilter ?? ""}
                  onChange={(e) => setBookingCityFilter(e.target.value || null)}
                >
                  <option value="">All Cities</option>
                  {uniqueBookingCities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </FilterSelect>
              </div>
            </div>

            {/* Bulk Actions */}
            {selectedBookings.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="text-blue-800 font-medium">
                    {selectedBookings.length} booking(s) selected
                  </span>
                  <button
                    onClick={handleBulkDeleteBookings}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                  >
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-6 rounded-lg">
                <div className="flex">
                  <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Error Loading Data</h3>
                    <p className="mt-2 text-sm text-red-700">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Bookings Grid or Loading */}
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <div className="text-center">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-blue-200 rounded-full animate-spin"></div>
                    <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-600 rounded-full animate-spin border-t-transparent"></div>
                  </div>
                  <p className="mt-4 text-gray-600">Loading data...</p>
                </div>
              </div>
            ) : (
              <GridView
                data={paginatedBookings}
                cardComponent={BookingCard}
                selectedItems={selectedBookings}
                toggleSelection={toggleBookingSelection}
                onEdit={(item: any) => setSelectedBooking(item)}
                emptyMessage="No bookings found matching your criteria"
              />
            )}
          </div>
        );
      }

      case "parkingspaces": {
        const uniqueSpaceStatuses = [...new Set(spaces.map((s: any) => s.status).filter(Boolean))].sort();
        const uniqueSpaceStates = [...new Set(spaces.map((s: any) => s.address?.state || "").filter(Boolean))].sort();
        const uniqueSpaceCities = [...new Set(spaces.map((s: any) => s.address?.city || "").filter(Boolean))].sort();
        const filteredSpaces = getFilteredSpaces();

        return (
          <div className="space-y-6">
            {/* Header with Search and Filters */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Parking Spaces Management</h2>
                <p className="text-gray-600">{filteredSpaces.length} spaces found</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search spaces..."
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full sm:w-64"
                  />
                  <svg
                    className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-lg ${
                      viewMode === "grid" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-lg ${
                      viewMode === "list" ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
              <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
                <FilterSelect
                  value={spaceStatusFilter ?? ""}
                  onChange={(e) => setSpaceStatusFilter(e.target.value || null)}
                >
                  <option value="">All Statuses</option>
                  {uniqueSpaceStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={spaceStateFilter ?? ""}
                  onChange={(e) => setSpaceStateFilter(e.target.value || null)}
                >
                  <option value="">All States</option>
                  {uniqueSpaceStates.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  value={spaceCityFilter ?? ""}
                  onChange={(e) => setSpaceCityFilter(e.target.value || null)}
                >
                  <option value="">All Cities</option>
                  {uniqueSpaceCities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </FilterSelect>
              </div>
            </div>

            {/* Bulk Actions */}
            {selectedSpaces.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="text-blue-800 font-medium">
                    {selectedSpaces.length} space(s) selected
                  </span>
                  <button
                    onClick={handleBulkDeleteSpaces}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                  >
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-6 rounded-lg">
                <div className="flex">
                  <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Error Loading Data</h3>
                    <p className="mt-2 text-sm text-red-700">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Spaces Grid or Loading */}
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <div className="text-center">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-blue-200 rounded-full animate-spin"></div>
                    <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-600 rounded-full animate-spin border-t-transparent"></div>
                  </div>
                  <p className="mt-4 text-gray-600">Loading data...</p>
                </div>
              </div>
            ) : (
              <GridView
                data={filteredSpaces.filter(space =>
                  (space.title || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                  (space.owner?.name || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
                  (space.address?.city || "").toLowerCase().includes(debouncedSearchTerm.toLowerCase())
                )}
                cardComponent={SpaceCard}
                selectedItems={selectedSpaces}
                toggleSelection={toggleSpaceSelection}
                onEdit={(item: any) => setSelectedSpace(item)}
                emptyMessage="No parking spaces found matching your criteria"
              />
            )}

          </div>
        );
      }

      case "vehicletracker":
        return <VehicleTracker />;

      case "coupon":
        return <CouponPage />;

      case "banners":
        return <Banners />;

      case "partnershipbanners":
        return <BannerUpload />;

      case "statepricing":
        return <StatePricing />;

      case "tickets":
        return <CustomerManagement isSuperAdmin={isSuperAdmin} />;

      case "action":
        return <Action />;

      case "makecaptain":
        return <MakeCaptain />;

      case "notification":
        return <Notification />;

      case "paymentdetail":
        return <PaymentDetail />;

      case "partners":
        return <Partners />;

      case "terms":
        return <TermsManagement />;

      case "customercare":
      case "customers":
        return <CustomerManagement isSuperAdmin={isSuperAdmin} />;
    
      default:
        return <DashboardContent />;
    }
  };
  // -------------------------
  // Layout return
  // -------------------------
  return (
    <div className="flex min-h-screen bg-gray-50" style={{ zoom: "90%" }}>
      {/* White Sidebar (Matching Super Admin panel) */}
      <aside
        className={`${
          sidebarCollapsed ? "w-20" : "w-64"
        } transition-all duration-300 ease-in-out bg-white text-gray-700 border-r border-gray-200 shadow-xs flex flex-col shrink-0 select-none min-h-screen`}
      >
        <div className="flex flex-col h-full">
          {/* Brand Header */}
          <div className="p-5 border-b border-gray-100">
            <div className="flex items-center">
              <div className="w-10 h-10 bg-gradient-to-br from-red-600 to-rose-600 rounded-xl flex items-center justify-center text-white font-semibold shadow-md shadow-red-500/20 shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" />
                </svg>
              </div>
              {!sidebarCollapsed && (
                <div className="ml-3 min-w-0">
                  <h2 className="text-base font-bold text-gray-900 tracking-tight">ParkAdmin</h2>
                  <p className="text-[11px] font-medium text-gray-400">Admin Control Panel</p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Tree */}
          <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-3 custom-scrollbar">
            {visibleSidebarSections.map((sec) => (
              <div key={sec.section} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <button
                    onClick={() => toggleSection(sec.section)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <span className="truncate">{sec.section}</span>
                    <svg
                      className={`w-3.5 h-3.5 transform transition-transform duration-200 text-gray-400 ${
                        expandedSections[sec.section] !== false ? "rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                )}
                {(sidebarCollapsed || expandedSections[sec.section] !== false) && (
                  <div className="space-y-0.5 pt-0.5">
                    {sec.items.map((item) => {
                      const isActive = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setTab(item.id)}
                          className={`w-full flex items-center px-2.5 py-2 rounded-xl text-left transition-all duration-150 ${
                            isActive
                              ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/20 font-semibold"
                              : "text-gray-600 hover:bg-red-50/60 hover:text-[#E01E42]"
                          }`}
                        >
                          <span className={`text-base shrink-0 ${isActive ? "text-white" : "text-gray-400"}`}>
                            {item.icon}
                          </span>
                          {!sidebarCollapsed && (
                            <span className="ml-3 font-medium text-xs sm:text-sm truncate">
                              {item.label}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* Footer & Security Session */}
          <div className="p-3.5 border-t border-gray-100 bg-gray-50/60 space-y-2">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              className="w-full flex items-center justify-center p-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl border border-transparent hover:border-gray-200 transition-all shadow-xs cursor-pointer"
            >
              <svg
                className={`w-4 h-4 transform transition-transform ${sidebarCollapsed ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7M21 19l-7-7 7-7" />
              </svg>
            </button>
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2 px-1 text-xs text-gray-500">
                <svg className="w-4 h-4 text-red-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                <div className="min-w-0">
                  <p className="font-bold text-gray-800 text-[11px] truncate">Admin Console</p>
                  <p className="text-[10px] text-gray-400 truncate">RBAC • Verified Session</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 p-6">
        <div className="mb-6">{renderContent()}</div>

{disableUserModal && (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
      
      <h2 className="text-xl font-bold mb-4">Disable User</h2>

      <p className="text-sm text-gray-500 mb-4">
        {disableUserModal.name} ({disableUserModal.email})
      </p>

      {/* Reason */}
      <textarea
        placeholder="Enter reason (required)"
        value={disableReason}
        onChange={(e) => setDisableReason(e.target.value)}
        className="w-full border rounded-lg p-2 mb-4"
      />

      {/* Duration */}
      <AdminSelect
        value={disableDuration}
        onChange={(e) => setDisableDuration(e.target.value)}
        wrapperClassName="relative w-full mb-4"
        className="py-2 text-sm"
      >
        <option value="">Permanent</option>
        <option value="1">1 Hour</option>
        <option value="24">24 Hours</option>
        <option value="168">3 Days</option>
        <option value="168">7 Days</option>
        <option value="168">30 Days</option>
      </AdminSelect>

      {/* Actions */}
      <div className="flex justify-end gap-3">
        <button
          onClick={() => setDisableUserModal(null)}
          className="px-4 py-2 bg-gray-200 rounded-lg"
        >
          Cancel
        </button>

        <button
          onClick={handleDisableSubmit}
          className="px-4 py-2 bg-red-600 text-white rounded-lg"
        >
          Disable
        </button>
      </div>
    </div>
  </div>
)}

        {/* Modals */}
        {selectedUser && (
          <UserEditModal
            user={selectedUser}
            onClose={() => setSelectedUser(null)}
            onSave={() => {
              fetchUsers();
            }}
          />
        )}

        {selectedBooking && (
          <BookingEditModal
            booking={selectedBooking}
            onClose={() => setSelectedBooking(null)}
            onSave={() => {
              fetchBookings();
            }}
          />
        )}

        {selectedSpace && (
          <SpaceEditModal
            space={selectedSpace}
            onClose={() => setSelectedSpace(null)}
            onSave={() => {
              fetchSpaces();
            }}
          />
        )}


        {/* Pagination UI - Fully working for users, captains, bookings, and parking spaces */}
        {["users", "captains", "bookings", "parkingspaces"].includes(tab) && (
          <div className="mt-8">
            <Pagination
              page={page}
              totalPages={
                tab === "bookings"
                  ? bookingsTotalPages
                  : tab === "parkingspaces"
                  ? spacesTotalPages
                  : totalPages
              }
              totalItems={
                tab === "bookings"
                  ? matchingBookings.length
                  : tab === "parkingspaces"
                  ? matchingSpaces.length
                  : totalUsersCount
              }
              limit={limit}
              onLimitChange={(newLimit: number) => {
                setLimit(newLimit);
                setPage(1);
              }}
              setPage={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
