<<<<<<< HEAD
// backend/controllers/auth.js
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import User from '../models/User.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/email.js';
import Twilio from 'twilio';
import admin from "firebase-admin";
import cloudinary from '../config/cloudinary.js';
import CaptainProfile from '../models/CaptainProfile.model.js';
import { uploadBuffer } from '../utils/uploadToCloudinary.js';
import { sendAgreementMail } from '../config/mail.config.js';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import jwkToPem from "jwk-to-pem";
import axios from "axios";


import Booking from "../models/Booking.js"; // if exists
import DeletedUser from '../models/deletedUser.js';
 // if exists



const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      isAdmin: !!user.isAdmin,
      isCaptain: !!user.isCaptain,
      isSuperAdmin: !!user.isSuperAdmin
    },
    process.env.JWT_SECRET,
    { expiresIn: '1y' } // ✅ same everywhere
  );
};
//for easy Register 
export const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.log("Validation errors:", errors.array());
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { name, email, password } = req.body;
    console.log("Registering user:", email);

    // Check if user already exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create new user
    user = new User({
      name,
      email,
      password,
    });

    // Save user
    user.isApppliedForCaptain=true
    const savedUser = await user.save();
    console.log("User saved:", savedUser._id);

    // Respond with success message
    return res.status(201).json({
      message: 'User registered successfully.',
    });

  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};

export const sendPhoneOtp = async (req, res) => {
  try {
    let { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: "Phone required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    // ✅ Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // ✅ Save OTP in DB
    const user = await User.findOneAndUpdate(
      { phone },
      {
        otp,
        otpExpire: Date.now() + 60 * 1000 // 60 sec
      },
      { upsert: true, new: true }
    );

    // ✅ Send SMS
    await sendBulkSms(phone.replace("+91", ""), otp);

    return res.json({
      message: "OTP sent successfully via Bulk SMS"
    });

  } catch (error) {
    console.error("OTP send error:", error);
    res.status(500).json({ message: "Failed to send OTP" });
  }
};
export const verifyPhoneOtp = async (req, res) => {
  try {
    let { phone, code } = req.body;

    if (!phone || !code) {
      return res.status(400).json({ message: "Phone & OTP required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    const user = await User.findOne({ phone });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // ✅ Check OTP
    if (user.otp !== code || user.otpExpire < Date.now()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // ✅ Mark verified
    user.phoneVerified = true;
    user.otp = undefined;
    user.otpExpire = undefined;

    await user.save();

    return res.json({
      message: "Phone verified successfully"
    });

  } catch (error) {
    console.error("Verify OTP error:", error);
    res.status(500).json({ message: "OTP verification failed" });
  }
};

export const setOnlineStatus = async (req, res) => {
  try {
    // expect { online: true/false } in request body
    const { online } = req.body;
    if (typeof online !== 'boolean') {
      return res.status(400).json({ message: 'Invalid online value' });
    }

    // req.user is attached by protect middleware (user doc without password)
    req.user.onlineStatus = online;
    await req.user.save();

    return res.json({
      message: 'Online status updated',
      onlineStatus: req.user.onlineStatus,
    });
  } catch (err) {
    console.error('setOnlineStatus error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;
    const user = await User.findOne({
      verificationToken: token,
      verificationExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationExpire = undefined;
    await user.save();

    const authToken = generateToken(user);

    res.json({
      message: 'Email verified successfully',
      token: authToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Email verification failed' });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Email already verified' });
    }

    const verificationToken = crypto.randomBytes(20).toString('hex');
    user.verificationToken = verificationToken;
    user.verificationExpire = Date.now() + 24 * 60 * 60 * 1000;
    await user.save();

    await sendVerificationEmail(email, verificationToken);

    res.json({ message: 'Verification email resent' });
  } catch (error) {
    res.status(500).json({ message: 'Could not resend verification email' });
  }
};

export const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    console.log("user found", user)

    if (user.isDeletedAccount) {
  return res.status(403).json({
    message: "Account has been deleted. Contact support."
  });
}

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // if (!user.isVerified) {
    //   return res.status(401).json({ 
    //     message: 'Please verify your email before logging in',
    //     needsVerification: true 
    //   });
    // }
const restored = user.checkAndRestoreStatus();
if (restored) await user.save();

    const token = generateToken(user);

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
        isSuperAdmin: user.isSuperAdmin,
        onBoarding: user.onBoarding,
        userAddressStatus: user.userAddressStatus,
         termsAccepted: user.termsAccepted,
           isActive: user.isActive,             // ✅ ADD
  disabledAt: user.disabledAt,         // ✅ ADD
  disabledUntil: user.disabledUntil,   // ✅ ADD
  disableReason: user.disableReason,
  isAdharNumberGiven: user.isAdharNumberGiven,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' ,error :error});
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const resetToken = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    await user.save();
    await sendPasswordResetEmail(user.email, resetToken);

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Could not send password reset email' });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const resetPasswordToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired token' });
    }

    user.password = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Could not reset password' });
  }
};

export const googleAuth = async (req, res) => {
  try {
    const { credential } = req.body;
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const { name, email, sub: googleId } = ticket.getPayload();
    let user = await User.findOne({ email });

    if (!user) {
      user = new User({
        name,
        email,
        googleId,
        isVerified: true,
      });
      await user.save();
    }

    const token = generateToken(user);

    res.json({
  token,
  user: {
    id: user._id,
    name: user.name,
    email: user.email,
    isVerified: user.isVerified,
    phone: user.phone || null,
    phoneVerified: !!user.phoneVerified,
    kycStatus: user.kycStatus || null,     // or kycCompleted flag if you use that
    role: user.role || null,
    // add other safe fields you want available immediately
  },
});

  } catch (error) {
    res.status(500).json({ message: 'Google authentication failed' });
  }
};

export const firebaseLogin = async (req, res) => {
  try {
    const { token } = req.body;
    console.log("firebase token : ", token)

    const decodedToken = await admin.auth().verifyIdToken(token);

    const { uid, email, name, picture } = decodedToken;

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name,
        email,
        firebaseUid: uid,
        profileImage: picture,
        isVerified: true,
        
      });
    }

    const jwtToken = generateToken(user);
console.log("jwt token",jwtToken)
console.log("user : ", user)
    res.json({
      token: jwtToken,
      user
    });

  } catch (error) {
    console.error(error);
    res.status(401).json({ message: "Firebase login failed" , error:error.message});
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
const restored = user.checkAndRestoreStatus();
if (restored) await user.save();
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};


export const updateProfile = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const { name, fullName, bio, kycData, userAddress, adharNumber,  kycMethod,  } = req.body;

    // allow alias 'fullName' from frontend
    if (typeof fullName === "string" && !name) {
      user.name = fullName.trim();
    } else if (typeof name === "string") {
      user.name = name.trim();
    }

// Aadhar handling
if (adharNumber !== undefined) {
  if (!adharNumber || typeof adharNumber !== "string") {
    return res.status(400).json({
      success: false,
      message: "Aadhar number is required and must be a string"
    });
  }

  user.adharNumber = adharNumber.trim();
  user.isAdharNumberGiven = true;
}
    if (typeof bio === "string") user.bio = bio.trim();

// KYC Submit
// ================= KYC =================
if (kycMethod && kycData) {

 if (!["drivingLicense","digilocker"].includes(kycMethod)) {
   return res.status(400).json({
      success:false,
      message:"Invalid KYC method"
   });
 }

 // Optional lock if already approved
 if(user.kycStatus==="approved"){
   return res.status(400).json({
     success:false,
     message:"KYC already approved"
   });
 }

 user.kycMethod = kycMethod;
 user.kycStatus = "approved";
 user.kycSubmittedAt = new Date();
 user.kycApprovedAt = new Date();

 user.kycData = user.kycData || {};


// -------- Driving License --------
if (kycMethod === "drivingLicense") {

 user.kycData.drivingLicense = {
   fullName: kycData?.fullName || null,
   licenseNumber: kycData?.licenseNumber || null,
   dob: kycData?.dob || null,
   bloodGroup: kycData?.bloodGroup || null,

   validFrom: kycData?.validFrom || null,
   validTo: kycData?.validTo || null,

   fatherName: kycData?.fatherName || null,
   gender: kycData?.gender || null,

   rto: kycData?.rto || null,

   address: kycData?.address || null
 };

}


// -------- DigiLocker --------
if (kycMethod === "digilocker") {

 user.kycData.digilocker = {
   documentId: kycData?.documentId || null,
   verified: false,
   fetchedData: {}
 };

}

}

        // ✅ NEW ADDRESS LOGIC
    if (userAddress && typeof userAddress === "object") {
      user.userAddress = user.userAddress || {};

      if (typeof userAddress.fullAddress === "string")
        user.userAddress.fullAddress = userAddress.fullAddress.trim();

      if (typeof userAddress.city === "string")
        user.userAddress.city = userAddress.city.trim().toLowerCase();

      if (typeof userAddress.state === "string")
        user.userAddress.state = userAddress.state.trim().toLowerCase();

      if (typeof userAddress.pincode === "string")
        user.userAddress.pincode = userAddress.pincode.trim();

      // ✅ AUTO STATUS UPDATE
      if (
        user.userAddress.fullAddress &&
        user.userAddress.city &&
        user.userAddress.state &&
        user.userAddress.pincode
      ) {
        user.userAddressStatus = true;
      }
    }

    const updated = await user.save();

    const out = updated.toObject ? updated.toObject() : updated;
    if (out.password) delete out.password;

    res.json(out);
  } catch (error) {
    console.error("updateProfile error:", error);
    res.status(500).json({ message: "Could not update profile" });
  }
};


export const sendPhoneOtpLogin = async (req, res) => {
  try {
    let { phone } = req.body;

    if (!phone) return res.status(400).json({ message: "Phone required" });

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    let user = await User.findOne({ phone });

    if (!user) {
      user = await User.create({ phone });
    }

    user.otp = otp;
    user.otpExpire = Date.now() + 60 * 1000;

    await user.save();

    await sendBulkSms(phone.replace("+91", ""), otp);

    res.json({ message: "OTP sent via Bulk SMS" });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const verifyPhoneOtpLogin = async (req, res) => {
  try {
    let { phone, code, name } = req.body;

    if (!phone || !code) {
      return res.status(400).json({ message: "Phone & OTP required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    let user = await User.findOne({ phone });

    if (!user || user.otp !== code) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    // ✅ clear OTP
    user.otp = undefined;
    user.otpExpire = undefined;
    user.phoneVerified = true;
    user.isVerified = true;

    if (!user.name && name) user.name = name;

    await user.save();

    const token = generateToken(user);

    res.json({
      message: "Login successful",
      token,
      user
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const uploadToCloudinary = (fileBuffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "aadhar_docs" },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(fileBuffer);
  });
};


export const onBoarding = async (req, res) => {
  try {
    const userId = req.user._id;

    // ✅ Check duplicate
    const existing = await CaptainProfile.findOne({ user: userId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Onboarding already submitted",
      });
    }

    // 📸 Files
    const frontFile = req.files?.aadharFront?.[0];
    const backFile = req.files?.aadharBack?.[0];
    const profilePic = req.files?.picture?.[0];

    if (!frontFile || !backFile) {
      return res.status(400).json({
        success: false,
        message: "Aadhar front & back images are required",
      });
    }

    if (!profilePic) {
  return res.status(400).json({
    success: false,
    message: "Profile picture is required",
  });
}

    // 🧾 Body
    const {
      name,
      phone,
      email,
      alternatePhone,
      aadharNumber,
      acceptedTerms,
      businessType,
      gstNumber,
      gstEmail,
      gstAddress,
      parkName,
      address,
      addressAsPerAadhar,
       gstRegisteredNumber,
       gender,
  accountHolderName,
  bankName,
  accountNumber,
  ifscCode
    } = req.body;

    // ✅ Basic validation
    if ( !aadharNumber || !businessType) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    if (!acceptedTerms) {
      return res.status(400).json({
        success: false,
        message: "Accept terms required",
      });
    }

    // ✅ Aadhar Address Required
    if (!addressAsPerAadhar) {
      return res.status(400).json({
        success: false,
        message: "Aadhar address is required",
      });
    }

    // ✅ Conditional Validation
    if (businessType === "registered") {
      if (!gstNumber || !gstEmail || !gstAddress) {
        return res.status(400).json({
          success: false,
          message: "GST details required",
        });
      }

      if (!parkName || !address) {
        return res.status(400).json({
          success: false,
          message: "Parking details required",
        });
      }
    }

    if (businessType === "unregistered") {
      if (!parkName || !address) {
        return res.status(400).json({
          success: false,
          message: "Parking details required",
        });
      }
    }

    if (gender && !["male", "female", "other"].includes(gender)) {
  return res.status(400).json({
    success: false,
    message: "Invalid gender value",
  });
}

// 🏦 Bank Validation
if (!accountHolderName || !bankName || !accountNumber || !ifscCode) {
  return res.status(400).json({
    success: false,
    message: "All bank details are required",
  });
}

    // 📍 Safe JSON parsing
    let parsedAddress = null;
    let parsedAadharAddress = null;

    try {
      parsedAddress =
        typeof address === "string" ? JSON.parse(address) : address;

      parsedAadharAddress =
        typeof addressAsPerAadhar === "string"
          ? JSON.parse(addressAsPerAadhar)
          : addressAsPerAadhar;
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON format in address",
      });
    }

    // ☁️ Upload images
    const frontUpload = await uploadBuffer(frontFile.buffer, "parkfinder/aadhar");
    const backUpload = await uploadBuffer(backFile.buffer, "parkfinder/aadhar");
    const profileUpload = await uploadBuffer(profilePic.buffer, "parkfinder/profile");

    // 🧱 Create profile
    const profile = await CaptainProfile.create({
      user: userId,
      name,
      email,
      phone,
      alternatePhone,
      aadharNumber,
      acceptedTerms,
      businessType,
       gender,
       bankDetails:{
      accountHolderName,
  bankName,
  accountNumber,
  ifscCode
       },
  picture: profileUpload.secure_url,

      addressAsPerAadhar: parsedAadharAddress,

      gstDetails:
        businessType === "registered"
          ? {
              gstNumber,
              gstEmail,
              gstAddress,
              gstRegisteredNumber,
            }
          : undefined,

      parkName,
      address: parsedAddress,

      documents: {
        aadharFront: frontUpload.secure_url,
        aadharBack: backUpload.secure_url,
      },

      onboardingStatus: "submitted",
    });

    // ✅ Get user
    const user = await User.findById(userId);

    // 📧 Send agreement mail
    await sendAgreementMail({
  email: user.email,
  name: user.name,
  userCode: profile.userCode,
  profileData: profile,
      pdfUrl:
        "https://drive.google.com/file/d/1xahs3q0cOoXLuNYdF_2XjciB0g3jkARS/view?usp=drive_link",
    });

    // ✅ Update user
  const updatedUser = await User.findByIdAndUpdate(userId, {
      onBoarding: true,
      isCaptain: true,
    },
  {new:true});

    return res.status(201).json({
      success: true,
      message: "Onboarding submitted successfully",
      profile,
   user: {
    id: updatedUser._id,
    onBoarding: updatedUser.onBoarding,
    isCaptain: updatedUser.isCaptain,
  },
    });

  } catch (err) {
    console.error("Onboarding Error:", err);

    return res.status(500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};

export const acceptTerms = async (req, res) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.termsAccepted = true;
    user.termsAcceptedAt = new Date();

    await user.save();

    return res.json({
      message: "Terms accepted successfully",
      termsAccepted: user.termsAccepted,
      termsAcceptedAt: user.termsAcceptedAt
    });

  } catch (error) {
    res.status(500).json({ error });
  }
};


export const getMyOnboarding = async (req, res) => {
  try {
    const userId = req.user._id;

    const profile = await CaptainProfile.findOne({ user: userId })
      .populate("approvedBy", "name email");

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Onboarding not found",
      });
    }

    return res.json({
      success: true,
      profile,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const requestOnboardingUpdate = async (req, res) => {
  try {
    const userId = req.user._id;

    const profile = await CaptainProfile.findOne({ user: userId });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    // ❌ Already pending request
    if (profile.updateRequest?.status === "pending") {
      return res.status(400).json({
        success: false,
        message: "Update request already pending",
      });
    }

    const {
      phone,
      parkName,
      businessType,
      gstDetails,
      alternatePhone
    } = req.body;

    let changes = {};

    // ✅ Compare and store only changed values

    if (phone && phone !== profile.phone) {
      changes.phone = phone;
    }
        if (alternatePhone && alternatePhone !== profile.alternatePhone) {
      changes.alternatePhone = alternatePhone;
    }

    if (parkName && parkName !== profile.parkName) {
      changes.parkName = parkName;
    }

    if (businessType && businessType !== profile.businessType) {
      changes.businessType = businessType;
    }

    if (gstDetails) {
      const gstChanges = {};

      if (gstDetails.gstNumber !== profile.gstDetails?.gstNumber) {
        gstChanges.gstNumber = gstDetails.gstNumber;
      }

      if (gstDetails.gstEmail !== profile.gstDetails?.gstEmail) {
        gstChanges.gstEmail = gstDetails.gstEmail;
      }

      if (gstDetails.gstAddress !== profile.gstDetails?.gstAddress) {
        gstChanges.gstAddress = gstDetails.gstAddress;
      }

      if (gstDetails.gstRegisteredNumber !== profile.gstDetails?.gstRegisteredNumber) {
        gstChanges.gstRegisteredNumber = gstDetails.gstRegisteredNumber;
      }

      if (Object.keys(gstChanges).length > 0) {
        changes.gstDetails = gstChanges;
      }
    }

    // ❌ No changes
    if (Object.keys(changes).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No changes detected",
      });
    }

    // ✅ Save request
    profile.updateRequest = {
      status: "pending",
      requestedData: changes,
      requestedAt: new Date(),
    };

    await profile.save();

    return res.json({
      success: true,
      message: "Update request submitted successfully",
      requestedChanges: changes,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const approveUpdateRequest = async (req, res) => {
  try {
    const { profileId } = req.params;

    const profile = await CaptainProfile.findById(profileId);

    if (!profile || profile.updateRequest.status !== "pending") {
      return res.status(400).json({
        message: "No pending request",
      });
    }

    const changes = profile.updateRequest.requestedData;

    // ✅ Apply changes
    Object.keys(changes).forEach((key) => {
      if (key === "gstDetails") {
        profile.gstDetails = {
          ...profile.gstDetails,
          ...changes.gstDetails,
        };
      } else {
        profile[key] = changes[key];
      }
    });

    // ✅ Update status
    profile.updateRequest.status = "approved";
    profile.updateRequest.reviewedAt = new Date();

    await profile.save();

    res.json({
      success: true,
      message: "Update approved",
      profile,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

export const appleLogin = async (req, res) => {
  try {
    const {
      identityToken,
      authorizationCode,
      email,
      fullName,
      deviceInfo,
    } = req.body;

    if (!identityToken) {
      return res.status(400).json({ message: "Identity token required" });
    }

    // 🔥 STEP 1: Decode header to get key id
    const decodedHeader = jwt.decode(identityToken, { complete: true });

    if (!decodedHeader) {
      return res.status(400).json({ message: "Invalid Apple token" });
    }

    const { kid, alg } = decodedHeader.header;

    // 🔥 STEP 2: Fetch Apple public keys
    const { data } = await axios.get(APPLE_KEYS_URL);

    const key = data.keys.find((k) => k.kid === kid);

    if (!key) {
      return res.status(400).json({ message: "Apple public key not found" });
    }

    // 🔥 STEP 3: Build public key
   const publicKey = jwkToPem(key);

    // 🔥 STEP 4: Verify token
const payload = jwt.verify(identityToken, publicKey, {
  algorithms: [alg],
});

    const appleUid = payload.sub;
    const appleEmail = payload.email || email;

    // 🔥 STEP 5: Find or create user
    let user = await User.findOne({
  $or: [
    { email: appleEmail },
    { appleUid: payload.sub }
  ]
});

    if (!user) {
      user = await User.create({
        name: fullName || "Apple User",
        email: appleEmail,
        appleUid,
        isVerified: true,
      });
    } else {
      user.appleUid = appleUid;
      await user.save();
    }

    // 🔥 STEP 6: Generate JWT
    const jwtToken = generateToken(user);

    return res.json({
      token: jwtToken,
      user,
      onboardingCompleted: !!user.profileCompleted,
    });

  } catch (error) {
    console.error("Apple login error:", error);
    res.status(401).json({
      message: "Apple login failed",
      error: error.message,
    });
  }
};



export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // ✅ Get related data
    const bookings = await Booking.find({ user: userId });


    // ✅ Create snapshot
    const snapshot = {
  user: user.toObject(),           // ✅ FIX
  bookings: bookings.map(b => b.toObject()) // ✅ FIX
    };

    // ✅ Save to DeletedUser collection
    await DeletedUser.create({
      originalUserId: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      deletedAt: new Date(),
      reason: "User self deleted",
      snapshot
    });

    // ✅ Soft delete instead of hard delete
    user.isDeletedAccount = true;
    user.deletedAt = new Date();
    user.deletedReason = "User self deleted";
    user.deletedSnapshot = snapshot;

    // Optional security
    user.isActive = false;

    await user.save();

    return res.json({
      success: true,
      message: "Account deleted successfully"
    });

  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete account",
      error: error.message
    });
  }
};

export const selectRole = async (req, res) => {
  try {
    const { role } = req.body;

    if (!["buyer", "seller"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Must be 'buyer' or 'seller'."
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (user.role && user.role !== "none") {
      return res.status(400).json({
        success: false,
        message: "Role has already been permanently set."
      });
    }

    user.role = role;
    await user.save();

    return res.json({
      success: true,
      message: "Role permanently set successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Select role error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to set role",
      error: error.message
    });
  }
};
=======
// backend/controllers/auth.js
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import User from '../models/User.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/email.js';
import Twilio from 'twilio';
import admin from "firebase-admin";
import cloudinary from '../config/cloudinary.js';
import CaptainProfile from '../models/CaptainProfile.model.js';
import { uploadBuffer } from '../utils/uploadToCloudinary.js';
import { sendAgreementMail } from '../config/mail.config.js';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import jwkToPem from "jwk-to-pem";
import axios from "axios";


import Booking from "../models/Booking.js"; // if exists
import DeletedUser from '../models/deletedUser.js';
 // if exists



const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      isAdmin: !!user.isAdmin,
      isCaptain: !!user.isCaptain,
      isSuperAdmin: !!user.isSuperAdmin
    },
    process.env.JWT_SECRET,
    { expiresIn: '1y' } // ✅ same everywhere
  );
};
//for easy Register 
export const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { name, email, password } = req.body;

    // Check if user already exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create new user
    user = new User({
      name,
      email,
      password,
    });

    // Save user
    user.isApppliedForCaptain=true
    const savedUser = await user.save();

    // Respond with success message
    return res.status(201).json({
      message: 'User registered successfully.',
    });

  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};

export const sendPhoneOtp = async (req, res) => {
  try {
    let { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: "Phone required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    // ✅ Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // ✅ Save OTP in DB
    const user = await User.findOneAndUpdate(
      { phone },
      {
        otp,
        otpExpire: Date.now() + 60 * 1000 // 60 sec
      },
      { upsert: true, new: true }
    );

    // ✅ Send SMS
    await sendBulkSms(phone.replace("+91", ""), otp);

    return res.json({
      message: "OTP sent successfully via Bulk SMS"
    });

  } catch (error) {
    console.error("OTP send error:", error);
    res.status(500).json({ message: "Failed to send OTP" });
  }
};
export const verifyPhoneOtp = async (req, res) => {
  try {
    let { phone, code } = req.body;

    if (!phone || !code) {
      return res.status(400).json({ message: "Phone & OTP required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    const user = await User.findOne({ phone });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // ✅ Check OTP
    if (user.otp !== code || user.otpExpire < Date.now()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // ✅ Mark verified
    user.phoneVerified = true;
    user.otp = undefined;
    user.otpExpire = undefined;

    await user.save();

    return res.json({
      message: "Phone verified successfully"
    });

  } catch (error) {
    console.error("Verify OTP error:", error);
    res.status(500).json({ message: "OTP verification failed" });
  }
};

export const setOnlineStatus = async (req, res) => {
  try {
    // expect { online: true/false } in request body
    const { online } = req.body;
    if (typeof online !== 'boolean') {
      return res.status(400).json({ message: 'Invalid online value' });
    }

    // req.user is attached by protect middleware (user doc without password)
    req.user.onlineStatus = online;
    await req.user.save();

    return res.json({
      message: 'Online status updated',
      onlineStatus: req.user.onlineStatus,
    });
  } catch (err) {
    console.error('setOnlineStatus error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;
    const user = await User.findOne({
      verificationToken: token,
      verificationExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationExpire = undefined;
    await user.save();

    const authToken = generateToken(user);

    res.json({
      message: 'Email verified successfully',
      token: authToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Email verification failed' });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Email already verified' });
    }

    const verificationToken = crypto.randomBytes(20).toString('hex');
    user.verificationToken = verificationToken;
    user.verificationExpire = Date.now() + 24 * 60 * 60 * 1000;
    await user.save();

    await sendVerificationEmail(email, verificationToken);

    res.json({ message: 'Verification email resent' });
  } catch (error) {
    res.status(500).json({ message: 'Could not resend verification email' });
  }
};

export const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (user.isDeletedAccount) {
      return res.status(403).json({
        message: "Account has been deleted. Contact support."
      });
    }

    // if (!user.isVerified) {
    //   return res.status(401).json({ 
    //     message: 'Please verify your email before logging in',
    //     needsVerification: true 
    //   });
    // }
const restored = user.checkAndRestoreStatus();
if (restored) await user.save();

    const token = generateToken(user);

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
        isSuperAdmin: user.isSuperAdmin,
        onBoarding: user.onBoarding,
        userAddressStatus: user.userAddressStatus,
         termsAccepted: user.termsAccepted,
           isActive: user.isActive,             // ✅ ADD
        disabledAt: user.disabledAt,         // ✅ ADD
        disabledUntil: user.disabledUntil,   // ✅ ADD
        disableReason: user.disableReason,
        isAdharNumberGiven: user.isAdharNumberGiven,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' ,error :error});
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const resetToken = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    await user.save();
    await sendPasswordResetEmail(user.email, resetToken);

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Could not send password reset email' });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const resetPasswordToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired token' });
    }

    user.password = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Could not reset password' });
  }
};

export const googleAuth = async (req, res) => {
  try {
    const { credential } = req.body;
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const { name, email, sub: googleId } = ticket.getPayload();
    let user = await User.findOne({ email });

    if (!user) {
      user = new User({
        name,
        email,
        googleId,
        isVerified: true,
      });
      await user.save();
    }

    const token = generateToken(user);

    res.json({
  token,
  user: {
    id: user._id,
    name: user.name,
    email: user.email,
    isVerified: user.isVerified,
    phone: user.phone || null,
    phoneVerified: !!user.phoneVerified,
    kycStatus: user.kycStatus || null,     // or kycCompleted flag if you use that
    role: user.role || null,
    // add other safe fields you want available immediately
  },
});

  } catch (error) {
    res.status(500).json({ message: 'Google authentication failed' });
  }
};

export const firebaseLogin = async (req, res) => {
  try {
    const { token } = req.body;

    const decodedToken = await admin.auth().verifyIdToken(token);

    const { uid, email, name, picture } = decodedToken;

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name,
        email,
        firebaseUid: uid,
        profileImage: picture,
        isVerified: true,
        
      });
    }

    const jwtToken = generateToken(user);
    res.json({
      token: jwtToken,
      user
    });

  } catch (error) {
    console.error(error);
    res.status(401).json({ message: "Firebase login failed" , error:error.message});
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
const restored = user.checkAndRestoreStatus();
if (restored) await user.save();
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};


export const updateProfile = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const { name, fullName, bio, kycData, userAddress, adharNumber,  kycMethod,  } = req.body;

    // allow alias 'fullName' from frontend
    if (typeof fullName === "string" && !name) {
      user.name = fullName.trim();
    } else if (typeof name === "string") {
      user.name = name.trim();
    }

// Aadhar handling
if (adharNumber !== undefined) {
  if (!adharNumber || typeof adharNumber !== "string") {
    return res.status(400).json({
      success: false,
      message: "Aadhar number is required and must be a string"
    });
  }

  user.adharNumber = adharNumber.trim();
  user.isAdharNumberGiven = true;
}
    if (typeof bio === "string") user.bio = bio.trim();

// KYC Submit
// ================= KYC =================
if (kycMethod && kycData) {

 if (!["drivingLicense","digilocker"].includes(kycMethod)) {
   return res.status(400).json({
      success:false,
      message:"Invalid KYC method"
   });
 }

  // Optional lock if already approved
  // if(user.kycStatus==="approved"){
  //   return res.status(400).json({
  //     success:false,
  //     message:"KYC already approved"
  //   });
  // }

 user.kycMethod = kycMethod;
 user.kycStatus = "approved";
 user.kycSubmittedAt = new Date();
 user.kycApprovedAt = new Date();

 user.kycData = user.kycData || {};


// -------- Driving License --------
if (kycMethod === "drivingLicense") {

  user.kycData.drivingLicense = {
    fullName: kycData?.fullName || null,
    licenseNumber: kycData?.licenseNumber || null,
    dob: kycData?.dob || null,
    bloodGroup: kycData?.bloodGroup || null,

    validFrom: kycData?.validFrom || null,
    validTo: kycData?.validTo || null,

    fatherName: kycData?.fatherName || null,
    gender: kycData?.gender || null,

    rto: kycData?.rto || null,

    address: kycData?.address || null
  };

}


// -------- DigiLocker --------
if (kycMethod === "digilocker") {

 user.kycData.digilocker = {
   documentId: kycData?.documentId || null,
   verified: false,
   fetchedData: {}
 };

}

}

        // ✅ NEW ADDRESS LOGIC
    if (userAddress && typeof userAddress === "object") {
      user.userAddress = user.userAddress || {};

      if (typeof userAddress.fullAddress === "string")
        user.userAddress.fullAddress = userAddress.fullAddress.trim();

      if (typeof userAddress.city === "string")
        user.userAddress.city = userAddress.city.trim().toLowerCase();

      if (typeof userAddress.state === "string")
        user.userAddress.state = userAddress.state.trim().toLowerCase();

      if (typeof userAddress.pincode === "string")
        user.userAddress.pincode = userAddress.pincode.trim();

      // ✅ AUTO STATUS UPDATE
      if (
        user.userAddress.fullAddress &&
        user.userAddress.city &&
        user.userAddress.state &&
        user.userAddress.pincode
      ) {
        user.userAddressStatus = true;
      }
    }

    const updated = await user.save();

    const out = updated.toObject ? updated.toObject() : updated;
    if (out.password) delete out.password;

    res.json(out);
  } catch (error) {
    console.error("updateProfile error:", error);
    res.status(500).json({ message: "Could not update profile" });
  }
};


export const sendPhoneOtpLogin = async (req, res) => {
  try {
    let { phone } = req.body;

    if (!phone) return res.status(400).json({ message: "Phone required" });

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    let user = await User.findOne({ phone });

    if (!user) {
      user = await User.create({ phone });
    }

    user.otp = otp;
    user.otpExpire = Date.now() + 60 * 1000;

    await user.save();

    await sendBulkSms(phone.replace("+91", ""), otp);

    res.json({ message: "OTP sent via Bulk SMS" });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const verifyPhoneOtpLogin = async (req, res) => {
  try {
    let { phone, code, name } = req.body;

    if (!phone || !code) {
      return res.status(400).json({ message: "Phone & OTP required" });
    }

    if (!phone.startsWith("+")) {
      phone = `+91${phone}`;
    }

    let user = await User.findOne({ phone });

    if (!user || user.otp !== code) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    // ✅ clear OTP
    user.otp = undefined;
    user.otpExpire = undefined;
    user.phoneVerified = true;
    user.isVerified = true;

    if (!user.name && name) user.name = name;

    await user.save();

    const token = generateToken(user);

    res.json({
      message: "Login successful",
      token,
      user
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const uploadToCloudinary = (fileBuffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "aadhar_docs" },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(fileBuffer);
  });
};


export const onBoarding = async (req, res) => {
  try {
    const userId = req.user._id;

    // ✅ Check duplicate
    const existing = await CaptainProfile.findOne({ user: userId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Onboarding already submitted",
      });
    }

    // 📸 Files
    const frontFile = req.files?.aadharFront?.[0];
    const backFile = req.files?.aadharBack?.[0];
    const profilePic = req.files?.picture?.[0];

    if (!frontFile || !backFile) {
      return res.status(400).json({
        success: false,
        message: "Aadhar front & back images are required",
      });
    }

    if (!profilePic) {
  return res.status(400).json({
    success: false,
    message: "Profile picture is required",
  });
}

    // 🧾 Body
    const {
      name,
      phone,
      email,
      alternatePhone,
      aadharNumber,
      acceptedTerms,
      businessType,
      gstNumber,
      gstEmail,
      gstAddress,
      parkName,
      address,
      addressAsPerAadhar,
       gstRegisteredNumber,
       gender,
  accountHolderName,
  bankName,
  accountNumber,
  ifscCode
    } = req.body;

    // ✅ Basic validation
    if ( !aadharNumber || !businessType) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    if (!acceptedTerms) {
      return res.status(400).json({
        success: false,
        message: "Accept terms required",
      });
    }

    // ✅ Aadhar Address Required
    if (!addressAsPerAadhar) {
      return res.status(400).json({
        success: false,
        message: "Aadhar address is required",
      });
    }

    // ✅ Conditional Validation
    if (businessType === "registered") {
      if (!gstNumber || !gstEmail || !gstAddress) {
        return res.status(400).json({
          success: false,
          message: "GST details required",
        });
      }

      if (!parkName || !address) {
        return res.status(400).json({
          success: false,
          message: "Parking details required",
        });
      }
    }

    if (businessType === "unregistered") {
      if (!parkName || !address) {
        return res.status(400).json({
          success: false,
          message: "Parking details required",
        });
      }
    }

    if (gender && !["male", "female", "other"].includes(gender)) {
  return res.status(400).json({
    success: false,
    message: "Invalid gender value",
  });
}

// 🏦 Bank Validation
if (!accountHolderName || !bankName || !accountNumber || !ifscCode) {
  return res.status(400).json({
    success: false,
    message: "All bank details are required",
  });
}

    // 📍 Safe JSON parsing
    let parsedAddress = null;
    let parsedAadharAddress = null;

    try {
      parsedAddress =
        typeof address === "string" ? JSON.parse(address) : address;

      parsedAadharAddress =
        typeof addressAsPerAadhar === "string"
          ? JSON.parse(addressAsPerAadhar)
          : addressAsPerAadhar;
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON format in address",
      });
    }

    // ☁️ Upload images
    const frontUpload = await uploadBuffer(frontFile.buffer, "parkfinder/aadhar");
    const backUpload = await uploadBuffer(backFile.buffer, "parkfinder/aadhar");
    const profileUpload = await uploadBuffer(profilePic.buffer, "parkfinder/profile");

    // 🧱 Create profile
    const profile = await CaptainProfile.create({
      user: userId,
      name,
      email,
      phone,
      alternatePhone,
      aadharNumber,
      acceptedTerms,
      businessType,
       gender,
       bankDetails:{
      accountHolderName,
  bankName,
  accountNumber,
  ifscCode
       },
  picture: profileUpload.secure_url,

      addressAsPerAadhar: parsedAadharAddress,

      gstDetails:
        businessType === "registered"
          ? {
              gstNumber,
              gstEmail,
              gstAddress,
              gstRegisteredNumber,
            }
          : undefined,

      parkName,
      address: parsedAddress,

      documents: {
        aadharFront: frontUpload.secure_url,
        aadharBack: backUpload.secure_url,
      },

      onboardingStatus: "submitted",
    });

    // ✅ Get user
    const user = await User.findById(userId);

    // 📧 Send agreement mail
    await sendAgreementMail({
  email: user.email,
  name: user.name,
  userCode: profile.userCode,
  profileData: profile,
      pdfUrl:
        "https://drive.google.com/file/d/1xahs3q0cOoXLuNYdF_2XjciB0g3jkARS/view?usp=drive_link",
    });

    // ✅ Update user
  const updatedUser = await User.findByIdAndUpdate(userId, {
      onBoarding: true,
      isCaptain: true,
    },
  {new:true});

    return res.status(201).json({
      success: true,
      message: "Onboarding submitted successfully",
      profile,
   user: {
    id: updatedUser._id,
    onBoarding: updatedUser.onBoarding,
    isCaptain: updatedUser.isCaptain,
  },
    });

  } catch (err) {
    console.error("Onboarding Error:", err);

    return res.status(500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};

export const acceptTerms = async (req, res) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.termsAccepted = true;
    user.termsAcceptedAt = new Date();

    await user.save();

    return res.json({
      message: "Terms accepted successfully",
      termsAccepted: user.termsAccepted,
      termsAcceptedAt: user.termsAcceptedAt
    });

  } catch (error) {
    res.status(500).json({ error });
  }
};


export const getMyOnboarding = async (req, res) => {
  try {
    const userId = req.user._id;

    const profile = await CaptainProfile.findOne({ user: userId })
      .populate("approvedBy", "name email");

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Onboarding not found",
      });
    }

    return res.json({
      success: true,
      profile,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const requestOnboardingUpdate = async (req, res) => {
  try {
    const userId = req.user._id;

    const profile = await CaptainProfile.findOne({ user: userId });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    // ❌ Already pending request
    if (profile.updateRequest?.status === "pending") {
      return res.status(400).json({
        success: false,
        message: "Update request already pending",
      });
    }

    const {
      phone,
      parkName,
      businessType,
      gstDetails,
      alternatePhone
    } = req.body;

    let changes = {};

    // ✅ Compare and store only changed values

    if (phone && phone !== profile.phone) {
      changes.phone = phone;
    }
        if (alternatePhone && alternatePhone !== profile.alternatePhone) {
      changes.alternatePhone = alternatePhone;
    }

    if (parkName && parkName !== profile.parkName) {
      changes.parkName = parkName;
    }

    if (businessType && businessType !== profile.businessType) {
      changes.businessType = businessType;
    }

    if (gstDetails) {
      const gstChanges = {};

      if (gstDetails.gstNumber !== profile.gstDetails?.gstNumber) {
        gstChanges.gstNumber = gstDetails.gstNumber;
      }

      if (gstDetails.gstEmail !== profile.gstDetails?.gstEmail) {
        gstChanges.gstEmail = gstDetails.gstEmail;
      }

      if (gstDetails.gstAddress !== profile.gstDetails?.gstAddress) {
        gstChanges.gstAddress = gstDetails.gstAddress;
      }

      if (gstDetails.gstRegisteredNumber !== profile.gstDetails?.gstRegisteredNumber) {
        gstChanges.gstRegisteredNumber = gstDetails.gstRegisteredNumber;
      }

      if (Object.keys(gstChanges).length > 0) {
        changes.gstDetails = gstChanges;
      }
    }

    // ❌ No changes
    if (Object.keys(changes).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No changes detected",
      });
    }

    // ✅ Save request
    profile.updateRequest = {
      status: "pending",
      requestedData: changes,
      requestedAt: new Date(),
    };

    await profile.save();

    return res.json({
      success: true,
      message: "Update request submitted successfully",
      requestedChanges: changes,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const approveUpdateRequest = async (req, res) => {
  try {
    const { profileId } = req.params;

    const profile = await CaptainProfile.findById(profileId);

    if (!profile || profile.updateRequest.status !== "pending") {
      return res.status(400).json({
        message: "No pending request",
      });
    }

    const changes = profile.updateRequest.requestedData;

    // ✅ Apply changes
    Object.keys(changes).forEach((key) => {
      if (key === "gstDetails") {
        profile.gstDetails = {
          ...profile.gstDetails,
          ...changes.gstDetails,
        };
      } else {
        profile[key] = changes[key];
      }
    });

    // ✅ Update status
    profile.updateRequest.status = "approved";
    profile.updateRequest.reviewedAt = new Date();

    await profile.save();

    res.json({
      success: true,
      message: "Update approved",
      profile,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

export const appleLogin = async (req, res) => {
  try {
    const {
      identityToken,
      authorizationCode,
      email,
      fullName,
      deviceInfo,
    } = req.body;

    if (!identityToken) {
      return res.status(400).json({ message: "Identity token required" });
    }

    // 🔥 STEP 1: Decode header to get key id
    const decodedHeader = jwt.decode(identityToken, { complete: true });

    if (!decodedHeader) {
      return res.status(400).json({ message: "Invalid Apple token" });
    }

    const { kid, alg } = decodedHeader.header;

    // 🔥 STEP 2: Fetch Apple public keys
    const { data } = await axios.get(APPLE_KEYS_URL);

    const key = data.keys.find((k) => k.kid === kid);

    if (!key) {
      return res.status(400).json({ message: "Apple public key not found" });
    }

    // 🔥 STEP 3: Build public key
   const publicKey = jwkToPem(key);

    // 🔥 STEP 4: Verify token
const payload = jwt.verify(identityToken, publicKey, {
  algorithms: [alg],
});

    const appleUid = payload.sub;
    const appleEmail = payload.email || email;

    // 🔥 STEP 5: Find or create user
    let user = await User.findOne({
  $or: [
    { email: appleEmail },
    { appleUid: payload.sub }
  ]
});

    if (!user) {
      user = await User.create({
        name: fullName || "Apple User",
        email: appleEmail,
        appleUid,
        isVerified: true,
      });
    } else {
      user.appleUid = appleUid;
      await user.save();
    }

    // 🔥 STEP 6: Generate JWT
    const jwtToken = generateToken(user);

    return res.json({
      token: jwtToken,
      user,
      onboardingCompleted: !!user.profileCompleted,
    });

  } catch (error) {
    console.error("Apple login error:", error);
    res.status(401).json({
      message: "Apple login failed",
      error: error.message,
    });
  }
};



export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // ✅ Get related data
    const bookings = await Booking.find({ user: userId });


    // ✅ Create snapshot
    const snapshot = {
  user: user.toObject(),           // ✅ FIX
  bookings: bookings.map(b => b.toObject()) // ✅ FIX
    };

    // ✅ Save to DeletedUser collection
    await DeletedUser.create({
      originalUserId: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      deletedAt: new Date(),
      reason: "User self deleted",
      snapshot
    });

    // ✅ Soft delete instead of hard delete
    user.isDeletedAccount = true;
    user.deletedAt = new Date();
    user.deletedReason = "User self deleted";
    user.deletedSnapshot = snapshot;

    // Optional security
    user.isActive = false;

    await user.save();

    return res.json({
      success: true,
      message: "Account deleted successfully"
    });

  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete account",
      error: error.message
    });
  }
};

export const selectRole = async (req, res) => {
  try {
    const { role } = req.body;

    if (!["buyer", "seller"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Must be 'buyer' or 'seller'."
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (user.role && user.role !== "none") {
      return res.status(400).json({
        success: false,
        message: "Role has already been permanently set."
      });
    }

    user.role = role;
    await user.save();

    return res.json({
      success: true,
      message: "Role permanently set successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Select role error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to set role",
      error: error.message
    });
  }
};
>>>>>>> origin/devops
