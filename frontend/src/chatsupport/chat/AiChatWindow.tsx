import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  SUPPORT_OPTIONS,
  SupportOption,
  findSupportOption,
  topicItemToSupportOption,
} from './aiSupportData';
import { useAuth } from '../../context/AuthContext';
import { useSupport } from '../context/SupportContext';
import api from '../../utils/api';
import { chatApi, aiSupportApi } from '../services/api';
import { formatAiMarkdown } from '../../components/common/MarkdownRenderer';
import ParkingInsightCard, { ChatUiAction, InsightCard } from '../../components/ParkingInsightCard';
import { getChatUserLocation } from '../../utils/geolocation';
import {
  MdSearch,
  MdCheckCircle,
  MdOutlineThumbUp,
  MdOutlineThumbDown,
  MdConfirmationNumber,
  MdDirectionsCar,
  MdAccessTime,
  MdRefresh,
  MdArrowForward,
  MdSupportAgent,
  MdClose,
} from 'react-icons/md';

interface BookingCardData {
  _id: string;
  title: string;
  address?: string;
  startTime?: string;
  endTime?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  status: string;
  paymentStatus?: string;
  totalPrice?: number;
  isPass?: boolean;
  passCode?: string;
  invoiceUrl?: string;
  refundStatus?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  card?: InsightCard | null;
  timestamp: Date;
  isBookingPicker?: boolean;
  isSatisfactionPrompt?: boolean;
  attemptNumber?: number;
  ticketCard?: {
    _id: string;
    ticketNumber?: string;
    subject: string;
    status: string;
  };
}

interface AiChatWindowProps {
  onOpenTicket?: (ticket: any) => void;
}

const CATEGORY_TABS = [
  { id: 'all', label: 'All Topics' },
  { id: 'payment', label: 'Payments & Refunds' },
  { id: 'booking', label: 'Bookings & Passes' },
  { id: 'parking_issue', label: 'Location & Access' },
  { id: 'account', label: 'Profile & KYC' },
  { id: 'general', label: 'General Info' },
];

const AiChatWindow: React.FC<AiChatWindowProps> = ({ onOpenTicket }) => {
  const { user, isAuthenticated } = useAuth();
  const { createTicket, openTicket } = useSupport();

  const userId = (user as any)?._id || (user as any)?.id || 'guest';
  const userName =
    (user as any)?.name ||
    (user as any)?.fullName ||
    (user as any)?.email?.split('@')[0] ||
    'Customer';

  // Chat conversation state
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'ai',
      text: `Hello ${userName}! 👋 I am your Park Your Vehicle AI Assistant.\n\nSelect one of our 30 support options below or type your inquiry. I can pull up your actual bookings, troubleshoot issues step-by-step, or automatically connect you with our live customer care team.`,
      timestamp: new Date(),
    },
  ]);

  const [selectedOption, setSelectedOption] = useState<SupportOption | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingCardData | null>(null);
  const [attemptCount, setAttemptCount] = useState<number>(1);
  const [isSelectingBooking, setIsSelectingBooking] = useState<boolean>(false);
  const [isEscalating, setIsEscalating] = useState<boolean>(false);
  const [escalatedTicket, setEscalatedTicket] = useState<any | null>(null);
  const [isResolved, setIsResolved] = useState<boolean>(false);

  // Dynamic configured topics fetched from backend
  const [configuredTopics, setConfiguredTopics] = useState<SupportOption[]>(SUPPORT_OPTIONS);

  // Load backend-configured AI support topics on mount
  useEffect(() => {
    let mounted = true;
    aiSupportApi
      .getPublicTopics()
      .then((res) => {
        if (!mounted) return;
        const list = res?.data || res?.topics || [];
        if (Array.isArray(list) && list.length > 0) {
          const mapped = list.map(topicItemToSupportOption);
          setConfiguredTopics(mapped);
        }
      })
      .catch((err) => {
        console.warn('Could not load remote AI support topics, using defaults:', err);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // User's genuine bookings list
  const [bookings, setBookings] = useState<BookingCardData[]>([]);
  const [loadingBookings, setLoadingBookings] = useState<boolean>(false);

  // Search and filter for the configured options
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [input, setInput] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [chatSessionId, setChatSessionId] = useState<string>(() => `acw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [pendingReset, setPendingReset] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Scroll to bottom whenever messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSelectingBooking, isEscalating]);

  // Load genuine bookings for authenticated user
  useEffect(() => {
    let mounted = true;
    if (!isAuthenticated) return;

    const fetchUserBookings = async () => {
      setLoadingBookings(true);
      try {
        const res = await api.get('/booking/my-bookings?limit=10');
        if (!mounted) return;
        const rawList = Array.isArray(res.data)
          ? res.data
          : res.data?.bookings || [];

        const formatted: BookingCardData[] = rawList.map((b: any) => ({
          _id: b._id || b.id,
          title: b.parkingSpace?.title || b.parkingSpace?.name || 'Parking Space',
          address: b.parkingSpace?.address || '',
          startTime: b.startTime,
          endTime: b.endTime,
          vehicleNumber: b.vehicleNumber,
          vehicleType: b.vehicleType,
          status: b.status || 'accepted',
          paymentStatus: b.paymentStatus || 'paid',
          totalPrice: b.totalPrice || b.totalAmount || 0,
          isPass: Boolean(b.isPass),
          passCode: b.passCode,
          invoiceUrl: b.invoiceUrl,
          refundStatus: b.refund?.status || b.refundStatus,
        }));
        setBookings(formatted);
      } catch (err) {
        console.warn('Could not load user bookings for AI context:', err);
      } finally {
        if (mounted) setLoadingBookings(false);
      }
    };

    fetchUserBookings();
    return () => {
      mounted = false;
    };
  }, [isAuthenticated]);

  // Restore persisted session from localStorage if available
  useEffect(() => {
    if (!userId || userId === 'guest') return;
    try {
      const saved = localStorage.getItem(`pyv_ai_session_${userId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.timestamp && Date.now() - parsed.timestamp < 3600 * 1000 * 2) {
          // Restore if under 2 hours old
          if (parsed.messages && parsed.messages.length > 1) {
            setMessages(parsed.messages.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) })));
          }
          if (parsed.selectedOptionId) {
            const opt =
              configuredTopics.find((o) => o.id === parsed.selectedOptionId) ||
              SUPPORT_OPTIONS.find((o) => o.id === parsed.selectedOptionId);
            if (opt) setSelectedOption(opt);
          }
          if (parsed.selectedBooking) setSelectedBooking(parsed.selectedBooking);
          if (parsed.attemptCount) setAttemptCount(parsed.attemptCount);
          if (parsed.isResolved !== undefined) setIsResolved(parsed.isResolved);
          if (parsed.escalatedTicket) setEscalatedTicket(parsed.escalatedTicket);
        }
      }
    } catch {
      /* ignore */
    }
  }, [userId, configuredTopics]);

  // Keep selectedOption synchronized if configuredTopics reloads with an updated answer
  useEffect(() => {
    if (selectedOption) {
      const latest = configuredTopics.find((t) => t.id === selectedOption.id);
      if (latest && latest !== selectedOption) {
        setSelectedOption(latest);
      }
    }
  }, [configuredTopics]);

  // Persist session to localStorage
  const saveSession = (
    msgs: ChatMessage[],
    opt: SupportOption | null,
    bkg: BookingCardData | null,
    attempts: number,
    resolved: boolean,
    ticket: any | null
  ) => {
    if (!userId || userId === 'guest') return;
    try {
      localStorage.setItem(
        `pyv_ai_session_${userId}`,
        JSON.stringify({
          timestamp: Date.now(),
          messages: msgs,
          selectedOptionId: opt?.id || null,
          selectedBooking: bkg,
          attemptCount: attempts,
          isResolved: resolved,
          escalatedTicket: ticket,
        })
      );
    } catch {
      /* ignore */
    }
  };

  // Filter options by search query and category tab using dynamic backend topics
  const filteredOptions = useMemo(() => {
    return configuredTopics.filter((opt) => {
      const matchesCategory =
        activeCategory === 'all' || opt.category === activeCategory;
      const matchesSearch =
        !searchQuery.trim() ||
        opt.label.toLowerCase().includes(searchQuery.toLowerCase().trim());
      return matchesCategory && matchesSearch;
    });
  }, [configuredTopics, searchQuery, activeCategory]);

  // Handle Option Selection
  const handleSelectOption = (option: SupportOption) => {
    setSelectedOption(option);
    setSelectedBooking(null);
    setAttemptCount(1);
    setIsResolved(false);
    setEscalatedTicket(null);

    // If option requires a specific booking and user has bookings
    if (option.requiresBooking && bookings.length > 0) {
      setIsSelectingBooking(true);

      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        sender: 'user',
        text: option.label,
        timestamp: new Date(),
      };

      const aiMsg: ChatMessage = {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: `Which booking do you need help with regarding **${option.label}**? Please select one from your recent reservations below:`,
        timestamp: new Date(),
        isBookingPicker: true,
      };

      const newMsgs = [...messages, userMsg, aiMsg];
      setMessages(newMsgs);
      saveSession(newMsgs, option, null, 1, false, null);
      return;
    }

    // Option does not require booking or user has no previous bookings
    setIsSelectingBooking(false);
    const answer = option.attempt1({
      userName,
      selectedBooking: null,
      hasBookings: bookings.length > 0,
    });

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: option.label,
      timestamp: new Date(),
    };

    const aiMsg: ChatMessage = {
      id: `ai_${Date.now() + 1}`,
      sender: 'ai',
      text: answer,
      timestamp: new Date(),
      isSatisfactionPrompt: true,
      attemptNumber: 1,
    };

    const newMsgs = [...messages, userMsg, aiMsg];
    setMessages(newMsgs);
    saveSession(newMsgs, option, null, 1, false, null);
  };

  // Handle Booking Selected from Picker Cards
  const handleSelectBooking = (booking: BookingCardData) => {
    if (!selectedOption) return;

    setSelectedBooking(booking);
    setIsSelectingBooking(false);

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: `Selected Booking: ${booking.title} (#${booking._id.slice(-6).toUpperCase()})`,
      timestamp: new Date(),
    };

    const answer = selectedOption.attempt1({
      userName,
      selectedBooking: booking,
      hasBookings: true,
    });

    const aiMsg: ChatMessage = {
      id: `ai_${Date.now() + 1}`,
      sender: 'ai',
      text: answer,
      timestamp: new Date(),
      isSatisfactionPrompt: true,
      attemptNumber: 1,
    };

    const newMsgs = [...messages, userMsg, aiMsg];
    setMessages(newMsgs);
    saveSession(newMsgs, selectedOption, booking, 1, false, null);
  };

  // Handle General / Non-Booking selection for a booking-related option
  const handleSkipBookingSelection = () => {
    if (!selectedOption) return;

    setSelectedBooking(null);
    setIsSelectingBooking(false);

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: 'General Question (Not tied to a specific booking)',
      timestamp: new Date(),
    };

    const answer = selectedOption.attempt1({
      userName,
      selectedBooking: null,
      hasBookings: false,
    });

    const aiMsg: ChatMessage = {
      id: `ai_${Date.now() + 1}`,
      sender: 'ai',
      text: answer,
      timestamp: new Date(),
      isSatisfactionPrompt: true,
      attemptNumber: 1,
    };

    const newMsgs = [...messages, userMsg, aiMsg];
    setMessages(newMsgs);
    saveSession(newMsgs, selectedOption, null, 1, false, null);
  };

  // Handle Satisfaction Feedback
  const handleSatisfaction = async (satisfied: boolean) => {
    if (!selectedOption) return;

    // Clear previous satisfaction prompts
    const clearedMsgs = messages.map((m) =>
      m.isSatisfactionPrompt ? { ...m, isSatisfactionPrompt: false } : m
    );

    if (satisfied) {
      // User is satisfied
      setIsResolved(true);
      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        sender: 'user',
        text: "👍 Yes, I'm satisfied",
        timestamp: new Date(),
      };

      const aiMsg: ChatMessage = {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: `Glad I could help, ${userName}! 🎉 If you need assistance with any other question, feel free to select another option from the list below.`,
        timestamp: new Date(),
      };

      const newMsgs = [...clearedMsgs, userMsg, aiMsg];
      setMessages(newMsgs);
      saveSession(newMsgs, selectedOption, selectedBooking, attemptCount, true, escalatedTicket);
      return;
    }

    // User clicked "No, I need more help"
    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: '👎 No, I need more help',
      timestamp: new Date(),
    };

    if (attemptCount === 1) {
      // Move to Attempt 2: More detailed explanation
      const nextAttempt = 2;
      setAttemptCount(nextAttempt);
      const answer = selectedOption.attempt2({
        userName,
        selectedBooking,
        hasBookings: Boolean(selectedBooking),
      });

      const aiMsg: ChatMessage = {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: answer,
        timestamp: new Date(),
        isSatisfactionPrompt: true,
        attemptNumber: nextAttempt,
      };

      const newMsgs = [...clearedMsgs, userMsg, aiMsg];
      setMessages(newMsgs);
      saveSession(newMsgs, selectedOption, selectedBooking, nextAttempt, false, escalatedTicket);
    } else if (attemptCount === 2) {
      // Move to Attempt 3: Deeper troubleshooting & legitimate solutions
      const nextAttempt = 3;
      setAttemptCount(nextAttempt);
      const answer = selectedOption.attempt3({
        userName,
        selectedBooking,
        hasBookings: Boolean(selectedBooking),
      });

      const aiMsg: ChatMessage = {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: answer,
        timestamp: new Date(),
        isSatisfactionPrompt: true,
        attemptNumber: nextAttempt,
      };

      const newMsgs = [...clearedMsgs, userMsg, aiMsg];
      setMessages(newMsgs);
      saveSession(newMsgs, selectedOption, selectedBooking, nextAttempt, false, escalatedTicket);
    } else if (attemptCount >= 3) {
      // 4th step / 3 rejections -> Automatically escalate and create real support ticket!
      setIsEscalating(true);

      const statusMsg: ChatMessage = {
        id: `ai_esc_status_${Date.now()}`,
        sender: 'ai',
        text: '⚙️ Connecting to live customer care: Creating an official support ticket for you...',
        timestamp: new Date(),
      };

      setMessages([...clearedMsgs, userMsg, statusMsg]);

      await createEscalatedTicket(clearedMsgs, userMsg);
    }
  };

  // Automatic Support Ticket Creation
  const createEscalatedTicket = async (
    prevMsgs: ChatMessage[],
    lastUserMsg: ChatMessage
  ) => {
    if (!selectedOption) return;

    try {
      // Strict title requirement: [Selected Option] - [Authenticated User Name]
      const ticketSubject = `${selectedOption.label} - ${userName}`;

      const escalationKey = `ai_esc_${userId}_${selectedOption.id}_${selectedBooking?._id || 'none'}`;

      // Build concise conversation summary for support agents
      const conversationSnippet = [
        ...prevMsgs.slice(-4).map((m) => `${m.sender.toUpperCase()}: ${m.text.slice(0, 180)}`),
        `USER: ${lastUserMsg.text}`,
      ].join('\n---\n');

      const ticketPayload: any = {
        subject: ticketSubject,
        category: selectedOption.category,
        priority: 'medium',
        metadata: {
          escalationKey,
          escalationSource: 'ai_chat',
          selectedOption: selectedOption.label,
          bookingId: selectedBooking?._id || undefined,
          bookingDetails: selectedBooking
            ? {
                id: selectedBooking._id,
                title: selectedBooking.title,
                status: selectedBooking.status,
                vehicleNumber: selectedBooking.vehicleNumber,
                startTime: selectedBooking.startTime,
                totalPrice: selectedBooking.totalPrice,
              }
            : null,
          attemptsCount: 3,
          unresolvedReason:
            'User indicated that AI assistance did not solve the problem after 3 progressive answers.',
          conversationSummary: conversationSnippet,
        },
      };

      const created = await createTicket(ticketPayload);

      // Post initial conversation summary message into ticket chat
      try {
        await chatApi.sendMessage(
          created._id,
          `[AI Chat Escalation]\nUser: ${userName}\nTopic: ${selectedOption.label}\n${
            selectedBooking
              ? `Booking: ${selectedBooking.title} (#${selectedBooking._id.slice(-6).toUpperCase()})\n`
              : ''
          }Status: Unresolved after 3 AI assistance attempts. Customer Care Agent review requested.`
        );
      } catch {
        /* non-fatal */
      }

      const ticketRef = (created as any).ticketNumber || `#TKT-${created._id.slice(-6).toUpperCase()}`;
      setEscalatedTicket(created);
      setIsResolved(true);

      const finalAiMsg: ChatMessage = {
        id: `ai_esc_success_${Date.now()}`,
        sender: 'ai',
        text: `I couldn't fully resolve your issue through AI assistance, so I've raised a support ticket for you. Your ticket reference is **${ticketRef}**. Our support team can review the details.`,
        timestamp: new Date(),
        ticketCard: {
          _id: created._id,
          ticketNumber: (created as any).ticketNumber || ticketRef,
          subject: ticketSubject,
          status: created.status || 'open',
        },
      };

      const updatedMsgs = [...prevMsgs, lastUserMsg, finalAiMsg];
      setMessages(updatedMsgs);
      saveSession(updatedMsgs, selectedOption, selectedBooking, 4, true, created);
    } catch (err: any) {
      console.error('Failed to create escalated support ticket:', err);

      // Handle duplicate active ticket restriction (Rule A / Rule B / Rule E)
      const existing = err?.existingTicket || err?.response?.data?.existingTicket;
      if (existing) {
        const ticketRef = existing.ticketNumber || `#TKT-${existing._id.slice(-6).toUpperCase()}`;
        setEscalatedTicket(existing);
        setIsResolved(true);

        const existingTicketAiMsg: ChatMessage = {
          id: `ai_esc_existing_${Date.now()}`,
          sender: 'ai',
          text: `You already have an open ticket for this issue. Please check your existing ticket instead of creating another one. Your active ticket reference is **${ticketRef}** (Status: **${existing.status}**).`,
          timestamp: new Date(),
          ticketCard: {
            _id: existing._id,
            ticketNumber: existing.ticketNumber || ticketRef,
            subject: existing.subject,
            status: existing.status || 'open',
          },
        };

        const updatedMsgs = [...prevMsgs, lastUserMsg, existingTicketAiMsg];
        setMessages(updatedMsgs);
        saveSession(updatedMsgs, selectedOption, selectedBooking, 4, true, existing);
        return;
      }

      const errorMsg: ChatMessage = {
        id: `ai_esc_err_${Date.now()}`,
        sender: 'ai',
        text: `⚠️ We encountered an issue while automatically creating your support ticket: ${
          err?.message || err?.error || 'Server error'
        }. You can retry or click "Raise Ticket" above.`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsEscalating(false);
    }
  };

  const sendAnalyticsQuery = async (query: string, actionPayload?: ChatUiAction) => {
    const trimmed = query.trim();
    if (!trimmed || isAiThinking) return;
    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date(),
    };
    const baseMsgs = [...messages, userMsg];
    setMessages(baseMsgs);
    setIsAiThinking(true);
    try {
      let userLocation: { lat: number; lng: number } | null = null;
      let locationError: string | null = null;
      if (/\b(near\s*me|nearby|around\s*me|closest|nearest|paas|nazdeek)\b/i.test(trimmed)) {
        const geo = await getChatUserLocation();
        userLocation = geo.coords;
        if (!geo.coords) locationError = geo.status;
      }

      const res = await api.post('/support/chat', {
        message: trimmed,
        sessionId: chatSessionId,
        resetContext: pendingReset,
        ...(userLocation ? { location: userLocation } : {}),
        ...(locationError ? { locationError } : {}),
        ...(actionPayload ? { action: actionPayload } : {}),
      });
      if (pendingReset) setPendingReset(false);
      const answer = (res?.data as any)?.response?.trim();
      const card = (res?.data as any)?.card || null;
      if (answer) {
        const aiMsg: ChatMessage = {
          id: `ai_${Date.now() + 1}`,
          sender: 'ai',
          text: answer,
          card,
          timestamp: new Date(),
        };
        const updated = [...baseMsgs, aiMsg];
        setMessages(updated);
        saveSession(updated, selectedOption, selectedBooking, attemptCount, isResolved, escalatedTicket);
        return true;
      }
    } catch {
      // fall through
    } finally {
      setIsAiThinking(false);
    }
    return false;
  };

  // Freeform user text input handler
  const handleSendInput = async () => {
    const query = input.trim();
    if (!query || isAiThinking) return;

    setInput('');
    const ql = query.toLowerCase();
    const isParkingAnalytics =
      /\b(rush|peak|pea|occupancy|slots? full|how full|how early|availab\w*|vacant|free|capacity|total|spaces?|parling|find parking|find venues?|show venues?|where can i park|venues? with|at least|cheapest|near\s*me|nearby|around\s*me|closest|nearest|near\s+[a-z]{3,}|charges?|pricing|price|prive|kitna|rate|rates|tariff|opening hours?|operating hours?|amenities|facilit\w*|ev|charging|chargng|chargin|cctv|covered|valet|wheelchair|pink\s*parking|women.?only\s*parking|ladies\s*parking|vehicle types? allowed|day after tomorrow|after\s+\w+\s+days?|in\s+\w+\s+days?|book a slot|book slot|book one|want to book|how do i book|how to book|2w|4w|two.?wheeler|four.?wheeler|scooter|scooty|bike|bikes|car|cars|heavy|activa|jupiter|splendor|pulsar|swift|thar|creta|alto|nexon|innova|scorpio|bullet|access|shine|weekday|weekend|check.?in|tapkeshwar|tepkeshver|tepkeshwar|walia|aakash|akash|slog|dehradun|isbt|compare|off.?peak|quiet)\b/i.test(ql) ||
      /^(?:what|how|and)\s+(?:about|after|in)\b/i.test(ql);
    const matchedOption = findSupportOption(query, configuredTopics);

    // Use backend ML + AI responder for parking analytics or unmatched freeform queries
    if (isParkingAnalytics || matchedOption.id === 'other_issues') {
      const handled = await sendAnalyticsQuery(query);
      if (handled) return;
    }

    handleSelectOption(matchedOption);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendInput();
    }
  };

  // Reset to clean topic selection
  const handleStartNewTopic = () => {
    setSelectedOption(null);
    setSelectedBooking(null);
    setAttemptCount(1);
    setIsSelectingBooking(false);
    setIsResolved(false);
    setEscalatedTicket(null);
    setChatSessionId(`acw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setPendingReset(true);

    const resetMsg: ChatMessage = {
      id: `ai_reset_${Date.now()}`,
      sender: 'ai',
      text: `Let's tackle your next question, ${userName}! Select an option from the list below or type your inquiry.`,
      timestamp: new Date(),
    };

    const newMsgs = [...messages, resetMsg];
    setMessages(newMsgs);
    saveSession(newMsgs, null, null, 1, false, null);
  };

  return (
    <div
      className="flex flex-col h-full bg-[#F8FAFC]"
      style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif' }}
    >
      {/* ── Active Topic & Reset Header Bar ── */}
      <div className="px-4 py-2.5 bg-white border-b border-slate-200/90 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-2.5 h-2.5 rounded-full bg-[#E01E42] animate-pulse shrink-0" />
          <span className="text-xs font-bold text-slate-700 truncate">
            {selectedOption ? (
              <>
                Topic: <span className="text-[#E01E42]">{selectedOption.label}</span>
                {selectedBooking && (
                  <span className="text-slate-400 font-normal ml-1">
                    · #{selectedBooking._id.slice(-6).toUpperCase()}
                  </span>
                )}
                {attemptCount > 1 && !isResolved && (
                  <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    Step {attemptCount}/3
                  </span>
                )}
              </>
            ) : (
              'AI Assistant · Predefined Support Topics'
            )}
          </span>
        </div>

        {selectedOption && (
          <button
            type="button"
            onClick={handleStartNewTopic}
            className="text-[11px] font-bold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 shrink-0"
          >
            <MdRefresh className="text-sm" />
            <span>New Topic</span>
          </button>
        )}
      </div>

      {/* ── Messages Chat Stream ── */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => {
          const isAi = m.sender === 'ai';

          return (
            <div
              key={m.id}
              className={`flex flex-col ${isAi ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm font-medium break-words [overflow-wrap:anywhere] ${
                  isAi
                    ? 'bg-white text-slate-800 border border-slate-200/80 rounded-tl-none'
                    : 'bg-[#E01E42] text-white rounded-tr-none shadow-xs shadow-[#E01E42]/20'
                }`}
              >
                {isAi ? (m.card ? <ParkingInsightCard card={m.card} onSelectOption={sendAnalyticsQuery} /> : formatAiMarkdown(m.text)) : m.text}

                {/* Escalated Ticket Confirmation Card */}
                {m.ticketCard && (
                  <div className="mt-3.5 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MdConfirmationNumber className="text-emerald-600 text-lg shrink-0" />
                        <div>
                          <div className="font-extrabold text-[12px] text-emerald-900">
                            {m.ticketCard.ticketNumber || m.ticketCard._id}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate max-w-[200px]">
                            {m.ticketCard.subject}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                        {m.ticketCard.status}
                      </span>
                    </div>

                    {onOpenTicket && (
                      <button
                        type="button"
                        onClick={() => onOpenTicket(m.ticketCard)}
                        className="mt-2.5 w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                      >
                        <MdSupportAgent className="text-sm" />
                        <span>Open Ticket Chat</span>
                        <MdArrowForward className="text-xs" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Interactive Booking Selection Cards */}
              {m.isBookingPicker && isSelectingBooking && (
                <div className="mt-2.5 w-full max-w-[88%] sm:max-w-[80%] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
                    <span>Select a previous booking ({bookings.length} found):</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 max-h-60 overflow-y-auto pr-1">
                    {bookings.map((b) => (
                      <div
                        key={b._id}
                        onClick={() => handleSelectBooking(b)}
                        className="p-3 bg-white hover:bg-rose-50/50 border border-slate-200 hover:border-[#E01E42] rounded-xl cursor-pointer transition shadow-sm group text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-xs text-slate-900 group-hover:text-[#E01E42] truncate">
                            {b.title}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              b.status === 'accepted' || b.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : b.status === 'completed'
                                ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                          <span className="font-mono text-slate-700 font-bold">
                            #{b._id.slice(-6).toUpperCase()}
                          </span>
                          {b.vehicleNumber && (
                            <span className="flex items-center gap-1">
                              <MdDirectionsCar className="text-slate-400" />
                              {b.vehicleNumber}
                            </span>
                          )}
                          {b.startTime && (
                            <span className="flex items-center gap-1">
                              <MdAccessTime className="text-slate-400" />
                              {new Date(b.startTime).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                              })}
                            </span>
                          )}
                          <span className="font-bold text-slate-800 ml-auto">
                            ₹{b.totalPrice}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleSkipBookingSelection}
                    className="w-full py-2 rounded-xl border border-dashed border-slate-300 text-slate-600 hover:bg-slate-50 font-bold text-[11px] transition"
                  >
                    Not related to a specific booking → General Inquiry
                  </button>
                </div>
              )}

              {/* Interactive Satisfaction Flow Prompt */}
              {m.isSatisfactionPrompt && !isResolved && (
                <div className="mt-2.5 p-3 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-2.5">
                  <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <span>Did this answer solve your problem?</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSatisfaction(true)}
                      className="px-3 py-1.5 rounded-xl font-bold text-[11px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-all flex items-center gap-1 active:scale-95"
                    >
                      <MdOutlineThumbUp className="text-sm" />
                      <span>Yes, I'm satisfied</span>
                    </button>

                    <button
                      type="button"
                      disabled={isEscalating}
                      onClick={() => handleSatisfaction(false)}
                      className="px-3 py-1.5 rounded-xl font-bold text-[11px] bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 transition-all flex items-center gap-1 active:scale-95 disabled:opacity-50"
                    >
                      {isEscalating ? (
                        <>
                          <span className="w-3 h-3 border-2 border-[#E01E42] border-t-transparent rounded-full animate-spin" />
                          <span>Escalating...</span>
                        </>
                      ) : (
                        <>
                          <MdOutlineThumbDown className="text-sm" />
                          <span>
                            {attemptCount >= 3 ? 'No, escalate to support' : 'No, I need more help'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Predefined Options Tray with Search & Category Filters ── */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/90 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
            <span>Support Topics ({filteredOptions.length})</span>
          </div>

          {/* Quick Search */}
          <div className="relative flex-1 max-w-[220px]">
            <MdSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search support topics..."
              className="w-full pl-7 pr-6 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#E01E42]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <MdClose className="text-xs" />
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1.5 scrollbar-hide text-[10px]">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap transition-colors ${
                activeCategory === cat.id
                  ? 'bg-[#E01E42] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Option Buttons */}
        <div className="flex gap-2 overflow-x-auto pt-1 pb-1 scrollbar-hide">
          {filteredOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectOption(opt)}
              className={`flex-shrink-0 flex items-center gap-1.5 bg-white border px-3 py-1.5 rounded-xl text-[11px] font-bold text-slate-700 shadow-sm active:scale-95 transition hover:border-[#E01E42] hover:bg-rose-50/40 ${
                selectedOption?.id === opt.id
                  ? 'border-[#E01E42] bg-rose-50 text-[#E01E42] font-extrabold'
                  : 'border-slate-200/90'
              }`}
            >
              <span className="text-sm shrink-0">{opt.icon}</span>
              <span className="whitespace-nowrap">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Chat Input Bar ── */}
      <div className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question or select a topic above..."
          rows={1}
          className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#E01E42] resize-none max-h-12 bg-slate-50 focus:bg-white transition"
        />
        <button
          type="button"
          onClick={handleSendInput}
          disabled={!input.trim() || isAiThinking}
          className="w-10 h-10 rounded-xl bg-[#E01E42] hover:bg-[#c41637] disabled:opacity-40 text-white flex items-center justify-center shrink-0 active:scale-95 transition shadow-sm"
        >
          <svg
            width="15"
            height="15"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
            />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default AiChatWindow;
