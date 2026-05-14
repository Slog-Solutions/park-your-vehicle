import express from 'express'
import { getCaptainParkingSpaces, hireCaptain } from "../controllers/captain.controller.js";
import { upload } from "../middleware/upload.js";
import { protect } from '../middleware/auth.js';
import HiredCaptain from '../models/captain.models.js';

const router =  express.Router()
router.post(
  "/hire-captain",
  upload.fields([
    { name: "panImage", maxCount: 1 },
    { name: "aadhaarImage", maxCount: 1 },
    { name: "selfPhoto", maxCount: 1 },
  ]),
  hireCaptain
);
router.get( "/hired-captain/captains-data",protect,getCaptainParkingSpaces);

// Returns the HiredCaptain document for the currently logged-in captain.
// Used by the captain app socket to join both User._id and HiredCaptain._id rooms.
router.get("/my-hired-info", protect, async (req, res) => {
  try {
    const uid = req.user?._id || req.user?.id;
    const hc = await HiredCaptain.findOne({
      $or: [
        { user: uid },
        { email: req.user?.email },
      ],
    }).select("_id name pincodeRange region isVerified isActive").lean();
    return res.json({ success: true, hiredCaptain: hc || null });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router