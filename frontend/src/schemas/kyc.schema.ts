import { z } from 'zod';
import { personName, address } from '@/schemas/common.schema';

export const kycDlSchema = z.object({
  fullName: personName,
  licenseNumber: z.string()
    .trim()
    .min(1, "License number is required")
    .regex(/^[a-zA-Z]{2}\d{13}$/, "Please enter a valid Indian DL number (e.g. DL1420110012345)")
    .transform(val => val.toUpperCase()),
  dob: z.string().trim().min(1, "Date of birth is required"),
  gender: z.enum(['male', 'female', 'other'], {
    errorMap: () => ({ message: "Please select a valid gender" }),
  }),
  fatherName: personName,
  bloodGroup: z.string()
    .trim()
    .min(1, "Blood group is required")
    .regex(/^(A|B|AB|O)[+-]$/i, "Please enter a valid blood group (e.g. O+, AB-, B+)")
    .transform(val => val.toUpperCase()),
  validFrom: z.string().trim().min(1, "Valid from date is required"),
  validTo: z.string().trim().min(1, "Valid to date is required"),
  rto: z.string().trim().min(1, "Issuing authority / RTO is required"),
  address: address,
}).superRefine((data, ctx) => {
  if (data.validFrom && data.validTo) {
    const fromDate = new Date(data.validFrom);
    const toDate = new Date(data.validTo);
    if (!isNaN(fromDate.getTime()) && !isNaN(toDate.getTime())) {
      if (toDate <= fromDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Valid To date must be after Valid From date",
          path: ['validTo'],
        });
      }
    }
  }
});

export type KycDlInput = z.infer<typeof kycDlSchema>;

export const kycDigilockerSchema = z.object({
  documentId: z.string()
    .trim()
    .min(1, "DigiLocker Document ID is required")
    .regex(/^[a-zA-Z0-9\-]+$/, "Document ID must contain only letters, numbers, and hyphens"),
});

export type KycDigilockerInput = z.infer<typeof kycDigilockerSchema>;
