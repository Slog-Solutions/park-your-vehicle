// backend/services/user.service.js
import User from '../models/User.js';
import CaptainProfile from '../models/CaptainProfile.model.js';
import Booking from '../models/Booking.js';
import DeletedUser from '../models/deletedUser.js';
import { uploadBuffer } from '../utils/uploadToCloudinary.js';
import { sendAgreementMail } from '../config/mail.config.js';
import { invalidateUserSession } from '../middlewares/auth.js';

/**
 * Toggle boolean online status for logged-in user
 */
export const setOnlineStatus = async ({ user, online }) => {
  if (typeof online !== 'boolean') {
    const error = new Error('Invalid online value');
    error.status = 400;
    throw error;
  }

  user.onlineStatus = online;
  await user.save();

  return {
    message: 'Online status updated',
    onlineStatus: user.onlineStatus,
  };
};

/**
 * Get authenticated user profile and restore status if eligible
 */
export const getMe = async ({ userId }) => {
  const user = await User.findById(userId).select('-password');
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }
  const restored = user.checkAndRestoreStatus ? user.checkAndRestoreStatus() : false;
  if (restored) await user.save();
  return user;
};

/**
 * Normalize and clean 10-digit Indian mobile number
 */
export const normalizePhoneNumber = (rawPhone) => {
  if (!rawPhone || typeof rawPhone !== 'string') return null;
  let cleaned = rawPhone.trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.slice(1);
  }
  return cleaned;
};

/**
 * Update authenticated user profile, KYC, address, Aadhar, and Phone
 */
export const updateProfile = async ({ userId, body }) => {
  if (!userId) {
    const error = new Error('Not authenticated');
    error.status = 401;
    throw error;
  }

  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  const { name, fullName, bio, kycData, userAddress, adharNumber, kycMethod, phone } = body;

  // allow alias 'fullName' from frontend
  if (typeof fullName === 'string' && !name) {
    user.name = fullName.trim();
  } else if (typeof name === 'string') {
    user.name = name.trim();
  }

  // Phone number management (Add / Edit)
  if (phone !== undefined) {
    if (phone === null || phone === '') {
      user.phone = null;
      user.phoneVerified = false;
      if (user.kycData) user.kycData.phoneNumber = null;
    } else {
      if (typeof phone !== 'string') {
        const error = new Error('Phone number must be a string');
        error.status = 400;
        error.success = false;
        throw error;
      }
      const cleaned = normalizePhoneNumber(phone);
      if (!cleaned || !/^[6-9]\d{9}$/.test(cleaned)) {
        const error = new Error('Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9');
        error.status = 400;
        error.success = false;
        throw error;
      }

      // Safe uniqueness check - ensure phone is not already in use by another user
      const duplicate = await User.findOne({
        _id: { $ne: user._id },
        $or: [{ phone: cleaned }, { phone: `+91${cleaned}` }],
      });

      if (duplicate) {
        const error = new Error('This phone number is already registered to another account');
        error.status = 409;
        error.success = false;
        throw error;
      }

      if (user.phone !== cleaned && user.phone !== `+91${cleaned}`) {
        user.phone = cleaned;
        user.phoneVerified = false; // Entered number; not automatically verified
      }
      if (user.kycData) {
        user.kycData.phoneNumber = cleaned;
      }
    }
  }

  // Aadhar handling
  if (adharNumber !== undefined) {
    if (!adharNumber || typeof adharNumber !== 'string') {
      const error = new Error('Aadhar number is required and must be a string');
      error.status = 400;
      error.success = false;
      throw error;
    }

    user.adharNumber = adharNumber.trim();
    user.isAdharNumberGiven = true;
  }

  if (typeof bio === 'string') user.bio = bio.trim();

  // KYC Submit
  // ================= KYC =================
  if (kycMethod && kycData) {
    if (!['drivingLicense', 'digilocker'].includes(kycMethod)) {
      const error = new Error('Invalid KYC method');
      error.status = 400;
      error.success = false;
      throw error;
    }

    // Optional lock if already approved
    if (user.kycStatus === 'approved') {
      const error = new Error('KYC already approved');
      error.status = 400;
      error.success = false;
      throw error;
    }

    user.kycMethod = kycMethod;
    user.kycStatus = 'approved';
    user.kycSubmittedAt = new Date();
    user.kycApprovedAt = new Date();

    user.kycData = user.kycData || {};

    // -------- Driving License --------
    if (kycMethod === 'drivingLicense') {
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
        address: kycData?.address || null,
      };
    }

    // -------- DigiLocker --------
    if (kycMethod === 'digilocker') {
      user.kycData.digilocker = {
        documentId: kycData?.documentId || null,
        verified: false,
        fetchedData: {},
      };
    }
  }

  // ✅ NEW ADDRESS LOGIC
  if (userAddress && typeof userAddress === 'object') {
    user.userAddress = user.userAddress || {};

    if (typeof userAddress.fullAddress === 'string')
      user.userAddress.fullAddress = userAddress.fullAddress.trim();

    if (typeof userAddress.city === 'string')
      user.userAddress.city = userAddress.city.trim().toLowerCase();

    if (typeof userAddress.state === 'string')
      user.userAddress.state = userAddress.state.trim().toLowerCase();

    if (typeof userAddress.pincode === 'string')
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
  await invalidateUserSession(userId);

  const out = updated.toObject ? updated.toObject() : updated;
  if (out.password) delete out.password;

  return out;
};

/**
 * Submit Captain onboarding application with document uploads
 */
export const onBoarding = async ({ userId, files, body }) => {
  // ✅ Check duplicate
  const existing = await CaptainProfile.findOne({ user: userId });
  if (existing) {
    const error = new Error('Onboarding already submitted');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // 📸 Files
  const frontFile = files?.aadharFront?.[0];
  const backFile = files?.aadharBack?.[0];
  const profilePic = files?.picture?.[0];

  if (!frontFile || !backFile) {
    const error = new Error('Aadhar front & back images are required');
    error.status = 400;
    error.success = false;
    throw error;
  }

  if (!profilePic) {
    const error = new Error('Profile picture is required');
    error.status = 400;
    error.success = false;
    throw error;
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
    ifscCode,
  } = body;

  // ✅ Basic validation
  if (!aadharNumber || !businessType) {
    const error = new Error('Missing required fields');
    error.status = 400;
    error.success = false;
    throw error;
  }

  if (!acceptedTerms) {
    const error = new Error('Accept terms required');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // ✅ Aadhar Address Required
  if (!addressAsPerAadhar) {
    const error = new Error('Aadhar address is required');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // ✅ Conditional Validation
  if (businessType === 'registered') {
    if (!gstNumber || !gstEmail || !gstAddress) {
      const error = new Error('GST details required');
      error.status = 400;
      error.success = false;
      throw error;
    }

    if (!parkName || !address) {
      const error = new Error('Parking details required');
      error.status = 400;
      error.success = false;
      throw error;
    }
  }

  if (businessType === 'unregistered') {
    if (!parkName || !address) {
      const error = new Error('Parking details required');
      error.status = 400;
      error.success = false;
      throw error;
    }
  }

  if (gender && !['male', 'female', 'other'].includes(gender)) {
    const error = new Error('Invalid gender value');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // 🏦 Bank Validation
  if (!accountHolderName || !bankName || !accountNumber || !ifscCode) {
    const error = new Error('All bank details are required');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // 📍 Safe JSON parsing
  let parsedAddress = null;
  let parsedAadharAddress = null;

  try {
    parsedAddress = typeof address === 'string' ? JSON.parse(address) : address;

    parsedAadharAddress =
      typeof addressAsPerAadhar === 'string'
        ? JSON.parse(addressAsPerAadhar)
        : addressAsPerAadhar;
  } catch (err) {
    const error = new Error('Invalid JSON format in address');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // ☁️ Upload images
  const frontUpload = await uploadBuffer(frontFile.buffer, 'parkfinder/aadhar');
  const backUpload = await uploadBuffer(backFile.buffer, 'parkfinder/aadhar');
  const profileUpload = await uploadBuffer(profilePic.buffer, 'parkfinder/profile');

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
    bankDetails: {
      accountHolderName,
      bankName,
      accountNumber,
      ifscCode,
    },
    picture: profileUpload.secure_url,
    addressAsPerAadhar: parsedAadharAddress,
    gstDetails:
      businessType === 'registered'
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
    onboardingStatus: 'submitted',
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
      'https://drive.google.com/file/d/1xahs3q0cOoXLuNYdF_2XjciB0g3jkARS/view?usp=drive_link',
  });

  // ✅ Update user
  const updatedUser = await User.findByIdAndUpdate(
    userId,
    {
      onBoarding: true,
      isCaptain: true,
    },
    { new: true }
  );

  return {
    success: true,
    message: 'Onboarding submitted successfully',
    profile,
    user: {
      id: updatedUser._id,
      onBoarding: updatedUser.onBoarding,
      isCaptain: updatedUser.isCaptain,
    },
  };
};

/**
 * Accept platform terms and conditions
 */
export const acceptTerms = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  user.termsAccepted = true;
  user.termsAcceptedAt = new Date();
  await user.save();
  await invalidateUserSession(userId);

  return {
    message: 'Terms accepted successfully',
    termsAccepted: user.termsAccepted,
    termsAcceptedAt: user.termsAcceptedAt,
  };
};

/**
 * Get logged-in seller Captain profile
 */
export const getMyOnboarding = async ({ userId }) => {
  const profile = await CaptainProfile.findOne({ user: userId }).populate(
    'approvedBy',
    'name email'
  );

  if (!profile) {
    const error = new Error('Onboarding not found');
    error.status = 404;
    error.success = false;
    throw error;
  }

  return {
    success: true,
    profile,
  };
};

/**
 * Request update to existing Captain profile
 */
export const requestOnboardingUpdate = async ({ userId, body }) => {
  const profile = await CaptainProfile.findOne({ user: userId });

  if (!profile) {
    const error = new Error('Profile not found');
    error.status = 404;
    error.success = false;
    throw error;
  }

  // ❌ Already pending request
  if (profile.updateRequest?.status === 'pending') {
    const error = new Error('Update request already pending');
    error.status = 400;
    error.success = false;
    throw error;
  }

  const { phone, parkName, businessType, gstDetails, alternatePhone } = body;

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
    if (
      gstDetails.gstRegisteredNumber !== profile.gstDetails?.gstRegisteredNumber
    ) {
      gstChanges.gstRegisteredNumber = gstDetails.gstRegisteredNumber;
    }

    if (Object.keys(gstChanges).length > 0) {
      changes.gstDetails = gstChanges;
    }
  }

  // ❌ No changes
  if (Object.keys(changes).length === 0) {
    const error = new Error('No changes detected');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // ✅ Save request
  profile.updateRequest = {
    status: 'pending',
    requestedData: changes,
    requestedAt: new Date(),
  };

  await profile.save();

  return {
    success: true,
    message: 'Update request submitted successfully',
    requestedChanges: changes,
  };
};

/**
 * Approve Captain profile update request
 */
export const approveUpdateRequest = async ({ profileId }) => {
  const profile = await CaptainProfile.findById(profileId);

  if (!profile || profile.updateRequest.status !== 'pending') {
    const error = new Error('No pending request');
    error.status = 400;
    throw error;
  }

  const changes = profile.updateRequest.requestedData;

  // ✅ Apply changes
  Object.keys(changes).forEach((key) => {
    if (key === 'gstDetails') {
      profile.gstDetails = {
        ...profile.gstDetails,
        ...changes.gstDetails,
      };
    } else {
      profile[key] = changes[key];
    }
  });

  // ✅ Update status
  profile.updateRequest.status = 'approved';
  profile.updateRequest.reviewedAt = new Date();

  await profile.save();

  return {
    success: true,
    message: 'Update approved',
    profile,
  };
};

/**
 * Soft delete account and save snapshot in DeletedUser
 */
export const deleteAccount = async ({ userId }) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    error.success = false;
    throw error;
  }

  // ✅ Get related data
  const bookings = await Booking.find({ user: userId });

  // ✅ Create snapshot
  const snapshot = {
    user: user.toObject(), // ✅ FIX
    bookings: bookings.map((b) => b.toObject()), // ✅ FIX
  };

  // ✅ Save to DeletedUser collection
  await DeletedUser.create({
    originalUserId: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    deletedAt: new Date(),
    reason: 'User self deleted',
    snapshot,
  });

  // ✅ Soft delete instead of hard delete
  user.isDeletedAccount = true;
  user.deletedAt = new Date();
  user.deletedReason = 'User self deleted';
  user.deletedSnapshot = snapshot;

  // Optional security
  user.isActive = false;

  await user.save();

  return {
    success: true,
    message: 'Account deleted successfully',
  };
};

/**
 * Dedicated phone number update with normalization, duplicate check, and unverified state
 */
export const updatePhoneNumber = async ({ userId, phone }) => {
  if (!userId) {
    const error = new Error('Not authenticated');
    error.status = 401;
    throw error;
  }

  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  if (!phone || typeof phone !== 'string' || !phone.trim()) {
    const error = new Error('Phone number is required');
    error.status = 400;
    error.success = false;
    throw error;
  }

  const cleaned = normalizePhoneNumber(phone);
  if (!cleaned || !/^[6-9]\d{9}$/.test(cleaned)) {
    const error = new Error('Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9');
    error.status = 400;
    error.success = false;
    throw error;
  }

  // Enforce uniqueness safely across all customer accounts
  const duplicate = await User.findOne({
    _id: { $ne: user._id },
    $or: [{ phone: cleaned }, { phone: `+91${cleaned}` }],
  });

  if (duplicate) {
    const error = new Error('This phone number is already registered to another account');
    error.status = 409;
    error.success = false;
    throw error;
  }

  // Update phone and keep as unverified entered number
  user.phone = cleaned;
  user.phoneVerified = false;
  if (user.kycData) {
    user.kycData.phoneNumber = cleaned;
  }

  const updated = await user.save();
  await invalidateUserSession(userId);
  const out = updated.toObject ? updated.toObject() : updated;
  if (out.password) delete out.password;

  return {
    success: true,
    message: 'Phone number updated successfully',
    user: out,
  };
};

