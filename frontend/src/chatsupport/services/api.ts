import axios, { AxiosInstance, AxiosResponse, AxiosError } from "axios";
import { attachAuthRefreshInterceptor, setAuthHeader } from "../../utils/authRefresh";

// ── Types ─────────────────────────────────────────────────────────────────────

export type TicketStatus = "open" | "pending" | "resolved" | "closed";
export type TicketCategory = "payment" | "booking" | "parking_issue" | "account" | "general";

export interface AssignedAgent { agentId?: string; agentName?: string }

export interface TicketRating {
  score: number;
  feedback?: string;
  ratedAt?: string;
  agentId?: string;
}

export interface Ticket {
  _id: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  createdAt?: string;
  assignedAgent?: AssignedAgent;
  rating?: TicketRating | null;
  metadata?: Record<string, any>;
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

  rate: (ticketId: string, score: number, feedback?: string): Promise<{ success: boolean; message: string; rating: TicketRating }> =>
    supportApi.post(`/tickets/${ticketId}/rate`, { score, feedback }),

  getAgentRatingStats: (agentId: string): Promise<{ success: boolean; data: { agentId: string; averageRating: number; totalRatings: number } }> =>
    supportApi.get(`/tickets/agent/${agentId}/rating-stats`),

  getAgentStats: (agentId: string): Promise<{ success: boolean; data: { agentId: string; ticketsResolved: number; averageRating: number; totalRatings: number } }> =>
    supportApi.get(`/tickets/agent/${agentId}/stats`),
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

  // WebRTC Voice Calling
  getIceServers: (): Promise<{ success: boolean; iceServers: RTCIceServer[] }> =>
    supportApi.get("/voice/ice-servers"),

  requestCall: (ticketId: string): Promise<{ success: boolean; session: any }> =>
    supportApi.post("/voice/webrtc/request", { ticketId }),

  agentCallUser: (ticketId: string): Promise<{ success: boolean; session: any }> =>
    supportApi.post("/voice/webrtc/agent-call", { ticketId }),

  callAction: (callId: string, action: "accept" | "decline" | "cancel" | "end"): Promise<{ success: boolean; session: any }> =>
    supportApi.post("/voice/webrtc/action", { callId, action }),

  getActiveCall: (ticketId: string): Promise<{ success: boolean; call: any }> =>
    supportApi.get(`/voice/webrtc/active/${ticketId}`),

  getPendingRequests: (): Promise<{ success: boolean; requests: any[] }> =>
    supportApi.get("/voice/webrtc/pending-requests"),
};

// ── AI Support Configuration ──────────────────────────────────────────────────

export interface AiSupportTopicItem {
  _id: string;
  topicId: string;
  title: string;
  category: "payment" | "booking" | "parking_issue" | "account" | "general";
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

export const aiSupportApi = {
  // Public user-facing endpoint
  getPublicTopics: (): Promise<{ success: boolean; data: AiSupportTopicItem[]; topics: AiSupportTopicItem[] }> =>
    supportApi.get("/ai-support/topics"),

  // Super Admin management endpoints
  getAdminTopics: (params?: { category?: string; search?: string }): Promise<{ success: boolean; data: AiSupportTopicItem[]; topics: AiSupportTopicItem[]; total: number }> =>
    supportApi.get("/ai-support/admin/topics", { params }),

  getTopic: (id: string): Promise<{ success: boolean; data: AiSupportTopicItem }> =>
    supportApi.get(`/ai-support/admin/topics/${id}`),

  createTopic: (data: Partial<AiSupportTopicItem>): Promise<{ success: boolean; message: string; data: AiSupportTopicItem; topic: AiSupportTopicItem }> =>
    supportApi.post("/ai-support/admin/topics", data),

  updateTopic: (id: string, data: Partial<AiSupportTopicItem>): Promise<{ success: boolean; message: string; data: AiSupportTopicItem; topic: AiSupportTopicItem }> =>
    supportApi.put(`/ai-support/admin/topics/${id}`, data),

  toggleTopic: (id: string): Promise<{ success: boolean; message: string; data: AiSupportTopicItem; topic: AiSupportTopicItem }> =>
    supportApi.patch(`/ai-support/admin/topics/${id}/toggle`),

  deleteTopic: (id: string): Promise<{ success: boolean; message: string; data: AiSupportTopicItem; topic: AiSupportTopicItem }> =>
    supportApi.delete(`/ai-support/admin/topics/${id}`),
};

export default supportApi;

