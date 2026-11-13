import axios, { AxiosInstance, AxiosResponse, AxiosError } from "axios";
import { attachAuthRefreshInterceptor, setAuthHeader } from "../../utils/authRefresh";

// ── Types ─────────────────────────────────────────────────────────────────────

export type TicketStatus = "open" | "pending" | "resolved" | "closed";
export type TicketCategory = "payment" | "booking" | "parking_issue" | "account" | "general";

export interface AssignedAgent { agentId?: string; agentName?: string }

export interface Ticket {
  _id: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  createdAt?: string;
  assignedAgent?: AssignedAgent;
}

export interface Message {
  _id: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "system";
  message: string;
  createdAt?: string;
}

export interface SupportSession {
  _id: string;
  status: "ai_active" | "ticket_prompted" | "ticket_created" | "closed";
  linkedTicketId?: string | null;
}

interface TicketListResponse   { tickets: Ticket[] }
interface TicketResponse       { ticket: Ticket }
interface ChatMessagesResponse { messages: Message[] }
interface ChatMessageResponse  { message: Message; aiMessage?: Message }
interface SupportSessionResponse { session: SupportSession }
interface SupportSessionMessagesResponse {
  session: SupportSession;
  messages: Message[];
}
interface SupportSessionChatResponse {
  session: SupportSession;
  message: Message;
  aiMessage: Message;
  systemMessage?: Message | null;
  showTicketOption?: boolean;
  suggestedSubject?: string;
}

// ── Dedicated axios instance pointing to local backend ────────────────────────
// Uses VITE_BASE_URL (same as SupportBot / utils/api) so requests reach the
// local backend instead of going through the Vite proxy to production.

const supportApi: AxiosInstance = axios.create({
  baseURL: `${import.meta.env.VITE_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '')}/api`,
  withCredentials: true,
});

// Attach auth token from localStorage
supportApi.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) setAuthHeader(config, token);
  return config;
});

// Refresh expired 15m access tokens before unwrapping/rejecting
attachAuthRefreshInterceptor(supportApi);

// Unwrap response.data so callers get the payload directly
supportApi.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error: AxiosError<any>) => Promise.reject(error.response?.data || error)
);

// ── Tickets ───────────────────────────────────────────────────────────────────

export const ticketApi = {
  create: (data: Partial<Ticket> & { supportSessionId?: string; metadata?: Record<string, any> }): Promise<TicketResponse> =>
    supportApi.post("/tickets", data),

  list: (params?: Record<string, string | number>): Promise<TicketListResponse> =>
    supportApi.get("/tickets", { params }),

  get: (id: string): Promise<TicketResponse> =>
    supportApi.get(`/tickets/${id}`),

  updateStatus: (id: string, status: TicketStatus): Promise<TicketResponse> =>
    supportApi.patch(`/tickets/${id}/status`, { status }),

  assignAgent: (id: string, data: Record<string, any>): Promise<TicketResponse> =>
    supportApi.patch(`/tickets/${id}/assign`, data),

  agentQueue: (params?: Record<string, string | number>): Promise<TicketListResponse> =>
    supportApi.get("/tickets/agent/queue", { params }),

  // Seller-specific: tickets raised by buyers who booked their parking space
  sellerQueue: (params?: Record<string, string | number>): Promise<TicketListResponse> =>
    supportApi.get("/tickets/seller/my-tickets", { params }),

  // Captain-specific: tickets routed to a captain by their pincode area
  captainQueue: (params?: Record<string, string | number>): Promise<TicketListResponse> =>
    supportApi.get("/tickets/captain/my-tickets", { params }),
};

export const supportSessionApi = {
  create: (data?: { source?: string }): Promise<SupportSessionResponse> =>
    supportApi.post("/support/sessions", data || {}),

  getMessages: (sessionId: string): Promise<SupportSessionMessagesResponse> =>
    supportApi.get(`/support/sessions/${sessionId}/messages`),

  sendMessage: (sessionId: string, message: string): Promise<SupportSessionChatResponse> =>
    supportApi.post(`/support/sessions/${sessionId}/messages`, { message }),

  // Backend controller ignores the :type param and always returns all three sections
  getSupportContext: () =>
    supportApi.get(`/support/context/booking`),
};

// ── Chat ──────────────────────────────────────────────────────────────────────

export const chatApi = {
  getMessages: (ticketId: string, params?: Record<string, string | number>): Promise<ChatMessagesResponse> =>
    supportApi.get(`/chat/${ticketId}/messages`, { params }),

  sendMessage: (ticketId: string, message: string): Promise<ChatMessageResponse> =>
    supportApi.post(`/chat/${ticketId}/messages`, { message }),

  markRead: (ticketId: string): Promise<any> =>
    supportApi.patch(`/chat/${ticketId}/read`),
};

// ── Voice ─────────────────────────────────────────────────────────────────────

export const voiceApi = {
  initiateCall: (ticketId: string): Promise<any> =>
    supportApi.post("/voice/initiate", { ticketId }),

  getSession: (id: string): Promise<any> =>
    supportApi.get(`/voice/session/${id}`),

  getTicketCalls: (ticketId: string): Promise<any> =>
    supportApi.get(`/voice/ticket/${ticketId}`),
};

export default supportApi;
