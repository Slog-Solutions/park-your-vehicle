import React, { useEffect, useMemo, useRef, useState } from "react";
import { FaComments, FaPaperPlane, FaTimes } from "react-icons/fa";
import {
  getBookingChatConversation,
  markBookingChatAsRead,
  postBookingChatMessage,
} from "@/features/booking-chat/services/bookingChatApi";
import {
  getBookingChatSocket,
  joinBookingChatRoom,
  leaveBookingChatRoom,
  markBookingChatReadViaSocket,
  onBookingChatError,
  onBookingChatMessage,
} from "@/features/booking-chat/services/bookingChatSocket";
import type { BookingChatMessage, BookingChatRole, BookingChatUser } from "@/features/booking-chat/types/types";

interface BookingChatModalProps {
  isOpen: boolean;
  bookingId: string | null;
  bookingTitle?: string;
  currentUser: BookingChatUser | null;
  onClose: () => void;
  onUnreadCountChange?: (bookingId: string, unreadCount: number) => void;
}

const formatMessageTime = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const BookingChatModal: React.FC<BookingChatModalProps> = ({
  isOpen,
  bookingId,
  bookingTitle,
  currentUser,
  onClose,
  onUnreadCountChange,
}) => {
  const [messages, setMessages] = useState<BookingChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [peerName, setPeerName] = useState("Chat");
  const endRef = useRef<HTMLDivElement | null>(null);
  const unreadChangeRef = useRef(onUnreadCountChange);
  const activeRequestRef = useRef(0);
  const lastLoadedBookingRef = useRef<string | null>(null);
  const msgPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const currentUserId = currentUser?.id || null;
  const currentUserName = currentUser?.name || "You";
  const currentRole: BookingChatRole | null = currentUser?.role || null;

  useEffect(() => {
    unreadChangeRef.current = onUnreadCountChange;
  }, [onUnreadCountChange]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  useEffect(() => {
    if (!isOpen || !bookingId || !currentUserId || !currentRole) return;

    let cancelled = false;
    const requestId = Date.now();
    activeRequestRef.current = requestId;
    setLoading(true);
    setError("");
    if (lastLoadedBookingRef.current !== bookingId) {
      setMessages([]);
      setPeerName(currentRole === "buyer" ? "Seller" : "Buyer");
      lastLoadedBookingRef.current = bookingId;
    }

    getBookingChatSocket({
      id: currentUserId,
      name: currentUserName,
      role: currentRole,
      token: currentUser?.token || localStorage.getItem("token") || "",
    });
    joinBookingChatRoom(bookingId);

    const cleanupMessage = onBookingChatMessage(({ bookingId: incomingBookingId, message }) => {
      if (incomingBookingId !== bookingId) return;
      setMessages((prev) => {
        if (prev.some((item) => item._id === message._id)) return prev;
        return [...prev, message];
      });
      if (message.senderRole !== currentRole) {
        unreadChangeRef.current?.(bookingId, 0);
        markBookingChatReadViaSocket(bookingId);
      }
    });

    const cleanupError = onBookingChatError(({ bookingId: errorBookingId, message }) => {
      if (errorBookingId && errorBookingId !== bookingId) return;
      setError(message || "Unable to continue this chat");
    });

    (async () => {
      try {
        const response = await Promise.race([
          getBookingChatConversation(bookingId),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Booking chat load timeout")), 8000)
          ),
        ]);
        if (cancelled || activeRequestRef.current !== requestId) return;

        setMessages(response.messages || []);
        setPeerName(
          currentRole === "buyer"
            ? response.booking?.seller?.name || "Seller"
            : response.booking?.buyer?.name || "Buyer"
        );

        await markBookingChatAsRead(bookingId);
        markBookingChatReadViaSocket(bookingId);
        unreadChangeRef.current?.(bookingId, 0);
      } catch (err: any) {
        if (!cancelled && activeRequestRef.current === requestId) {
          setError(err?.response?.data?.message || "Failed to load chat");
        }
      } finally {
        if (!cancelled && activeRequestRef.current === requestId) setLoading(false);
      }
    })();

    // 3s polling fallback — ensures messages arrive even if socket event is dropped
    if (msgPollRef.current) clearInterval(msgPollRef.current);
    msgPollRef.current = setInterval(async () => {
      if (!bookingId) return;
      try {
        const pollRes = await getBookingChatConversation(bookingId);
        const incoming = pollRes?.messages || [];
        if (!incoming.length) return;
        setMessages(prev => {
          const ids = new Set(prev.filter(m => !m._id.startsWith("temp-")).map(m => m._id));
          const fresh = incoming.filter((m: BookingChatMessage) => !ids.has(m._id));
          if (!fresh.length) return prev;
          return [...prev.filter(m => !m._id.startsWith("temp-")), ...fresh];
        });
      } catch { /* non-fatal */ }
    }, 3000);

    return () => {
      cancelled = true;
      cleanupMessage?.();
      cleanupError?.();
      leaveBookingChatRoom(bookingId);
      if (msgPollRef.current) clearInterval(msgPollRef.current);
    };
  }, [bookingId, currentRole, currentUser?.token, currentUserId, currentUserName, isOpen]);

  const canSend = useMemo(
    () => Boolean(input.trim()) && !sending && Boolean(bookingId) && Boolean(currentUserId),
    [bookingId, currentUserId, input, sending]
  );

  const handleSend = async () => {
    if (!bookingId || !currentUserId || !canSend) return;
    setSending(true);
    setError("");
    const text = input.trim();

    const optimisticMessage: BookingChatMessage = {
      _id: `temp-${Date.now()}`,
      bookingChatId: "",
      senderId: currentUserId,
      senderRole: currentRole || "buyer",
      senderName: currentUserName,
      message: text,
      type: "text",
      readBy: [currentUserId],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      setMessages((prev) => [...prev, optimisticMessage]);
      setInput("");
      const response = await postBookingChatMessage(bookingId, text);
      const savedMessage = response?.message as BookingChatMessage | undefined;

      if (savedMessage?._id) {
        setMessages((prev) => {
          const withoutTemp = prev.filter((message) => message._id !== optimisticMessage._id);
          if (withoutTemp.some((message) => message._id === savedMessage._id)) return withoutTemp;
          return [...withoutTemp, savedMessage];
        });
      }
    } catch (err: any) {
      setMessages((prev) => prev.filter((message) => message._id !== optimisticMessage._id));
      setError(err?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  if (!isOpen || !bookingId || !currentUser) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="flex h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl">
        <div className="border-b border-gray-100 px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <FaComments />
                </span>
                <div>
                  <h3 className="text-[16px] font-black text-[#14212b]">{peerName}</h3>
                  <p className="text-[11px] text-gray-500">
                    {bookingTitle || "Booking Chat"}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 transition hover:bg-gray-200"
            >
              <FaTimes />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#f8fafc] px-4 py-4">
          {loading && (
            <div className="py-10 text-center text-sm font-medium text-gray-400">
              Loading chat...
            </div>
          )}

          {!loading && !messages.length && (
            <div className="rounded-3xl border border-dashed border-emerald-200 bg-white px-5 py-8 text-center">
              <p className="text-sm font-bold text-[#14212b]">Start the conversation</p>
              <p className="mt-1 text-xs text-gray-500">
                This chat is available only for this paid booking.
              </p>
            </div>
          )}

          {messages.map((message) => {
            const mine = message.senderId === currentUserId;
            return (
              <div
                key={message._id}
                className={`mb-3 flex ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[82%] rounded-[22px] px-4 py-3 shadow-sm ${
                    mine
                      ? "bg-emerald-600 text-white rounded-br-md"
                      : "bg-white text-[#14212b] rounded-bl-md"
                  }`}
                >
                  {!mine && (
                    <p className="mb-1 text-[10px] font-black uppercase tracking-wider text-emerald-600">
                      {message.senderName}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap break-words text-[13px] leading-5">
                    {message.message}
                  </p>
                  <p
                    className={`mt-1 text-right text-[10px] ${
                      mine ? "text-white/70" : "text-gray-400"
                    }`}
                  >
                    {formatMessageTime(message.createdAt)}
                  </p>
                </div>
              </div>
            );
          })}

          {!!error && (
            <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-600">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        <div className="border-t border-gray-100 bg-white px-4 py-4">
          {/* Booking-chat block kept isolated so Flutter can mirror this UI/logic easily. */}
          <div className="flex items-end gap-3">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSend();
                }
              }}
              rows={1}
              placeholder="Type your message..."
              className="min-h-[46px] flex-1 resize-none rounded-2xl border border-[#dbe4ea] bg-[#f8fafc] px-4 py-3 text-sm outline-none transition focus:border-emerald-400"
            />

            <button
              type="button"
              onClick={handleSend}
              disabled={!canSend}
              className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl bg-emerald-600 text-white transition disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
            >
              <FaPaperPlane className="text-sm" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookingChatModal;
