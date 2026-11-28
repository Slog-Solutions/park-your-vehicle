import { z } from 'zod';
import { emailSchema } from '../common/email.js';
import { objectIdSchema } from '../common/objectId.js';
import {
  ENQUIRY_TYPES,
  ENQUIRY_STATUSES,
  ENQUIRY_PRIORITIES,
  ENQUIRY_SOURCES,
  SELLER_ENQUIRY_CATEGORIES,
  BUYER_ENQUIRY_CATEGORIES,
} from '../../models/Enquiry.js';

const ALL_CATEGORIES = Array.from(
  new Set([...SELLER_ENQUIRY_CATEGORIES, ...BUYER_ENQUIRY_CATEGORIES])
);

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, { message: 'Phone number is too long' })
  .optional()
  .default('')
  .refine(
    (val) => {
      if (!val) return true;
      const digits = val.replace(/[\s\-()+]/g, '');
      return /^\d{7,15}$/.test(digits);
    },
    { message: 'Phone number must contain 7 to 15 digits' }
  );

export const createEnquiryBodySchema = z.object({
  enquiryType: z.enum(ENQUIRY_TYPES, {
    message: 'Enquiry type must be either seller or buyer',
  }),
  category: z.enum(ALL_CATEGORIES).default('general'),
  name: z
    .string()
    .trim()
    .min(2, { message: 'Full name must be at least 2 characters' })
    .max(120, { message: 'Full name must not exceed 120 characters' }),
  email: emailSchema.max(160, { message: 'Email must not exceed 160 characters' }),
  phone: optionalPhoneSchema,
  city: z.string().trim().max(100, { message: 'City must not exceed 100 characters' }).optional().default(''),
  referenceId: z
    .string()
    .trim()
    .max(120, { message: 'Reference ID / space name must not exceed 120 characters' })
    .optional()
    .default(''),
  subject: z
    .string()
    .trim()
    .min(3, { message: 'Subject must be at least 3 characters' })
    .max(200, { message: 'Subject must not exceed 200 characters' }),
  message: z
    .string()
    .trim()
    .min(10, { message: 'Please describe your enquiry or issue in at least 10 characters' })
    .max(3000, { message: 'Message must not exceed 3000 characters' }),
  priority: z.enum(ENQUIRY_PRIORITIES).optional().default('medium'),
  source: z.enum(ENQUIRY_SOURCES).optional().default('main_page'),
});

export const listEnquiriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
  enquiryType: z.enum(['all', ...ENQUIRY_TYPES]).optional().default('all'),
  status: z.enum(['all', ...ENQUIRY_STATUSES]).optional().default('all'),
  priority: z.enum(['all', ...ENQUIRY_PRIORITIES]).optional().default('all'),
  category: z.string().trim().optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
  startDate: z.string().trim().optional().default(''),
  endDate: z.string().trim().optional().default(''),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const enquiryIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const updateEnquiryBodySchema = z
  .object({
    status: z.enum(ENQUIRY_STATUSES).optional(),
    priority: z.enum(ENQUIRY_PRIORITIES).optional(),
    adminNotes: z.string().trim().max(2000).optional(),
    resolutionSummary: z.string().trim().max(2000).optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.priority !== undefined ||
      data.adminNotes !== undefined ||
      data.resolutionSummary !== undefined,
    { message: 'At least one field must be provided to update' }
  );
