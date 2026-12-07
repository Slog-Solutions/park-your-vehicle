import { getRedisClient } from "../config/redis.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import { isParkingInsightsQuery, askParkingInsights } from "./parkingInsightsChat.service.js";
import {
  clearParkingContext,
  getParkingContext,
  updateParkingContext,
} from "./conversationContext.service.js";

// ── Fetch real user data from DB for personalized answers ─────────────────────
export const fetchUserContext = async (userId) => {
  if (!userId) return null;
  try {
    const user = await User.findById(userId).select("name phone email").lean();
    if (!user) return null;
    const bookings = await Booking.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("parkingSpace", "name address city")
      .select("status paymentStatus startTime endTime totalAmount pricePerHour createdAt isPass passType")
      .lean();
    return { user, bookings };
  } catch {
    return null;
  }
};

// ── Build personalized text block for relevant intents ────────────────────────
const personalizeResponse = (intentId, baseText, userCtx) => {
  if (!userCtx) return baseText;
  const { user, bookings } = userCtx;
  const name = user?.name?.split(" ")[0] || "there";

  if (["booking_status", "wrong_booking"].includes(intentId)) {
    if (!bookings?.length) return `Hi ${name}! ${baseText}`;
    const lines = bookings.map((b, i) => {
      const space = b.parkingSpace?.name || "Parking";
      const city = b.parkingSpace?.city ? ` (${b.parkingSpace.city})` : "";
      const date = b.startTime ? new Date(b.startTime).toLocaleDateString("en-IN") : "—";
      const amount = b.totalAmount || b.pricePerHour || "—";
      return `${i + 1}. *${space}${city}* — ${date} | Status: *${b.status}* | Payment: *${b.paymentStatus || "—"}* | ₹${amount}`;
    });
    return `Hi ${name}! Here are your recent bookings:\n\n${lines.join("\n")}\n\n${baseText}`;
  }

  if (["refund_status", "payment_failed", "payment_general"].includes(intentId)) {
    const failed = bookings?.filter(b => b.paymentStatus === "failed" || b.paymentStatus === "pending");
    if (failed?.length) {
      const b = failed[0];
      const space = b.parkingSpace?.name || "Parking";
      const date = b.createdAt ? new Date(b.createdAt).toLocaleDateString("en-IN") : "—";
      return `Hi ${name}! I can see your booking at *${space}* on ${date} has payment status: *${b.paymentStatus}*.\n\n${baseText}`;
    }
    return `Hi ${name}! ${baseText}`;
  }

  if (intentId === "greeting") {
    const active = bookings?.find(b => b.status === "active" || b.isCurrentlyParked);
    if (active) {
      const space = active.parkingSpace?.name || "a parking";
      return `Namaste ${name}! 🙏 You have an active booking at *${space}*. How can I help you today?`;
    }
    return `Namaste ${name}! 🙏 Welcome back! How can I help you today?`;
  }

  return baseText;
};

// ── Fuzzy matching helpers ─────────────────────────────────────────────────────
// Character bigram set for a string
const bigrams = (str) => {
  const s = str.toLowerCase().replace(/[^a-z0-9]/g, "");
  const out = new Set();
  for (let i = 0; i < s.length - 1; i++) out.add(s[i] + s[i + 1]);
  return out;
};

// Dice coefficient (bigram overlap similarity), range 0–1
const bigramSimilarity = (a, b) => {
  const ba = bigrams(a);
  const bb = bigrams(b);
  if (!ba.size && !bb.size) return 1;
  if (!ba.size || !bb.size) return 0;
  let inter = 0;
  for (const g of ba) if (bb.has(g)) inter++;
  return (2 * inter) / (ba.size + bb.size);
};

// Returns true if any word in msg is close enough to any word in keyword phrase
const fuzzyMatchKeyword = (normalized, keyword) => {
  const kwLower = keyword.toLowerCase();
  // Fast path: exact containment
  if (normalized.includes(kwLower)) return true;
  // Only fuzz on keywords that are 4+ chars to avoid false positives
  if (kwLower.length < 4) return false;
  const kwWords = kwLower.split(/\s+/).filter(w => w.length >= 4);
  if (kwWords.length === 0) return false;
  const msgWords = normalized.split(/\s+/).filter(w => w.length >= 4);
  return kwWords.every((kw) => msgWords.some((mw) => bigramSimilarity(mw, kw) >= 0.75));
};

// ── Emotion signals ────────────────────────────────────────────────────────────
const ANGER_SIGNALS = [
  "worst", "bad service", "very bad", "terrible", "horrible", "pathetic", "useless", "trash",
  "fraud", "cheat", "scam", "angry", "frustrating", "frustrated", "disgusting", "rubbish",
  "bahut bura", "bekar", "faltu", "kharab", "bakwas", "ganda", "i am angry", "this sucks",
  "worst app", "very bad service", "cheaters", "money wasted", "bura lag raha", "gussa",
  "bura experience", "waste of money", "loota", "loot liya",
];

const URGENCY_SIGNALS = [
  "urgent", "urgently", "emergency", "right now", "immediately", "asap", "abhi", "jaldi",
  "need help now", "help me now", "instant", "priority", "stuck", "stranded", "locked out",
  "help abhi chahiye", "bahut urgent", "ek dum abhi", "turant", "seedha baat",
];

const POSITIVE_SIGNALS = [
  "thank", "thanks", "great", "awesome", "perfect", "shukriya", "dhanyawad", "nice",
  "helpful", "superb", "excellent", "good job", "well done", "acha", "bahut acha",
  "shukriya bhai", "theek hai", "sab sahi", "problem solve", "kaam chal gaya",
];

export const detectEmotion = (msg) => {
  const lower = msg.toLowerCase();
  if (URGENCY_SIGNALS.some((s) => lower.includes(s))) return "urgent";
  if (ANGER_SIGNALS.some((s) => lower.includes(s))) return "angry";
  if (POSITIVE_SIGNALS.some((s) => lower.includes(s))) return "positive";
  return "neutral";
};

const CTX_TTL = 600;
const memoryCtxStore = new Map();

const getContext = async (ticketId) => {
  try {
    const client = getRedisClient();
    if (!client || client.status !== 'ready') {
      return memoryCtxStore.get(ticketId) || { activeContext: null, slots: {}, turn: 0, lastParkingId: null };
    }
    const raw = await Promise.race([
      client.get(`ai:ctx:${ticketId}`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
    ]);
    return raw ? JSON.parse(raw) : (memoryCtxStore.get(ticketId) || { activeContext: null, slots: {}, turn: 0, lastParkingId: null });
  } catch {
    return memoryCtxStore.get(ticketId) || { activeContext: null, slots: {}, turn: 0, lastParkingId: null };
  }
};

const setContext = async (ticketId, ctx) => {
  memoryCtxStore.set(ticketId, ctx);
  try {
    const client = getRedisClient();
    if (!client || client.status !== 'ready') return;
    await Promise.race([
      client.setex(`ai:ctx:${ticketId}`, CTX_TTL, JSON.stringify(ctx)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
    ]);
  } catch { /* non-fatal */ }
};

const clearContext = async (ticketId) => {
  memoryCtxStore.delete(ticketId);
  try {
    const client = getRedisClient();
    if (!client || client.status !== 'ready') return;
    await Promise.race([
      client.del(`ai:ctx:${ticketId}`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
    ]);
  } catch { /* non-fatal */ }
};

const SLOT_FLOWS = {
  find_parking: {
    slots: ["location", "date", "time"],
    questions: {
      location: "📍 Please tell me your location or area where you need parking.",
      date:     "📅 What date do you need parking? (e.g. aaj, kal, 10 June)",
      time:     "⏰ What time do you need the parking spot? (e.g. 5 PM, 18:00, shaam 5 baje)",
    },
    respond: (slots) =>
      `🅿️ Searching for parking in *${slots.location}* on *${slots.date}* at *${slots.time}*...\n\nPlease open the app → Home → enable Location → tap "Find Parking" to see live available slots near you.`,
  },
};

const isSlotFilled = (msg) => {
  const m = msg.trim().toLowerCase();
  const negations = ["no", "nahi", "nope", "skip", "idk", "don't know", "dont know", "pata nahi", "nhi", "na"];
  return m.length >= 2 && !negations.includes(m);
};

// ── Enhanced Hinglish normalization ───────────────────────────────────────────
export const normalizeMessage = (msg) => {
  let s = msg.toLowerCase();

  // Hinglish → English word substitutions
  const subs = [
    [/\bnahi\b/g, "not"], [/\bnhi\b/g, "not"], [/\bnahin\b/g, "not"],
    [/\bkarna\b/g, ""], [/\bkaro\b/g, ""], [/\bkarein\b/g, ""],
    [/\bhai\b/g, ""], [/\bhain\b/g, ""],
    [/\bkaise\b/g, "how"], [/\bkab\b/g, "when"], [/\bkahan\b/g, "where"],
    [/\bkya\b/g, "what"], [/\bkyun\b/g, "why"], [/\bkyon\b/g, "why"],
    [/\bthik hai\b/g, "ok"], [/\btheek hai\b/g, "ok"], [/\btheek\b/g, "ok"],
    [/\bmujhe\b/g, "i need"], [/\bhumein\b/g, "we need"],
    [/\bmeri\b/g, "my"], [/\bmera\b/g, "my"], [/\bapna\b/g, "my"],
    [/\bpaisa\b/g, "money"], [/\bpaise\b/g, "money"],
    [/\bwapas\b/g, "back"], [/\bwapis\b/g, "back"],
    [/\bbooking kar\b/g, "book"], [/\bbook karna\b/g, "book"],
    [/\bcancel kar\b/g, "cancel"], [/\bcancel karna\b/g, "cancel"],
    [/\brefund chahiye\b/g, "refund"], [/\bpaise wapas\b/g, "refund"],
    [/\bgate nahi khul\b/g, "gate not opening"], [/\bgate band\b/g, "gate blocked"],
    [/\bqr kaam nahi\b/g, "qr not working"], [/\bqr scan nahi\b/g, "qr not working"],
    [/\bpassword bhool\b/g, "forgot password"], [/\blogin nahi\b/g, "login issue"],
    [/\botp nahi aaya\b/g, "otp not received"], [/\botp nahi mil\b/g, "otp not received"],
    [/\bapp band ho\b/g, "app crash"], [/\bapp chal nahi\b/g, "app not working"],
    [/\bkitna time\b/g, "how long"], [/\bkitne din\b/g, "how many days"],
    [/\bbaat karna\b/g, "talk"], [/\binsaan se baat\b/g, "human agent"],
    [/\binsan se baat\b/g, "human agent"],
    [/\bachha\b/g, "ok"], [/\bacha\b/g, "ok"],
    [/\bshukriya\b/g, "thanks"], [/\bdhanyawad\b/g, "thanks"],
    [/\bproblem\b/g, "issue"], [/\bpareshani\b/g, "issue"],
    [/\bhelp chahiye\b/g, "need help"], [/\bsahayata\b/g, "help"],
    [/\bpayment nahi hua\b/g, "payment failed"],
    [/\btransaction fail\b/g, "payment failed"],
    [/\bpaise nahi gaye\b/g, "payment failed"],
    [/\bpaise kat gaye\b/g, "payment deducted"],
    [/\bpaise dobara\b/g, "payment again"],
  ];

  for (const [pattern, replacement] of subs) {
    s = s.replace(pattern, replacement);
  }

  return s.replace(/\s{2,}/g, " ").trim();
};

// ── Intent scoring with fuzzy fallback ───────────────────────────────────────
const scoreIntent = (normalized, keywords = []) => {
  let score = 0;
  for (const kw of keywords) {
    const kwLow = kw.toLowerCase();
    const isSingleWord = !kwLow.includes(" ");
    if (isSingleWord) {
      const escaped = kwLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(normalized)) {
        score += 3;
      } else if (kwLow.length >= 4 && fuzzyMatchKeyword(normalized, kw)) {
        score += 2;
      }
    } else if (normalized.includes(kwLow)) {
      score += kwLow.split(" ").length * 3;
    } else if (fuzzyMatchKeyword(normalized, kw)) {
      score += kwLow.split(" ").length * 2;
    }
  }
  return score;
};

const buildClarificationFallback = (message = "") => {
  const isHinglish = /\b(kya|hai|hain|kaise|konsi|kaunsi|kahan|kaha|batao|chahiye|mujhe|aap|mere|meri|karo|kare|karna|inme|iska|iske|baare|thoda|samajh|nahi|kitna|kab)\b/i.test(
    String(message || "")
  );
  if (isHinglish) {
    return "Mujhe yeh poori tarah samajh nahi aaya — kya aap iske baare mein thoda aur bata sakte hain?";
  }
  return "I didn't quite understand that — could you explain a bit more about what you're looking for?";
};

// ── Intents ────────────────────────────────────────────────────────────────────
export const INTENTS = [
  {
    id: "human_agent", priority: 200,
    keywords: [
      "agent", "human", "real person", "talk to someone", "support agent", "live agent",
      "representative", "insan se baat", "insaan se baat", "operator", "connect me",
      "kisi se baat", "banda chahiye", "asli insaan", "real human", "call agent",
    ],
    response: () => ({ text: `👨‍💼 Connecting you with a support agent right away...\n\nYou can also tap the 📞 *Call Support* button below to speak with someone immediately.\n\nAapka ticket utha liya gaya hai — ek agent jald hi aapse contact karega.`, escalate: true }),
  },
  {
    id: "emergency_help", priority: 190, emotionOverride: "urgent",
    keywords: [
      "urgent help", "need help now", "emergency", "help abhi", "jaldi help",
      "stuck", "stranded", "locked out", "bahut urgent", "asap", "ek dum abhi",
      "turant madad", "abhi chahiye",
    ],
    response: () => ({ text: `⚡ *This sounds urgent — I'm prioritizing you right now.*\n\nPlease tap the 📞 *Call Support* button below for an immediate connection to our team.\n\nIf you're locked out of the parking, use the **Emergency Access** button inside your active booking on the app.`, escalate: true }),
  },
  {
    id: "angry_user", priority: 180, emotionOverride: "angry",
    keywords: ANGER_SIGNALS,
    response: () => ({ text: `I'm really sorry about this experience 😔\n\nAapki pareshani bilkul samajh aa rahi hai. Please tell me exactly what went wrong and I'll make sure it gets resolved as fast as possible.\n\nFor urgent escalation, tap 📞 *Call Support* — a real agent will pick up immediately.` }),
  },
  {
    id: "thanks", priority: 170, emotionOverride: "positive",
    keywords: POSITIVE_SIGNALS,
    response: () => ({ text: `You're welcome! 😊 Khushi hui ki help kar paaya.\n\nKoi aur help chahiye toh bataiye! Is there anything else I can assist you with?` }),
  },
  {
    id: "greeting", priority: 160,
    keywords: [
      "hello", "hi", "hey", "namaste", "namaskar", "helo", "good morning", "good evening",
      "sup", "hii", "hy", "kya haal", "kaisa hai", "salam", "assalam",
      "good afternoon", "hola", "yo", "wassup",
    ],
    response: () => ({ text: `Namaste! 🙏 Welcome to Parking Support.\n\nMain aapki kaise help kar sakta hoon? Here's what I can help with:\n\n• 🅿️ Find & book parking\n• 💳 Payment issues / refund\n• ❌ Cancel booking\n• 🚗 Gate / access problems\n• 👤 Account & login help\n• 📞 Talk to a live agent\n\nBas type karo apni problem!` }),
  },
  {
    id: "payment_failed", priority: 150,
    keywords: [
      "payment failed", "payment unsuccessful", "payment nahi hua", "transaction failed",
      "payment error", "charge failed", "payment decline", "payment nahi gaya",
      "paise nahi gaye", "payment ho nahi raha", "payment stuck", "payment issue",
      "transaction fail ho gaya", "money deducted", "paise kat gaye",
    ],
    outputContext: "payment_failed_context",
    response: () => ({ text: `💳 Sorry to hear your payment failed!\n\nCommon reasons:\n• Network issue during checkout\n• Insufficient balance / bank timeout\n• Card/UPI limit exceeded\n\nKya aap chahte hain:\n👉 **Retry the payment** — dobara try karein\n👉 **Use a different payment method** — alag method use karein` }),
  },
  {
    id: "retry_payment", priority: 150, inputContext: "payment_failed_context",
    keywords: [
      "retry", "try again", "pay again", "retry payment", "dobara", "haan", "yes",
      "ok retry", "re-try", "phir se", "ek baar aur", "again try",
    ],
    response: () => ({ text: `🔄 Redirecting you to the payment screen.\n\nGo to **My Bookings → Failed Payment → Retry**.\nMake sure your internet is stable. We support:\n💰 UPI | 💳 Card | 👛 Wallet`, clearContext: true }),
  },
  {
    id: "change_payment_method", priority: 150, inputContext: "payment_failed_context",
    keywords: [
      "different method", "change payment", "another method", "use upi", "use card",
      "dusra method", "change karna", "other method", "switch", "alag method",
      "dusra tarika", "method badlo",
    ],
    response: () => ({ text: `You can switch to any of these methods:\n\n💰 **UPI** — Google Pay, PhonePe, Paytm\n💳 **Debit / Credit Card**\n👛 **In-app Wallet**\n\nGo to: **My Bookings → Failed Payment → Change Method**`, clearContext: true }),
  },
  {
    id: "cancel_booking", priority: 140,
    keywords: [
      "cancel booking", "booking cancel", "cancel karna", "cancel my booking",
      "cancel reservation", "booking hatao", "remove booking", "cancel karna hai",
      "booking band karo", "slot cancel", "booking cancel kaise", "booking khatam",
    ],
    outputContext: "cancel_booking_context",
    response: () => ({ text: `❌ *Cancelling your booking:*\n\n1. Go to **My Bookings**\n2. Tap the booking you want to cancel\n3. Tap **"Cancel Booking"**\n4. Confirm\n\n📋 *Cancellation Policy:*\n• Cancelled 1+ hour before → **Full refund** (poora paisa wapas)\n• Within 1 hour → Partial refund\n• No-show → No refund\n\nKya aap refund process ke baare mein jaanna chahte hain?` }),
  },
  {
    id: "cancel_refund_yes", priority: 140, inputContext: "cancel_booking_context",
    keywords: [
      "yes", "haan", "tell me refund", "what about refund", "refund kab milega",
      "refund details", "sure", "ok", "ha", "bilkul", "zaroor", "batao",
    ],
    response: () => ({ text: `💰 *Refund Details:*\n\n• Full refund → back to original payment in **3–7 business days**\n• Partial refund → 3–5 days\n• Wallet credits → instant (turant)\n\nRefund track karo: **My Wallet → Transaction History**\n\n7 din baad bhi nahi aaya? Tap 📞 *Call Support* — we'll investigate right away.`, clearContext: true }),
  },
  {
    id: "cancel_refund_no", priority: 140, inputContext: "cancel_booking_context",
    keywords: [
      "no", "nahi", "not needed", "okay", "ok", "theek hai", "nope", "skip",
      "its fine", "nhi chahiye", "rehne do",
    ],
    response: () => ({ text: `Alright! Koi aur sawaal ho toh zaroor puchein. 😊`, clearContext: true }),
  },
  {
    id: "wrong_booking", priority: 130,
    keywords: [
      "wrong time", "wrong booking", "wrong date", "galat time", "galat booking",
      "modify booking", "change time", "edit booking", "reschedule", "booked wrong",
      "galat slot", "timing change", "date change karna", "time badlna",
    ],
    outputContext: "cancel_booking_context",
    response: () => ({ text: `📅 *Wrong booking time? Here's what to do:*\n\n1. Cancel the current booking (**My Bookings → Cancel**)\n2. Rebook with the correct time slot\n\nIf cancelled 1+ hour before, you get a **full refund** automatically.\n\n*Refund ke baare mein detail chahiye?*` }),
  },
  {
    id: "refund_status", priority: 120,
    keywords: [
      "refund", "refund kab", "money back", "wapas kab", "refund status",
      "refund processed", "refund nahi aaya", "where is refund", "refund pending",
      "paisa wapas kab", "refund kab milega", "return money", "paise wapas chahiye",
      "refund ho gaya", "refund aa gaya",
    ],
    response: () => ({ text: `💰 *Refund Status:*\n\nRefunds take **3–7 business days** after cancellation.\n\nKaise check karein:\n1. Go to **My Wallet → Transaction History**\n2. Look for "Refund Pending" or "Refund Credited"\n\nRefund still not received after 7 days? Tap 📞 *Call Support* — we'll investigate immediately.` }),
  },
  {
    id: "find_parking", priority: 110, slotFlow: "find_parking",
    keywords: [
      "find parking", "book parking", "parking kaise milegi", "parking dikhao",
      "nearby parking", "parking book kaise kare", "slot reserve karna hai",
      "mujhe parking chahiye", "parking chahiye", "parking dhundho",
      "available parking", "parking near me", "parking kaha milegi",
      "parking slot chahiye", "parking book karna", "jagah chahiye parking",
      "parking aaas paas", "nearest parking",
    ],
    response: (slots) => ({ text: SLOT_FLOWS.find_parking.respond(slots) }),
  },
  {
    id: "parking_access", priority: 105,
    keywords: [
      "access", "gate not opening", "barrier", "qr not working", "scan nahi ho raha",
      "enter nahi ho raha", "gate blocked", "cant enter", "andar nahi ja raha",
      "can't access", "parking open nahi", "code not working", "pin wrong",
      "gate nahi khul raha", "gate band hai", "qr kaam nahi kar raha",
      "barrier up nahi ho raha", "andar kaise jaun", "inside kaise jaun",
      "parking nahi khul rahi", "enter nahi ho raha hu",
    ],
    response: () => ({ text: `🚗 *Parking Gate / Access Issue?*\n\nStep-by-step fix:\n1. Open app → **Active Bookings**\n2. Tap the 📱 QR icon to **refresh your access code**\n3. Hold QR scanner at 10–15 cm distance\n4. If still not working → tap **"Emergency Access"** inside the booking\n\n*Tried all of this?* Tap 📞 *Call Support* — we can open the gate remotely. 🔓` }),
  },
  {
    id: "payment_general", priority: 100,
    keywords: [
      "payment", "pay", "paisa", "transaction", "charge", "amount", "fees",
      "cost", "price", "how to pay", "payment method", "upi", "kitna lagega",
      "charges kya hain", "price kya hai", "payment kaise kare", "pay kaise kare",
      "total kitna", "amount kitna",
    ],
    response: () => ({ text: `💳 *Payment Help*\n\nAccepted methods:\n• 💰 UPI (Google Pay, PhonePe, Paytm)\n• 💳 Debit / Credit Cards\n• 👛 In-app Wallet\n\nCommon issues:\n• **Payment failed** → retry or change method\n• **Incorrect charge** → contact support with booking ID\n• **Refund** → check My Wallet\n\nAapko exactly kya problem aa rahi hai payment mein?` }),
  },
  {
    id: "account_issue", priority: 95,
    keywords: [
      "account", "login", "sign in", "password", "forgot password", "email",
      "profile", "password bhool gaya", "login nahi ho raha", "otp", "otp nahi aaya",
      "account band", "account issue", "profile update", "number change",
      "email change", "login problem", "sign up", "register", "otp nahi mil raha",
      "password reset", "account kaise banaye",
    ],
    response: () => ({ text: `👤 *Account Help:*\n\n• **Forgot password** → Tap "Forgot Password" on login screen\n• **OTP not received** → Check spam, tap "Resend OTP" after 30 sec\n• **OTP nahi aa raha** → Ensure mobile network is working; retry after 30 sec\n• **Email not recognized** → Try your phone number instead\n• **Update profile** → Settings → Edit Profile\n\nPuri tarah locked out ho gaye? Contact support with your registered phone number and we'll verify your identity.` }),
  },
  {
    id: "seller_earnings", priority: 90,
    keywords: [
      "earnings", "payout", "revenue", "withdrawal", "listing", "my spot",
      "host", "earn", "income", "payment kab", "paise kab milenge", "seller payment",
      "kamaai", "meri earning", "host payment", "spot ka paisa", "listing payment",
      "withdrawal kaise", "bank mein paisa",
    ],
    response: () => ({ text: `🏦 *Seller / Host Earnings:*\n\n• Payouts → every **Monday** for previous week's completed bookings\n• Minimum payout: ₹100\n• Check: **My Earnings → Payout History**\n\n*Listing tips:*\n• New listings go live within **24 hours** after verification\n• Update bank details: **Settings → Payouts**\n\nKoi aur sawaal ho toh batao!` }),
  },
  {
    id: "app_issue", priority: 85,
    keywords: [
      "app crash", "app not working", "not loading", "slow", "bug", "error",
      "update", "freezing", "app band ho raha", "app chal nahi raha", "app hangs",
      "app open nahi ho rahi", "app close ho rahi", "app restart", "app issue",
      "loading nahi ho raha", "screen freeze", "app black screen",
    ],
    response: () => ({ text: `📱 *App Not Working?*\n\nTry these in order:\n1. **Force-close** and reopen the app\n2. Check for **app updates** (App Store / Play Store)\n3. **Clear cache**: Phone Settings → Apps → Parking App → Clear Cache\n4. **Restart** your phone\n5. Uninstall and **reinstall**\n\nStill not fixed? Please share the exact error message and your device model — we'll escalate to our tech team. 🛠️` }),
  },
  {
    id: "booking_status", priority: 80,
    keywords: [
      "booking status", "my booking", "where is booking", "active booking",
      "booking details", "booking confirm", "booking nahi dikh raha", "booking history",
      "meri booking", "booking kab se", "booking check", "booking info",
      "booking confirm hua", "ticket status", "booking dikh nahi raha",
    ],
    response: () => ({ text: `📋 *Your Bookings:*\n\nFind all bookings at **Home → My Bookings**:\n\n• ✅ **Active** — currently valid\n• 🕐 **Upcoming** — future bookings\n• ✔️ **Completed** — past history\n• ❌ **Cancelled** — cancelled ones\n\nBooking not showing up? Share your booking reference number and I'll look into it right away.` }),
  },
  {
    id: "pass_query", priority: 75,
    keywords: [
      "pass", "weekly pass", "monthly pass", "subscription", "pass kya hai",
      "pass kaise lete", "monthly parking", "weekly parking", "long term parking",
      "permanent parking", "mahina parking", "hafte ka pass",
    ],
    response: () => ({ text: `🎫 *Parking Pass / Subscription:*\n\nWe offer:\n• **Weekly Pass** — book a spot for the whole week\n• **Monthly Pass** — best for daily commuters\n\nHow to get one:\n1. Go to **Home → Parking Spaces**\n2. Select a space\n3. Tap **"Get Pass"** → choose Weekly or Monthly\n\nPass cancel karna ho ya refund chahiye? Support tap karein! 😊` }),
  },
  {
    id: "call_request", priority: 72,
    keywords: [
      "call me", "call karo", "call chahiye", "phone karo", "call back",
      "call request", "agent call kare", "call karein", "mujhe call karo",
      "callback chahiye", "phone support",
    ],
    response: () => ({ text: `📞 *Requesting a callback for you!*\n\nTap the **📞 Call Now** button below — an agent will call you back within seconds via our masked support line.\n\nAapka number safe hai — call Exotel ke through aayega (masked number).`, escalate: false }),
  },
];

const SMART_FALLBACK = `Hmm, I didn't fully understand that. 🤔\n\nAap yeh topics ke baare mein pooch sakte hain:\n\n• 🅿️ Find / book parking\n• 💳 Payment failed / refund\n• ❌ Cancel booking\n• 🚗 Gate / access issues\n• 👤 Account / login help\n• 🎫 Parking pass / subscription\n• 📞 Talk to a live agent\n\nPlease apni problem thodi aur detail mein batayein — main help kar dunga!`;

export const respond = async (message, ticketId = "default", userId = null, opts = {}) => {
  if (opts?.resetContext) {
    await Promise.all([clearContext(ticketId), clearParkingContext(ticketId)]);
  }
  const ctx = await getContext(ticketId);
  const parkingCtx = await getParkingContext(ticketId);
  ctx.turn = (ctx.turn || 0) + 1;

  // ── Parking Analytics Fast-path ─────────────────────────────────────────
  // Hand off parking rush-hour, occupancy, 2W/4W, check-in & slot-full queries
  // to the Scikit-Learn ML chatbot engine (with multi-turn parking memory).
  const hasParkingCtx = Boolean(parkingCtx?.parking_id || ctx.lastParkingId);
  const hasPendingClarification = Boolean(parkingCtx?.pending_clarification || opts?.action);
  const matchesListedResult =
    Array.isArray(parkingCtx?.last_search_results) &&
    parkingCtx.last_search_results.some((item) => {
      const typed = String(message || '')
        .toLowerCase()
        .replace(/^(?:yes|haan|han|ok|okay|ji|sure|please)\s+/i, '')
        .trim();
      if (typed.length < 3) return false;
      const nameLower = String(item?.parking_name || '').toLowerCase().trim();
      const baseName = nameLower.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const idLower = String(item?.parking_id || '').toLowerCase().trim();
      return (
        (nameLower && (nameLower === typed || nameLower.includes(typed) || typed.includes(nameLower))) ||
        (baseName.length >= 3 && (baseName === typed || baseName.includes(typed) || typed.includes(baseName))) ||
        (idLower && typed.includes(idLower))
      );
    });
  if (isParkingInsightsQuery(message, hasParkingCtx, hasPendingClarification || matchesListedResult)) {
    const insightResult = await askParkingInsights(
      message,
      null,
      parkingCtx?.parking_id || ctx.lastParkingId || null,
      parkingCtx,
      { location: opts?.location || null, locationError: opts?.locationError || null, action: opts?.action || null }
    );
    if (insightResult.confidence === "high" || insightResult.confidence === "medium") {
      const isSearchIntent =
        insightResult.intent === "parking_search" || insightResult.intent === "nearby_parking_search";
      if (isSearchIntent) {
        if (ctx.lastParkingId) {
          ctx.lastParkingId = null;
          await setContext(ticketId, ctx);
        }
      } else if (insightResult.parking_id) {
        ctx.lastParkingId = insightResult.parking_id;
        await setContext(ticketId, ctx);
      }
      if (insightResult.context) {
        const ctxPatch =
          insightResult.parking_id && insightResult.context.active_search === undefined
            ? { ...insightResult.context, active_search: null }
            : insightResult.context;
        await updateParkingContext(ticketId, ctxPatch);
      }
      return {
        answer: insightResult.answer,
        confidence: insightResult.confidence,
        matchedIntent: `parking_insight:${insightResult.intent}`,
        parkingId: insightResult.parking_id || null,
        card: insightResult.card || null,
        data: insightResult.data || null,
        source: insightResult.source || null,
        as_of: insightResult.as_of || null,
        schema_version: insightResult.schema_version || 1,
        context: insightResult.context || null,
        error: insightResult.error || null,
        clarification: insightResult.clarification || null,
        escalate: false,
      };
    }
    // If ML service & fallback both fail, fall through to normal intent pipeline
  }
  // ────────────────────────────────────────────────────────────────────────

  const userCtx = await fetchUserContext(userId);

  const emotion = detectEmotion(message);
  const normalized = normalizeMessage(message);

  // Emotion-first routing
  if (emotion !== "neutral") {
    const emotionIntent = INTENTS.find((i) => i.emotionOverride === emotion);
    if (emotionIntent) {
      const keywordScore = INTENTS
        .filter((i) => !i.emotionOverride && !i.inputContext)
        .map((i) => ({ i, s: scoreIntent(normalized, i.keywords) * i.priority }))
        .sort((a, b) => b.s - a.s)[0];
      if (!keywordScore || keywordScore.s < 300) {
        const result = emotionIntent.response();
        await clearContext(ticketId);
        return { answer: result.text, confidence: "high", matchedIntent: emotionIntent.id, escalate: result.escalate || false };
      }
    }
  }

  // Slot filling flow
  if (ctx.activeContext?.startsWith("slot:")) {
    const flowName = ctx.activeContext.replace("slot:", "");
    const flow = SLOT_FLOWS[flowName];
    if (flow) {
      const pendingSlot = flow.slots.find((s) => !ctx.slots?.[s]);
      if (pendingSlot && isSlotFilled(message)) {
        ctx.slots = { ...ctx.slots, [pendingSlot]: message.trim() };
        const moreMissing = flow.slots.find((s) => !ctx.slots[s]);
        if (moreMissing) {
          await setContext(ticketId, ctx);
          return { answer: flow.questions[moreMissing], confidence: "high", matchedIntent: `slot:${flowName}` };
        }
        const intent = INTENTS.find((i) => i.slotFlow === flowName);
        const result = intent.response(ctx.slots);
        await clearContext(ticketId);
        return { answer: result.text, confidence: "high", matchedIntent: intent.id };
      }
    }
  }

  // Context-based follow-up
  if (ctx.activeContext && !ctx.activeContext.startsWith("slot:")) {
    const followUps = INTENTS
      .filter((i) => i.inputContext === ctx.activeContext)
      .map((i) => ({ i, s: scoreIntent(normalized, i.keywords) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    if (followUps.length > 0) {
      const { i: intent } = followUps[0];
      const result = intent.response(ctx.slots, ctx);
      if (result.clearContext) await clearContext(ticketId);
      else await setContext(ticketId, { ...ctx, activeContext: intent.outputContext || ctx.activeContext });
      return { answer: result.text, confidence: "high", matchedIntent: intent.id, escalate: result.escalate || false };
    }
    const lower = normalized.trim();
    if (/^(yes|haan|ok|sure|yep|yeah|bilkul|ha|zaroor)$/.test(lower))
      return { answer: `Got it! Aur kuch help chahiye toh batao?`, confidence: "high", matchedIntent: "generic_yes" };
    if (/^(no|nahi|nope|not now|its fine|theek hai|rehne do|nhi)$/.test(lower)) {
      await clearContext(ticketId);
      return { answer: `Alright! Feel free to ask if you need anything else. 😊`, confidence: "high", matchedIntent: "generic_no" };
    }
  }

  // Main intent scoring (with fuzzy matching)
  const scored = INTENTS
    .filter((i) => !i.inputContext)
    .map((i) => ({ i, s: scoreIntent(normalized, i.keywords) * (i.priority || 50) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  if (scored.length > 0) {
    const { i: intent } = scored[0];
    if (intent.slotFlow) {
      const flow = SLOT_FLOWS[intent.slotFlow];
      const firstMissing = flow.slots.find((s) => !(ctx.slots?.[s]));
      if (firstMissing) {
        await setContext(ticketId, { ...ctx, activeContext: `slot:${intent.slotFlow}`, slots: {} });
        return { answer: flow.questions[firstMissing], confidence: "high", matchedIntent: intent.id };
      }
    }
    const result = intent.response(ctx.slots, ctx);
    await setContext(ticketId, { ...ctx, activeContext: intent.outputContext || null });
    const personalizedAnswer = personalizeResponse(intent.id, result.text, userCtx);
    return { answer: personalizedAnswer, confidence: "high", matchedIntent: intent.id, escalate: result.escalate || false };
  }

  await clearContext(ticketId);
  return { answer: buildClarificationFallback(message), confidence: "low", matchedIntent: "fallback" };
};

export const FAQ_DATABASE = INTENTS
  .filter((i) => !i.inputContext && !i.emotionOverride)
  .map((i) => ({ id: i.id, question: i.keywords?.[0] || i.id }));
