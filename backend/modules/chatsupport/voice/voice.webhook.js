import { Router } from "express";
import { handleStatusCallback } from "./voice.service.js";
import { validateExotelWebhook } from "../../../config/exotel.js";
import { CallSession } from "../../../models/CallSession.js";

const router = Router();

router.use(validateExotelWebhook);

router.post("/call-status", async (req, res) => {
  try {
    await handleStatusCallback(req.body);
  } catch (err) {
    console.error("[EXOTEL CALL STATUS ERROR]", err.message);
  }
  res.status(200).json({ success: true });
});

router.post("/recording", async (req, res) => {
  const { CallSid, RecordingUrl } = req.body;
  try {
    await CallSession.findOneAndUpdate({ callSid: CallSid }, { recordingUrl: RecordingUrl });
  } catch (err) {
    console.error("[EXOTEL RECORDING WEBHOOK ERROR]", err.message);
  }
  res.status(200).json({ success: true });
});

export default router;
