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

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const twilioClient = Twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const TWILIO_VERIFY_SID = process.env.TWILIO_VERIFY_SERVICE_SID;

/**
 * Single generateToken function that accepts either:
 * - a user object (preferred) -> will include id, isAdmin, isCaptain in payload
 * - or an id string -> will include only id in payload
 *
 * This keeps backward compatibility with existing calls that pass user._id.
 */

// const generateToken = (userOrId) => {
//   // If a string (or something that's not an object) was passed, treat it as id
//   if (!userOrId || typeof userOrId === 'string' || typeof userOrId === 'number') {
//     const id = typeof userOrId === 'string' || typeof userOrId === 'number' ? userOrId : undefined;
//     return jwt.sign({ id }, process.env.JWT_SECRET, {
//       expiresIn: '30d',
//     });
//   }

//   // If a user object was passed, include flags
//   const user = userOrId;
//   return jwt.sign(
//     {
//       id: user._id,
//       isAdmin: !!user.isAdmin,
//       isCaptain: !!user.isCaptain,
//     },
//     process.env.JWT_SECRET,
//     { expiresIn: '7d' }
//   );
// };


const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      isAdmin: !!user.isAdmin,
      isCaptain: !!user.isCaptain,
      isSuperAdmin: !!user.isSuperAdmin
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' } // ✅ same everywhere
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


// POST /api/auth/send-phone-otp
// export const sendPhoneOtp = async (req, res) => {
//   try {
//     const { phone } = req.body;
//     if (!phone) return res.status(400).json({ message: 'Phone is required' });

//     const verification = await twilioClient.verify
//       .services(TWILIO_VERIFY_SID)
//       .verifications.create({ to: phone, channel: 'sms' });

//     return res.json({ message: 'OTP sent', status: verification.status });
//   } catch (error) {
//     console.error('sendPhoneOtp error', error);
//     return res.status(500).json({ message: 'Failed to send OTP' });
//   }
// };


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

// POST /api/auth/verify-phone-otp
// export const verifyPhoneOtp = async (req, res) => {
//   try {
//     const { phone, code } = req.body;
//     if (!phone || !code) return res.status(400).json({ message: 'Phone and code required' });

//     const verificationCheck = await twilioClient.verify
//       .services(TWILIO_VERIFY_SID)
//       .verificationChecks.create({ to: phone, code });

//     if (verificationCheck.status === 'approved') {
//       const userId = req.user && req.user.id;
//       if (!userId) return res.status(401).json({ message: 'Not authenticated' });

//       const user = await User.findById(userId);
//       if (!user) return res.status(404).json({ message: 'User not found' });

//       user.phone = phone;
//       user.phoneVerified = true;
//       await user.save();

//       return res.json({ message: 'Phone verified', phone: user.phone, phoneVerified: true });
//     }
//     return res.status(400).json({ message: 'Invalid code' });
//   } catch (error) {
//     console.error('verifyPhoneOtp error', error);
//     return res.status(500).json({ message: 'Failed to verify OTP' });
//   }
// };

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

/**
 * Update profile controller
 * PATCH /api/auth/me
 * Allows updating only safe fields: name, bio, kycData (phoneNumber, address, city, country)
 * Does NOT allow updating role, kycStatus, isAdmin, or other privileged fields.
 */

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

    const { name, fullName, bio, kycData, userAddress } = req.body;

    // allow alias 'fullName' from frontend
    if (typeof fullName === "string" && !name) {
      user.name = fullName.trim();
    } else if (typeof name === "string") {
      user.name = name.trim();
    }

    if (typeof bio === "string") user.bio = bio.trim();

    if (kycData && typeof kycData === "object") {
      user.kycData = user.kycData || {};
      if (typeof kycData.phoneNumber === "string") user.kycData.phoneNumber = kycData.phoneNumber;
      if (typeof kycData.address === "string") user.kycData.address = kycData.address;
      if (typeof kycData.city === "string") user.kycData.city = kycData.city;
      if (typeof kycData.country === "string") user.kycData.country = kycData.country;
      // IMPORTANT: Do NOT allow clients to set kycStatus/approved directly here.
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

// for mobile
// export const sendPhoneOtpLogin = async (req, res) => {
//   try {
//     let { phone } = req.body;

//     if (!phone) {
//       return res.status(400).json({ message: "Phone required" });
//     }

//     phone = phone.trim();

//     if (!phone.startsWith("+")) {
//       phone = `+91${phone}`;
//     }

//     console.log("OTP sending to:", phone);

//     const verification = await twilioClient.verify.v2
//       .services(TWILIO_VERIFY_SID)
//       .verifications.create({
//         to: phone,
//         channel: "sms",
//       });

//     res.json({
//       message: "OTP sent successfully",
//       status: verification.status,
//     });

//   } catch (error) {
//     console.error("FULL ERROR:", error);
//     res.status(500).json({
//       message: error.message,
//     });
//   }
// };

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

// export const verifyPhoneOtpLogin = async (req, res) => {
//   try {
//     let { phone, code, name } = req.body;

//     // ✅ Validation
//     if (!phone || !code) {
//       return res.status(400).json({
//         message: "Phone and OTP are required",
//       });
//     }

//     // ✅ Normalize phone (IMPORTANT)
//     phone = phone.trim();
//     if (!phone.startsWith("+")) {
//       phone = `+91${phone}`;
//     }

//     // ✅ Verify OTP (FIXED v2 API)
//     const verificationCheck = await twilioClient.verify.v2
//       .services(TWILIO_VERIFY_SID)
//       .verificationChecks.create({
//         to: phone,
//         code,
//       });

//     if (verificationCheck.status !== "approved") {
//       return res.status(400).json({ message: "Invalid OTP" });
//     }

//     // ✅ Find user by phone
//     let user = await User.findOne({ phone });

//     // ✅ If NOT exists → auto register
//     if (!user) {
//       user = await User.create({
//         name: name?.trim() || "User",
//         phone,
//         phoneVerified: true,
//         isVerified: true,
//       });
//     } else {
//       // ✅ If exists → ensure verified
//       if (!user.phoneVerified) {
//         user.phoneVerified = true;
//         user.isVerified = true;
//         await user.save();
//       }
//     }

//     // ✅ Generate JWT (use full user object)
//     const token = generateToken(user);

//     return res.json({
//       message: "Login successful",
//       token,
//       user: {
//         id: user._id,
//         name: user.name,
//         phone: user.phone,
//         isVerified: user.isVerified,
//       },
//     });

//   } catch (error) {
//     console.error("OTP Login Error:", error);

//     return res.status(500).json({
//       message: error.message || "OTP verification failed",
//     });
//   }
// };


// helper: upload buffer to cloudinary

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

    if (!user || user.otp !== code || user.otpExpire < Date.now()) {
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
       gender
    } = req.body;

    // ✅ Basic validation
    if (!alternatePhone || !aadharNumber ||  !gstRegisteredNumber || !businessType) {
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
      pdfUrl:
        "https://res.cloudinary.com/dfyyhjder/image/upload/v1774416330/parkfinder/aadhar/p2seaybiwvuotvo7jd3m.png",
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




// http://bulksms.saakshisoftware.com/api/mt/SendSMS?user=SLOGSOLUTIONS&password=7456000240&senderid=PARKYV&channel=Trans&DCS=0&flashsms=0&number=7456000240&text=Your OTP for {#var#} is {#var#}. This code is valid for {#var#} seconds. Please do not share this OTP with anyone for security reasons. Regards ParkyourVehicles&route=04&DLTTemplateId=1207177485300497806&PEID=1201160170437505773