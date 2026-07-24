import express from 'express'
import { getCaptainParkingSpaces, hireCaptain, getAppliedCaptainUsers } from "../controllers/captain.controller.js";
import { upload } from "../middleware/upload.js";
import { protect, adminOnly, adminOrHiredCaptain } from '../middleware/auth.js';
import HiredCaptain from '../models/captain.models.js';
import ParkingSpace from '../models/ParkingSpace.js';

const router =  express.Router()
router.get("/hire-captain", protect, adminOnly, getAppliedCaptainUsers);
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

// Returns requested/pending parking spaces for captain approval
router.get("/get-requested-data", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    let captain = await HiredCaptain.findOne({
      $or: [{ user: userId }, { email: req.user.email }]
    });

    let filter = {};
    if (captain?.pincodeRange?.from && captain?.pincodeRange?.to) {
      filter.pincodeNumber = {
        $gte: Number(captain.pincodeRange.from),
        $lte: Number(captain.pincodeRange.to)
      };
    }

    const spaces = await ParkingSpace.find(filter)
      .populate("owner", "name phone email")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, data: spaces });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Updates status of a requested space (approve/reject/pending)
router.put("/admin-action/:id", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const { status } = req.body;
    const normalizedStatus = (status || "").toLowerCase();
    const updatedSpace = await ParkingSpace.findByIdAndUpdate(
      req.params.id,
      { status: normalizedStatus, approvedBy: req.user._id },
      { new: true }
    );

    if (!updatedSpace) {
      return res.status(404).json({ success: false, message: "Parking space not found" });
    }

    return res.json({
      success: true,
      message: `Parking space ${normalizedStatus} successfully`,
      data: updatedSpace
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;