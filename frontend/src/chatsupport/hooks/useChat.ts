import { useState, useEffect, useRef, useCallback } from "react";
import { chatApi } from "../services/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface User { id: string; name?: string }
interface Ticket { _id: string }

export interface Message {
  _id: string | number;
  type?: string;
  senderRole: "user" | "ai" | "agent" | "system";
  message: string;
  createdAt?: string | Date;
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
          // Mark connected so the input is enabled even without socket
          setIsConnected(true);
        }
      } catch (err) {
        console.error("[useChat] Failed to load messages:", err);
        if (!cancelled) setIsConnected(true); // still enable input
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [ticketId]);

  // ── Socket: real-time updates (optional — works fine without socket) ──────
  useEffect(() => {
    if (!socket || !ticketId) return;

    // Join the ticket room for live updates
    socket.emit("join_ticket", { ticketId });

    const onJoined = ({ messages: msgs }: { messages: Message[] }) => {
      // Socket returned history — merge without overwriting HTTP-loaded messages
      if (msgs?.length) {
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m._id));
          const fresh = msgs.filter((m) => !ids.has(m._id));
          return fresh.length ? [...prev, ...fresh] : prev;
        });
      }
    };

    const onNewMessage = ({ message }: { message: Message }) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === message._id)) return prev;
        return [...prev, message];
      });
    };

    const onTyping = ({
      userId, name, isTyping,
    }: { userId: string; name: string; isTyping: boolean }) => {
      if (userId === user?.id) return;
      setTypingUsers((prev) =>
        isTyping
          ? [...prev.filter((u) => u.id !== userId), { id: userId, name }]
          : prev.filter((u) => u.id !== userId)
      );
    };

    const onAgentJoined = ({ agentName }: { agentName: string }) => {
      setMessages((prev) => [
        ...prev,
        { _id: Date.now(), type: "system", senderRole: "system", message: `${agentName} joined`, createdAt: new Date() },
      ]);
    };

    socket.on("joined", onJoined);
    socket.on("new_message", onNewMessage);
    socket.on("typing", onTyping);
    socket.on("agent_joined", onAgentJoined);

    return () => {
      socket.emit("leave_ticket", { ticketId });
      socket.off("joined", onJoined);
      socket.off("new_message", onNewMessage);
      socket.off("typing", onTyping);
      socket.off("agent_joined", onAgentJoined);
    };
  }, [socket, ticketId, user?.id]);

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
            if (res.aiMessage && !next.some(m => m._id === res.aiMessage._id)) {
              return [...next, res.aiMessage];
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
