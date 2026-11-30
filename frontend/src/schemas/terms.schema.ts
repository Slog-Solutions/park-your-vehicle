import { z } from 'zod';

// Helper to strip HTML tags and check if the content is empty or only whitespace
const stripHtml = (html: string) => {
  return html.replace(/<[^>]*>/g, '').trim();
};

export const termsSchema = z.object({
  title: z.string()
    .trim()
    .min(1, "Title is required")
    .max(100, "Title cannot exceed 100 characters"),
  content: z.string()
    .trim()
    .min(1, "Content is required")
    .refine((val) => stripHtml(val).length > 0, {
      message: "Content cannot be empty or consist only of HTML tags/whitespace",
    })
    .refine((val) => stripHtml(val).length >= 10, {
      message: "Content must be at least 10 characters long (excluding HTML tags)",
    })
    .refine((val) => val.length <= 50000, {
      message: "Content cannot exceed 50,000 characters",
    }),
  type: z.enum(['buyer', 'seller', 'customer_care'], {
    errorMap: () => ({ message: "Document type must be 'buyer', 'seller', or 'customer_care'" }),
  }),
});

export type TermsInput = z.infer<typeof termsSchema>;
