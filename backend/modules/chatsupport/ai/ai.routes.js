import { Router } from "express";
import { asyncHandler } from "../../../middleware/error.middleware.js";
import { respond, FAQ_DATABASE, detectEmotion } from "./ai.service.js";
import { getRedisClient } from "../../../config/redis.js";

const router = Router();

router.post("/ask", asyncHandler(async (req, res) => {
  const { message, ticketId, userId } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });
  const contextKey = ticketId || userId || "anonymous";
  const resolvedUserId = userId || req.user?.id || null;
  const result = await respond(message, contextKey, resolvedUserId);
  res.json({ success: true, result });
}));

router.get("/faqs", (_req, res) => {
  res.json({ success: true, faqs: FAQ_DATABASE });
});

router.post("/detect-emotion", (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });
  res.json({ success: true, emotion: detectEmotion(message) });
});

router.delete("/context/:ticketId", asyncHandler(async (req, res) => {
  await getRedisClient().del(`ai:ctx:${req.params.ticketId}`);
  res.json({ success: true, message: "Context cleared" });
}));

router.get("/context/:ticketId", asyncHandler(async (req, res) => {
  const raw = await getRedisClient().get(`ai:ctx:${req.params.ticketId}`);
  res.json({ success: true, context: raw ? JSON.parse(raw) : null });
}));

export default router;
