// backend/config/envValidation.js
import dotenv from 'dotenv';
dotenv.config();

export function validateEnv() {
  const requiredEnvVars = [
    'MONGODB_URI',
    'JWT_SECRET',
  ];

  const missing = [];
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      missing.push(envVar);
    }
  }

  if (missing.length > 0) {
    console.error('❌ CRITICAL BOOT ERROR: Missing mandatory environment variables:');
    missing.forEach(v => console.error(`   - ${v}`));
    if (process.env.NODE_ENV === 'production') {
      console.error('Server execution halted due to missing production config.');
      process.exit(1);
    } else {
      console.warn('⚠️ Development warning: Missing env variables may cause API failures.');
    }
  } else {
    console.log('✅ Environment variable check passed.');
  }
}
