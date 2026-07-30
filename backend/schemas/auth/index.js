import { z } from 'zod';
import { emailSchema } from '../common/email.js';
import { phoneSchema } from '../common/phone.js';

export const registerSchema = z.object({
  name: z.string().min(1, { message: 'Name is required' }),
  email: emailSchema,
  password: z.string().min(6, { message: 'Password must be at least 6 characters' })
}).strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: 'Password is required' })
}).strict();

export const googleAuthSchema = z.object({
  token: z.string().min(1, { message: 'Google Auth Token is required' })
}).strict();

export const firebaseLoginSchema = z.object({
  token: z.string().min(1, { message: 'Firebase Login Token is required' })
}).strict();

export const forgotPasswordSchema = z.object({
  email: emailSchema
}).strict();

export const resetPasswordSchema = z.object({
  body: z.object({
    password: z.string().min(6, { message: 'Password must be at least 6 characters' })
  }).strict(),
  params: z.object({
    token: z.string().min(1, { message: 'Reset token parameter is required' })
  }).strict()
});

export const verifyEmailSchema = z.object({
  params: z.object({
    token: z.string().min(1, { message: 'Email verification token is required' })
  }).strict()
});

export const resendVerificationSchema = z.object({
  email: emailSchema
}).strict();

export const setOnlineStatusSchema = z.object({
  isOnline: z.coerce.boolean()
}).strict();

export const updateProfileSchema = z.object({
  name: z.string().optional(),
  fullName: z.string().optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  avatar: z.string().optional(),
  bio: z.string().optional(),
  adharNumber: z.string().optional(),
  kycMethod: z.string().optional(),
  kycData: z.any().optional(),
  userAddress: z.object({
    fullAddress: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z.string().optional(),
  }).optional()
}).strict();

export const sendPhoneOtpSchema = z.object({
  phone: phoneSchema
}).strict();

export const verifyPhoneOtpSchema = z.object({
  phone: phoneSchema,
  code: z.string().length(6, { message: 'OTP must be exactly 6 digits' })
}).strict();

export const onboardingSchema = z.object({
  name: z.string().optional(),
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
  alternatePhone: phoneSchema.optional(),
  aadharNumber: z.string().min(12, { message: 'Invalid Aadhar Number' }),
  acceptedTerms: z.coerce.boolean().refine(val => val === true, {
    message: 'You must accept the terms and conditions'
  }),
  businessType: z.string().min(1, { message: 'Business Type is required' }),
  gstNumber: z.string().optional(),
  gstEmail: emailSchema.optional(),
  gstAddress: z.string().optional(),
  parkName: z.string().optional(),
  address: z.string().optional(),
  addressAsPerAadhar: z.string().optional(),
  gstRegisteredNumber: z.string().optional(),
  gender: z.string().optional(),
  accountHolderName: z.string().optional(),
  bankName: z.string().optional(),
  accountNumber: z.string().optional(),
  ifscCode: z.string().optional()
}).strict();

export const selectRoleSchema = z.object({
  role: z.enum(['buyer', 'seller', 'captain', 'admin', 'superadmin'], {
    errorMap: () => ({ message: 'Invalid user role' })
  })
}).strict();

export const saveDeviceSchema = z.object({
  playerId: z.string().min(1, { message: 'playerId is required' }),
  deviceType: z.string().optional(),
  deviceInfo: z.record(z.any()).optional()
}).strict();
