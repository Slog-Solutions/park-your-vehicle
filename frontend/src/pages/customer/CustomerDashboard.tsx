import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { io, Socket } from "socket.io-client";
import WebRTCCallControl from "../../chatsupport/chat/WebRTCCallControl";
import { voiceApi } from "../../chatsupport/services/api";
import {
  MdDashboard,
  MdConfirmationNumber,
  MdHourglassEmpty,
  MdAssignmentInd,
  MdCheckCircleOutline,
  MdPendingActions,
  MdSearch,
  MdFilterList,
  MdRefresh,
  MdLightMode,
  MdDarkMode,
  MdClose,
  MdVisibility,
  MdPerson,
  MdEmail,
  MdPhone,
  MdCalendarToday,
  MdAccessTime,
  MdWarning,
  MdCategory,
  MdArrowBack,
  MdArrowForward,
  MdMenu,
  MdChat,
  MdFileDownload,
  MdSend,
  MdCheck,
  MdLock,
  MdLockOpen,
} from "react-icons/md";

interface AssignedAgent {
  agentId?: string | null;
  agentName?: string | null;
  agentPhone?: string | null;
  assignedAt?: string | null;
  assignmentType?: string | null;
  assignedBy?: { userId?: string; userName?: string; role?: string } | null;
}

interface PerformedBy {
  userId?: string | null;
  userName?: string | null;
  role?: string | null;
}

interface TicketRecord {
  _id: string;
  ticketNumber?: string;
  userId?: string;
  userName?: string;
  userPhone?: string;
  userRole?: string;
  subject: string;
  category: "payment" | "booking" | "parking_issue" | "account" | "general" | string;
  priority: "low" | "medium" | "high" | "urgent" | string;
  status: "open" | "pending" | "resolved" | "closed" | string;
  assignedAgent?: AssignedAgent;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: PerformedBy | null;
  closedAt?: string | null;
  closedBy?: PerformedBy | null;
  resolutionSummary?: string | null;
  history?: Array<{
    action: string;
    performedBy?: PerformedBy;
    timestamp: string;
    details?: string;
  }>;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface ChatMessage {
  _id: string;
  ticketId?: string;
  senderId?: string | null;
  senderRole: "buyer" | "seller" | "agent" | "captain" | "ai" | "system";
  senderName: string;
  message: string;
  type?: string;
  createdAt: string;
}

interface StatsData {
  totalTickets: number;
  activeTickets: number;
  closedTickets: number;
  awaitingAssignment: number;
  unassignedCount?: number;
  myAssignedCount?: number;
  myResolvedCount?: number;
}

export default function CustomerDashboard() {
  const { user } = useAuth();
  const currentUserId = (user as any)?._id || (user as any)?.id;

  // Dark/Light Theme state with localStorage persistence
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("customercare_theme") || localStorage.getItem("customer_theme");
      if (saved) return saved === "dark";
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  });

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("customercare_theme", next ? "dark" : "light");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  interface PendingCallRequest {
    callId: string;
    ticketId: string;
    caller: {
      id?: string;
      name?: string;
      role?: string;
    };
    ticketNumber?: string;
    ticketSubject?: string;
    createdAt?: string;
  }

  const [searchParams, setSearchParams] = useSearchParams();
  const initialSection = searchParams.get("section") as any;

  // Navigation section state: "dashboard" | "unassigned" | "assigned" | "resolved" | "all"
  const [navSection, setNavSection] = useState<"dashboard" | "unassigned" | "assigned" | "resolved" | "all">(
    initialSection && ["dashboard", "unassigned", "assigned", "resolved", "all"].includes(initialSection)
      ? initialSection
      : "dashboard"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persistent call requests across dashboard
  const [pendingCallRequests, setPendingCallRequests] = useState<PendingCallRequest[]>([]);

  // Synchronize URL search params with navSection
  useEffect(() => {
    const sec = searchParams.get("section") as any;
    if (sec && ["dashboard", "unassigned", "assigned", "resolved", "all"].includes(sec) && sec !== navSection) {
      setNavSection(sec);
    }
  }, [searchParams]);

  // Tickets state
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [stats, setStats] = useState<StatsData>({
    totalTickets: 0,
    activeTickets: 0,
    closedTickets: 0,
    awaitingAssignment: 0,
    unassignedCount: 0,
    myAssignedCount: 0,
    myResolvedCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [warningToast, setWarningToast] = useState<string | null>(null);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const limit = 15;

  // Ticket Detail & Conversation Modal
  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [messageInput, setMessageInput] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const [activeSocket, setActiveSocket] = useState<Socket | null>(null);

  // Action loading states
  const [claimingTicketId, setClaimingTicketId] = useState<string | null>(null);
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);

  // Resolution modal state
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolvingTicket, setResolvingTicket] = useState<TicketRecord | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [resolvingLoading, setResolvingLoading] = useState(false);

  // 400ms Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Clear success toast automatically
  useEffect(() => {
    if (successToast) {
      const timer = setTimeout(() => setSuccessToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successToast]);

  // Clear warning toast automatically
  useEffect(() => {
    if (warningToast) {
      const timer = setTimeout(() => setWarningToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [warningToast]);

  // ── Access & Ownership Helper Functions ──────────────────────────────────
  const isAssignedToCurrentAgent = (t: TicketRecord | null | undefined) => {
    if (!t || !t.assignedAgent?.agentId) return false;
    const rawAgentId = (t.assignedAgent.agentId as any)?._id || t.assignedAgent.agentId;
    const assignedId = rawAgentId?.toString();
    const myId = currentUserId?.toString();
    return Boolean(assignedId && myId && assignedId === myId);
  };

  const isResolvedByCurrentAgent = (t: TicketRecord | null | undefined) => {
    if (!t || !t.resolvedBy?.userId) return false;
    const rawResolverId = (t.resolvedBy.userId as any)?._id || t.resolvedBy.userId;
    const resolverId = rawResolverId?.toString();
    const myId = currentUserId?.toString();
    return Boolean(resolverId && myId && resolverId === myId);
  };

  const isUserAdmin = Boolean(
    (user as any)?.isAdmin ||
    (user as any)?.isSuperAdmin ||
    (user as any)?.role === "admin" ||
    (user as any)?.role === "superadmin"
  );

  const canOpenTicket = (t: TicketRecord | null | undefined) => {
    if (!t) return false;
    if (isUserAdmin) return true;
    if (isAssignedToCurrentAgent(t)) return true;
    if (isResolvedByCurrentAgent(t)) return true;
    // Unassigned ticket can be opened to view summary & claim
    if (!t.assignedAgent?.agentId && ["open", "pending"].includes(t.status)) return true;
    return false;
  };

  const canDownloadTicket = (t: TicketRecord | null | undefined) => {
    if (!t) return false;
    const isResolvedOrClosed = ["resolved", "closed"].includes(t.status);
    if (!isResolvedOrClosed) return false;
    if (isUserAdmin) return true;
    return isResolvedByCurrentAgent(t);
  };

  // Determine section query parameter
  const effectiveSection = useMemo(() => {
    if (navSection === "unassigned") return "unassigned";
    if (navSection === "assigned") return "assigned";
    if (navSection === "resolved") return "resolved";
    return "all";
  }, [navSection]);

  // Fetch tickets and stats from backend (silent = background refresh without resetting loading state)
  const fetchCustomerTickets = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params: any = {
        section: effectiveSection,
        page,
        limit,
      };

      if (effectiveSection === "all" && statusFilter && statusFilter !== "all") {
        params.status = statusFilter;
      }
      if (priorityFilter && priorityFilter !== "all") {
        params.priority = priorityFilter;
      }
      if (categoryFilter && categoryFilter !== "all") {
        params.category = categoryFilter;
      }
      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }

      const res = await api.get("/tickets/customercare/tickets", { params });
      if (res.data?.success) {
        setTickets(res.data.tickets || []);
        if (res.data.stats) {
          setStats(res.data.stats);
        }
        if (res.data.pagination) {
          setTotalPages(res.data.pagination.pages || 1);
          setTotalFiltered(res.data.pagination.total || 0);
        }
      }
    } catch (err: any) {
      console.error("Failed to fetch customer care tickets:", err);
      if (!silent) {
        setError(err?.response?.data?.error || err?.response?.data?.message || "Failed to load ticket data.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomerTickets();
  }, [effectiveSection, priorityFilter, categoryFilter, statusFilter, debouncedSearch, page]);

  // Synchronized refs to eliminate stale closures in socket event handlers
  const navSectionRef = useRef(navSection);
  const selectedTicketRef = useRef(selectedTicket);
  const fetchCustomerTicketsRef = useRef(fetchCustomerTickets);
  const currentUserIdRef = useRef(currentUserId);

  useEffect(() => {
    navSectionRef.current = navSection;
  }, [navSection]);

  useEffect(() => {
    selectedTicketRef.current = selectedTicket;
  }, [selectedTicket]);

  useEffect(() => {
    fetchCustomerTicketsRef.current = fetchCustomerTickets;
  }, [fetchCustomerTickets]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  // Reset filters when switching nav section
  const handleNavClick = (section: "dashboard" | "unassigned" | "assigned" | "resolved" | "all") => {
    setNavSection(section);
    setSearchParams(section === "dashboard" ? {} : { section });
    setStatusFilter("all");
    setPage(1);
    setMobileMenuOpen(false);
  };

  // Call User directly from the persistent Call Request banner
  const handleCallFromBanner = async (req: PendingCallRequest) => {
    let ticketToOpen = tickets.find((t) => t._id === req.ticketId);
    if (!ticketToOpen) {
      try {
        const res = await api.get(`/tickets/${req.ticketId}`);
        if (res.data?.ticket) ticketToOpen = res.data.ticket;
      } catch {}
    }

    if (ticketToOpen) {
      handleOpenTicket(ticketToOpen);
    }

    try {
      await voiceApi.agentCallUser(req.ticketId);
      setPendingCallRequests((prev) => prev.filter((r) => r.callId !== req.callId));
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Failed to initiate call to user.");
    }
  };

  // Dismiss call request from banner
  const handleDismissCallRequest = async (callId: string) => {
    try {
      await voiceApi.callAction(callId, "decline");
    } catch {}
    setPendingCallRequests((prev) => prev.filter((r) => r.callId !== callId));
  };

  // Open Ticket Chat / Details Modal
  const handleOpenTicket = async (ticket: TicketRecord) => {
    if (!canOpenTicket(ticket)) {
      setWarningToast(
        `This ticket is assigned to ${ticket.assignedAgent?.agentName || "another agent"}. Only the assigned agent can open this conversation.`
      );
      return;
    }
    setSelectedTicket(ticket);
    setChatLoading(true);
    try {
      const res = await api.get(`/chat/${ticket._id}/messages`);
      if (res.data?.success) {
        setChatMessages(res.data.messages || []);
      }
    } catch (err: any) {
      console.error("Failed to fetch messages for ticket:", err);
      const errMsg = err?.response?.data?.error || "Failed to load conversation messages.";
      setWarningToast(errMsg);
    } finally {
      setChatLoading(false);
    }
  };

  // Claim unassigned ticket (Atomic concurrency protection)
  const handleClaimTicket = async (ticket: TicketRecord) => {
    if (claimingTicketId) return; // Prevent duplicate submissions while in progress
    setClaimingTicketId(ticket._id);
    setError(null);
    try {
      const res = await api.post(`/tickets/${ticket._id}/claim`);
      if (res.data?.success && res.data?.ticket) {
        const updatedTicket: TicketRecord = res.data.ticket;

        // 1. Immediately update tickets list in state
        setTickets((prev) => {
          if (navSectionRef.current === "unassigned") {
            // Remove from unassigned queue immediately
            return prev.filter((t) => t._id !== ticket._id && t.ticketNumber !== ticket.ticketNumber);
          } else if (navSectionRef.current === "assigned") {
            // Add/update in assigned queue immediately
            const exists = prev.some((t) => t._id === ticket._id || t.ticketNumber === ticket.ticketNumber);
            if (exists) {
              return prev.map((t) => (t._id === ticket._id || t.ticketNumber === ticket.ticketNumber ? updatedTicket : t));
            }
            return [updatedTicket, ...prev];
          } else {
            // In "dashboard" or "all" views, update the ticket record in place
            return prev.map((t) => (t._id === ticket._id || t.ticketNumber === ticket.ticketNumber ? updatedTicket : t));
          }
        });

        // 2. Immediately update filtered count
        if (navSectionRef.current === "unassigned") {
          setTotalFiltered((prev) => Math.max(0, prev - 1));
        } else if (navSectionRef.current === "assigned") {
          setTotalFiltered((prev) => prev + 1);
        }

        // 3. Immediately update dashboard overview counts
        setStats((prev) => ({
          ...prev,
          unassignedCount: Math.max(0, (prev.unassignedCount ?? prev.awaitingAssignment ?? 1) - 1),
          awaitingAssignment: Math.max(0, (prev.awaitingAssignment ?? 1) - 1),
          myAssignedCount: (prev.myAssignedCount ?? 0) + 1,
        }));

        // 4. Automatically open the conversation/chat for that ticket immediately
        await handleOpenTicket(updatedTicket);

        // 5. Ensure socket joins the ticket room immediately
        if (socketRef.current) {
          socketRef.current.emit("join_ticket", { ticketId: updatedTicket._id });
          if (currentUserId) {
            socketRef.current.emit("join-user", currentUserId);
          }
        }

        // 6. Show confirmed success toast
        setSuccessToast(
          `Ticket ${updatedTicket.ticketNumber || ticket.ticketNumber || ticket._id} claimed successfully! Conversation opened.`
        );

        // 7. Silently refresh server state in background to keep pagination in sync
        fetchCustomerTickets(true);
      }
    } catch (err: any) {
      console.error("Failed to claim ticket:", err);
      const errorMsg =
        err?.response?.data?.error ||
        "Failed to claim ticket. It may have already been claimed by another agent.";
      setError(errorMsg);

      // If already claimed by another agent, update selectedTicket with the conflicting agent's details
      if (err?.response?.data?.assignedAgent && selectedTicketRef.current && selectedTicketRef.current._id === ticket._id) {
        setSelectedTicket((prev) =>
          prev
            ? {
                ...prev,
                assignedAgent: err.response.data.assignedAgent,
              }
            : prev
        );
      }

      // Silent refresh to update list
      fetchCustomerTickets(true);
    } finally {
      setClaimingTicketId(null);
    }
  };

  // Dashboard-level socket connection to customer-care room for real-time ticket updates across agents
  useEffect(() => {
    const baseUrl = import.meta.env.VITE_BASE_URL || window.location.origin;
    const socket = io(baseUrl, {
      auth: {
        userId: currentUserId,
        name: (user as any)?.name || "Customer Care Agent",
        role: (user as any)?.role || "customer_care",
      },
      transports: ["websocket", "polling"],
    });

    socket.emit("join_customer_care");
    if (currentUserId) {
      socket.emit("join-user", currentUserId);
    }

    socket.on("new_ticket", () => {
      fetchCustomerTicketsRef.current(true);
    });

    socket.on("agent_assigned", ({ ticketId, ticket: assignedTkt }: any) => {
      const activeNav = navSectionRef.current;
      const myId = currentUserIdRef.current?.toString();
      const rawAssignedId = (assignedTkt?.assignedAgent?.agentId as any)?._id || assignedTkt?.assignedAgent?.agentId;
      const isAssignedToMe = Boolean(rawAssignedId && myId && rawAssignedId.toString() === myId);

      setTickets((prev) => {
        if (activeNav === "unassigned") {
          return prev.filter((t) => t._id !== ticketId && t.ticketNumber !== ticketId);
        } else if (activeNav === "assigned") {
          if (isAssignedToMe && assignedTkt) {
            const exists = prev.some((t) => t._id === ticketId || t.ticketNumber === ticketId);
            if (exists) {
              return prev.map((t) => (t._id === ticketId || t.ticketNumber === ticketId ? { ...t, ...assignedTkt } : t));
            }
            return [assignedTkt, ...prev];
          }
          return prev.filter((t) => t._id !== ticketId && t.ticketNumber !== ticketId);
        } else {
          return prev.map((t) => (t._id === ticketId || t.ticketNumber === ticketId ? { ...t, ...(assignedTkt || {}) } : t));
        }
      });

      setStats((prev) => ({
        ...prev,
        unassignedCount: Math.max(0, (prev.unassignedCount ?? prev.awaitingAssignment ?? 1) - 1),
        awaitingAssignment: Math.max(0, (prev.awaitingAssignment ?? 1) - 1),
        myAssignedCount: isAssignedToMe ? (prev.myAssignedCount ?? 0) + 1 : prev.myAssignedCount,
      }));

      const curSelected = selectedTicketRef.current;
      if (curSelected && (curSelected._id === ticketId || curSelected.ticketNumber === ticketId)) {
        setSelectedTicket((prev) => (prev ? { ...prev, ...(assignedTkt || {}) } : prev));
      }
      fetchCustomerTicketsRef.current(true);
    });

    socket.on("ticket_released", ({ ticketId, ticket: releasedTkt }: any) => {
      const activeNav = navSectionRef.current;
      setTickets((prev) => {
        if (activeNav === "unassigned" && releasedTkt) {
          const exists = prev.some((t) => t._id === ticketId || t.ticketNumber === ticketId);
          if (exists) {
            return prev.map((t) => (t._id === ticketId || t.ticketNumber === ticketId ? { ...t, ...releasedTkt } : t));
          }
          return [releasedTkt, ...prev];
        } else if (activeNav === "assigned") {
          return prev.filter((t) => t._id !== ticketId && t.ticketNumber !== ticketId);
        } else {
          return prev.map((t) => (t._id === ticketId || t.ticketNumber === ticketId ? { ...t, ...(releasedTkt || {}) } : t));
        }
      });

      setStats((prev) => ({
        ...prev,
        unassignedCount: (prev.unassignedCount ?? prev.awaitingAssignment ?? 0) + 1,
        awaitingAssignment: (prev.awaitingAssignment ?? 0) + 1,
      }));

      const curSelected = selectedTicketRef.current;
      if (curSelected && (curSelected._id === ticketId || curSelected.ticketNumber === ticketId)) {
        setSelectedTicket((prev) => (prev ? { ...prev, ...(releasedTkt || {}) } : prev));
      }
      fetchCustomerTicketsRef.current(true);
    });

    socket.on("ticket_status_change", ({ ticketId, status, ticket: changedTkt }: any) => {
      setTickets((prev) =>
        prev.map((t) => (t._id === ticketId || t.ticketNumber === ticketId ? { ...t, ...(changedTkt || {}), status } : t))
      );
      const curSelected = selectedTicketRef.current;
      if (curSelected && (curSelected._id === ticketId || curSelected.ticketNumber === ticketId)) {
        setSelectedTicket((prev) => (prev ? { ...prev, ...(changedTkt || {}), status } : prev));
      }
      fetchCustomerTicketsRef.current(true);
    });

    // Fetch initial pending call requests for agent
    voiceApi
      .getPendingRequests()
      .then((res: any) => {
        if (res?.requests && Array.isArray(res.requests)) {
          const list: PendingCallRequest[] = res.requests.map((r: any) => ({
            callId: r._id || r.callId,
            ticketId: r.ticketId?._id || r.ticketId,
            caller: {
              id: r.userId?._id || r.userId,
              name: r.userId?.name || r.ticketId?.userName || "Customer",
              role: "buyer",
            },
            ticketNumber: r.ticketId?.ticketNumber,
            ticketSubject: r.ticketId?.subject,
            createdAt: r.createdAt,
          }));
          setPendingCallRequests(list);
        }
      })
      .catch(() => {});

    // Call Request Socket Listeners (No continuous ringing audio)
    const onIncomingRequest = (payload: any) => {
      const tktId = payload.ticketId;
      const matchingTicket = tickets.find(
        (t) => t._id === tktId || t.ticketNumber === tktId
      );

      const newReq: PendingCallRequest = {
        callId: payload.callId,
        ticketId: tktId,
        caller: payload.caller || { name: matchingTicket?.userName || "Customer" },
        ticketNumber: matchingTicket?.ticketNumber,
        ticketSubject: matchingTicket?.subject,
        createdAt: payload.createdAt || new Date().toISOString(),
      };

      setPendingCallRequests((prev) => {
        const filtered = prev.filter(
          (r) => r.callId !== newReq.callId && r.ticketId !== newReq.ticketId
        );
        return [newReq, ...filtered];
      });
    };

    const onCallCleared = (payload: any) => {
      const callId = payload?.callId;
      const ticketId = payload?.ticketId;
      setPendingCallRequests((prev) =>
        prev.filter((r) => r.callId !== callId && r.ticketId !== ticketId)
      );
    };

    const onTicketRated = (payload: any) => {
      setSuccessToast(`Ticket ${payload.ticketNumber || payload.ticketId} received a ${payload.score}★ rating!`);
      setTickets((prev) =>
        prev.map((t) =>
          t._id === payload.ticketId
            ? { ...t, rating: { score: payload.score, feedback: payload.feedback } }
            : t
        )
      );
      if (selectedTicketRef.current && selectedTicketRef.current._id === payload.ticketId) {
        setSelectedTicket((prev) =>
          prev
            ? { ...prev, rating: { score: payload.score, feedback: payload.feedback } }
            : null
        );
      }
    };

    socket.on("call:incoming_request", onIncomingRequest);
    socket.on("call:incoming", onCallCleared);
    socket.on("call:accepted", onCallCleared);
    socket.on("call:declined", onCallCleared);
    socket.on("call:cancelled", onCallCleared);
    socket.on("call:ended", onCallCleared);
    socket.on("ticket_closed", onCallCleared);
    socket.on("ticket_rated", onTicketRated);
    socket.on("agent_received_rating", onTicketRated);

    return () => {
      socket.off("call:incoming_request", onIncomingRequest);
      socket.off("call:incoming", onCallCleared);
      socket.off("call:accepted", onCallCleared);
      socket.off("call:declined", onCallCleared);
      socket.off("call:cancelled", onCallCleared);
      socket.off("call:ended", onCallCleared);
      socket.off("ticket_closed", onCallCleared);
      socket.off("ticket_rated", onTicketRated);
      socket.off("agent_received_rating", onTicketRated);
      socket.disconnect();
    };
  }, [currentUserId]);

  // Release ticket back to unassigned queue
  const handleReleaseTicket = async (ticket: TicketRecord) => {
    if (!window.confirm(`Are you sure you want to release ticket ${ticket.ticketNumber || ticket._id} back to the unassigned queue?`)) {
      return;
    }
    setError(null);
    try {
      const res = await api.post(`/tickets/${ticket._id}/release`);
      if (res.data?.success && res.data?.ticket) {
        const updatedTicket: TicketRecord = res.data.ticket;
        setSuccessToast(`Ticket ${updatedTicket.ticketNumber || ticket._id} released back to Unassigned queue.`);
        if (selectedTicket && selectedTicket._id === ticket._id) {
          setSelectedTicket(updatedTicket);
        }
        await fetchCustomerTickets(true);
      }
    } catch (err: any) {
      console.error("Failed to release ticket:", err);
      alert(err?.response?.data?.error || "Failed to release ticket.");
    }
  };

  // Socket setup for open ticket
  useEffect(() => {
    if (!selectedTicket) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const baseUrl = import.meta.env.VITE_BASE_URL || window.location.origin;
    const socket = io(baseUrl, {
      auth: {
        userId: currentUserId,
        name: (user as any)?.name || "Customer Care Agent",
        role: "agent",
      },
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;
    setActiveSocket(socket);

    socket.emit("join_ticket", { ticketId: selectedTicket._id });
    if (currentUserId) {
      socket.emit("join-user", currentUserId);
    }

    socket.on("new_message", ({ message }: { message: ChatMessage }) => {
      setChatMessages((prev) => {
        // Prevent duplicates
        if (prev.some((m) => m._id === message._id)) return prev;
        return [...prev, message];
      });
    });

    socket.on("ticket_status_change", ({ status, ticket }: any) => {
      if (ticket && ticket._id === selectedTicket._id) {
        setSelectedTicket((prev) => (prev ? { ...prev, status } : prev));
      }
    });

    socket.on("agent_assigned", ({ ticket: assignedTkt }: any) => {
      if (
        assignedTkt &&
        selectedTicket &&
        (assignedTkt._id === selectedTicket._id || assignedTkt.ticketNumber === selectedTicket.ticketNumber)
      ) {
        setSelectedTicket((prev) => (prev ? { ...prev, ...assignedTkt } : prev));
      }
    });

    return () => {
      socket.emit("leave_ticket", { ticketId: selectedTicket._id });
      socket.disconnect();
      socketRef.current = null;
      setActiveSocket(null);
    };
  }, [selectedTicket?._id, currentUserId]);

  // Scroll to bottom of chat on new message
  useEffect(() => {
    if (selectedTicket) {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, selectedTicket]);

  // Send reply message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageInput.trim() || !selectedTicket || sendingMessage) return;

    const text = messageInput.trim();
    setMessageInput("");
    setSendingMessage(true);

    try {
      const res = await api.post(`/chat/${selectedTicket._id}/messages`, {
        message: text,
      });
      if (res.data?.success && res.data.message) {
        setChatMessages((prev) => {
          if (prev.some((m) => m._id === res.data.message._id)) return prev;
          return [...prev, res.data.message];
        });
      }
    } catch (err: any) {
      console.error("Failed to send message:", err);
      alert(err?.response?.data?.error || "Failed to send message. Please ensure you have claimed this ticket.");
      setMessageInput(text); // Restore unsent text
    } finally {
      setSendingMessage(false);
    }
  };

  // Open Resolve Modal
  const openResolveDialog = (ticket: TicketRecord) => {
    setResolvingTicket(ticket);
    setResolutionNote("");
    setShowResolveModal(true);
  };

  // Confirm Resolve Ticket
  const handleConfirmResolve = async () => {
    if (!resolvingTicket) return;
    setResolvingLoading(true);
    try {
      const res = await api.patch(`/tickets/${resolvingTicket._id}/status`, {
        status: "resolved",
        resolutionSummary: resolutionNote.trim() || "Resolved by Customer Care agent",
      });
      if (res.data?.success) {
        setSuccessToast(`Ticket ${resolvingTicket.ticketNumber || resolvingTicket._id} resolved successfully!`);
        setShowResolveModal(false);
        setResolvingTicket(null);
        setResolutionNote("");
        if (selectedTicket && selectedTicket._id === resolvingTicket._id) {
          setSelectedTicket(res.data.ticket);
        }
        await fetchCustomerTickets();
      }
    } catch (err: any) {
      console.error("Failed to resolve ticket:", err);
      alert(err?.response?.data?.error || "Failed to resolve ticket. Please try again.");
    } finally {
      setResolvingLoading(false);
    }
  };

  // Download Ticket Report PDF
  const handleDownloadReport = async (ticket: TicketRecord) => {
    if (!canDownloadTicket(ticket)) {
      setWarningToast(
        "You are not authorized to download this report. Only the resolving agent or Super Admin can download it."
      );
      return;
    }
    setDownloadingReportId(ticket._id);
    try {
      const res = await api.get(`/tickets/${ticket._id}/report`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const filename = `${ticket.ticketNumber || `TKT-${ticket._id}`}.pdf`;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setSuccessToast(`Ticket report ${filename} downloaded successfully!`);
    } catch (err: any) {
      console.error("Failed to download ticket report PDF:", err);
      let errMsg = "Failed to download ticket report. Please ensure you are authorized.";
      if (err?.response?.data instanceof Blob) {
        try {
          const txt = await err.response.data.text();
          const parsed = JSON.parse(txt);
          if (parsed.error) errMsg = parsed.error;
        } catch {
          /* ignore */
        }
      }
      setWarningToast(errMsg);
    } finally {
      setDownloadingReportId(null);
    }
  };

  // Helper Badge Renderers
  const renderStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s === "open") {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
            isDarkMode ? "bg-blue-950/80 text-blue-300 border border-blue-800" : "bg-blue-50 text-blue-700 border border-blue-200"
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
          Open
        </span>
      );
    }
    if (s === "pending") {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
            isDarkMode ? "bg-amber-950/80 text-amber-300 border border-amber-800" : "bg-amber-50 text-amber-700 border border-amber-200"
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          Pending
        </span>
      );
    }
    if (s === "resolved") {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
            isDarkMode ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
          Resolved
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
          isDarkMode ? "bg-slate-800 text-slate-300 border border-slate-700" : "bg-gray-100 text-gray-700 border border-gray-200"
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
        Closed
      </span>
    );
  };

  const renderPriorityBadge = (priority: string) => {
    const p = (priority || "").toLowerCase();
    if (p === "urgent") {
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider ${
            isDarkMode ? "bg-red-950 text-red-300 border border-red-800" : "bg-red-100 text-red-700 border border-red-200"
          }`}
        >
          Urgent
        </span>
      );
    }
    if (p === "high") {
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${
            isDarkMode ? "bg-orange-950 text-orange-300 border border-orange-800" : "bg-orange-100 text-orange-700 border border-orange-200"
          }`}
        >
          High
        </span>
      );
    }
    if (p === "medium") {
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider ${
            isDarkMode ? "bg-sky-950/60 text-sky-300 border border-sky-800/60" : "bg-sky-50 text-sky-700 border border-sky-200"
          }`}
        >
          Medium
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider ${
          isDarkMode ? "bg-slate-800 text-slate-400 border border-slate-700" : "bg-gray-100 text-gray-600 border border-gray-200"
        }`}
      >
        Low
      </span>
    );
  };

  const renderCategoryBadge = (category: string) => {
    const label = (category || "general").replace("_", " ");
    return (
      <span
        className={`inline-flex items-center capitalize text-xs font-medium px-2 py-0.5 rounded-md ${
          isDarkMode ? "bg-slate-800/80 text-slate-300 border border-slate-700" : "bg-slate-100 text-slate-700 border border-slate-200"
        }`}
      >
        {label}
      </span>
    );
  };

  return (
    <div className={isDarkMode ? "dark" : ""} style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif' }}>
      <div
        className={`min-h-screen transition-colors duration-200 ${
          isDarkMode ? "bg-[#0b0d14] text-slate-100" : "bg-[#f8f9fb] text-slate-800"
        }`}
      >
        <div className="flex flex-col lg:flex-row min-h-screen">
          {/* ================= SIDEBAR ================= */}
          <aside
            className={`w-full lg:w-64 shrink-0 transition-all duration-200 border-r ${
              isDarkMode
                ? "bg-[#11141e] border-slate-800/80 text-slate-200"
                : "bg-white border-slate-200/90 text-slate-700"
            }`}
          >
            {/* Sidebar Brand Header */}
            <div className={`p-5 border-b flex items-center justify-between ${isDarkMode ? "border-slate-800/80" : "border-slate-100"}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E01E42] text-white flex items-center justify-center font-black text-sm shadow-md shadow-[#E01E42]/30">
                  PYV
                </div>
                <div>
                  <h2 className={`font-bold text-base tracking-tight leading-none ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                    Customer Care
                  </h2>
                  <p className="text-[11px] font-semibold text-[#E01E42] mt-1 uppercase tracking-wider">
                    Support Operations
                  </p>
                </div>
              </div>

              {/* Mobile hamburger button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`lg:hidden p-2 rounded-xl border ${
                  isDarkMode ? "border-slate-800 text-slate-400 hover:text-white" : "border-slate-200 text-slate-600"
                }`}
              >
                {mobileMenuOpen ? <MdClose className="text-xl" /> : <MdMenu className="text-xl" />}
              </button>
            </div>

            {/* Sidebar Navigation Items */}
            <nav
              className={`p-4 space-y-1.5 ${
                mobileMenuOpen ? "block" : "hidden"
              } lg:block`}
            >
              {/* 1. Dashboard Overview */}
              <button
                type="button"
                onClick={() => handleNavClick("dashboard")}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  navSection === "dashboard"
                    ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/25 font-bold"
                    : isDarkMode
                    ? "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <MdDashboard className="text-lg shrink-0" />
                <span>Dashboard</span>
              </button>

              {/* 2. Unassigned Tickets */}
              <button
                type="button"
                onClick={() => handleNavClick("unassigned")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  navSection === "unassigned"
                    ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/25 font-bold"
                    : isDarkMode
                    ? "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MdHourglassEmpty className={`text-lg shrink-0 ${navSection === "unassigned" ? "text-white" : "text-amber-500"}`} />
                  <span>Unassigned Tickets</span>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    navSection === "unassigned"
                      ? "bg-white/20 text-white"
                      : isDarkMode
                      ? "bg-amber-950 text-amber-300 border border-amber-800"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {stats.unassignedCount ?? stats.awaitingAssignment}
                </span>
              </button>

              {/* 3. Assigned Tickets */}
              <button
                type="button"
                onClick={() => handleNavClick("assigned")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  navSection === "assigned"
                    ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/25 font-bold"
                    : isDarkMode
                    ? "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MdAssignmentInd className={`text-lg shrink-0 ${navSection === "assigned" ? "text-white" : "text-blue-500"}`} />
                  <span>Assigned Tickets</span>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    navSection === "assigned"
                      ? "bg-white/20 text-white"
                      : isDarkMode
                      ? "bg-blue-950 text-blue-300 border border-blue-800"
                      : "bg-blue-50 text-blue-700 border border-blue-200"
                  }`}
                >
                  {stats.myAssignedCount ?? 0}
                </span>
              </button>

              {/* 4. Resolved Tickets */}
              <button
                type="button"
                onClick={() => handleNavClick("resolved")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  navSection === "resolved"
                    ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/25 font-bold"
                    : isDarkMode
                    ? "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MdCheckCircleOutline className={`text-lg shrink-0 ${navSection === "resolved" ? "text-white" : "text-emerald-500"}`} />
                  <span>Resolved Tickets</span>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    navSection === "resolved"
                      ? "bg-white/20 text-white"
                      : isDarkMode
                      ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {stats.myResolvedCount ?? 0}
                </span>
              </button>

              {/* 5. All Accessible Tickets */}
              <button
                type="button"
                onClick={() => handleNavClick("all")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  navSection === "all"
                    ? "bg-[#E01E42] text-white shadow-md shadow-[#E01E42]/25 font-bold"
                    : isDarkMode
                    ? "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <MdConfirmationNumber className="text-lg shrink-0" />
                  <span>All Tickets Queue</span>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    navSection === "all"
                      ? "bg-white/20 text-white"
                      : isDarkMode
                      ? "bg-slate-800 text-slate-300"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {stats.totalTickets}
                </span>
              </button>

              {/* Role Scope Notice */}
              <div
                className={`mt-8 p-3.5 rounded-xl border text-xs ${
                  isDarkMode
                    ? "bg-[#E01E42]/05 border-[#E01E42]/20 text-slate-400"
                    : "bg-[#E01E42]/05 border-[#E01E42]/20 text-slate-600"
                }`}
              >
                <div className="font-bold mb-1 flex items-center gap-1.5 text-[#E01E42]">
                  <MdLock /> Customer Care Scope
                </div>
                <p className="leading-relaxed">
                  Support agents pick eligible unassigned tickets, chat with users in real-time, and resolve assigned customer inquiries.
                </p>
              </div>
            </nav>
          </aside>

          {/* ================= MAIN CONTENT AREA ================= */}
          <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
            {/* Top Navigation Bar */}
            <header
              className={`px-6 py-4 border-b flex items-center justify-between gap-4 transition-colors ${
                isDarkMode ? "bg-slate-900/90 border-slate-800 backdrop-blur-md" : "bg-white border-slate-200/80"
              }`}
            >
              <div>
                <h1 className={`text-xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                  {navSection === "dashboard"
                    ? "Customer Care Dashboard Overview"
                    : navSection === "unassigned"
                    ? "Unassigned Tickets Queue"
                    : navSection === "assigned"
                    ? "My Assigned Tickets"
                    : navSection === "resolved"
                    ? "My Resolved Tickets"
                    : "All Customer Care Support Tickets"}
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Authorized support ticket lifecycle, real-time messaging, and PDF reports
                </p>
              </div>

              {/* Profile & Controls */}
              <div className="flex items-center gap-3">
                {/* Theme Toggle Button */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle Light/Dark Theme"
                  className={`p-2 rounded-xl border transition-all ${
                    isDarkMode
                      ? "bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700"
                      : "bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                  }`}
                  title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
                >
                  {isDarkMode ? <MdLightMode className="text-lg" /> : <MdDarkMode className="text-lg" />}
                </button>

                {/* Refresh button */}
                <button
                  type="button"
                  onClick={fetchCustomerTickets}
                  disabled={loading}
                  className={`p-2 rounded-xl border transition-all ${
                    isDarkMode
                      ? "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700"
                      : "bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                  }`}
                  title="Refresh Data"
                >
                  <MdRefresh className={`text-lg ${loading ? "animate-spin text-[#E01E42]" : ""}`} />
                </button>

                {/* User Info Badge */}
                <div
                  className={`hidden sm:flex items-center gap-3 pl-3 border-l ${
                    isDarkMode ? "border-slate-800" : "border-slate-200"
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-[#E01E42] text-white font-bold flex items-center justify-center text-sm shadow-sm shadow-[#E01E42]/20">
                    {(user as any)?.name ? (user as any).name.charAt(0).toUpperCase() : "C"}
                  </div>
                  <div className="text-left text-xs">
                    <div className={`font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                      {(user as any)?.name || "Customer Care Agent"}
                    </div>
                    <div className="text-[#E01E42] font-bold uppercase tracking-wider text-[10px]">
                      Customer Care
                    </div>
                  </div>
                </div>
              </div>
            </header>

            {/* Main Content Body */}
            <div className="p-6 space-y-6 flex-1">
              {/* Success Notification */}
              {successToast && (
                <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-xl flex items-center justify-between animate-in fade-in">
                  <div className="flex items-center gap-3">
                    <MdCheck className="text-xl text-emerald-600 shrink-0" />
                    <p className="text-sm text-emerald-800 font-medium">{successToast}</p>
                  </div>
                  <button onClick={() => setSuccessToast(null)} className="text-emerald-700 hover:text-emerald-900">
                    <MdClose />
                  </button>
                </div>
              )}

              {/* Warning Notification */}
              {warningToast && (
                <div className="bg-amber-500/10 border-l-4 border-amber-500 p-4 rounded-xl flex items-center justify-between animate-in fade-in">
                  <div className="flex items-center gap-3">
                    <MdLock className="text-xl text-amber-500 shrink-0" />
                    <p className="text-sm text-amber-500 font-medium">{warningToast}</p>
                  </div>
                  <button onClick={() => setWarningToast(null)} className="text-amber-500 hover:text-amber-700">
                    <MdClose />
                  </button>
                </div>
              )}

              {/* Error Notification */}
              {error && (
                <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl flex items-center justify-between animate-in fade-in">
                  <div className="flex items-center gap-3">
                    <MdWarning className="text-xl text-red-500 shrink-0" />
                    <p className="text-sm text-red-700 font-medium">{error}</p>
                  </div>
                  <button
                    onClick={fetchCustomerTickets}
                    className="text-sm font-semibold text-red-700 underline hover:text-red-800"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* ================= PERSISTENT CALL REQUEST BANNER (NO RINGING AUDIO) ================= */}
              {pendingCallRequests.length > 0 && (
                <div className="space-y-3">
                  {pendingCallRequests.map((req) => (
                    <div
                      key={req.callId}
                      className="p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-500/80 shadow-md flex flex-wrap items-center justify-between gap-4 animate-in fade-in"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center text-xl font-bold shadow-sm">
                          <MdPhone />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-amber-950 dark:text-amber-200">
                              User Requested a Voice Call
                            </span>
                            {req.ticketNumber && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/30 text-amber-900 dark:text-amber-300">
                                {req.ticketNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                            Customer <span className="font-semibold">{req.caller?.name || "Customer"}</span>
                            {req.ticketSubject ? ` requested a call on ticket: "${req.ticketSubject}"` : " requested a call on this ticket."}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCallFromBanner(req)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5 cursor-pointer pointer-events-auto"
                        >
                          <MdPhone className="text-base" />
                          <span>Call User</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissCallRequest(req.callId)}
                          className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer pointer-events-auto"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ================= OVERVIEW CARDS ================= */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Unassigned Tickets (Awaiting Assignment) */}
                <div
                  onClick={() => handleNavClick("unassigned")}
                  className={`p-5 rounded-2xl border shadow-xs transition-all cursor-pointer hover:scale-[1.01] ${
                    isDarkMode
                      ? "bg-[#11141e] border-slate-800/80 text-white hover:border-amber-500/50"
                      : "bg-white border-slate-200/90 text-slate-900 hover:border-amber-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-500">
                        Unassigned Tickets
                      </p>
                      <h3 className="text-2xl font-black mt-1 text-amber-500">
                        {loading ? "..." : (stats.unassignedCount ?? stats.awaitingAssignment)}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1">Available to pick & claim</p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center text-2xl shadow-inner">
                      <MdHourglassEmpty />
                    </div>
                  </div>
                </div>

                {/* 2. My Assigned Tickets */}
                <div
                  onClick={() => handleNavClick("assigned")}
                  className={`p-5 rounded-2xl border shadow-xs transition-all cursor-pointer hover:scale-[1.01] ${
                    isDarkMode
                      ? "bg-[#11141e] border-slate-800/80 text-white hover:border-blue-500/50"
                      : "bg-white border-slate-200/90 text-slate-900 hover:border-blue-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-500">
                        Assigned To Me
                      </p>
                      <h3 className="text-2xl font-black mt-1 text-blue-500">
                        {loading ? "..." : (stats.myAssignedCount ?? 0)}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1">In progress & active</p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center text-2xl shadow-inner">
                      <MdAssignmentInd />
                    </div>
                  </div>
                </div>

                {/* 3. My Resolved Tickets */}
                <div
                  onClick={() => handleNavClick("resolved")}
                  className={`p-5 rounded-2xl border shadow-xs transition-all cursor-pointer hover:scale-[1.01] ${
                    isDarkMode
                      ? "bg-[#11141e] border-slate-800/80 text-white hover:border-emerald-500/50"
                      : "bg-white border-slate-200/90 text-slate-900 hover:border-emerald-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                        Resolved By Me
                      </p>
                      <h3 className="text-2xl font-black mt-1 text-emerald-500">
                        {loading ? "..." : (stats.myResolvedCount ?? 0)}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1">Successfully solved</p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center text-2xl shadow-inner">
                      <MdCheckCircleOutline />
                    </div>
                  </div>
                </div>

                {/* 4. Total Platform Tickets */}
                <div
                  onClick={() => handleNavClick("all")}
                  className={`p-5 rounded-2xl border shadow-xs transition-all cursor-pointer hover:scale-[1.01] ${
                    isDarkMode
                      ? "bg-[#11141e] border-slate-800/80 text-white hover:border-[#E01E42]/50"
                      : "bg-white border-slate-200/90 text-slate-900 hover:border-[#E01E42]/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#E01E42]">
                        Platform Total
                      </p>
                      <h3 className="text-2xl font-black mt-1 text-[#E01E42]">
                        {loading ? "..." : stats.totalTickets}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1">Overall ticket volume</p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#E01E42]/10 border border-[#E01E42]/20 text-[#E01E42] flex items-center justify-center text-2xl shadow-inner">
                      <MdConfirmationNumber />
                    </div>
                  </div>
                </div>
              </div>

              {/* ================= SEARCH & FILTER TOOLBAR ================= */}
              <div
                className={`p-4 rounded-2xl border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  isDarkMode
                    ? "bg-[#11141e] border-slate-800/80"
                    : "bg-white border-slate-200/90"
                }`}
              >
                {/* Search Bar */}
                <div className="relative flex-1 max-w-md">
                  <MdSearch
                    className={`absolute left-3 top-3 text-xl ${
                      isDarkMode ? "text-slate-500" : "text-gray-400"
                    }`}
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by Ticket ID (TKT-...), subject, user..."
                    className={`w-full pl-10 pr-4 py-2.5 text-sm rounded-xl outline-none transition border ${
                      isDarkMode
                        ? "bg-[#0c0e14] border-slate-700 text-white placeholder-slate-500 focus:border-[#E01E42] focus:ring-2 focus:ring-[#E01E42]/20"
                        : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400 focus:bg-white focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42]"
                    }`}
                  />
                </div>

                {/* Filters Row */}
                <div className="flex flex-wrap items-center gap-3">
                  {/* Status filter (only for "all" section) */}
                  {navSection === "all" && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-400 uppercase">Status:</span>
                      <select
                        value={statusFilter}
                        onChange={(e) => {
                          setStatusFilter(e.target.value);
                          setPage(1);
                        }}
                        className={`text-xs px-2.5 py-2 rounded-xl outline-none border ${
                          isDarkMode
                            ? "bg-slate-950 border-slate-700 text-slate-200"
                            : "bg-gray-50 border-gray-300 text-gray-700"
                        }`}
                      >
                        <option value="all">All Statuses</option>
                        <option value="open">Open</option>
                        <option value="pending">Pending</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  )}

                  {/* Priority Filter */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-400 uppercase">Priority:</span>
                    <select
                      value={priorityFilter}
                      onChange={(e) => {
                        setPriorityFilter(e.target.value);
                        setPage(1);
                      }}
                      className={`text-xs px-2.5 py-2 rounded-xl outline-none border ${
                        isDarkMode
                          ? "bg-slate-950 border-slate-700 text-slate-200"
                          : "bg-gray-50 border-gray-300 text-gray-700"
                      }`}
                    >
                      <option value="all">All Priorities</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  {/* Category Filter */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-400 uppercase">Category:</span>
                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setPage(1);
                      }}
                      className={`text-xs px-2.5 py-2 rounded-xl outline-none border ${
                        isDarkMode
                          ? "bg-slate-950 border-slate-700 text-slate-200"
                          : "bg-gray-50 border-gray-300 text-gray-700"
                      }`}
                    >
                      <option value="all">All Categories</option>
                      <option value="payment">Payment</option>
                      <option value="booking">Booking</option>
                      <option value="parking_issue">Parking Issue</option>
                      <option value="account">Account</option>
                      <option value="general">General</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* ================= TICKETS TABLE ================= */}
              <div
                className={`rounded-2xl border shadow-xs overflow-hidden transition-colors ${
                  isDarkMode
                    ? "bg-[#11141e] border-slate-800/80"
                    : "bg-white border-slate-200/90"
                }`}
              >
                <div
                  className={`p-4 border-b flex items-center justify-between ${
                    isDarkMode ? "border-slate-800/80" : "border-slate-100"
                  }`}
                >
                  <h2 className={`font-bold text-base ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                    {navSection === "unassigned"
                      ? "Unassigned Tickets"
                      : navSection === "assigned"
                      ? "My Assigned Tickets"
                      : navSection === "resolved"
                      ? "My Resolved Tickets"
                      : "Support Tickets"}
                    <span className="ml-2 text-xs font-normal text-slate-400">
                      ({totalFiltered} {totalFiltered === 1 ? "ticket" : "tickets"} found)
                    </span>
                  </h2>
                </div>

                {loading ? (
                  <div className="py-20 flex flex-col items-center justify-center">
                    <div className="w-12 h-12 border-4 border-[#E01E42]/20 border-t-[#E01E42] rounded-full animate-spin"></div>
                    <p className="mt-4 text-sm text-slate-400">Loading support tickets...</p>
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="py-16 text-center">
                    <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 bg-[#E01E42]/10 text-[#E01E42]">
                      <MdConfirmationNumber className="text-3xl" />
                    </div>
                    <h3 className={`text-base font-bold mb-1 ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                      No Tickets Found
                    </h3>
                    <p className="text-sm text-slate-400 max-w-sm mx-auto mb-4">
                      {searchTerm || priorityFilter !== "all" || categoryFilter !== "all"
                        ? "No tickets match your active filter criteria."
                        : navSection === "unassigned"
                        ? "Great job! All support tickets are currently claimed."
                        : navSection === "assigned"
                        ? "You have no active assigned tickets. Claim one from the unassigned queue!"
                        : navSection === "resolved"
                        ? "You haven't resolved any tickets yet."
                        : "There are currently no tickets in this view."}
                    </p>
                    {(searchTerm || priorityFilter !== "all" || categoryFilter !== "all") && (
                      <button
                        onClick={() => {
                          setSearchTerm("");
                          setPriorityFilter("all");
                          setCategoryFilter("all");
                        }}
                        className="px-4 py-2 text-xs font-bold text-[#E01E42] hover:bg-[#E01E42]/10 rounded-xl border border-[#E01E42]/30 transition"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    {/* Mobile Card List (< md) */}
                    <div className="block md:hidden space-y-3 p-3">
                      {tickets.map((t) => (
                        <div
                          key={t._id}
                          className={`p-4 rounded-2xl border transition-all ${
                            canOpenTicket(t) ? "cursor-pointer" : "cursor-default"
                          } ${
                            isDarkMode
                              ? "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                              : "bg-white border-slate-200/90 shadow-xs hover:border-[#E01E42]/30"
                          }`}
                          onClick={() => {
                            if (canOpenTicket(t)) {
                              handleOpenTicket(t);
                            } else if (t.assignedAgent?.agentId && !isAssignedToCurrentAgent(t)) {
                              setWarningToast(
                                `Ticket is assigned to ${t.assignedAgent.agentName}. Only the assigned agent can open this conversation.`
                              );
                            }
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                            <span className="font-mono text-xs font-bold text-[#E01E42]">
                              {t.ticketNumber || `#${t._id.slice(-6).toUpperCase()}`}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {renderStatusBadge(t.status)}
                              {renderPriorityBadge(t.priority)}
                            </div>
                          </div>

                          <h4
                            className={`font-bold text-sm leading-snug break-words [overflow-wrap:anywhere] mb-2 ${
                              isDarkMode ? "text-slate-100" : "text-slate-900"
                            }`}
                          >
                            {t.subject}
                          </h4>

                          <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100 dark:border-slate-800/80 my-2">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">Reporter</span>
                              <span className={`font-semibold ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>
                                {t.userName || "User"}
                              </span>
                              {t.userPhone && <div className="text-[11px] text-slate-400">{t.userPhone}</div>}
                            </div>
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">Category</span>
                              <div className="mt-0.5">{renderCategoryBadge(t.category)}</div>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                {navSection === "resolved" ? "Resolved Date" : "Created Date"}
                              </span>
                              <span className="text-slate-500 text-[11px]">
                                {navSection === "resolved"
                                  ? (t.resolvedAt ? new Date(t.resolvedAt).toLocaleDateString() : "—")
                                  : (t.createdAt ? new Date(t.createdAt).toLocaleDateString() : "—")}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                {navSection === "resolved" ? "Resolved By" : "Assigned To"}
                              </span>
                              <span className="text-xs font-semibold">
                                {navSection === "resolved" ? (
                                  isResolvedByCurrentAgent(t) ? "You" : (t.resolvedBy?.userName || "Agent")
                                ) : t.assignedAgent?.agentName ? (
                                  isAssignedToCurrentAgent(t) ? "Assigned to You" : t.assignedAgent.agentName
                                ) : (
                                  <span className="text-amber-500 italic">Unassigned</span>
                                )}
                              </span>
                            </div>
                          </div>

                          {navSection === "resolved" && t.resolutionSummary && (
                            <div className="mb-2 text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">Resolution Note</span>
                              <p className="text-slate-700 dark:text-slate-300 break-words [overflow-wrap:anywhere] mt-0.5">
                                {t.resolutionSummary}
                              </p>
                            </div>
                          )}

                          {/* Mobile Action Buttons */}
                          <div
                            className="flex items-center gap-2 pt-1 flex-wrap justify-end"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!t.assignedAgent?.agentId && ["open", "pending"].includes(t.status) && (
                              <button
                                type="button"
                                onClick={() => handleClaimTicket(t)}
                                disabled={claimingTicketId === t._id || Boolean(claimingTicketId)}
                                className="px-3 py-1.5 rounded-xl bg-[#E01E42] hover:bg-[#c91739] text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                              >
                                {claimingTicketId === t._id ? (
                                  <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                ) : (
                                  <MdHourglassEmpty className="text-sm" />
                                )}
                                <span>Pick Ticket</span>
                              </button>
                            )}

                            {canOpenTicket(t) && (
                              <button
                                type="button"
                                onClick={() => handleOpenTicket(t)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#E01E42] flex items-center gap-1"
                              >
                                <MdChat className="text-sm" />
                                <span>Open Chat</span>
                              </button>
                            )}

                            {isAssignedToCurrentAgent(t) && ["open", "pending"].includes(t.status) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleReleaseTicket(t)}
                                  className="px-2.5 py-1.5 rounded-xl border border-amber-300 text-amber-600 text-xs font-bold hover:bg-amber-50"
                                  title="Release ticket"
                                >
                                  Release
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openResolveDialog(t)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 flex items-center gap-1"
                                >
                                  <MdCheck className="text-sm" />
                                  <span>Resolve</span>
                                </button>
                              </>
                            )}

                            {canDownloadTicket(t) && (
                              <button
                                type="button"
                                onClick={() => handleDownloadReport(t)}
                                disabled={downloadingReportId === t._id}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#E01E42]"
                                title="Download Report"
                              >
                                <MdFileDownload className="text-base" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table View (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr
                            className={`text-xs font-semibold uppercase tracking-wider border-b ${
                              isDarkMode
                                ? "bg-slate-950/50 border-slate-800 text-slate-400"
                                : "bg-slate-50 border-slate-200 text-slate-500"
                            }`}
                          >
                            <th className="py-3.5 px-4">Ticket ID</th>
                            <th className="py-3.5 px-4">Subject</th>
                            <th className="py-3.5 px-4">Reporter</th>
                            <th className="py-3.5 px-4">Category</th>
                            <th className="py-3.5 px-4">Priority</th>
                            <th className="py-3.5 px-4">Status</th>
                            {navSection === "resolved" ? (
                              <>
                                <th className="py-3.5 px-4">Resolved By</th>
                                <th className="py-3.5 px-4">Resolved Date</th>
                                <th className="py-3.5 px-4">Resolution Notes</th>
                              </>
                            ) : (
                              <>
                                <th className="py-3.5 px-4">Assigned Agent</th>
                                <th className="py-3.5 px-4">Created Date</th>
                              </>
                            )}
                            <th className="py-3.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody
                          className={`divide-y text-sm ${
                            isDarkMode ? "divide-slate-800/60" : "divide-slate-100"
                          }`}
                        >
                          {tickets.map((t) => (
                            <tr
                              key={t._id}
                              className={`transition-colors ${
                                canOpenTicket(t) ? "cursor-pointer" : "cursor-default"
                              } ${
                                isDarkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                              }`}
                              onClick={() => {
                                if (canOpenTicket(t)) {
                                  handleOpenTicket(t);
                                } else if (t.assignedAgent?.agentId && !isAssignedToCurrentAgent(t)) {
                                  setWarningToast(
                                    `Ticket is assigned to ${t.assignedAgent.agentName}. Only the assigned agent can open this conversation.`
                                  );
                                }
                              }}
                            >
                              {/* Ticket Identifier */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className="font-mono text-xs font-bold text-[#E01E42]">
                                  {t.ticketNumber || `#${t._id.slice(-6).toUpperCase()}`}
                                </span>
                              </td>

                              {/* Subject */}
                              <td className="py-3.5 px-4 max-w-xs">
                                <div
                                  className={`font-semibold break-words [overflow-wrap:anywhere] ${
                                    isDarkMode ? "text-slate-100" : "text-slate-900"
                                  }`}
                                  title={t.subject}
                                >
                                  {t.subject}
                                </div>
                              </td>

                            {/* Reporter */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className={`font-medium ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>
                                {t.userName || "User"}
                              </div>
                              {t.userPhone && (
                                <div className="text-[11px] text-slate-400">{t.userPhone}</div>
                              )}
                            </td>

                            {/* Category */}
                            <td className="py-3.5 px-4 whitespace-nowrap">{renderCategoryBadge(t.category)}</td>

                            {/* Priority */}
                            <td className="py-3.5 px-4 whitespace-nowrap">{renderPriorityBadge(t.priority)}</td>

                            {/* Status */}
                            <td className="py-3.5 px-4 whitespace-nowrap">{renderStatusBadge(t.status)}</td>

                            {/* Resolved View: Resolver, Date, and Notes */}
                            {navSection === "resolved" ? (
                              <>
                                <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                                    <MdCheckCircleOutline className="text-sm" />
                                    {isResolvedByCurrentAgent(t) ? "You" : (t.resolvedBy?.userName || "Agent")}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-400">
                                  {t.resolvedAt ? new Date(t.resolvedAt).toLocaleString() : "—"}
                                </td>
                                <td className="py-3.5 px-4 max-w-xs text-xs">
                                  <div className={`break-words [overflow-wrap:anywhere] ${isDarkMode ? "text-slate-300" : "text-slate-700"}`} title={t.resolutionSummary || ""}>
                                    {t.resolutionSummary || "—"}
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                                  {t.assignedAgent?.agentName ? (
                                    <span
                                      className={`inline-flex items-center gap-1 font-semibold ${
                                        isAssignedToCurrentAgent(t)
                                          ? "text-[#E01E42] font-bold"
                                          : isDarkMode
                                          ? "text-teal-400"
                                          : "text-teal-700"
                                      }`}
                                    >
                                      <MdAssignmentInd className="text-sm" />
                                      {isAssignedToCurrentAgent(t) ? "Assigned to You" : `Assigned to ${t.assignedAgent.agentName}`}
                                    </span>
                                  ) : (
                                    <span className="text-amber-500 italic font-medium">Unassigned</span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-400">
                                  {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : "—"}
                                </td>
                              </>
                            )}

                            {/* Actions Column */}
                            <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Pick Ticket Button (if unassigned) */}
                                {!t.assignedAgent?.agentId && ["open", "pending"].includes(t.status) && (
                                  <button
                                    type="button"
                                    onClick={() => handleClaimTicket(t)}
                                    disabled={claimingTicketId === t._id || Boolean(claimingTicketId)}
                                    className="px-3 py-1.5 rounded-xl bg-[#E01E42] hover:bg-[#c91739] text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                                    title="Claim this unassigned ticket"
                                  >
                                    {claimingTicketId === t._id ? (
                                      <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                    ) : (
                                      <MdHourglassEmpty className="text-sm" />
                                    )}
                                    <span>{claimingTicketId === t._id ? "Claiming..." : "Pick Ticket"}</span>
                                  </button>
                                )}

                                {/* Open Chat / View Details Button */}
                                {canOpenTicket(t) ? (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenTicket(t)}
                                    className={`p-1.5 rounded-lg border transition ${
                                      isDarkMode
                                        ? "border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800"
                                        : "border-slate-200 text-slate-600 hover:text-[#E01E42] hover:border-[#E01E42]/40 hover:bg-[#E01E42]/05"
                                    }`}
                                    title="Open Chat & View Details"
                                  >
                                    <MdChat className="text-base" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    className="p-1.5 rounded-lg border border-slate-700/50 text-slate-500 opacity-40 cursor-not-allowed"
                                    title={`Assigned to ${t.assignedAgent?.agentName || "another agent"}. Only the assigned agent can open this conversation.`}
                                  >
                                    <MdLock className="text-base" />
                                  </button>
                                )}

                                {/* Release Ticket Button (for assigned active tickets) */}
                                {isAssignedToCurrentAgent(t) && ["open", "pending"].includes(t.status) && (
                                  <button
                                    type="button"
                                    onClick={() => handleReleaseTicket(t)}
                                    className={`p-1.5 rounded-lg border transition ${
                                      isDarkMode
                                        ? "border-amber-500/30 text-amber-400 hover:bg-amber-500/10"
                                        : "border-amber-200 text-amber-600 hover:bg-amber-50"
                                    }`}
                                    title="Release ticket back to unassigned queue"
                                  >
                                    <MdLockOpen className="text-base" />
                                  </button>
                                )}

                                {/* Resolve Ticket Button (for assigned active tickets) */}
                                {isAssignedToCurrentAgent(t) && ["open", "pending"].includes(t.status) && (
                                  <button
                                    type="button"
                                    onClick={() => openResolveDialog(t)}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition flex items-center gap-1"
                                    title="Mark ticket as resolved"
                                  >
                                    <MdCheck className="text-sm" />
                                    <span>Resolve</span>
                                  </button>
                                )}

                                {/* Download Report Button */}
                                {canDownloadTicket(t) ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadReport(t)}
                                    disabled={downloadingReportId === t._id}
                                    className={`p-1.5 rounded-lg border transition ${
                                      isDarkMode
                                        ? "border-slate-700 text-[#E01E42] hover:bg-slate-800"
                                        : "border-slate-200 text-[#E01E42] hover:border-[#E01E42]/40 hover:bg-[#E01E42]/05"
                                    } disabled:opacity-40`}
                                    title="Download Ticket Report (PDF)"
                                  >
                                    {downloadingReportId === t._id ? (
                                      <span className="inline-block w-4 h-4 border-2 border-[#E01E42] border-t-transparent rounded-full animate-spin"></span>
                                    ) : (
                                      <MdFileDownload className="text-base" />
                                    )}
                                  </button>
                                ) : ["resolved", "closed"].includes(t.status) ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="p-1.5 rounded-lg border border-slate-700/40 text-slate-500 opacity-30 cursor-not-allowed"
                                    title={`Only ${t.resolvedBy?.userName || "the resolver"} or Super Admin can download this report.`}
                                  >
                                    <MdFileDownload className="text-base" />
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

                {/* Pagination footer */}
                {totalPages > 1 && (
                  <div
                    className={`p-4 border-t flex items-center justify-between text-sm ${
                      isDarkMode ? "border-slate-800 text-slate-400" : "border-slate-100 text-slate-500"
                    }`}
                  >
                    <span className="text-xs">
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 transition ${
                          isDarkMode
                            ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <MdArrowBack /> Previous
                      </button>
                      <button
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 transition ${
                          isDarkMode
                            ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        Next <MdArrowForward />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </main>
        </div>

        {/* ================= TICKET DETAILS & SUPPORT CHAT MODAL ================= */}
        {selectedTicket && (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-50 animate-in fade-in duration-150">
            <div
              className={`rounded-2xl shadow-2xl max-w-3xl w-full flex flex-col max-h-[92vh] overflow-hidden border transition-colors ${
                isDarkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-900"
              }`}
            >
              {/* Modal Header */}
              <div
                className={`px-6 py-4 border-b flex items-center justify-between shrink-0 ${
                  isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E01E42]/10 border border-[#E01E42]/20 text-[#E01E42] flex items-center justify-center font-mono font-bold text-xs">
                    {selectedTicket.ticketNumber ? selectedTicket.ticketNumber.slice(-5) : `#${selectedTicket._id.slice(-4)}`}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base leading-none">
                        {selectedTicket.ticketNumber || `Ticket #${selectedTicket._id}`}
                      </h3>
                      {renderStatusBadge(selectedTicket.status)}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate max-w-md">
                      {selectedTicket.subject}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Download Report Button in modal */}
                  {["resolved", "closed"].includes(selectedTicket.status) && (
                    canDownloadTicket(selectedTicket) ? (
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(selectedTicket)}
                        disabled={downloadingReportId === selectedTicket._id}
                        className="px-3 py-1.5 rounded-xl border border-[#E01E42]/30 text-[#E01E42] hover:bg-[#E01E42]/10 font-bold text-xs transition flex items-center gap-1.5 disabled:opacity-40"
                        title="Download Readable PDF Ticket Report"
                      >
                        {downloadingReportId === selectedTicket._id ? (
                          <span className="inline-block w-3 h-3 border-2 border-[#E01E42] border-t-transparent rounded-full animate-spin"></span>
                        ) : (
                          <MdFileDownload className="text-sm" />
                        )}
                        <span>Download Report</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="px-3 py-1.5 rounded-xl border border-slate-700/40 text-slate-500 opacity-40 cursor-not-allowed font-bold text-xs flex items-center gap-1.5"
                        title={`Only ${selectedTicket.resolvedBy?.userName || "the resolver"} or Super Admin can download this report.`}
                      >
                        <MdFileDownload className="text-sm" />
                        <span>Download Report</span>
                      </button>
                    )
                  )}

                  {/* Release Ticket Button inside modal */}
                  {isAssignedToCurrentAgent(selectedTicket) && ["open", "pending"].includes(selectedTicket.status) && (
                    <button
                      type="button"
                      onClick={() => handleReleaseTicket(selectedTicket)}
                      className="px-3 py-1.5 rounded-xl border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 font-bold text-xs transition flex items-center gap-1"
                      title="Release ticket back to unassigned queue"
                    >
                      <MdLockOpen className="text-sm" />
                      <span>Release</span>
                    </button>
                  )}

                  {/* Resolve Ticket Button inside modal */}
                  {isAssignedToCurrentAgent(selectedTicket) && ["open", "pending"].includes(selectedTicket.status) && (
                    <button
                      type="button"
                      onClick={() => openResolveDialog(selectedTicket)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1"
                    >
                      <MdCheck className="text-sm" />
                      <span>Resolve</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <MdClose className="text-xl" />
                  </button>
                </div>
              </div>

              {/* Modal Body: Split into Details Accordion & Live Chat */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Key Details Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className={`p-3 rounded-xl border ${isDarkMode ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
                    <span className="text-slate-400 font-semibold uppercase block mb-1">Reporter</span>
                    <span className="font-bold block truncate">{selectedTicket.userName || "Customer"}</span>
                    {selectedTicket.userPhone && (
                      <span className="text-slate-400 text-[11px] block">{selectedTicket.userPhone}</span>
                    )}
                  </div>

                  <div className={`p-3 rounded-xl border ${isDarkMode ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
                    <span className="text-slate-400 font-semibold uppercase block mb-1">Priority / Category</span>
                    <div className="flex items-center gap-1 mt-0.5">
                      {renderPriorityBadge(selectedTicket.priority)}
                      {renderCategoryBadge(selectedTicket.category)}
                    </div>
                  </div>

                  <div className={`p-3 rounded-xl border ${isDarkMode ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
                    <span className="text-slate-400 font-semibold uppercase block mb-1">Assigned Agent</span>
                    {selectedTicket.assignedAgent?.agentName ? (
                      <span className="font-bold text-teal-500 block truncate">
                        {isAssignedToCurrentAgent(selectedTicket) ? "You (Assigned)" : selectedTicket.assignedAgent.agentName}
                      </span>
                    ) : (
                      <span className="text-amber-500 italic block">Unassigned</span>
                    )}
                  </div>

                  <div className={`p-3 rounded-xl border ${isDarkMode ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
                    <span className="text-slate-400 font-semibold uppercase block mb-1">Created Date</span>
                    <span className="text-slate-300 block">
                      {selectedTicket.createdAt ? new Date(selectedTicket.createdAt).toLocaleString() : "—"}
                    </span>
                  </div>
                </div>

                {/* Linked context if available */}
                {selectedTicket.metadata && Object.keys(selectedTicket.metadata).length > 0 && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center gap-4 ${
                      isDarkMode ? "bg-slate-950/60 border-slate-800 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    {selectedTicket.metadata.bookingId && (
                      <div>
                        <span className="font-semibold text-slate-400">Booking: </span>
                        <span className="font-mono font-bold text-[#E01E42]">{selectedTicket.metadata.bookingId}</span>
                      </div>
                    )}
                    {selectedTicket.metadata.sellerName && (
                      <div>
                        <span className="font-semibold text-slate-400">Host: </span>
                        <span>{selectedTicket.metadata.sellerName}</span>
                      </div>
                    )}
                    {selectedTicket.metadata.captainName && (
                      <div>
                        <span className="font-semibold text-slate-400">Captain: </span>
                        <span>{selectedTicket.metadata.captainName}</span>
                      </div>
                    )}
                    {selectedTicket.resolvedAt && (
                      <div>
                        <span className="font-semibold text-slate-400">Resolved: </span>
                        <span className="text-emerald-500 font-bold">{new Date(selectedTicket.resolvedAt).toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* If unassigned, show prominent Pick Ticket CTA inside modal */}
                {!selectedTicket.assignedAgent?.agentId && ["open", "pending"].includes(selectedTicket.status) && (
                  <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-amber-500">This ticket has not been claimed yet</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Pick this ticket to assign it to yourself and start replying to the customer.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleClaimTicket(selectedTicket)}
                      disabled={claimingTicketId === selectedTicket._id || Boolean(claimingTicketId)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {claimingTicketId === selectedTicket._id ? (
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        <MdHourglassEmpty className="text-base" />
                      )}
                      <span>{claimingTicketId === selectedTicket._id ? "Claiming..." : "Pick Ticket Now"}</span>
                    </button>
                  </div>
                )}

                {/* Resolution summary if resolved */}
                {selectedTicket.status === "resolved" && (
                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300">
                    <span className="font-bold block uppercase tracking-wider text-emerald-400 mb-1">
                      Resolution Summary
                    </span>
                    <p className="text-sm text-emerald-100">
                      {selectedTicket.resolutionSummary || "Ticket marked as resolved by Customer Care agent."}
                    </p>
                    {selectedTicket.resolvedBy?.userName && (
                      <span className="block text-[11px] text-emerald-400 mt-1">
                        Resolved by: {selectedTicket.resolvedBy.userName} on {new Date(selectedTicket.resolvedAt || "").toLocaleString()}
                      </span>
                    )}
                  </div>
                )}

                {/* ================= LIVE CHAT SECTION ================= */}
                <div
                  className={`border rounded-2xl overflow-hidden flex flex-col ${
                    isDarkMode ? "bg-slate-950/80 border-slate-800" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div
                    className={`px-4 py-2.5 border-b flex items-center justify-between text-xs font-bold ${
                      isDarkMode ? "bg-slate-900 border-slate-800 text-slate-300" : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <MdChat className="text-base text-[#E01E42]" />
                      <span>Live Support Conversation</span>
                    </div>
                    <span className="text-[11px] font-normal text-slate-400">
                      {chatMessages.length} messages
                    </span>
                  </div>

                  {/* Messages Feed */}
                  <div className="p-4 space-y-3 h-72 overflow-y-auto">
                    {chatLoading ? (
                      <div className="py-12 text-center text-xs text-slate-400">Loading conversation history...</div>
                    ) : chatMessages.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-400">
                        No messages yet in this ticket conversation.
                      </div>
                    ) : (
                      chatMessages.map((msg, index) => {
                        const isAgentMsg = msg.senderRole === "agent";
                        const isCurrentUser = msg.senderId === currentUserId;

                        return (
                          <div
                            key={msg._id || index}
                            className={`flex flex-col ${isAgentMsg ? "items-end" : "items-start"}`}
                          >
                            <div className="text-[10px] text-slate-400 mb-0.5 px-1">
                              {msg.senderName} ({msg.senderRole === "agent" ? (isCurrentUser ? "You" : "Agent") : msg.senderRole})
                              <span className="ml-1.5">{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <div
                              className={`max-w-md px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                                isAgentMsg
                                  ? "bg-[#E01E42] text-white rounded-br-xs"
                                  : isDarkMode
                                  ? "bg-slate-800 text-slate-100 rounded-bl-xs border border-slate-700"
                                  : "bg-white text-slate-900 rounded-bl-xs border border-slate-200"
                              }`}
                            >
                              {msg.message}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatBottomRef} />
                  </div>

                  {/* Sticky Action Controls & Input Bar */}
                  <div className={`border-t flex flex-col ${isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`}>
                    {/* Sticky Call Control & End Chat / Resolve Action Row */}
                    {selectedTicket.status !== "closed" && (
                      <div className="p-3 pb-2 flex flex-col gap-2 bg-slate-100/60 dark:bg-slate-950/40 border-b border-slate-200/60 dark:border-slate-800/60">
                        <WebRTCCallControl
                          ticket={selectedTicket}
                          socket={activeSocket || socketRef.current}
                          currentUser={user}
                          isAgent={true}
                        />

                        {isAssignedToCurrentAgent(selectedTicket) && (
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setResolvingTicket(selectedTicket);
                                setShowResolveModal(true);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs hover:bg-emerald-600/25 transition flex items-center gap-1.5 cursor-pointer pointer-events-auto"
                            >
                              <MdCheckCircleOutline className="text-sm" />
                              <span>Resolve Ticket / End Chat</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Chat Input Bar */}
                    {selectedTicket.status === "closed" ? (
                      <div className="p-3 text-center text-xs text-slate-400 bg-slate-900/50">
                        This ticket is closed. New replies are disabled.
                      </div>
                    ) : !isAssignedToCurrentAgent(selectedTicket) && selectedTicket.assignedAgent?.agentId ? (
                      <div className="p-3 text-center text-xs text-slate-400 bg-slate-900/50">
                        This ticket is assigned to {selectedTicket.assignedAgent.agentName}. Only the assigned agent can reply.
                      </div>
                    ) : !selectedTicket.assignedAgent?.agentId ? (
                      <div className="p-3 text-center text-xs text-slate-400 bg-slate-900/50">
                        Pick this ticket to enable replies.
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSendMessage}
                        className="p-2.5 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={messageInput}
                          onChange={(e) => setMessageInput(e.target.value)}
                          placeholder="Type reply to user..."
                          className={`flex-1 px-3.5 py-2 text-xs rounded-xl outline-none border transition ${
                            isDarkMode
                              ? "bg-slate-950 border-slate-700 text-white placeholder-slate-500 focus:border-[#E01E42]"
                              : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#E01E42]"
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={!messageInput.trim() || sendingMessage}
                          className="px-4 py-2 rounded-xl bg-[#E01E42] hover:bg-[#c91739] text-white font-bold text-xs shadow-xs transition flex items-center gap-1 disabled:opacity-40 cursor-pointer pointer-events-auto"
                        >
                          {sendingMessage ? (
                            <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                          ) : (
                            <MdSend />
                          )}
                          <span>Send</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div
                className={`px-6 py-3.5 border-t flex items-center justify-between shrink-0 ${
                  isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-100"
                }`}
              >
                <div className="text-[11px] text-slate-400 font-mono">
                  Ticket ID: {selectedTicket.ticketNumber || selectedTicket._id}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-sm"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= RESOLVE TICKET MODAL ================= */}
        {showResolveModal && resolvingTicket && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-[60] animate-in fade-in duration-150">
            <div
              className={`rounded-2xl shadow-2xl max-w-md w-full p-6 border transition-colors ${
                isDarkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-900"
              }`}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center text-xl">
                  <MdCheckCircleOutline />
                </div>
                <div>
                  <h3 className="font-bold text-base">Resolve Support Ticket</h3>
                  <p className="text-xs text-slate-400">
                    {resolvingTicket.ticketNumber || `#${resolvingTicket._id.slice(-6)}`}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Marking this ticket as resolved confirms the issue has been addressed with the user. The resolution status will be visible to the user immediately.
              </p>

              <div className="space-y-2 mb-5">
                <label className="text-xs font-semibold text-slate-300 block">
                  Resolution Note / Action Summary:
                </label>
                <textarea
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Describe how the issue was resolved (e.g., Gate barrier opened, refund processed, captain assisted)..."
                  rows={3}
                  className={`w-full p-3 text-xs rounded-xl outline-none border transition ${
                    isDarkMode
                      ? "bg-slate-950 border-slate-700 text-white placeholder-slate-500 focus:border-emerald-500"
                      : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white focus:border-emerald-500"
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowResolveModal(false)}
                  disabled={resolvingLoading}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-400 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResolve}
                  disabled={resolvingLoading}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {resolvingLoading ? (
                    <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  ) : (
                    <MdCheck className="text-base" />
                  )}
                  <span>Confirm Resolution</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
