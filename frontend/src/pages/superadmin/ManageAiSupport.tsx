import React, { useState, useEffect, Component, ErrorInfo, ReactNode } from "react";
import api from "../../utils/api";
import {
  MdSmartToy,
  MdSearch,
  MdEdit,
  MdCheckCircle,
  MdBlock,
  MdRefresh,
  MdClose,
  MdDirectionsCar,
  MdArrowBack,
  MdSave,
  MdInfoOutline,
  MdSecurity,
  MdWarning,
} from "react-icons/md";

export interface AiSupportTopicRecord {
  _id: string;
  topicId: string;
  title: string;
  category: string;
  requiresBooking: boolean;
  answer: string;
  troubleshootingInstructions?: string;
  escalationGuidance?: string;
  isActive: boolean;
  order?: number;
  metadata?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

interface CategoryFilterTab {
  id: string;
  label: string;
  aliases: string[];
}

const CATEGORY_TABS: CategoryFilterTab[] = [
  { id: "all", label: "All Topics", aliases: [] },
  { id: "payment", label: "Payment & Refunds", aliases: ["payment", "refund", "refunds"] },
  { id: "booking", label: "Booking & Passes", aliases: ["booking", "passes", "pass"] },
  { id: "parking_issue", label: "Parking & Facility", aliases: ["parking_issue", "parking", "facility"] },
  { id: "account", label: "KYC & Verification", aliases: ["account", "kyc", "verification"] },
  { id: "general", label: "General Support", aliases: ["general"] },
];

interface ManageAiSupportProps {
  onClose?: () => void;
}

// ── Internal Component Error Boundary ─────────────────────────────────────────
interface ErrorBoundaryProps {
  onClose?: () => void;
  children: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class InternalAiSupportErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ManageAiSupport internal error boundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-8 border border-slate-200 dark:border-slate-800 text-center shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#E01E42] flex items-center justify-center mx-auto mb-3">
            <MdWarning className="text-2xl" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
            Unable to render AI Support Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 max-w-md mx-auto">
            {this.state.error?.message || "An unexpected error occurred while displaying the AI questions."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-2 rounded-xl bg-[#E01E42] text-white text-xs font-bold hover:bg-[#c91739] transition active:scale-95"
            >
              Try Again
            </button>
            {this.props.onClose && (
              <button
                type="button"
                onClick={this.props.onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Back to Customer Care
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Main Component Implementation ─────────────────────────────────────────────
function ManageAiSupportInner({ onClose }: ManageAiSupportProps) {
  const [topics, setTopics] = useState<AiSupportTopicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthRestricted, setIsAuthRestricted] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  // Edit Modal State
  const [editingTopic, setEditingTopic] = useState<AiSupportTopicRecord | null>(null);
  const [editAnswer, setEditAnswer] = useState("");
  const [editTroubleshooting, setEditTroubleshooting] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Transient feedback toast
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showFeedback = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchTopics = async () => {
    setLoading(true);
    setError(null);
    setIsAuthRestricted(false);
    try {
      const res = await api.get("/ai-support/admin/topics");
      // Handle both unwrapped and standard axios response payloads safely
      const rawData = res?.data !== undefined ? res.data : res;
      const list = Array.isArray(rawData)
        ? rawData
        : Array.isArray(rawData?.data)
        ? rawData.data
        : Array.isArray(rawData?.topics)
        ? rawData.topics
        : [];

      // Filter out any null/undefined items defensively
      const cleanList: AiSupportTopicRecord[] = list
        .filter((item: any) => item && typeof item === "object")
        .map((item: any) => ({
          _id: String(item._id || item.id || item.topicId || ""),
          topicId: String(item.topicId || item._id || ""),
          title: String(item.title || "Untitled Topic"),
          category: String(item.category || "general"),
          requiresBooking: Boolean(item.requiresBooking),
          answer: String(item.answer || ""),
          troubleshootingInstructions: item.troubleshootingInstructions
            ? String(item.troubleshootingInstructions)
            : "",
          escalationGuidance: item.escalationGuidance ? String(item.escalationGuidance) : "",
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
          order: typeof item.order === "number" ? item.order : 0,
          metadata: item.metadata || {},
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }));

      setTopics(cleanList);
    } catch (err: any) {
      console.error("Failed to load AI support topics:", err);
      const statusCode = err?.response?.status;
      if (statusCode === 403) {
        setIsAuthRestricted(true);
        setError("Only authenticated Super Admin users may access and modify AI support answers.");
      } else {
        const msg =
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to load AI support questions from backend.";
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopics();
  }, []);

  // Open edit modal with question read-only and answer editable
  const openEditModal = (topic: AiSupportTopicRecord) => {
    if (!topic) return;
    setEditingTopic(topic);
    setEditAnswer(typeof topic.answer === "string" ? topic.answer : String(topic.answer || ""));
    setEditTroubleshooting(
      typeof topic.troubleshootingInstructions === "string"
        ? topic.troubleshootingInstructions
        : String(topic.troubleshootingInstructions || "")
    );
    setEditError(null);
  };

  const closeEditModal = () => {
    if (editSaving) return;
    setEditingTopic(null);
    setEditError(null);
  };

  // Save updated answer through backend and refresh
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic) return;

    if (!editAnswer.trim()) {
      setEditError("The AI answer cannot be empty. Please enter an authoritative response.");
      return;
    }

    setEditSaving(true);
    setEditError(null);
    try {
      const targetId = editingTopic._id || editingTopic.topicId;
      const res = await api.put(`/ai-support/admin/topics/${targetId}`, {
        answer: editAnswer.trim(),
        troubleshootingInstructions: editTroubleshooting.trim(),
      });

      const resData = res?.data !== undefined ? res.data : res;
      const updatedRecord = resData?.data || resData?.topic;
      if (updatedRecord) {
        setTopics((prev) =>
          prev.map((t) =>
            t && ((t._id && t._id === updatedRecord._id) || t.topicId === updatedRecord.topicId)
              ? {
                  ...t,
                  answer: String(updatedRecord.answer || editAnswer.trim()),
                  troubleshootingInstructions: String(
                    updatedRecord.troubleshootingInstructions || editTroubleshooting.trim()
                  ),
                  updatedAt: updatedRecord.updatedAt || new Date().toISOString(),
                }
              : t
          )
        );
      }

      showFeedback("success", `Successfully updated answer for "${editingTopic.title}".`);
      setEditingTopic(null);

      // Re-fetch to guarantee sync with MongoDB
      await fetchTopics();
    } catch (err: any) {
      console.error("Failed to update AI answer:", err);
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to update answer on server.";
      setEditError(msg);
    } finally {
      setEditSaving(false);
    }
  };

  // Toggle active/inactive topic status
  const handleToggleStatus = async (topic: AiSupportTopicRecord) => {
    if (!topic) return;
    try {
      const targetId = topic._id || topic.topicId;
      const res = await api.patch(`/ai-support/admin/topics/${targetId}/toggle`);
      const resData = res?.data !== undefined ? res.data : res;
      const updated = resData?.data || resData?.topic;
      const newStatus = updated?.isActive !== undefined ? Boolean(updated.isActive) : !topic.isActive;

      setTopics((prev) =>
        prev.map((t) =>
          t && ((t._id && t._id === topic._id) || t.topicId === topic.topicId)
            ? { ...t, isActive: newStatus }
            : t
        )
      );

      showFeedback(
        "success",
        `Topic "${topic.title}" is now ${newStatus ? "Active in AI Chat" : "Deactivated"}.`
      );
    } catch (err: any) {
      console.error("Failed to toggle topic status:", err);
      showFeedback(
        "error",
        err?.response?.data?.error || err?.response?.data?.message || "Failed to update status."
      );
    }
  };

  // Filter topics safely by search term and selected category tab
  const safeTopics = Array.isArray(topics) ? topics.filter(Boolean) : [];

  const filteredTopics = safeTopics.filter((t) => {
    if (!t) return false;
    const q = searchTerm.toLowerCase().trim();
    const titleMatch = (t.title || "").toLowerCase().includes(q);
    const answerMatch = (t.answer || "").toLowerCase().includes(q);
    const catMatch = (t.category || "").toLowerCase().includes(q);
    const matchesSearch = !q || titleMatch || answerMatch || catMatch;

    const tCat = (t.category || "").toLowerCase();
    const activeTabObj = CATEGORY_TABS.find((c) => c.id === selectedCategory);
    const matchesCategory =
      selectedCategory === "all" ||
      tCat === selectedCategory.toLowerCase() ||
      Boolean(activeTabObj?.aliases?.includes(tCat));

    return matchesSearch && matchesCategory;
  });

  const totalActive = safeTopics.filter((t) => t && t.isActive).length;
  const totalRequiresBooking = safeTopics.filter((t) => t && t.requiresBooking).length;

  // Authorization restriction screen
  if (isAuthRestricted) {
    return (
      <div
        className="space-y-6"
        style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif' }}
      >
        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-8 border border-slate-200 dark:border-slate-800 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 border border-amber-200 dark:border-amber-800/40 flex items-center justify-center mx-auto mb-4">
            <MdSecurity className="text-3xl" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Super Admin Access Required
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-md mx-auto">
            Only authenticated Super Admin accounts have permission to inspect, configure, or edit authoritative AI support answers.
          </p>
          <div className="flex items-center justify-center gap-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#E01E42] text-white text-xs font-bold hover:bg-[#c91739] transition active:scale-95"
              >
                Return to Customer Care
              </button>
            )}
            <button
              type="button"
              onClick={fetchTopics}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-6"
      style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif' }}
    >
      {/* ── Top Header Banner Card ── */}
      <div className="bg-white dark:bg-[#11141e] rounded-2xl p-6 shadow-xs border border-slate-200/80 dark:border-slate-800 transition-all">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="mt-1 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
                title="Return to Customer Care"
              >
                <MdArrowBack className="text-xl" />
              </button>
            )}
            <div className="w-12 h-12 rounded-xl bg-[#E01E42]/10 border border-[#E01E42]/20 flex items-center justify-center text-[#E01E42] shadow-xs shrink-0">
              <MdSmartToy className="text-2xl" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Manage AI Support Questions & Answers
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E01E42]/10 text-[#E01E42] border border-[#E01E42]/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E01E42]"></span>
                  Super Admin Management
                </span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
                View, review, and edit authoritative answers and troubleshooting guidance for all predefined AI support questions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fetchTopics}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold border border-slate-300 dark:border-slate-700 transition"
              title="Refresh from MongoDB"
            >
              <MdRefresh className={`text-base ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Summary Metrics Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Predefined Topics
            </span>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {safeTopics.length}
            </div>
            <span className="text-xs text-[#E01E42] font-medium mt-0.5 inline-block">
              Authoritative Answers Configured
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#E01E42]/10 border border-[#E01E42]/20 flex items-center justify-center text-[#E01E42]">
            <MdSmartToy className="text-2xl" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Active in AI Chat
            </span>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {totalActive}
            </div>
            <span className="text-xs text-slate-400 font-medium mt-0.5 inline-block">
              Visible to Customers
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-center text-emerald-600">
            <MdCheckCircle className="text-2xl" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#11141e] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Booking Linked
            </span>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              {totalRequiresBooking}
            </div>
            <span className="text-xs text-slate-400 font-medium mt-0.5 inline-block">
              Context-Aware Booking Topics
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center text-blue-600">
            <MdDirectionsCar className="text-2xl" />
          </div>
        </div>
      </div>

      {/* ── Transient Feedback Alert ── */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm font-medium border flex items-center justify-between animate-in fade-in duration-150 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50"
              : "bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/50"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <MdClose className="text-lg" />
          </button>
        </div>
      )}

      {/* ── Search and Category Filter Toolbar ── */}
      <div className="bg-white dark:bg-[#11141e] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <MdSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by question title, keyword, or answer..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-[#E01E42]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {CATEGORY_TABS.map((tab) => {
              const isSelected = selectedCategory === tab.id;
              const count =
                tab.id === "all"
                  ? safeTopics.length
                  : safeTopics.filter((t) => {
                      const tCat = (t?.category || "").toLowerCase();
                      return tCat === tab.id || tab.aliases.includes(tCat);
                    }).length;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    isSelected
                      ? "bg-[#E01E42] text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Questions and Answers List ── */}
      <div className="bg-white dark:bg-[#11141e] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-4 border-[#E01E42] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium">Loading AI support questions and answers...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600">
            <p className="text-sm font-semibold">{error}</p>
            <button
              type="button"
              onClick={fetchTopics}
              className="mt-3 px-4 py-2 rounded-xl bg-[#E01E42] text-white text-xs font-bold hover:bg-[#c91739] transition active:scale-95"
            >
              Retry Loading
            </button>
          </div>
        ) : filteredTopics.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <MdSmartToy className="text-4xl mx-auto mb-2 text-slate-300 dark:text-slate-700" />
            <p className="text-base font-bold text-slate-800 dark:text-slate-200">
              No AI support questions found
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your search query or category filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredTopics.map((topic, index) => {
              if (!topic) return null;
              const topicKey = topic._id || topic.topicId || `topic-${index}`;
              const answerText = typeof topic.answer === "string" ? topic.answer : String(topic.answer || "");
              const troubleshootingText =
                typeof topic.troubleshootingInstructions === "string"
                  ? topic.troubleshootingInstructions
                  : String(topic.troubleshootingInstructions || "");

              return (
                <div
                  key={topicKey}
                  className="p-5 hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                >
                  <div className="space-y-3 flex-1 min-w-0">
                    {/* Header: Title, Status, Category, Booking Badge, Topic ID */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base text-slate-900 dark:text-white break-words">
                        {topic.title}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          topic.isActive
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {topic.isActive ? "Active in Chat" : "Inactive"}
                      </span>

                      {topic.category && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {topic.category}
                        </span>
                      )}

                      {topic.requiresBooking && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 flex items-center gap-1">
                          <MdDirectionsCar className="text-xs" />
                          Requires Booking Context
                        </span>
                      )}

                      <span className="text-[10px] font-mono text-slate-400 ml-auto">
                        #{topic.topicId}
                      </span>
                    </div>

                    {/* Complete Authoritative Answer Card with inline Edit button */}
                    <div className="bg-slate-50 dark:bg-slate-900/80 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-800">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Configured AI Chat Answer:
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(topic)}
                          className="text-xs font-bold text-[#E01E42] hover:underline flex items-center gap-1"
                        >
                          <MdEdit className="text-sm" />
                          <span>Edit Answer</span>
                        </button>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">
                        {answerText}
                      </p>
                    </div>

                    {/* Step 2 Troubleshooting Guidance (if present) */}
                    {troubleshootingText.trim() && (
                      <div className="bg-amber-50/50 dark:bg-amber-950/20 rounded-xl p-3.5 border border-amber-200/60 dark:border-amber-800/30">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 block mb-1">
                          Step 2 Troubleshooting Guidance:
                        </span>
                        <p className="text-xs text-amber-900 dark:text-amber-300/90 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">
                          {troubleshootingText}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Action Controls Beside Question-Answer Pair */}
                  <div className="flex items-center gap-2 shrink-0 pt-2 lg:pt-0">
                    {/* Pencil / Edit Icon Button Beside Question-Answer Pair */}
                    <button
                      type="button"
                      onClick={() => openEditModal(topic)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E01E42] hover:bg-[#c91739] text-white text-xs font-bold shadow-xs transition active:scale-95"
                      title="Edit Answer (Pencil icon)"
                    >
                      <MdEdit className="text-base" />
                      <span>Edit Answer</span>
                    </button>

                    {/* Toggle Active / Inactive Status */}
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(topic)}
                      className={`p-2 rounded-xl border transition ${
                        topic.isActive
                          ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100"
                          : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                      }`}
                      title={topic.isActive ? "Deactivate from AI chat" : "Activate in AI chat"}
                    >
                      {topic.isActive ? <MdBlock className="text-base" /> : <MdCheckCircle className="text-base" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Edit Answer Modal (Question Read-Only, Answer Editable) ── */}
      {editingTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-[#11141e] rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 my-8 animate-in fade-in duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E01E42]/10 text-[#E01E42] flex items-center justify-center">
                  <MdEdit className="text-lg" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Edit AI Support Answer
                  </h3>
                  <p className="text-xs text-slate-400">
                    Modify the authoritative response used by the AI chat assistant.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={editSaving}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {/* Edit Form */}
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-800">
                  {editError}
                </div>
              )}

              {/* Existing Question — Read-Only as strictly requested */}
              <div className="bg-slate-100/80 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Question / Support Topic (Read-Only)
                  </label>
                  <span className="text-[10px] font-mono text-slate-400">
                    ID: {editingTopic.topicId}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingTopic.title}
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                  <span>Category: {editingTopic.category || "General"}</span>
                  {editingTopic.requiresBooking && <span>· Requires Booking Context</span>}
                </div>
              </div>

              {/* Editable Answer Textarea */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Configured Instant Answer *
                </label>
                <p className="text-[11px] text-slate-400 mb-1.5 flex items-center gap-1">
                  <MdInfoOutline className="text-xs" />
                  <span>
                    Users will see this exact answer when selecting this question. You can use **text** for bold uppercase emphasis.
                  </span>
                </p>
                <textarea
                  rows={5}
                  required
                  value={editAnswer}
                  onChange={(e) => setEditAnswer(e.target.value)}
                  placeholder="Enter the authoritative answer to display in the user AI chat..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-[#E01E42] resize-y leading-relaxed"
                />
              </div>

              {/* Optional Step 2 Troubleshooting Instructions */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Step 2 Troubleshooting Guidance (Optional)
                </label>
                <p className="text-[11px] text-slate-400 mb-1.5">
                  Provided if the user requests additional help before escalating to a live support agent.
                </p>
                <textarea
                  rows={3}
                  value={editTroubleshooting}
                  onChange={(e) => setEditTroubleshooting(e.target.value)}
                  placeholder="Additional guidance or troubleshooting checklist..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-[#E01E42] resize-y leading-relaxed"
                />
              </div>

              {/* Modal Action Controls: Save & Cancel */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={editSaving}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#E01E42] hover:bg-[#c91739] text-white shadow-md transition disabled:opacity-50 active:scale-95"
                >
                  {editSaving ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Answer...</span>
                    </>
                  ) : (
                    <>
                      <MdSave className="text-sm" />
                      <span>Save Answer</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Exported with Error Boundary Wrapper ──────────────────────────────────────
export default function ManageAiSupport(props: ManageAiSupportProps) {
  return (
    <InternalAiSupportErrorBoundary onClose={props.onClose}>
      <ManageAiSupportInner {...props} />
    </InternalAiSupportErrorBoundary>
  );
}
