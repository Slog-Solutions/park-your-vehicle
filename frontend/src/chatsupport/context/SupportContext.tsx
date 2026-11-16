import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  ReactNode,
} from "react";
import { ticketApi } from "../services/api";
import { getSocket } from "../services/socket";
import { useAuth } from "../../context/AuthContext";
import type { Socket } from "socket.io-client";

// ── Types ─────────────────────────────────────────────────────────────────────

type TicketStatus = "open" | "pending" | "resolved" | "closed";
type TicketCategory = "payment" | "booking" | "parking_issue" | "account" | "general";

interface AssignedAgent {
  agentId?: string;
  agentName?: string;
}

export interface Ticket {
  _id: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  createdAt?: string;
  assignedAgent?: AssignedAgent;
  metadata?: Record<string, any>;
}

interface SupportContextType {
  user: any;
  tickets: Ticket[];
  activeTicket: Ticket | null;
  socket: Socket | null;
  loading: boolean;
  isWidgetOpen: boolean;
  loadTickets: () => Promise<void>;
  createTicket: (data: Partial<Ticket> & { supportSessionId?: string; metadata?: Record<string, any> }) => Promise<Ticket>;
  openTicket: (ticket: Ticket) => void;
  closeTicket: () => void;
  openWidget: () => void;
  closeWidget: () => void;
}

interface SupportProviderProps { children: ReactNode; }

// ── Context ───────────────────────────────────────────────────────────────────

const SupportContext = createContext<SupportContextType | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────

export const SupportProvider: React.FC<SupportProviderProps> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const resolvedUserId = user?.id || user?._id;

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [loading, setLoading] = useState(false);
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);

  // Keep a ref so event handlers always see the latest value without stale closures
  const resolvedUserIdRef = useRef(resolvedUserId);
  useEffect(() => { resolvedUserIdRef.current = resolvedUserId; }, [resolvedUserId]);

  const openWidget  = useCallback(() => setIsWidgetOpen(true), []);
  const closeWidget = useCallback(() => setIsWidgetOpen(false), []);
  const openTicket  = useCallback((ticket: Ticket) => setActiveTicket(ticket), []);
  const closeTicket = useCallback(() => setActiveTicket(null), []);

  // ── Load Tickets ─────────────────────────────────────────────────────────
  const loadTickets = useCallback(async () => {
    if (!resolvedUserIdRef.current) return;
    try {
      setLoading(true);
      const res = await ticketApi.list();
      setTickets(res?.tickets || []);
    } catch (error) {
      console.error("[SupportCtx] Failed to load tickets", error);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Create Ticket ────────────────────────────────────────────────────────
  const createTicket = useCallback(
    async (data: Partial<Ticket> & { supportSessionId?: string; metadata?: Record<string, any> }): Promise<Ticket> => {
      const res = await ticketApi.create(data);
      setTickets((prev) => [res.ticket, ...prev]);
      return res.ticket;
    },
    []
  );

  // ── Socket: Init once, re-init only if userId changes ───────────────────
  useEffect(() => {
    // Initialize socket with current user regardless of auth state
    // (socket.ts singleton ensures only one connection)
    const s = getSocket({
      id: resolvedUserId,
      _id: resolvedUserId,
      role: user?.role || "buyer",
      name: user?.name || "User",
      token: localStorage.getItem("token") || "",
    });

    setSocket(s as any);

    if (resolvedUserId) {
      // Join user-specific room for personal broadcast messages
      s.emit("join-user", resolvedUserId);
      loadTickets();
    }

    const handleConnect = () => {
      console.log("[SupportCtx] Socket reconnected, re-joining user room:", resolvedUserIdRef.current);
      if (resolvedUserIdRef.current) {
        s.emit("join-user", resolvedUserIdRef.current);
      }
    };

    const handleTicketClosed = ({ ticketId, status = "closed" }: { ticketId: string; status?: TicketStatus }) => {
      setTickets((prev) =>
        prev.map((t) => String(t._id) === String(ticketId) ? { ...t, status: status as TicketStatus } : t)
      );
      setActiveTicket((prev) =>
        prev && String(prev._id) === String(ticketId) ? { ...prev, status: status as TicketStatus } : prev
      );
    };

    const handleTicketUpdate = () => { loadTickets(); };

    const handleAgentAssigned = ({ ticketId, ticket, agentName }: any) => {
      setTickets((prev) =>
        prev.map((t) =>
          String(t._id) === String(ticketId)
            ? { ...t, ...(ticket || {}), assignedAgent: ticket?.assignedAgent || (agentName ? { agentName } : t.assignedAgent) }
            : t
        )
      );
      setActiveTicket((prev) =>
        prev && String(prev._id) === String(ticketId)
          ? { ...prev, ...(ticket || {}), assignedAgent: ticket?.assignedAgent || (agentName ? { agentName } : prev.assignedAgent) }
          : prev
      );
      loadTickets();
    };

    s.on("connect",              handleConnect);
    s.on("ticket_closed",        handleTicketClosed);
    s.on("ticket_status_change", handleTicketClosed);
    s.on("agent_assigned",       handleAgentAssigned);
    s.on("new_buyer_ticket",     handleTicketUpdate);
    s.on("new_user_ticket",      handleTicketUpdate);

    return () => {
      s.off("connect",              handleConnect);
      s.off("ticket_closed",        handleTicketClosed);
      s.off("ticket_status_change", handleTicketClosed);
      s.off("agent_assigned",       handleAgentAssigned);
      s.off("new_buyer_ticket",     handleTicketUpdate);
      s.off("new_user_ticket",      handleTicketUpdate);
      // Do NOT disconnect here — socket must stay alive across ticket switches
    };
  }, [resolvedUserId]); // Only re-run if userId changes (login/logout)

  // ── Context Value ────────────────────────────────────────────────────────

  return (
    <SupportContext.Provider
      value={{
        user,
        tickets,
        activeTicket,
        socket,
        loading,
        loadTickets,
        createTicket,
        openTicket,
        closeTicket,
        isWidgetOpen,
        openWidget,
        closeWidget,
      }}
    >
      {children}
    </SupportContext.Provider>
  );
};

// ── Hook ──────────────────────────────────────────────────────────────────────

export const useSupport = (): SupportContextType => {
  const context = useContext(SupportContext);
  if (!context) throw new Error("useSupport must be used within SupportProvider");
  return context;
};
