import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { ticketApi } from "../services/api";
import { getSocket } from "../services/socket";
import { useAuth } from "../../context/AuthContext";

// import { getSocket } from "../services/socket";
// import { ticketApi } from "../services/api";
// import { useAuth } from "./AuthContext";

// ── Types ────────────────────────────────────────────────────────────────────

type TicketStatus =
  | "open"
  | "pending"
  | "resolved"
  | "closed";

type TicketCategory =
  | "payment"
  | "booking"
  | "parking_issue"
  | "account"
  | "general";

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
}

interface SupportContextType {
  user: any;
  tickets: Ticket[];
  activeTicket: Ticket | null;
  socket: any;
  loading: boolean;
  isWidgetOpen: boolean;

  loadTickets: () => Promise<void>;

  createTicket: (
    data: Partial<Ticket> & { supportSessionId?: string; metadata?: Record<string, any> }
  ) => Promise<Ticket>;

  openTicket: (ticket: Ticket) => void;

  closeTicket: () => void;

  openWidget: () => void;
  closeWidget: () => void;
}

interface SupportProviderProps {
  children: ReactNode;
}

// ── Context ──────────────────────────────────────────────────────────────────

const SupportContext =
  createContext<SupportContextType | null>(
    null
  );

// ── Provider ─────────────────────────────────────────────────────────────────

export const SupportProvider: React.FC<
  SupportProviderProps
> = ({ children }) => {
  // Get logged-in user from AuthContext
  const { user, isAuthenticated } = useAuth();
  const resolvedUserId = user?.id || user?._id;

  const [tickets, setTickets] = useState<Ticket[]>(
    []
  );

  const [activeTicket, setActiveTicket] =
    useState<Ticket | null>(null);

  const [socket, setSocket] = useState<any>(
    null
  );

  const [loading, setLoading] =
    useState<boolean>(false);

  const [isWidgetOpen, setIsWidgetOpen] =
    useState<boolean>(false);

  const openWidget = useCallback(() => setIsWidgetOpen(true), []);
  const closeWidget = useCallback(() => setIsWidgetOpen(false), []);

  // ── Load Tickets ────────────────────────────────────────────────────────

  const loadTickets = useCallback(
    async (): Promise<void> => {
      try {
        setLoading(true);

        const res = await ticketApi.list();

        setTickets(res?.tickets || []);
      } catch (error) {
        console.error(
          "Failed to load tickets",
          error
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // ── Create Ticket ───────────────────────────────────────────────────────

  const createTicket = useCallback(
    async (
      data: Partial<Ticket> & { supportSessionId?: string; metadata?: Record<string, any> }
    ): Promise<Ticket> => {
      const res = await ticketApi.create(data);

      setTickets((prev) => [
        res.ticket,
        ...prev,
      ]);

      return res.ticket;
    },
    []
  );

  // ── Open / Close Ticket ────────────────────────────────────────────────

  const openTicket = useCallback(
    (ticket: Ticket): void => {
      setActiveTicket(ticket);
    },
    []
  );

  const closeTicket = useCallback((): void => {
    setActiveTicket(null);
  }, []);

  // ── Socket Init ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (!isAuthenticated || !resolvedUserId) return;

    const s = getSocket({ ...user, id: resolvedUserId });
    setSocket(s);
    loadTickets();

    // Do NOT disconnect on cleanup — disconnecting removes the socket from all
    // ticket rooms, so any message sent by a captain/seller while the effect
    // re-runs (e.g. React StrictMode) would be missed.
    // The socket is cleaned up only on explicit logout / page unload.
    // Listen for real-time ticket closure / status changes
    const handleTicketClosed = ({ ticketId, status = "closed" }: { ticketId: string; status?: TicketStatus }) => {
      setTickets((prev) =>
        prev.map((t) => (String(t._id) === String(ticketId) ? { ...t, status: status as TicketStatus } : t))
      );
      setActiveTicket((prev) =>
        prev && String(prev._id) === String(ticketId) ? { ...prev, status: status as TicketStatus } : prev
      );
    };

    s.on("ticket_closed", handleTicketClosed);
    s.on("ticket_status_change", handleTicketClosed);

    return () => {
      s.off("ticket_closed", handleTicketClosed);
      s.off("ticket_status_change", handleTicketClosed);
    };
  }, [resolvedUserId, isAuthenticated, loadTickets]);

  // ── Context Value ───────────────────────────────────────────────────────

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

// ── Hook ─────────────────────────────────────────────────────────────────────

export const useSupport =
  (): SupportContextType => {
    const context = useContext(
      SupportContext
    );

    if (!context) {
      throw new Error(
        "useSupport must be used within SupportProvider"
      );
    }

    return context;
  };
