import { useState, useEffect, useRef, useCallback } from "react";
import { chatApi } from "../services/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface User { id?: string; _id?: string; name?: string }
interface Ticket { _id: string }

export interface Message {
  _id: string | number;
  ticketId?: string;
  senderId?: string;
  type?: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "captain" | "system";
  message: string;
  createdAt?: string | Date;
  readBy?: string[];
}

interface TypingUser { id: string; name: string }

interface SocketType {
  connected?: boolean;
  emit: (event: string, payload?: any) => void;
  on: (event: string, cb: (...args: any[]) => void) => void;
  off: (event: string, cb?: (...args: any[]) => void) => void;
}

interface UseChatReturn {
  messages: Message[];
  typingUsers: TypingUser[];
  isConnected: boolean;
  loading: boolean;
  sending: boolean;
  sendMessage: (message: string) => Promise<void>;
  handleInputChange: () => void;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export const useChat = (
  ticket: Ticket | null,
  socket: SocketType | null,
  user: User | null
): UseChatReturn => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const ticketId = ticket?._id;
  const currentUserId = user?.id || user?._id;

  // ── Load messages via HTTP (always) ──────────────────────────────────────
  useEffect(() => {
    if (!ticketId) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const res = await chatApi.getMessages(ticketId, { page: 1, limit: 50 });
        if (!cancelled) {
          setMessages(res?.messages || []);
          setIsConnected(true);
          // Mark all messages as read by this user so the other party's ticks turn green
          chatApi.markRead(ticketId).catch(() => {});
        }
      } catch (err) {
        console.error("[useChat] Failed to load messages:", err);
        if (!cancelled) setIsConnected(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [ticketId]);

  // ── Socket: real-time updates ─────────────────────────────────────────────
  useEffect(() => {
    if (!socket || !ticketId) return;

    // Join the ticket room. socket.io-client buffers this if not yet connected.
    socket.emit("join_ticket", { ticketId });
    // Rejoin on every reconnect so the room membership is never lost.
    const rejoin = () => socket.emit("join_ticket", { ticketId });
    socket.on("connect", rejoin);

    const mergeMessages = (incoming: Message[]) => {
      if (!incoming?.length) return;
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => String(m._id)));
        const fresh = incoming.filter((m) => !ids.has(String(m._id)));
        return fresh.length ? [...prev, ...fresh] : prev;
      });
    };

    // Backend sends history when we join — catches up on any missed messages.
    const onJoined = ({ messages: msgs }: { messages: Message[] }) => mergeMessages(msgs);

    // Filter by ticketId so stale room memberships don't bleed messages across tickets.
    const onNewMessage = ({ message }: { message: Message }) => {
      if (message.ticketId && String(message.ticketId) !== String(ticketId)) return;
      setMessages((prev) => {
        if (prev.some((m) => String(m._id) === String(message._id))) return prev;
        return [...prev, message];
      });
    };

    const onTyping = ({ userId, name, isTyping }: { userId: string; name: string; isTyping: boolean }) => {
      if (userId === currentUserId) return;
      setTypingUsers((prev) =>
        isTyping
          ? [...prev.filter((u) => u.id !== userId), { id: userId, name }]
          : prev.filter((u) => u.id !== userId)
      );
    };

    const onAgentJoined = ({ agentName }: { agentName: string }) => {
      setMessages((prev) => [
        ...prev,
        { _id: Date.now(), type: "system", senderRole: "system" as const, message: `${agentName} joined`, createdAt: new Date() },
      ]);
    };

    socket.on("joined",      onJoined);
    socket.on("new_message", onNewMessage);
    socket.on("typing",      onTyping);
    socket.on("agent_joined", onAgentJoined);

    return () => {
      // Do NOT emit leave_ticket here — React StrictMode double-invokes effects,
      // causing the user to leave the ticket room and miss messages sent between
      // the cleanup and the next effect run. The server cleans up room membership
      // automatically when the socket disconnects. The ticketId filter in
      // onNewMessage prevents cross-ticket message contamination.
      socket.off("connect",     rejoin);
      socket.off("joined",      onJoined);
      socket.off("new_message", onNewMessage);
      socket.off("typing",      onTyping);
      socket.off("agent_joined", onAgentJoined);
    };
  }, [socket, ticketId, currentUserId]);

  // ── Polling fallback: re-fetch messages every 5 s to catch any that were ──
  // delivered while the socket was reconnecting or the room was being rejoined.
  useEffect(() => {
    if (!ticketId) return;
    const poll = setInterval(async () => {
      try {
        const res = await chatApi.getMessages(ticketId, { page: 1, limit: 50 });
        const incoming = res?.messages || [];
        if (!incoming.length) return;
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => String(m._id)));
          const fresh = incoming.filter((m: Message) => !ids.has(String(m._id)));
          return fresh.length ? [...prev, ...fresh] : prev;
        });
      } catch { /* non-fatal */ }
    }, 5000);
    return () => clearInterval(poll);
  }, [ticketId]);

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (message: string): Promise<void> => {
    if (!message.trim() || !ticketId) return;

    setSending(true);
    try {
      if (socket?.connected) {
        socket.emit("send_message", { ticketId, message });
      } else {
        // REST fallback — returns user message + AI reply
        const res = await chatApi.sendMessage(ticketId, message);
        if (res?.message) {
          setMessages((prev) => {
            const next = prev.some(m => m._id === res.message._id)
              ? prev
              : [...prev, res.message];
            const ai = res.aiMessage;
            if (ai && !next.some(m => m._id === ai._id)) {
              return [...next, ai];
            }
            return next;
          });
        }
      }
    } catch (err) {
      console.error("[useChat] Failed to send message:", err);
    } finally {
      setSending(false);
    }
  }, [socket, ticketId]);

  // ── Typing indicator ──────────────────────────────────────────────────────
  const emitTyping = useCallback((isTyping: boolean) => {
    if (socket?.connected && ticketId) {
      socket.emit("typing", { ticketId, isTyping });
    }
  }, [socket, ticketId]);

  const handleInputChange = useCallback(() => {
    emitTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => emitTyping(false), 1500);
  }, [emitTyping]);

  return { messages, typingUsers, isConnected, loading, sending, sendMessage, handleInputChange };
};
