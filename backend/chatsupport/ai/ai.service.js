import { getRedisClient } from "../../config/redis.js";
import User from "../../models/User.js";
import Booking from "../../models/Booking.js";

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

const ANGER_SIGNALS = [
  "worst", "bad service", "very bad", "terrible", "horrible", "pathetic", "useless", "trash",
  "fraud", "cheat", "scam", "angry", "frustrating", "frustrated", "disgusting", "rubbish",
  "bahut bura", "bekar", "faltu", "kharab", "bakwas", "ganda", "i am angry", "this sucks",
  "worst app", "very bad service", "cheaters", "money wasted",
];

const URGENCY_SIGNALS = [
  "urgent", "urgently", "emergency", "right now", "immediately", "asap", "abhi", "jaldi",
  "need help now", "help me now", "instant", "priority", "stuck", "stranded", "locked out",
  "help abhi chahiye", "bahut urgent",
];

const POSITIVE_SIGNALS = [
  "thank", "thanks", "great", "awesome", "perfect", "shukriya", "dhanyawad", "nice",
  "helpful", "superb", "excellent", "good job", "well done", "acha", "bahut acha",
];

export const detectEmotion = (msg) => {
  const lower = msg.toLowerCase();
  if (URGENCY_SIGNALS.some((s) => lower.includes(s))) return "urgent";
  if (ANGER_SIGNALS.some((s) => lower.includes(s))) return "angry";
  if (POSITIVE_SIGNALS.some((s) => lower.includes(s))) return "positive";
  return "neutral";
};

const CTX_TTL = 600;

const getContext = async (ticketId) => {
  try {
    const raw = await getRedisClient().get(`ai:ctx:${ticketId}`);
    return raw ? JSON.parse(raw) : { activeContext: null, slots: {}, turn: 0 };
  } catch {
    return { activeContext: null, slots: {}, turn: 0 };
  }
};

const setContext = async (ticketId, ctx) => {
  try {
    await getRedisClient().setex(`ai:ctx:${ticketId}`, CTX_TTL, JSON.stringify(ctx));
  } catch { /* non-fatal */ }
};

const clearContext = async (ticketId) => {
  try { await getRedisClient().del(`ai:ctx:${ticketId}`); } catch { /* non-fatal */ }
};

const SLOT_FLOWS = {
  find_parking: {
    slots: ["location", "date", "time"],
    questions: {
      location: "📍 Please tell me your location or area where you need parking.",
      date:     "📅 What date do you need parking? (e.g. today, tomorrow, 10 June)",
      time:     "⏰ What time do you need the parking spot? (e.g. 5 PM, 18:00)",
    },
    respond: (slots) =>
      `🅿️ Searching for parking in *${slots.location}* on *${slots.date}* at *${slots.time}*...\n\nPlease open the app → Home → enable Location → tap "Find Parking" to see live available slots near you.`,
  },
};

const isSlotFilled = (msg) => {
  const m = msg.trim().toLowerCase();
  const negations = ["no", "nahi", "nope", "skip", "idk", "don't know", "dont know"];
  return m.length >= 2 && !negations.includes(m);
};

export const INTENTS = [
  {
    id: "human_agent", priority: 200,
    keywords: ["agent", "human", "real person", "talk to someone", "support agent", "live agent", "representative", "insan se baat", "operator", "connect me"],
    response: () => ({ text: `👨‍💼 Connecting you with a support agent right away...\n\nYou can also tap the 📞 *Call Support* button below to speak with someone immediately.`, escalate: true }),
  },
  {
    id: "emergency_help", priority: 190, emotionOverride: "urgent",
    keywords: ["urgent help", "need help now", "emergency", "help abhi", "jaldi help", "stuck", "stranded", "locked out", "bahut urgent", "asap"],
    response: () => ({ text: `⚡ *This sounds urgent — I'm prioritizing you right now.*\n\nPlease tap the 📞 *Call Support* button below for an immediate connection to our team.\n\nIf you're locked out of the parking, use the **Emergency Access** button inside your active booking on the app.`, escalate: true }),
  },
  {
    id: "angry_user", priority: 180, emotionOverride: "angry",
    keywords: ANGER_SIGNALS,
    response: () => ({ text: `I'm really sorry about this experience 😔\n\nYour frustration is completely valid. Please tell me exactly what went wrong and I'll make sure it gets resolved as fast as possible.\n\nFor urgent escalation, tap 📞 *Call Support* — a real agent will pick up immediately.` }),
  },
  {
    id: "thanks", priority: 170, emotionOverride: "positive",
    keywords: POSITIVE_SIGNALS,
    response: () => ({ text: `You're welcome! 😊 Happy I could help.\n\nIs there anything else you'd like assistance with?` }),
  },
  {
    id: "greeting", priority: 160,
    keywords: ["hello", "hi", "hey", "namaste", "namaskar", "helo", "good morning", "good evening", "sup", "hii", "hy"],
    response: () => ({ text: `Namaste! 🙏 Welcome to Parking Support.\n\nMain aapki kaise help kar sakta hoon? Here's what I can help with:\n\n• 🅿️ Find & book parking\n• 💳 Payment issues\n• ❌ Cancel booking / refund\n• 🚗 Gate / access problems\n• 👤 Account & login help\n• 📞 Talk to a live agent` }),
  },
  {
    id: "payment_failed", priority: 150,
    keywords: ["payment failed", "payment unsuccessful", "payment nahi hua", "transaction failed", "payment error", "charge failed", "payment decline", "payment nahi gaya"],
    outputContext: "payment_failed_context",
    response: () => ({ text: `💳 Sorry to hear your payment failed!\n\nCommon reasons:\n• Network issue during checkout\n• Insufficient balance\n• Bank timeout\n\nWould you like to:\n👉 **Retry the payment**\n👉 **Use a different payment method**` }),
  },
  {
    id: "retry_payment", priority: 150, inputContext: "payment_failed_context",
    keywords: ["retry", "try again", "pay again", "retry payment", "dobara", "haan", "yes", "ok retry", "re-try"],
    response: () => ({ text: `🔄 Redirecting you to the payment screen.\n\nGo to **My Bookings → Failed Payment → Retry**.\nMake sure your internet is stable. We support:\n💰 UPI | 💳 Card | 👛 Wallet`, clearContext: true }),
  },
  {
    id: "change_payment_method", priority: 150, inputContext: "payment_failed_context",
    keywords: ["different method", "change payment", "another method", "use upi", "use card", "dusra method", "change karna", "other method", "switch"],
    response: () => ({ text: `You can switch to any of these methods:\n\n💰 **UPI** — Google Pay, PhonePe, Paytm\n💳 **Debit / Credit Card**\n👛 **In-app Wallet**\n\nGo to: **My Bookings → Failed Payment → Change Method**`, clearContext: true }),
  },
  {
    id: "cancel_booking", priority: 140,
    keywords: ["cancel booking", "booking cancel", "cancel karna", "cancel my booking", "cancel reservation", "booking hatao", "remove booking", "cancel karna hai"],
    outputContext: "cancel_booking_context",
    response: () => ({ text: `❌ *Cancelling your booking:*\n\n1. Go to **My Bookings**\n2. Tap the booking you want to cancel\n3. Tap **"Cancel Booking"**\n4. Confirm\n\n📋 *Policy:*\n• Cancelled 1+ hour before → **Full refund**\n• Within 1 hour → Partial refund\n• No-show → No refund\n\nWould you like to know more about the **refund process**?` }),
  },
  {
    id: "cancel_refund_yes", priority: 140, inputContext: "cancel_booking_context",
    keywords: ["yes", "haan", "tell me refund", "what about refund", "refund kab milega", "refund details", "sure", "ok"],
    response: () => ({ text: `💰 *Refund Details:*\n\n• Full refund → back to original payment in **3–7 business days**\n• Partial refund → 3–5 days\n• Wallet credits → instant\n\nTrack your refund: **My Wallet → Transaction History**\n\nIf it's been more than 7 days, tap 📞 *Call Support* and we'll investigate right away.`, clearContext: true }),
  },
  {
    id: "cancel_refund_no", priority: 140, inputContext: "cancel_booking_context",
    keywords: ["no", "nahi", "not needed", "okay", "ok", "theek hai", "nope", "skip", "its fine"],
    response: () => ({ text: `Alright! Let me know if you need anything else. 😊`, clearContext: true }),
  },
  {
    id: "wrong_booking", priority: 130,
    keywords: ["wrong time", "wrong booking", "wrong date", "galat time", "galat booking", "modify booking", "change time", "edit booking", "reschedule", "booked wrong"],
    outputContext: "cancel_booking_context",
    response: () => ({ text: `📅 *Wrong booking time? Here's what to do:*\n\n1. Cancel the current booking (**My Bookings → Cancel**)\n2. Rebook with the correct time slot\n\nIf cancelled 1+ hour before, you get a **full refund** automatically.\n\n*Want details about the refund for this?*` }),
  },
  {
    id: "refund_status", priority: 120,
    keywords: ["refund", "refund kab", "money back", "wapas kab", "refund status", "refund processed", "refund nahi aaya", "where is refund", "refund pending"],
    response: () => ({ text: `💰 *Refund Status:*\n\nRefunds take **3–7 business days** after cancellation.\n\nHow to check:\n1. Go to **My Wallet → Transaction History**\n2. Look for "Refund Pending" or "Refund Credited"\n\nRefund still not received after 7 days? Tap 📞 *Call Support* — we'll investigate immediately.` }),
  },
  {
    id: "find_parking", priority: 110, slotFlow: "find_parking",
    keywords: ["find parking", "book parking", "parking kaise milegi", "parking dikhao", "nearby parking", "parking book kaise kare", "slot reserve karna hai", "mujhe parking chahiye", "parking chahiye", "parking dhundho", "available parking", "parking near me", "parking kaha milegi"],
    response: (slots) => ({ text: SLOT_FLOWS.find_parking.respond(slots) }),
  },
  {
    id: "parking_access", priority: 105,
    keywords: ["access", "gate not opening", "barrier", "qr not working", "scan nahi ho raha", "enter nahi ho raha", "gate blocked", "cant enter", "andar nahi ja raha", "can't access", "parking open nahi", "code not working", "pin wrong", "gate nahi khul raha"],
    response: () => ({ text: `🚗 *Parking Gate / Access Issue?*\n\nStep-by-step fix:\n1. Open app → **Active Bookings**\n2. Tap the 📱 QR icon to **refresh your access code**\n3. Hold QR scanner at 10–15 cm distance\n4. If still not working → tap **"Emergency Access"** inside the booking\n\n*Tried all of this?* Tap 📞 *Call Support* — we can open the gate remotely. 🔓` }),
  },
  {
    id: "payment_general", priority: 100,
    keywords: ["payment", "pay", "paisa", "transaction", "charge", "amount", "fees", "cost", "price", "how to pay", "payment method", "upi"],
    response: () => ({ text: `💳 *Payment Help*\n\nAccepted methods:\n• 💰 UPI (Google Pay, PhonePe, Paytm)\n• 💳 Debit / Credit Cards\n• 👛 In-app Wallet\n\nCommon issues:\n• **Payment failed** → retry or change method\n• **Incorrect charge** → contact support with booking ID\n• **Refund** → check My Wallet\n\nWhat specific payment issue are you facing?` }),
  },
  {
    id: "account_issue", priority: 95,
    keywords: ["account", "login", "sign in", "password", "forgot password", "email", "profile", "password bhool gaya", "login nahi ho raha", "otp", "otp nahi aaya"],
    response: () => ({ text: `👤 *Account Help:*\n\n• **Forgot password** → Tap "Forgot Password" on login screen\n• **OTP not received** → Check spam, tap "Resend OTP" after 30 sec\n• **Email not recognized** → Try your phone number instead\n• **Update profile** → Settings → Edit Profile\n\nLocked out completely? Contact support with your registered phone number and we'll verify your identity.` }),
  },
  {
    id: "seller_earnings", priority: 90,
    keywords: ["earnings", "payout", "revenue", "withdrawal", "listing", "my spot", "host", "earn", "income", "payment kab", "paise kab milenge", "seller payment"],
    response: () => ({ text: `🏦 *Seller / Host Earnings:*\n\n• Payouts → every **Monday** for previous week's completed bookings\n• Minimum payout: ₹100\n• Check: **My Earnings → Payout History**\n\n*Listing tips:*\n• New listings go live within **24 hours** after verification\n• Update bank details: **Settings → Payouts**\n\nNeed anything else?` }),
  },
  {
    id: "app_issue", priority: 85,
    keywords: ["app crash", "app not working", "not loading", "slow", "bug", "error", "update", "freezing", "app band ho raha", "app chal nahi raha", "app hangs"],
    response: () => ({ text: `📱 *App Not Working?*\n\nTry these in order:\n1. **Force-close** and reopen the app\n2. Check for **app updates** (App Store / Play Store)\n3. **Clear cache**: Phone Settings → Apps → Parking App → Clear Cache\n4. **Restart** your phone\n5. Uninstall and **reinstall**\n\nStill not fixed? Please share the exact error message and your device model — we'll escalate to our tech team. 🛠️` }),
  },
  {
    id: "booking_status", priority: 80,
    keywords: ["booking status", "my booking", "where is booking", "active booking", "booking details", "booking confirm", "booking nahi dikh raha", "booking history"],
    response: () => ({ text: `📋 *Your Bookings:*\n\nFind all bookings at **Home → My Bookings**:\n\n• ✅ **Active** — currently valid\n• 🕐 **Upcoming** — future bookings\n• ✔️ **Completed** — past history\n• ❌ **Cancelled** — cancelled ones\n\nBooking not showing up? Share your booking reference number and I'll look into it right away.` }),
  },
];

const SMART_FALLBACK = `Hmm, I didn't fully understand that. 🤔\n\nAap yeh topics ke baare mein pooch sakte hain:\n\n• 🅿️ Find / book parking\n• 💳 Payment failed / refund\n• ❌ Cancel booking\n• 🚗 Gate / access issues\n• 👤 Account / login help\n• 📞 Talk to a live agent\n\nPlease describe your issue in a bit more detail and I'll help right away!`;

const normalizeMessage = (msg) =>
  msg.toLowerCase()
    .replace(/nahi\b/g, "not").replace(/\bkarna\b/g, "").replace(/\bhai\b/g, "")
    .replace(/\bkaise\b/g, "how").replace(/\bkab\b/g, "when").replace(/\bkahan\b/g, "where")
    .replace(/\bkya\b/g, "what").replace(/\bthik hai\b/g, "ok").replace(/\btheek hai\b/g, "ok")
    .trim();

const scoreIntent = (normalized, keywords = []) => {
  let score = 0;
  for (const kw of keywords) {
    if (normalized.includes(kw.toLowerCase())) score += kw.split(" ").length * 3;
  }
  return score;
};

export const respond = async (message, ticketId = "default", userId = null) => {
  const userCtx = await fetchUserContext(userId);
  const ctx = await getContext(ticketId);
  ctx.turn = (ctx.turn || 0) + 1;

  const emotion = detectEmotion(message);
  const normalized = normalizeMessage(message);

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
    if (/^(yes|haan|ok|sure|yep|yeah|bilkul)$/.test(lower)) return { answer: `Got it! What would you like to do next?`, confidence: "high", matchedIntent: "generic_yes" };
    if (/^(no|nahi|nope|not now|its fine|theek hai)$/.test(lower)) {
      await clearContext(ticketId);
      return { answer: `Alright! Feel free to ask if you need anything else. 😊`, confidence: "high", matchedIntent: "generic_no" };
    }
  }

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
  return { answer: SMART_FALLBACK, confidence: "low", matchedIntent: "fallback" };
};

export const FAQ_DATABASE = INTENTS
  .filter((i) => !i.inputContext && !i.emotionOverride)
  .map((i) => ({ id: i.id, question: i.keywords?.[0] || i.id }));
