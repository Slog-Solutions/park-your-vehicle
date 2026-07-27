import { z } from 'zod';
import dotenv from 'dotenv';
dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().url({ message: 'Must be a valid MongoDB connection string URI' }),
  JWT_SECRET: z.string().min(1, { message: 'JWT_SECRET is required' }),
  PARTNER_JWT_SECRET: z.string().min(1).optional(),
  RAZORPAY_KEY_ID: z.string().min(1, { message: 'RAZORPAY_KEY_ID is required' }),
  RAZORPAY_KEY_SECRET: z.string().min(1, { message: 'RAZORPAY_KEY_SECRET is required' }),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  KWIK_BBPS_WEBHOOK_SECRET: z.string().min(1).optional(),
  KWIK_BASE: z.string().url().optional(),
  KWIK_API_KEY: z.string().min(1).optional(),
  FRONTEND_URL: z.string().url().optional(),
  ONESIGNAL_APP_ID: z.string().min(1).optional(),
  ONESIGNAL_API_KEY: z.string().min(1).optional(),
  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  FIREBASE_PRIVATE_KEY: z.string().min(1).optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  REDIS_URL: z.string().optional()
});

export function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('\n❌ CRITICAL BOOT ERROR: Invalid environment variables during startup:\n');
    result.error.issues.forEach((issue) => {
      const varName = issue.path.join('.');
      // Safety: Never log the actual secret value, only output the validation rule message.
      console.error(`  - ${varName}: ${issue.message}`);
    });
    console.error('\nServer execution halted due to missing/invalid config.\n');
    process.exit(1);
  } else {
    console.log('✅ Environment variable check passed.');
    process.env.PORT = String(result.data.PORT);
  }
}
