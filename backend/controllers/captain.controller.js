// controllers/captain.controller.js
import HiredCaptain from "../models/captain.models.js";
import User from "../models/User.js";
import ParkingSpace from "../models/ParkingSpace.js";
import { uploadBuffer } from "../utils/uploadToCloudinary.js";


export const hireCaptain = async (req, res) => {
  try {
    const {
      userId,
      name,
      email,
      phone,
      region,
      captainAreas,
      pincodeRange,
      panNumber,
      aadhaarNumber,
    } = req.body;

    // 🔐 CHECK USER ELIGIBILITY
let existingUser = null;

if (email) {
  existingUser = await User.findOne({ email });

  if (!existingUser) {
    return res.status(400).json({
      success: false,
      message: "User not found with this email",
    });
  }

  // ❌ not applied for captain
  if (!existingUser.isApppliedForCaptain) {
    return res.status(403).json({
      success: false,
      message: "You are not authorized for captain",
    });
  }
}

    // 🔥 upload images to cloudinary
    let panImage, aadhaarImage, selfPhoto;

    if (req.files?.panImage?.[0]) {
      const result = await uploadBuffer(req.files.panImage[0].buffer);
      panImage = result.secure_url;
    }

    if (req.files?.aadhaarImage?.[0]) {
      const result = await uploadBuffer(req.files.aadhaarImage[0].buffer);
      aadhaarImage = result.secure_url;
    }

    if (req.files?.selfPhoto?.[0]) {
      const result = await uploadBuffer(req.files.selfPhoto[0].buffer);
      selfPhoto = result.secure_url;
    }

    // validation
    if (!name || !phone || !pincodeRange?.from || !pincodeRange?.to) {
      return res.status(400).json({
        success: false,
        message: "Required fields missing",
      });
    }

    const existing = await HiredCaptain.findOne({ phone });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Captain already exists",
      });
    }

    const captain = await HiredCaptain.create({
      user: existingUser?._id,
      name,
      email,
      phone,
      region,
      captainAreas,
      pincodeRange: {
        from: Number(pincodeRange.from),
        to: Number(pincodeRange.to),
      },
      documents: {
        panNumber,
        panImage,
        aadhaarNumber,
        aadhaarImage,
        selfPhoto,
      },
      isVerified: true,
    });

if (existingUser) {
  existingUser.isCaptain = true;
  existingUser.isCaptainHired = true; // ✅ IMPORTANT
  await existingUser.save();
}

    res.status(201).json({
      success: true,
      message: "Captain created successfully",
      data: captain,
    });

  } catch (error) {
    console.error("createCaptain error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


export const getCaptainParkingSpaces = async (req, res) => {
  try {
    console.log("REQ USER =>", req.user);
console.log("REQ USER ID =>", req.user.id);
console.log("REQ USER _ID =>", req.user._id);
    const userId = req.user._id || req.user.id;
    let captain = await HiredCaptain.findOne({
      $or: [
        { user: userId },
        { email: req.user.email }
      ]
    });

    if (captain && !captain.user) {
      captain.user = userId;
      await captain.save();
    }

    if (!captain) {
      // If user is Admin, return all spaces
      if (req.user.isAdmin) {
        const allSpaces = await ParkingSpace.find().populate("owner", "name phone email").lean();
        return res.json({
          success: true,
          data: allSpaces
        });
      }

      return res.status(404).json({
        success: false,
        message: "Captain not found for this user",
      });
    }

    const from = captain.pincodeRange?.from;
    const to = captain.pincodeRange?.to;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "Captain pincode range not defined",
      });
    }

    // 🔥 get parking within range
const parkings = await ParkingSpace.find({
  pincodeNumber: {
    $gte: Number(from),
    $lte: Number(to),
  },
})
  .populate("owner", "name email")
  .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: parkings.length,
      message: "Parking fetched successfully",
      data: parkings,
    });

  } catch (error) {
    console.error("getCaptainParkingSpaces error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const getAppliedCaptainUsers = async (req, res) => {
  try {
    const users = await User.find({
      $or: [
        { isApppliedForCaptain: true },
        { isCaptain: true }
      ]
    }).select("-password").sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    console.error("getAppliedCaptainUsers error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};