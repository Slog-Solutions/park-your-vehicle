import React, { useState, useEffect } from "react";
import api from "../../utils/api";
import {
  MdPeople,
  MdPersonAdd,
  MdSearch,
  MdCheckCircle,
  MdBlock,
  MdEdit,
  MdVisibility,
  MdRefresh,
  MdLaunch,
  MdEmail,
  MdPhone,
  MdLock,
  MdClose,
  MdWarning,
  MdArrowBack,
  MdArrowForward,
  MdHeadsetMic,
  MdAdminPanelSettings,
  MdSmartToy,
} from "react-icons/md";
import ManageAiSupport from "./ManageAiSupport";

interface CustomerRecord {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  isActive: boolean;
  isVerified?: boolean;
  createdAt: string;
  updatedAt?: string;
  disabledAt?: string;
}

interface CustomerManagementProps {
  isSuperAdmin?: boolean;
}

class ManageAiSupportErrorBoundary extends React.Component<
  { onClose: () => void; children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: any) {
    console.error("ManageAiSupport caught an error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-8 border border-slate-200 dark:border-slate-800 text-center">
          <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#E01E42] flex items-center justify-center mx-auto mb-3">
            <MdSmartToy className="text-2xl" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
            Unable to load AI Support Management
          </h2>
          <p className="text-xs text-slate-500 mb-4 max-w-md mx-auto">
            {this.state.error?.message || "An unexpected rendering error occurred while loading AI support topics."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-2 rounded-xl bg-[#E01E42] text-white text-xs font-bold hover:bg-[#c91739] transition"
            >
              Retry
            </button>
            <button
              onClick={this.props.onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Back to Customer Care
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function CustomerManagement({ isSuperAdmin = false }: CustomerManagementProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search & Pagination
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 10;

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [confirmToggleModalOpen, setConfirmToggleModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [showAiSupport, setShowAiSupport] = useState(false);

  // Form states
  const [createForm, setCreateForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "" });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // 400ms Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch customers
  const fetchCustomers = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {
        page,
        limit,
        role: "customer_care",
      };
      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }
      if (statusFilter === "active") {
        params.isActive = "true";
      } else if (statusFilter === "inactive") {
        params.isActive = "false";
      }

      const res = await api.get("/admin/customercare", { params });
      if (res.data) {
        setCustomers(res.data.users || []);
        setTotalPages(res.data.pages || 1);
        setTotalCount(res.data.total || 0);
      }
    } catch (err: any) {
      console.error("Failed to fetch customer care accounts:", err);
      setError(err?.response?.data?.error || err?.response?.data?.message || "Failed to load customer care accounts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [debouncedSearch, statusFilter, page]);

  // Show transient feedback
  const showFeedback = (type: "success" | "error", text: string) => {
    setFeedbackMessage({ type, text });
    setTimeout(() => {
      setFeedbackMessage(null);
    }, 4500);
  };

  // Handle Create Customer Care Account
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!createForm.name.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (!createForm.email.trim() || !/\S+@\S+\.\S+/.test(createForm.email)) {
      setFormError("A valid email address is required.");
      return;
    }
    if (!createForm.password || createForm.password.length < 6) {
      setFormError("Password must be at least 6 characters long.");
      return;
    }

    setFormSubmitting(true);
    try {
      await api.post("/admin/customercare", {
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        phone: createForm.phone.trim() || undefined,
        password: createForm.password,
      });

      setCreateModalOpen(false);
      setCreateForm({ name: "", email: "", phone: "", password: "" });
      showFeedback("success", `Customer Care account "${createForm.name}" created successfully.`);
      fetchCustomers();
    } catch (err: any) {
      console.error("Create customer care error:", err);
      setFormError(err?.response?.data?.error || err?.response?.data?.message || "Failed to create customer care account.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Edit Customer Care Account
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setFormError(null);

    if (!editForm.name.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (!editForm.email.trim() || !/\S+@\S+\.\S+/.test(editForm.email)) {
      setFormError("A valid email address is required.");
      return;
    }

    setFormSubmitting(true);
    try {
      await api.put(`/admin/customercare/${selectedCustomer._id}`, {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim() || undefined,
      });

      setEditModalOpen(false);
      setSelectedCustomer(null);
      showFeedback("success", "Customer Care account updated successfully.");
      fetchCustomers();
    } catch (err: any) {
      console.error("Edit customer care error:", err);
      setFormError(err?.response?.data?.error || err?.response?.data?.message || "Failed to update customer care account.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Toggle Status (Activate / Deactivate)
  const handleToggleStatus = async () => {
    if (!selectedCustomer) return;
    setFormSubmitting(true);
    try {
      const nextStatus = !selectedCustomer.isActive;
      await api.patch(`/admin/customercare/${selectedCustomer._id}/status`, {
        isActive: nextStatus,
      });

      setConfirmToggleModalOpen(false);
      showFeedback(
        "success",
        `Customer Care account "${selectedCustomer.name}" has been ${nextStatus ? "activated" : "deactivated"}.`
      );
      setSelectedCustomer(null);
      fetchCustomers();
    } catch (err: any) {
      console.error("Toggle status error:", err);
      showFeedback("error", err?.response?.data?.error || "Failed to change account status.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Compute stat metrics
  const activeCount = customers.filter((c) => c.isActive).length;
  const deactivatedCount = customers.filter((c) => !c.isActive).length;

  if (showAiSupport) {
    return (
      <div
        className="space-y-6"
        style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
      >
        <ManageAiSupportErrorBoundary onClose={() => setShowAiSupport(false)}>
          <ManageAiSupport onClose={() => setShowAiSupport(false)} />
        </ManageAiSupportErrorBoundary>
      </div>
    );
  }

  return (
    <div
      className="space-y-6"
      style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
    >
      {/* Top Banner / Header Card */}
      <div className="bg-white dark:bg-[#11141e] rounded-2xl p-6 shadow-xs border border-slate-200/80 dark:border-slate-800 transition-all">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#E01E42]/10 border border-[#E01E42]/20 flex items-center justify-center text-[#E01E42] shadow-xs shrink-0">
              <MdHeadsetMic className="text-2xl" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Manage Customer Care
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E01E42]/10 text-[#E01E42] border border-[#E01E42]/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E01E42]"></span>
                  {isSuperAdmin ? "Super Admin Scope" : "Admin Scope"}
                </span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
                Centralized customer care staff management, live agent accounts, profile credentials, and support portal access.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowAiSupport(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-[#E01E42] text-sm font-semibold border border-[#E01E42]/30 transition shadow-xs active:scale-95"
              title="Manage predefined AI support questions, answers, and escalation"
            >
              <MdSmartToy className="text-base text-[#E01E42]" />
              <span>Manage AI Support</span>
            </button>

            <a
              href="/ccdashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold border border-slate-300 dark:border-slate-700 transition"
              title="Open the Customer Care Dashboard in new tab"
            >
              <MdLaunch className="text-base text-[#E01E42]" />
              <span>Customer Care Portal</span>
            </a>

            <button
              onClick={() => {
                setFormError(null);
                setCreateForm({ name: "", email: "", phone: "", password: "" });
                setCreateModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E01E42] hover:bg-[#c91739] text-white text-sm font-semibold shadow-md shadow-[#E01E42]/25 transition"
            >
              <MdPersonAdd className="text-base" />
              <span>Add Customer Care Agent</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Agents</span>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalCount}</div>
            <span className="text-xs text-[#E01E42] font-medium mt-0.5 inline-block">Registered Support Staff</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#E01E42]/10 border border-[#E01E42]/20 flex items-center justify-center text-[#E01E42]">
            <MdPeople className="text-2xl" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Agents</span>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{activeCount}</div>
            <span className="text-xs text-slate-400 font-medium mt-0.5 inline-block">Ready to Handle Tickets</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-center text-emerald-600">
            <MdCheckCircle className="text-2xl" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Deactivated</span>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{deactivatedCount}</div>
            <span className="text-xs text-slate-400 font-medium mt-0.5 inline-block">Access Suspended</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 flex items-center justify-center text-amber-600">
            <MdBlock className="text-2xl" />
          </div>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedbackMessage && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between transition-all ${
            feedbackMessage.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
              : "bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800"
          }`}
        >
          <div className="flex items-center gap-3">
            {feedbackMessage.type === "success" ? (
              <MdCheckCircle className="text-xl text-emerald-600 shrink-0" />
            ) : (
              <MdWarning className="text-xl text-red-600 shrink-0" />
            )}
            <span className="text-sm font-medium">{feedbackMessage.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMessage(null)}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
          >
            <MdClose className="text-lg" />
          </button>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border-l-4 border-[#E01E42] p-4 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MdWarning className="text-xl text-[#E01E42] shrink-0" />
            <p className="text-sm text-red-700 dark:text-red-300 font-medium">{error}</p>
          </div>
          <button
            onClick={fetchCustomers}
            className="text-sm font-semibold text-[#E01E42] underline hover:text-[#c91739]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#11141e] p-4 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <MdSearch className="absolute left-3.5 top-3.5 text-lg text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search agents by name, email, or phone..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] outline-none transition"
          />
        </div>

        {/* Filter controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-sm px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-xl focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] outline-none"
            >
              <option value="all">All Accounts</option>
              <option value="active">Active Only</option>
              <option value="inactive">Deactivated Only</option>
            </select>
          </div>

          <button
            onClick={fetchCustomers}
            disabled={loading}
            className="p-2.5 text-slate-600 dark:text-slate-400 hover:text-[#E01E42] hover:bg-[#E01E42]/10 rounded-xl border border-slate-200 dark:border-slate-800 transition"
            title="Refresh List"
          >
            <MdRefresh className={`text-xl ${loading ? "animate-spin text-[#E01E42]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Customer Care Accounts Table */}
      <div className="bg-white dark:bg-[#11141e] rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Customer Care Agents
            </h2>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[#E01E42]/10 text-[#E01E42]">
              {totalCount} {totalCount === 1 ? "agent" : "agents"}
            </span>
          </div>
          <span className="text-xs text-slate-400">
            Displaying page {page} of {totalPages}
          </span>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-10 h-10 border-3 border-slate-200 dark:border-slate-800 border-t-[#E01E42] rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-slate-500">Loading customer care accounts...</p>
          </div>
        ) : customers.length === 0 ? (
          <div className="py-16 text-center px-4">
            <div className="w-16 h-16 bg-[#E01E42]/10 rounded-2xl flex items-center justify-center mx-auto mb-3 text-[#E01E42]">
              <MdPeople className="text-3xl" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              No Customer Care Accounts Found
            </h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mb-4">
              {searchTerm || statusFilter !== "all"
                ? "No customer care accounts match your current search or status filter."
                : "No customer care agents have been registered in the system yet."}
            </p>
            {searchTerm || statusFilter !== "all" ? (
              <button
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("all");
                }}
                className="px-4 py-2 text-sm font-semibold text-[#E01E42] hover:bg-[#E01E42]/10 rounded-xl border border-[#E01E42]/30 transition"
              >
                Clear Filters
              </button>
            ) : (
              <button
                onClick={() => {
                  setFormError(null);
                  setCreateModalOpen(true);
                }}
                className="px-4 py-2 text-sm font-semibold bg-[#E01E42] text-white hover:bg-[#c91739] rounded-xl shadow-md shadow-[#E01E42]/20 transition"
              >
                Create First Customer Care Agent
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Agent Name</th>
                  <th className="py-3.5 px-4">Contact Info</th>
                  <th className="py-3.5 px-4">Portal Role</th>
                  <th className="py-3.5 px-4">Account Status</th>
                  <th className="py-3.5 px-4">Created Date</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {customers.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#E01E42] to-[#b31432] text-white font-bold flex items-center justify-center text-sm shadow-xs shrink-0">
                          {c.name ? c.name.charAt(0).toUpperCase() : "C"}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{c.name}</div>
                          <div className="text-xs text-slate-400 font-mono">ID: {c._id.slice(-6)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-900 dark:text-slate-100 font-medium flex items-center gap-1.5">
                        <MdEmail className="text-slate-400 text-sm shrink-0" />
                        <span className="truncate max-w-[200px]">{c.email}</span>
                      </div>
                      {c.phone ? (
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <MdPhone className="text-slate-400 text-xs shrink-0" />
                          <span>{c.phone}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No phone</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E01E42]/10 text-[#E01E42] border border-[#E01E42]/20">
                        Customer Care
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {c.isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/50">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/50">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          Deactivated
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedCustomer(c);
                            setDetailModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-[#E01E42] hover:bg-[#E01E42]/10 rounded-lg transition"
                          title="View Details"
                        >
                          <MdVisibility className="text-lg" />
                        </button>
                        <button
                          onClick={() => {
                            setSelectedCustomer(c);
                            setEditForm({ name: c.name || "", email: c.email || "", phone: c.phone || "" });
                            setFormError(null);
                            setEditModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition"
                          title="Edit Customer Care Account"
                        >
                          <MdEdit className="text-lg" />
                        </button>
                        <button
                          onClick={() => {
                            setSelectedCustomer(c);
                            setConfirmToggleModalOpen(true);
                          }}
                          className={`p-1.5 rounded-lg transition ${
                            c.isActive
                              ? "text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                              : "text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                          }`}
                          title={c.isActive ? "Deactivate Customer Care Account" : "Activate Customer Care Account"}
                        >
                          {c.isActive ? <MdBlock className="text-lg" /> : <MdCheckCircle className="text-lg" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination controls */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm">
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center gap-1 transition"
              >
                <MdArrowBack /> Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center gap-1 transition"
              >
                Next <MdArrowForward />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================= MODAL: CREATE CUSTOMER CARE ================= */}
      {createModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#11141e] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E01E42]/10 text-[#E01E42] flex items-center justify-center">
                  <MdPersonAdd className="text-lg" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Create Customer Care Account</h3>
              </div>
              <button
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[#E01E42] text-xs font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g. Rajiv Pathak"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="e.g. customercare@example.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  placeholder="e.g. +91 9876543210"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Initial Password *
                </label>
                <input
                  type="password"
                  required
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#E01E42] hover:bg-[#c91739] rounded-xl shadow-md shadow-[#E01E42]/20 transition disabled:opacity-50"
                >
                  {formSubmitting ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT CUSTOMER CARE ================= */}
      {editModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#11141e] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
                  <MdEdit className="text-lg" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Edit Customer Care Profile</h3>
              </div>
              <button
                onClick={() => setEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[#E01E42] text-xs font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] focus:bg-white outline-none transition"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#E01E42] hover:bg-[#c91739] rounded-xl shadow-md shadow-[#E01E42]/20 transition disabled:opacity-50"
                >
                  {formSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CUSTOMER CARE DETAILS ================= */}
      {detailModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#11141e] rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E01E42]/10 text-[#E01E42] flex items-center justify-center">
                  <MdVisibility className="text-lg" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Agent Account Details</h3>
              </div>
              <button
                onClick={() => setDetailModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#E01E42] to-[#b31432] text-white font-bold flex items-center justify-center text-xl shadow-md">
                  {selectedCustomer.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-900 dark:text-white">{selectedCustomer.name}</h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[#E01E42]/10 text-[#E01E42] border border-[#E01E42]/20">
                      Customer Care Agent
                    </span>
                    {selectedCustomer.isActive ? (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        Active Account
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                        Deactivated
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-400 font-semibold uppercase">Email Address</div>
                  <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">{selectedCustomer.email}</div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-400 font-semibold uppercase">Phone</div>
                  <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{selectedCustomer.phone || "Not provided"}</div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-400 font-semibold uppercase">Account ID</div>
                  <div className="font-mono text-xs text-slate-700 dark:text-slate-300 mt-0.5">{selectedCustomer._id}</div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-400 font-semibold uppercase">Joined Date</div>
                  <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                    {selectedCustomer.createdAt ? new Date(selectedCustomer.createdAt).toLocaleString() : "—"}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#E01E42]/5 border border-[#E01E42]/15 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-bold mb-1 flex items-center gap-1.5 text-[#E01E42]">
                  <MdLock /> Customer Care Portal Permissions
                </div>
                <p>
                  This agent can log in directly at{" "}
                  <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-[#E01E42] border border-[#E01E42]/20">
                    /ccdashboard
                  </code>{" "}
                  to claim unassigned tickets, chat with users in real-time, initiate WebRTC audio calls, and resolve customer issues.
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetailModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CONFIRM ACTIVATE / DEACTIVATE ================= */}
      {confirmToggleModalOpen && selectedCustomer && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#11141e] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="p-6 text-center space-y-4">
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto text-2xl ${
                  selectedCustomer.isActive
                    ? "bg-amber-100 text-amber-600 dark:bg-amber-950/40"
                    : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40"
                }`}
              >
                {selectedCustomer.isActive ? <MdBlock /> : <MdCheckCircle />}
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedCustomer.isActive ? "Deactivate Customer Care Account?" : "Activate Customer Care Account?"}
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  {selectedCustomer.isActive ? (
                    <>
                      Deactivating <strong>{selectedCustomer.name}</strong> will suspend their access to the
                      Customer Care Dashboard. Their ticket history remains intact.
                    </>
                  ) : (
                    <>
                      Activating <strong>{selectedCustomer.name}</strong> will restore their access to the Customer
                      Care Dashboard.
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={formSubmitting}
                  onClick={() => setConfirmToggleModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={formSubmitting}
                  onClick={handleToggleStatus}
                  className={`px-5 py-2 text-sm font-semibold text-white rounded-xl shadow-md transition disabled:opacity-50 ${
                    selectedCustomer.isActive
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-[#E01E42] hover:bg-[#c91739] shadow-[#E01E42]/20"
                  }`}
                >
                  {formSubmitting
                    ? "Updating..."
                    : selectedCustomer.isActive
                    ? "Confirm Deactivation"
                    : "Confirm Activation"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
