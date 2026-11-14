import { z } from 'zod';
import * as msg from '../utils/validationMessages';
import * as consts from '../constants/validation';

export const requiredString = (message = msg.REQUIRED_FIELD) =>
  z.string()
    .trim()
    .min(1, message);

export const optionalString = z.string().trim().optional().or(z.literal(''));

export const emailSchema = requiredString()
  .email(msg.INVALID_EMAIL)
  .toLowerCase();

export const phoneSchema = requiredString()
  .regex(/^[6-9]\d{9}$/, msg.INVALID_PHONE);

export const passwordSchema = requiredString(msg.PASSWORD_TOO_SHORT)
  .min(consts.PASSWORD_MIN_LENGTH, msg.PASSWORD_TOO_SHORT)
  .max(consts.PASSWORD_MAX_LENGTH, "Password cannot exceed 32 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character");

export const vehicleNumberSchema = z.string()
  .trim()
  .min(1, msg.REQUIRED_FIELD)
  .transform(val => val.replace(/\s+/g, '').toUpperCase())
  .refine(
    val => /^(?:[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{1,4}[A-Z]{1,2})$/i.test(val),
    { message: msg.INVALID_VEHICLE_NUMBER }
  );

export const zipcodeSchema = requiredString()
  .regex(/^\d{6}$/, msg.INVALID_ZIP);

export const positiveNumber = (message = msg.REQUIRED_FIELD) =>
  z.coerce.number({ invalid_type_error: message })
    .positive(message);

export const nonNegativeNumber = (message = msg.REQUIRED_FIELD) =>
  z.coerce.number({ invalid_type_error: message })
    .nonnegative(message);

export const latitudeSchema = z.coerce.number()
  .min(-90, "Latitude must be between -90 and 90")
  .max(90, "Latitude must be between -90 and 90");

export const longitudeSchema = z.coerce.number()
  .min(-180, "Longitude must be between -180 and 180")
  .max(180, "Longitude must be between -180 and 180");

export const personName = z.string()
  .trim()
  .min(1, "Name is required")
  .regex(/^[a-zA-Z]+( [a-zA-Z]+)*$/, "Name must contain only letters and spaces");

export const address = z.string()
  .trim()
  .min(1, "Address is required")
  .max(255, "Address must not exceed 255 characters")
  .regex(/^[a-zA-Z0-9\s,\.\-\/\#]+$/, "Address contains invalid characters");

export const cityName = z.string()
  .trim()
  .min(1, "City is required")
  .regex(/^[a-zA-Z]+( [a-zA-Z]+)*$/, "City must contain only letters and spaces");

export const stateName = z.string()
  .trim()
  .min(1, "State is required")
  .regex(/^[a-zA-Z]+( [a-zA-Z]+)*$/, "State must contain only letters and spaces");

export const countryName = z.string()
  .trim()
  .min(1, "Country is required")
  .regex(/^[a-zA-Z]+( [a-zA-Z]+)*$/, "Country must contain only letters and spaces");
