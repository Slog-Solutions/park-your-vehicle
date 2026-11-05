import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../middlewares/error.middleware.js";
import { respond, FAQ_DATABASE, detectEmotion } from "../services/ai.service.js";
import { getRedisClient } from "../config/redis.js";
import { Ticket } from "../models/Ticket.js";

const router = Router();

// Per-user rate limit: 20 AI requests per 5 minutes.
// This mounts AFTER the `protect` middleware in index.js, so req.user is always set.
// Keyed by userId so VPN/shared-IP users don't collide.
const aiUserLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,   // 5 minutes
  max: 20,
  keyGenerator: (req) => (req.user?._id || req.user?.id)?.toString() || req.ip,
  validate: { keyGeneratorIpFallback: false },
  message: { success: false, message: "Too many AI requests. Please try again in a few minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// POST /api/ai/ask
// Requires: valid JWT (protect applied in index.js), own rate limit above.
// userId is ALWAYS taken from req.user (JWT) — body.userId is ignored to prevent IDOR.
router.post("/ask", aiUserLimiter, asyncHandler(async (req, res) => {
  const { message, ticketId } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });

  // Use the verified user ID from the JWT — body.userId is intentionally ignored
  const userId = (req.user._id || req.user.id).toString();
  const contextKey = ticketId || userId;
  const result = await respond(message, contextKey, userId);
  res.json({ success: true, result });
}));

// GET /api/ai/faqs — public within authenticated app
router.get("/faqs", (_req, res) => {
  res.json({ success: true, faqs: FAQ_DATABASE });
});

// POST /api/ai/detect-emotion — no PII, intentionally lightweight
router.post("/detect-emotion", (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });
  res.json({ success: true, emotion: detectEmotion(message) });
});

// DELETE /api/ai/context/:ticketId — clear AI conversation context (creator or admin only)
router.delete("/context/:ticketId", asyncHandler(async (req, res) => {
  const userId = (req.user._id || req.user.id).toString();
  if (!req.user.isAdmin && !req.user.isSuperAdmin) {
    const ticket = await Ticket.findById(req.params.ticketId).select("userId").lean();
    if (ticket && ticket.userId?.toString() !== userId) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
  }
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    try {
      await Promise.race([
        client.del(`ai:ctx:${req.params.ticketId}`),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    } catch {}
  }
  res.json({ success: true, message: "Context cleared" });
}));

// GET /api/ai/context/:ticketId — read AI conversation context (creator or admin only)
router.get("/context/:ticketId", asyncHandler(async (req, res) => {
  const userId = (req.user._id || req.user.id).toString();
  if (!req.user.isAdmin && !req.user.isSuperAdmin) {
    const ticket = await Ticket.findById(req.params.ticketId).select("userId").lean();
    if (ticket && ticket.userId?.toString() !== userId) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
  }
  const client = getRedisClient();
  let raw = null;
  if (client && client.status === 'ready') {
    try {
      raw = await Promise.race([
        client.get(`ai:ctx:${req.params.ticketId}`),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    } catch {}
  }
  res.json({ success: true, context: raw ? JSON.parse(raw) : null });
}));

export default router;
