import { useState, useEffect, useRef, useCallback } from "react";
import { chatApi } from "../services/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface User { id?: string; _id?: string; name?: string; senderName?: string }
interface Ticket { _id: string }

export interface Message {
  _id: string | number;
  ticketId?: string;
  senderId?: string;
  senderName?: string;
  type?: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "captain" | "system";
  message: string;
  createdAt?: string | Date;
  readBy?: string[];
}

interface TypingUser { id: string; name: string }

interface SocketType {
  id?: string;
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

// ── Helpers ───────────────────────────────────────────────────────────────────

const getSafeId = (val: any): string => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || val);
  return String(val);
};

// ── Hook ──────────────────────────────────────────────────────────────────────

export const useChat = (
  ticket: Ticket | null,
  socket: SocketType | null,
  user: User | null
): UseChatReturn => {
  const [messages, setMessages]     = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [loading, setLoading]       = useState(false);
  const [sending, setSending]       = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stable refs so callbacks always see latest values without stale closures
  const ticketIdRef  = useRef<string | undefined>(ticket?._id);
  const socketRef    = useRef<SocketType | null>(socket);
  const userRef      = useRef<User | null>(user);

  useEffect(() => { ticketIdRef.current  = ticket?._id; }, [ticket?._id]);
  useEffect(() => { socketRef.current    = socket;      }, [socket]);
  useEffect(() => { userRef.current      = user;        }, [user]);

  const ticketId      = ticket?._id;
  const currentUserId = user?.id || user?._id;

  // ── Load messages via HTTP on ticket switch ───────────────────────────────
  useEffect(() => {
    if (!ticketId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setMessages([]);
    setLoading(true);

    const load = async () => {
      try {
        const res = await chatApi.getMessages(ticketId, { page: 1, limit: 50 });
        if (!cancelled) {
          setMessages(res?.messages || []);
          setIsConnected(true);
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

  // ── Socket: join room + listen for real-time events ──────────────────────
  useEffect(() => {
    if (!socket || !ticketId) return;

    console.log("[useChat] Joining ticket room:", ticketId, "| Socket ID:", socket.id);

    // Join ticket room immediately (and buffer if not yet connected)
    socket.emit("join_ticket", { ticketId });

    // Re-join every time the socket reconnects
    const rejoin = () => {
      console.log("[useChat] Reconnected, re-joining ticket room:", ticketId);
      socket.emit("join_ticket", { ticketId });
    };
    socket.on("connect", rejoin);

    // Backend sends chat history when we successfully join
    const onJoined = ({ messages: msgs }: { messages: Message[] }) => {
      if (!msgs?.length) return;
      setMessages((prev) => {
        const ids = new Set(prev.filter(m => !String(m._id).startsWith("opt-")).map(m => String(m._id)));
        const fresh = msgs.filter((m) => !ids.has(String(m._id)));
        if (!fresh.length) return prev;
        // Merge fresh messages, removing optimistic placeholders for the same text
        const withoutOpt = prev.filter(m => !String(m._id).startsWith("opt-"));
        return [...withoutOpt, ...fresh];
      });
    };

    // New real-time message received
    const onNewMessage = ({ message }: { message: Message }) => {
      if (!message) return;
      const msgTid = getSafeId(message.ticketId);
      // Only process messages for the currently open ticket
      if (msgTid && msgTid !== String(ticketIdRef.current)) return;

      console.log("[useChat] new_message received:", message._id, message.senderRole, message.message?.slice(0, 30));

      setMessages((prev) => {
        const incomingId = getSafeId(message._id);
        // Remove any matching optimistic placeholder
        const withoutOpt = prev.filter((m) =>
          !String(m._id).startsWith("opt-") || m.message !== message.message
        );
        // Skip if we already have this message (dedup)
        if (withoutOpt.some((m) => getSafeId(m._id) === incomingId)) return withoutOpt;
        return [...withoutOpt, message];
      });
    };

    // Typing indicators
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

    const onAgentAssigned = (data: any) => {
      const name = data?.agentName || data?.ticket?.assignedAgent?.agentName || "Customer Care Agent";
      onAgentJoined({ agentName: name });
    };

    socket.on("joined",       onJoined);
    socket.on("new_message",  onNewMessage);
    socket.on("typing",       onTyping);
    socket.on("agent_joined", onAgentJoined);
    socket.on("agent_assigned", onAgentAssigned);

    return () => {
      socket.off("connect",     rejoin);
      socket.off("joined",      onJoined);
      socket.off("new_message", onNewMessage);
      socket.off("typing",      onTyping);
      socket.off("agent_joined", onAgentJoined);
      socket.off("agent_assigned", onAgentAssigned);
    };
  }, [socket, ticketId, currentUserId]);

  // ── Polling fallback: catches any messages missed during socket gaps ──────
  useEffect(() => {
    if (!ticketId) return;

    const poll = setInterval(async () => {
      try {
        const res = await chatApi.getMessages(ticketId, { page: 1, limit: 50 });
        const incoming = res?.messages || [];
        if (!incoming.length) return;
        setMessages((prev) => {
          const ids = new Set(prev.filter(m => !String(m._id).startsWith("opt-")).map((m) => String(m._id)));
          const fresh = incoming.filter((m: Message) => !ids.has(String(m._id)));
          return fresh.length ? [...prev.filter(m => !String(m._id).startsWith("opt-")), ...fresh] : prev;
        });
      } catch { /* non-fatal */ }
    }, 3000);

    return () => clearInterval(poll);
  }, [ticketId]);

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (message: string): Promise<void> => {
    const tid = ticketIdRef.current;
    if (!message.trim() || !tid) return;

    setSending(true);

    // Optimistic bubble — shows instantly on screen
    const optId = `opt-${Date.now()}`;
    const optMsg: Message = {
      _id: optId,
      ticketId: tid,
      senderId: userRef.current?.id || userRef.current?._id,
      senderRole: "buyer",
      senderName: userRef.current?.name || "You",
      message: message.trim(),
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optMsg]);

    try {
      const sock = socketRef.current;

      // Emit via socket if connected (server will broadcast to all rooms)
      if (sock?.connected) {
        sock.emit("send_message", { ticketId: tid, message: message.trim() });
      }

      // Also call REST — this triggers AI reply & is the source of truth
      const res = await chatApi.sendMessage(tid, message.trim());

      if (res?.message) {
        setMessages((prev) => {
          // Replace optimistic placeholder with the real saved message
          const msgId = getSafeId(res.message._id);
          const withoutOpt = prev.filter(m => String(m._id) !== optId);
          const already = withoutOpt.some(m => getSafeId(m._id) === msgId);
          const next = already ? withoutOpt : [...withoutOpt, res.message];
          const ai = res.aiMessage;
          if (ai) {
            const aiId = getSafeId(ai._id);
            if (!next.some(m => getSafeId(m._id) === aiId)) return [...next, ai];
          }
          return next;
        });
      } else {
        // REST didn't return the message — just remove the optimistic placeholder
        // The socket broadcast or poll will add the real message
        setMessages((prev) => prev.filter(m => String(m._id) !== optId));
      }
    } catch (err) {
      console.error("[useChat] sendMessage failed:", err);
      // Remove broken optimistic placeholder on error
      setMessages((prev) => prev.filter(m => String(m._id) !== optId));
    } finally {
      setSending(false);
    }
  }, []); // No deps needed — uses refs

  // ── Typing indicator ──────────────────────────────────────────────────────
  const emitTyping = useCallback((isTyping: boolean) => {
    const sock = socketRef.current;
    const tid  = ticketIdRef.current;
    if (sock?.connected && tid) {
      sock.emit("typing", { ticketId: tid, isTyping });
    }
  }, []);

  const handleInputChange = useCallback(() => {
    emitTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => emitTyping(false), 1500);
  }, [emitTyping]);

  return { messages, typingUsers, isConnected, loading, sending, sendMessage, handleInputChange };
};
