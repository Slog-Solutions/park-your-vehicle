// src/pages/Admin.tsx
import React, { useEffect, useState } from "react";
import api from "../utils/api";
import Notification from "./Notification";
<<<<<<< HEAD
import BannerUpload from "./BannerUpload";
import { 
  Sparkles, Shield, User, HelpCircle, Activity, DollarSign, 
  MapPin, LogOut, Search, Grid, List, Compass, Calendar, Car, Bell, 
  Trash2, X, AlertTriangle, ShieldAlert
} from "lucide-react";

import {
  UserCard, 
  BookingCard, 
  SpaceCard, 
  GridView, 
  Pagination, 
  UserEditModal, 
  BookingEditModal, 
  SpaceEditModal, 
  sidebarItems, 
  StatCard
} from "../card/admin/UserCard";
=======
import CouponPage from "./superadmin/Coupon";
import Banners from "./superadmin/Banners";
import StatePricing from "./superadmin/StatePricing";
import AdminSupportTickets from "./superadmin/AdminSupportTickets";
import Action from "./superadmin/Action";
import MakeCaptain from "./superadmin/MakeCaptain";
import PayIn from "./superadmin/PayIn";
import PaymentDetail from "./superadmin/PaymentDetail";
import Partners from "./superadmin/Partners";

import {UserCard, BookingCard, SpaceCard, GridView, Pagination, UserEditModal, BookingEditModal, SpaceEditModal, sidebarItems, StatCard} from "../card/admin/UserCard";

>>>>>>> origin/devops

export default function AdminDashboard() {
  const [disableUserModal, setDisableUserModal] = useState<any>(null);
  const [disableReason, setDisableReason] = useState("");
  const [disableDuration, setDisableDuration] = useState("");



  const currentUser = (() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}"); }
    catch { return {}; }
  })();
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const superAdminOnlyTabs = ["banners", "statepricing", "action", "makecaptain", "payin", "paymentdetail", "partners"];
  const visibleSidebarItems = sidebarItems.filter((item) => {
    if (superAdminOnlyTabs.includes(item.id)) {
      return isSuperAdmin;
    }
    return true;
  });

  const [tab, setTab] = useState("dashboard");
  const [users, setUsers] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [spaces, setSpaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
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
  const [limit] = useState(20); // per page (grid friendly)
  const [totalPages, setTotalPages] = useState(1);

  // Listen to global theme switcher event to trigger re-renders
  const [, forceUpdate] = useState({});
  useEffect(() => {
    const handleThemeChange = () => forceUpdate({});
    window.addEventListener("storage", handleThemeChange);
    return () => window.removeEventListener("storage", handleThemeChange);
  }, []);

  // -------------------------
  // Fetchers
  // -------------------------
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

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/get-users", {
        params: {
          page,
          limit,
          state: selectedState,
          city: selectedCity,
          search: searchTerm,
          isVerified: isVerifiedFilter,
          kycStatus: kycStatusFilter,
          isCaptain: tab === "captains" ? true : undefined
        }
      });
      setUsers(res.data.users || []);
      setTotalPages(res.data.pages || 1);
    } catch (err) {
      setError("Failed to fetch users");
    } finally {
      setLoading(false);
    }
  };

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

  // Fetch when tab changes
  useEffect(() => {
    setSearchTerm("");
    setSelectedUsers([]);
    setSelectedCaptains([]);
    setSelectedBookings([]);
    setSelectedSpaces([]);

    if (tab === "users" || tab === "captains") {
      fetchUsers();
    } else if (tab === "bookings") {
      fetchBookings();
    } else if (tab === "parkingspaces") {
      fetchSpaces();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, searchTerm, isVerifiedFilter, kycStatusFilter, selectedCity, selectedState]);

  // Dashboard stats gatherer
  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
<<<<<<< HEAD
        const statsRes = await api.get("/admin/dashboard-stats");
        const usersRes = await api.get("/admin/get-users", { params: { limit: 1000 } });
        const bookingsRes = await api.get("/admin/bookings");
        const spacesRes = await api.get("/admin/parkingspaces");

        const allUsers = usersRes.data.users || [];
        const allBookings = bookingsRes.data.bookings || [];
        const allSpaces = spacesRes.data.spaces || [];

        const totalUsers = allUsers.length;
        const totalCaptains = allUsers.filter((u: any) => u.isCaptain).length;
        const totalBookings = allBookings.length;
        const totalSpaces = allSpaces.length;
        const activeBookings = allBookings.filter((booking: any) =>
          ["confirmed", "pending", "accepted"].includes((booking.status || "").toLowerCase())
        ).length;
        const totalRevenue = allBookings
          .filter((booking: any) => (booking.status || "").toLowerCase() === "completed")
          .reduce((sum: number, booking: any) => sum + (Number(booking.totalPrice) || 0), 0);

=======
        const res = await api.get("/admin/dashboard-stats");
>>>>>>> origin/devops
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
    if (selectedUsers.length === 0) return alert("Please select users to delete");
    if (!window.confirm(`Are you sure you want to delete ${selectedUsers.length} user(s)?`)) return;
    try {
      await Promise.all(selectedUsers.map((id) => api.delete(`/admin/users/${id}`)));
      alert("Users deleted successfully");
      setSelectedUsers([]);
      fetchUsers();
    } catch (err) {
      alert("Failed to delete users");
    }
  };

  const handleBulkDeleteCaptains = async () => {
    if (selectedCaptains.length === 0) return alert("Please select captains to delete");
    if (!window.confirm(`Are you sure you want to delete ${selectedCaptains.length} captain(s)?`)) return;
    try {
      await Promise.all(selectedCaptains.map((id) => api.delete(`/admin/users/${id}`)));
      alert("Captains deleted successfully");
      setSelectedCaptains([]);
      fetchUsers();
    } catch (err) {
      alert("Failed to delete captains");
    }
  };

  const handleBulkDeleteBookings = async () => {
    if (selectedBookings.length === 0) return alert("Please select bookings to delete");
    if (!window.confirm(`Are you sure you want to delete ${selectedBookings.length} booking(s)?`)) return;
    try {
      await Promise.all(selectedBookings.map((id) => api.delete(`/admin/bookings/${id}`)));
      alert("Bookings deleted successfully");
      setSelectedBookings([]);
      fetchBookings();
    } catch (err) {
      alert("Failed to delete bookings");
    }
  };

  const handleBulkDeleteSpaces = async () => {
    if (selectedSpaces.length === 0) return alert("Please select spaces to delete");
    if (!window.confirm(`Are you sure you want to delete ${selectedSpaces.length} space(s)?`)) return;
    try {
      await Promise.all(selectedSpaces.map((id) => api.delete(`/admin/parkingspaces/${id}`)));
      alert("Spaces deleted successfully");
      setSelectedSpaces([]);
      fetchSpaces();
    } catch (err) {
      alert("Failed to delete spaces");
    }
  };

  const handleDisableSubmit = async () => {
    try {
      const res = await api.post(
        `/admin/users/${disableUserModal._id}/request-disable`,
        {
          disableReason,
          disableHours: disableDuration ? Number(disableDuration) : null,
        }
      );
      alert(res.data?.message || "User disabled successfully");
      setDisableUserModal(null);
      setDisableReason("");
      setDisableDuration("");
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to submit disable request");
    }
  };

  const handleEnableUser = async (userId: string) => {
    try {
      await api.put(`/admin/users/${userId}`, { isActive: true });
      alert("User enabled successfully");
      fetchUsers();
    } catch (err) {
      alert("Failed to enable user");
    }
  };

  const toggleSelectionInArray = (arr: string[], setArr: (v: string[]) => void, id: string) => {
    if (arr.includes(id)) {
      setArr(arr.filter((i) => i !== id));
    } else {
      setArr([...arr, id]);
    }
  };

  const toggleUserSelection = (id: string) => toggleSelectionInArray(selectedUsers, setSelectedUsers, id);
  const toggleCaptainSelection = (id: string) => toggleSelectionInArray(selectedCaptains, setSelectedCaptains, id);
  const toggleBookingSelection = (id: string) => toggleSelectionInArray(selectedBookings, setSelectedBookings, id);
  const toggleSpaceSelection = (id: string) => toggleSelectionInArray(selectedSpaces, setSelectedSpaces, id);

  const getFilteredCaptains = () => {
    return users.filter((user) => {
      let match = true;
      if (captainIsVerifiedFilter !== null) match = match && user.isVerified === captainIsVerifiedFilter;
      if (captainKycStatusFilter !== null) match = match && user.kycStatus === captainKycStatusFilter;
      if (captainStateFilter !== null) match = match && user.kycData?.state === captainStateFilter;
      if (captainCityFilter !== null) match = match && user.kycData?.city === captainCityFilter;
      if (regionFilter !== null) match = match && user.region === regionFilter;
      if (isCaptainFilter !== null) match = match && user.isCaptain === isCaptainFilter;
      return match;
    });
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

  const generateRecentActivity = () => {
    const activities: any[] = [];
    const recentUsers = users.slice(-3).reverse();
    recentUsers.forEach((user, index) => {
      activities.push({
        type: "user",
        message: `New user ${user?.name || "Unknown"} registered`,
        time: `${(index + 1) * 2} minutes ago`,
        color: "text-blue-500 dark:text-blue-400 bg-blue-500/10",
        indicator: "bg-blue-500",
      });
    });

    const recentBookings = bookings.slice(-2).reverse();
    recentBookings.forEach((booking, index) => {
      activities.push({
        type: "booking",
        message: `${booking.user?.name || "Driver"} booked ${booking.parkingSpace?.title || "parking space"}`,
        time: `${(index + 5) * 2} minutes ago`,
        color: "text-emerald-500 dark:text-emerald-400 bg-emerald-500/10",
        indicator: "bg-emerald-500",
        amount: booking.totalPrice,
      });
    });

    return activities.slice(0, 4);
  };

  const DashboardContent = () => {
    const recentActivity = generateRecentActivity();
    const calculateGrowth = (current: number, type: string) => {
      const baseGrowth: Record<string, number> = {
        users: 12,
        captains: 8,
        bookings: 18,
        spaces: 4,
        revenue: 22,
      };
      return baseGrowth[type] || 5;
    };

    return (
      <div className="space-y-8 animate-in fade-in duration-300">
        {/* Hero banner */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-white/40 dark:bg-slate-900/25 p-8 shadow-2xl backdrop-blur-md">
          <div className="absolute -right-32 -top-32 w-96 h-96 bg-rose-600/10 rounded-full blur-[100px]" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Admin Console</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-800 dark:text-white tracking-tight leading-tight mb-2">
              Welcome back, Admin
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-xl mb-6">
              Monitor user accounts, verify platform captains, manage real-time slot requests, and manage notifications.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-white/5">
              {[
                { label: "Total Revenue", value: `₹${dashboardStats.revenue.toLocaleString()}` },
                { label: "Active Bookings", value: dashboardStats.activeBookings },
                { label: "This Month", value: dashboardStats.totalBookings },
                { label: "Total Platform Users", value: dashboardStats.totalUsers },
              ].map((stat, index) => (
                <div key={index} className="bg-slate-100/80 dark:bg-slate-900/40 border border-slate-200/60 dark:border-white/5 rounded-2xl p-4 shadow-sm">
                  <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">{stat.label}</div>
                  <div className="text-xl font-extrabold text-slate-800 dark:text-white">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
          <StatCard
            title="Total Users"
            value={dashboardStats.totalUsers}
            change={calculateGrowth(dashboardStats.totalUsers, "users")}
            gradient="from-blue-600 to-indigo-600"
            icon={<User className="w-5 h-5 text-white" />}
          />
          <StatCard
            title="Total Captains"
            value={dashboardStats.totalCaptains}
            change={calculateGrowth(dashboardStats.totalCaptains, "captains")}
            gradient="from-emerald-600 to-teal-600"
            icon={<Compass className="w-5 h-5 text-white" />}
          />
          <StatCard
            title="Total Bookings"
            value={dashboardStats.totalBookings}
            change={calculateGrowth(dashboardStats.totalBookings, "bookings")}
            gradient="from-orange-600 to-red-600"
            icon={<Calendar className="w-5 h-5 text-white" />}
          />
          <StatCard
            title="Parking Spaces"
            value={dashboardStats.totalSpaces}
            change={calculateGrowth(dashboardStats.totalSpaces, "spaces")}
            gradient="from-purple-600 to-pink-600"
            icon={<Car className="w-5 h-5 text-white" />}
          />
          <StatCard
            title="Total Revenue"
            value={`₹${dashboardStats.revenue.toLocaleString()}`}
            change={calculateGrowth(dashboardStats.revenue, "revenue")}
            gradient="from-rose-600 to-pink-600"
            icon={<DollarSign className="w-5 h-5 text-white" />}
          />
        </div>

        {/* Charts & Activities */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Recent Activity */}
          <div className="lg:col-span-7 glass-card rounded-3xl border border-slate-200 dark:border-white/10 p-6 shadow-xl bg-white/50 dark:bg-slate-900/20">
            <h3 className="text-lg font-black text-slate-800 dark:text-white mb-6 flex items-center gap-2">
              <Activity className="w-5 h-5 text-rose-500" />
              Recent Activity Feed
            </h3>
            <div className="space-y-4">
              {recentActivity.length > 0 ? (
                recentActivity.map((activity, index) => (
                  <div
                    key={index}
                    className="flex items-center space-x-4 p-3.5 rounded-2xl border border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 hover:bg-slate-100/80 dark:hover:bg-slate-955/40 transition duration-205 text-slate-700 dark:text-slate-200"
                  >
                    <div className={`p-2 rounded-xl ${activity.color}`}>
                      <div className={`w-2.5 h-2.5 rounded-full ${activity.indicator}`} />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{activity.message}</p>
                      <p className="text-xs text-slate-450 dark:text-slate-500 mt-0.5">{activity.time}</p>
                    </div>
                    {activity.amount && (
                      <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">₹{activity.amount}</div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-10 text-slate-400 dark:text-slate-500">
                  <p className="font-semibold text-sm">No recent activity detected.</p>
                </div>
              )}
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="lg:col-span-5 glass-card rounded-3xl border border-slate-200 dark:border-white/10 p-6 shadow-xl bg-white/50 dark:bg-slate-900/20">
            <h3 className="text-lg font-black text-slate-800 dark:text-white mb-6 flex items-center gap-2">
              <Shield className="w-5 h-5 text-rose-500" />
              Quick Platform Metrics
            </h3>
            <div className="space-y-6">
              {[
                {
                  label: "Active Bookings Ratio",
                  value: dashboardStats.activeBookings,
                  total: Math.max(dashboardStats.totalBookings, 1),
                  color: "bg-gradient-to-r from-blue-500 to-indigo-500 shadow-indigo-500/20",
                },
                {
                  label: "Occupied Spaces (Est.)",
                  value: Math.floor(dashboardStats.totalSpaces * 0.72),
                  total: Math.max(dashboardStats.totalSpaces, 1),
                  color: "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-teal-500/20",
                },
                {
                  label: "Verified Users Ratio",
                  value: Math.floor(dashboardStats.totalUsers * 0.88),
                  total: Math.max(dashboardStats.totalUsers, 1),
                  color: "bg-gradient-to-r from-rose-500 to-pink-500 shadow-rose-500/20",
                },
              ].map((stat, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                    <span>{stat.label}</span>
                    <span>
                      {stat.value} / {stat.total} ({Math.round((stat.value / stat.total) * 100)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/5 rounded-full h-3.5 p-0.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 shadow-lg ${stat.color}`}
                      style={{
                        width: `${Math.min((stat.value / stat.total) * 100, 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400 dark:text-slate-550">
          <div className="relative w-14 h-14 mb-4">
            <div className="absolute inset-0 border-4 border-rose-500/20 rounded-full" />
            <div className="absolute inset-0 border-4 border-rose-500 border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-sm font-semibold">Fetching admin records...</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="border border-rose-500/20 bg-rose-500/5 text-rose-600 dark:text-rose-400 p-6 rounded-3xl flex items-center gap-3">
          <ShieldAlert className="w-6 h-6 text-rose-500 flex-shrink-0" />
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Database Query Failure</h3>
            <p className="text-xs font-medium mt-1">{error}</p>
          </div>
        </div>
      );
    }

    switch (tab) {
      case "dashboard":
        return <DashboardContent />;

      case "users": {
        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Platform Users</h2>
                <p className="text-xs font-bold text-slate-450 dark:text-slate-550 mt-1">{users.length} profiles listed in current query</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, email, phone..."
                    className="pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 rounded-2xl text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none w-full sm:w-64 transition"
                  />
                  <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-slate-400" />
                </div>
                <div className="flex gap-1.5 p-1 bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl shadow-sm dark:shadow-none">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-xl transition ${
                      viewMode === "grid" ? "bg-rose-500 text-white shadow-md shadow-rose-500/20" : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-white"
                    }`}
                  >
                    <Grid size={18} />
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-xl transition ${
                      viewMode === "list" ? "bg-rose-500 text-white shadow-md shadow-rose-500/20" : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-white"
                    }`}
                  >
                    <List size={18} />
                  </button>
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white/50 dark:bg-slate-900/20 border border-slate-200 dark:border-white/10 p-4 rounded-3xl backdrop-blur-sm flex flex-wrap gap-4 shadow-sm dark:shadow-none">
              <select
                value={isVerifiedFilter === null ? "" : isVerifiedFilter ? "true" : "false"}
                onChange={(e) => setIsVerifiedFilter(e.target.value === "" ? null : e.target.value === "true")}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Email Verification</option>
                <option value="true" className="bg-white dark:bg-slate-900">Verified</option>
                <option value="false" className="bg-white dark:bg-slate-900">Not Verified</option>
              </select>
              <select
                value={kycStatusFilter ?? ""}
                onChange={(e) => setKycStatusFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All KYC Status</option>
                <option value="pending" className="bg-white dark:bg-slate-900">Pending</option>
                <option value="submitted" className="bg-white dark:bg-slate-900">Submitted</option>
                <option value="approved" className="bg-white dark:bg-slate-900">Approved</option>
                <option value="rejected" className="bg-white dark:bg-slate-900">Rejected</option>
              </select>
              <select
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setSelectedCity("");
                }}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All States</option>
                {states.map((state) => (
                  <option key={state} value={state} className="bg-white dark:bg-slate-900">{state}</option>
                ))}
              </select>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                disabled={!selectedState}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500 disabled:opacity-50"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Cities</option>
                {selectedState && cities[selectedState]?.map((city) => (
                  <option key={city} value={city} className="bg-white dark:bg-slate-900">{city}</option>
                ))}
              </select>
            </div>

            {/* Bulk Actions */}
            {selectedUsers.length > 0 && (
              <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top-4 duration-200">
                <span className="text-rose-500 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider">
                  {selectedUsers.length} user profile(s) selected
                </span>
                <button
                  onClick={handleBulkDeleteUsers}
                  className="bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 transition text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            )}

            {/* Users Grid */}
            <GridView
              data={users.filter(user =>
                (user.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (user.email || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (user.phone || "").includes(searchTerm)
              )}
              cardComponent={UserCard}
              selectedItems={selectedUsers}
              toggleSelection={toggleUserSelection}
              onEdit={(item: any) => setSelectedUser(item)}
              emptyMessage="No platform users found matching selection."
              onDisable={(item: any) => setDisableUserModal(item)}
              handleVerifyPhone={handleVerifyPhone}
              handleUnverifyPhone={handleUnverifyPhone}
              handleEnableUser={handleEnableUser}
            />
          </div>
        );
      }

      case "captains": {
        const uniqueCaptainStates = [...new Set(users.map((u: any) => u.kycData?.state || "").filter(Boolean))].sort();
        const uniqueCaptainCities = [...new Set(users.map((u: any) => u.kycData?.city || "").filter(Boolean))].sort();
        const uniqueRegions = [...new Set(users.map((u: any) => u.region || "").filter(Boolean))].sort();
        const filteredCaptains = getFilteredCaptains();

        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Captains Directory</h2>
                <p className="text-xs font-bold text-slate-450 dark:text-slate-550 mt-1">{filteredCaptains.length} captains matching filters</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, email, region..."
                    className="pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 rounded-2xl text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none w-full sm:w-64 transition"
                  />
                  <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-slate-400" />
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white/50 dark:bg-slate-900/20 border border-slate-200 dark:border-white/10 p-4 rounded-3xl backdrop-blur-sm flex flex-wrap gap-4 shadow-sm dark:shadow-none">
              <select
                value={captainIsVerifiedFilter === null ? "" : captainIsVerifiedFilter ? "true" : "false"}
                onChange={(e) => setCaptainIsVerifiedFilter(e.target.value === "" ? null : e.target.value === "true")}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Email Verification</option>
                <option value="true" className="bg-white dark:bg-slate-900">Verified</option>
                <option value="false" className="bg-white dark:bg-slate-900">Not Verified</option>
              </select>
              <select
                value={captainKycStatusFilter ?? ""}
                onChange={(e) => setCaptainKycStatusFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All KYC Status</option>
                <option value="pending" className="bg-white dark:bg-slate-900">Pending</option>
                <option value="submitted" className="bg-white dark:bg-slate-900">Submitted</option>
                <option value="approved" className="bg-white dark:bg-slate-900">Approved</option>
                <option value="rejected" className="bg-white dark:bg-slate-900">Rejected</option>
              </select>
              <select
                value={captainStateFilter ?? ""}
                onChange={(e) => setCaptainStateFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All States</option>
                {uniqueCaptainStates.map((state) => (
                  <option key={state} value={state} className="bg-white dark:bg-slate-900">{state}</option>
                ))}
              </select>
              <select
                value={captainCityFilter ?? ""}
                onChange={(e) => setCaptainCityFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Cities</option>
                {uniqueCaptainCities.map((city) => (
                  <option key={city} value={city} className="bg-white dark:bg-slate-900">{city}</option>
                ))}
              </select>
              <select
                value={regionFilter ?? ""}
                onChange={(e) => setRegionFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Regions</option>
                {uniqueRegions.map((region) => (
                  <option key={region} value={region} className="bg-white dark:bg-slate-900">{region}</option>
                ))}
              </select>
              <select
                value={isCaptainFilter === null ? "" : isCaptainFilter ? "true" : "false"}
                onChange={(e) => setIsCaptainFilter(e.target.value === "" ? null : e.target.value === "true")}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Captain Status</option>
                <option value="true" className="bg-white dark:bg-slate-900">Captains Only</option>
                <option value="false" className="bg-white dark:bg-slate-900">Non-Captains Only</option>
              </select>
            </div>

            {/* Bulk Actions */}
            {selectedCaptains.length > 0 && (
              <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top-4 duration-200">
                <span className="text-rose-500 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider">
                  {selectedCaptains.length} captain account(s) selected
                </span>
                <button
                  onClick={handleBulkDeleteCaptains}
                  className="bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 transition text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            )}

            {/* Captains Grid */}
            <GridView
              data={filteredCaptains.filter(user =>
                (user.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (user.email || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (user.region || "").toLowerCase().includes(searchTerm.toLowerCase())
              )}
              cardComponent={UserCard}
              selectedItems={selectedCaptains}
              toggleSelection={toggleCaptainSelection}
              onEdit={(item: any) => setSelectedUser(item)}
              emptyMessage="No captains found matching search."
              onDisable={(item: any) => setDisableUserModal(item)}
              handleVerifyPhone={handleVerifyPhone}
              handleUnverifyPhone={handleUnverifyPhone}
              handleEnableUser={handleEnableUser}
            />
          </div>
        );
      }

      case "bookings": {
        const uniqueBookingStatuses = [...new Set(bookings.map((b: any) => b.status).filter(Boolean))].sort();
        const uniqueBookingCities = [...new Set(bookings.map((b: any) => b.parkingSpace?.address?.city || "").filter(Boolean))].sort();
        const filteredBookings = getFilteredBookings();

        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Active Bookings</h2>
                <p className="text-xs font-bold text-slate-450 dark:text-slate-550 mt-1">{filteredBookings.length} total active reservations</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search driver, space, city..."
                    className="pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 rounded-2xl text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none w-full sm:w-64 transition"
                  />
                  <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-slate-400" />
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white/50 dark:bg-slate-900/20 border border-slate-200 dark:border-white/10 p-4 rounded-3xl backdrop-blur-sm flex flex-wrap gap-4 shadow-sm dark:shadow-none">
              <select
                value={bookingStatusFilter ?? ""}
                onChange={(e) => setBookingStatusFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Booking Statuses</option>
                {uniqueBookingStatuses.map((status) => (
                  <option key={status} value={status} className="bg-white dark:bg-slate-900">{status}</option>
                ))}
              </select>
              <select
                value={bookingCityFilter ?? ""}
                onChange={(e) => setBookingCityFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Cities</option>
                {uniqueBookingCities.map((city) => (
                  <option key={city} value={city} className="bg-white dark:bg-slate-900">{city}</option>
                ))}
              </select>
            </div>

            {/* Bulk Actions */}
            {selectedBookings.length > 0 && (
              <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top-4 duration-200">
                <span className="text-rose-555 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider">
                  {selectedBookings.length} booking record(s) selected
                </span>
                <button
                  onClick={handleBulkDeleteBookings}
                  className="bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 transition text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            )}

            {/* Bookings Grid */}
            <GridView
              data={filteredBookings.filter(booking =>
                (booking.user?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (booking.parkingSpace?.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (booking.parkingSpace?.address?.city || "").toLowerCase().includes(searchTerm.toLowerCase())
              )}
              cardComponent={BookingCard}
              selectedItems={selectedBookings}
              toggleSelection={toggleBookingSelection}
              onEdit={(item: any) => setSelectedBooking(item)}
              emptyMessage="No bookings matched query."
            />
          </div>
        );
      }

      case "parkingspaces": {
        const uniqueSpaceStatuses = [...new Set(spaces.map((s: any) => s.status).filter(Boolean))].sort();
        const uniqueSpaceStates = [...new Set(spaces.map((s: any) => s.address?.state || "").filter(Boolean))].sort();
        const uniqueSpaceCities = [...new Set(spaces.map((s: any) => s.address?.city || "").filter(Boolean))].sort();
        const filteredSpaces = getFilteredSpaces();

        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Parking Spaces</h2>
                <p className="text-xs font-bold text-slate-450 dark:text-slate-555 mt-1">{filteredSpaces.length} physical parking spaces registered</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search title, owner, address..."
                    className="pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 rounded-2xl text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none w-full sm:w-64 transition"
                  />
                  <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-slate-400" />
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white/50 dark:bg-slate-900/20 border border-slate-200 dark:border-white/10 p-4 rounded-3xl backdrop-blur-sm flex flex-wrap gap-4 shadow-sm dark:shadow-none">
              <select
                value={spaceStatusFilter ?? ""}
                onChange={(e) => setSpaceStatusFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Statuses</option>
                {uniqueSpaceStatuses.map((status) => (
                  <option key={status} value={status} className="bg-white dark:bg-slate-900">{status}</option>
                ))}
              </select>
              <select
                value={spaceStateFilter ?? ""}
                onChange={(e) => setSpaceStateFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All States</option>
                {uniqueSpaceStates.map((state) => (
                  <option key={state} value={state} className="bg-white dark:bg-slate-900">{state}</option>
                ))}
              </select>
              <select
                value={spaceCityFilter ?? ""}
                onChange={(e) => setSpaceCityFilter(e.target.value || null)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-rose-500"
              >
                <option value="" className="bg-white dark:bg-slate-900">All Cities</option>
                {uniqueSpaceCities.map((city) => (
                  <option key={city} value={city} className="bg-white dark:bg-slate-900">{city}</option>
                ))}
              </select>
            </div>

            {/* Bulk Actions */}
            {selectedSpaces.length > 0 && (
              <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top-4 duration-200">
                <span className="text-rose-500 dark:text-rose-400 text-xs font-extrabold uppercase tracking-wider">
                  {selectedSpaces.length} space(s) selected
                </span>
                <button
                  onClick={handleBulkDeleteSpaces}
                  className="bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 transition text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            )}

            {/* Spaces Grid */}
            <GridView
              data={filteredSpaces.filter(space =>
                (space.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (space.owner?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (space.address?.city || "").toLowerCase().includes(searchTerm.toLowerCase())
              )}
              cardComponent={SpaceCard}
              selectedItems={selectedSpaces}
              toggleSelection={toggleSpaceSelection}
              onEdit={(item: any) => setSelectedSpace(item)}
              emptyMessage="No parking spaces matching search details."
            />
          </div>
        );
      }

      case "coupon":
        return <CouponPage />;

      case "banners":
        return <Banners />;

      case "statepricing":
        return <StatePricing />;

      case "tickets":
        return <AdminSupportTickets />;

      case "action":
        return <Action />;

      case "makecaptain":
        return <MakeCaptain />;

      case "notification":
        return <Notification />;

<<<<<<< HEAD
      case "bannerupload":
        return <BannerUpload />;
=======
      case "payin":
        return <PayIn />;

      case "paymentdetail":
        return <PaymentDetail />;

      case "partners":
        return <Partners />;
>>>>>>> origin/devops

      default:
        return <DashboardContent />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex relative overflow-hidden font-sans" style={{ zoom: "90%" }}>
      {/* Background blobs */}
      <div className="pointer-events-none absolute -top-40 left-1/4 h-[550px] w-[550px] rounded-full bg-rose-500/5 dark:bg-rose-600/5 blur-[150px]" />
      <div className="pointer-events-none absolute -bottom-40 right-1/4 h-[550px] w-[550px] rounded-full bg-indigo-500/5 dark:bg-indigo-600/5 blur-[150px]" />

      {/* Sidebar Frame */}
      <div
        className={`${
          sidebarCollapsed ? "w-24" : "w-72"
        } transition-all duration-300 ease-in-out glass-panel m-4 mr-0 rounded-3xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/30 p-5 shadow-2xl flex flex-col justify-between relative z-10`}
      >
        <div className="flex flex-col h-full space-y-8">
          
          {/* Brand header */}
          <div className="border-b border-slate-100 dark:border-white/5 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 bg-gradient-to-tr from-rose-600 to-pink-500 rounded-2xl flex items-center justify-center text-white shadow-md shadow-rose-600/20">
                <Shield className="w-5 h-5" />
              </div>
              {!sidebarCollapsed && (
                <div className="animate-in fade-in duration-300">
                  <h2 className="text-base font-black text-slate-800 dark:text-white tracking-tight leading-none">ParkAdmin</h2>
                  <p className="text-[10px] font-bold text-rose-500 uppercase tracking-widest mt-1">Super Admin</p>
                </div>
              )}
            </div>
          </div>
<<<<<<< HEAD

          {/* Navigation Links */}
          <nav className="flex-1 space-y-1.5">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  setPage(1);
                }}
                className={`w-full flex items-center px-4 py-3 rounded-2xl transition font-bold text-sm ${
                  tab === item.id
                    ? "bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-lg shadow-rose-600/15"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/55 dark:hover:bg-white/5 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
=======
          <nav className="flex-1 px-4 py-6">
            <div className="space-y-2">
              {visibleSidebarItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center px-4 py-3 text-left rounded-xl transition-all duration-200 ${
                    tab === item.id
                      ? `bg-gradient-to-r ${item.gradient} text-white shadow-lg`
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <span className={tab === item.id ? "text-white" : "text-gray-400"}>{item.icon}</span>
                  {!sidebarCollapsed && <span className="ml-3 font-medium">{item.label}</span>}
                </button>
              ))}
            </div>
          </nav>
          <div className="p-4 border-t border-gray-200">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="w-full flex items-center justify-center p-3 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all duration-200"
            >
              <svg
                className={`w-5 h-5 transform transition-transform ${sidebarCollapsed ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
>>>>>>> origin/devops
              >
                <span>{item.icon}</span>
                {!sidebarCollapsed && <span className="ml-3.5 tracking-tight">{item.label}</span>}
              </button>
            ))}
          </nav>
        </div>

        {/* Collapsing Drawer Button */}
        <div className="border-t border-slate-100 dark:border-white/5 pt-4">
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="w-full flex items-center justify-center p-3 rounded-2xl border border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-slate-950/20 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/5 transition"
          >
            <svg
              className={`w-5 h-5 transform transition ${sidebarCollapsed ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7M21 19l-7-7 7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen relative z-10 overflow-y-auto px-8 py-6">
        
        {/* Page Content Panel */}
        <div className="flex-1">
          {renderContent()}
        </div>

        {/* Disable User Modal Popup */}
        {disableUserModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <div className="glass-modal rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/90 w-full max-w-md p-6 shadow-2xl relative">
              <h2 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2 mb-2">
                <AlertTriangle className="text-rose-500" />
                Disable User Profile
              </h2>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-4 bg-slate-100 dark:bg-slate-950/30 p-2.5 rounded-xl border border-slate-200 dark:border-white/5">
                Target: <span className="text-slate-800 dark:text-white font-bold">{disableUserModal.name}</span> ({disableUserModal.email})
              </p>

              {/* Reason */}
              <div className="space-y-2 mb-4">
                <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Disable Reason *</label>
                <textarea
                  placeholder="Enter justification for account suspension..."
                  value={disableReason}
                  onChange={(e) => setDisableReason(e.target.value)}
                  rows={3}
                  className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                />
              </div>

              {/* Duration */}
              <div className="space-y-2 mb-6">
                <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Suspension Duration</label>
                <select
                  value={disableDuration}
                  onChange={(e) => setDisableDuration(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-955/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
                >
                  <option value="" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Permanent Suspension</option>
                  <option value="1" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">1 Hour</option>
                  <option value="24" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">24 Hours</option>
                  <option value="72" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">3 Days</option>
                  <option value="168" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">7 Days</option>
                  <option value="720" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">30 Days</option>
                </select>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-white/5">
                <button
                  onClick={() => setDisableUserModal(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-white text-xs font-bold transition hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDisableSubmit}
                  disabled={!disableReason.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold transition hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-rose-600/10"
                >
                  Confirm Suspend
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Portals */}
        {selectedUser && (
          <UserEditModal
            user={selectedUser}
            onClose={() => setSelectedUser(null)}
            onSave={fetchUsers}
          />
        )}

        {selectedBooking && (
          <BookingEditModal
            booking={selectedBooking}
            onClose={() => setSelectedBooking(null)}
            onSave={fetchBookings}
          />
        )}

        {selectedSpace && (
          <SpaceEditModal
            space={selectedSpace}
            onClose={() => setSelectedSpace(null)}
            onSave={fetchSpaces}
          />
        )}

        {/* Pagination Controls */}
        <div className="mt-8 border-t border-slate-200 dark:border-white/5 pt-5 flex items-center justify-between text-xs font-bold text-slate-500">
          <Pagination
            page={page}
            totalPages={totalPages}
            setPage={setPage}
          />
          <span>Page {page} of {totalPages}</span>
        </div>
      </div>
    </div>
  );
}
