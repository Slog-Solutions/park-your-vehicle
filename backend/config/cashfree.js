import { Cashfree, CFEnvironment } from 'cashfree-pg';
import { logger } from '../utils/logger.js';

const CASHFREE_APP_ID = process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID || '';
const CASHFREE_SECRET_KEY = process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET || '';
const CASHFREE_ENV = (process.env.CASHFREE_ENV || 'SANDBOX').toUpperCase();

if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) {
  logger.warn('[Cashfree] WARNING: CASHFREE_APP_ID or CASHFREE_SECRET_KEY not set in .env. Cashfree calls will fail until configured.');
}

const environment = CASHFREE_ENV === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX;

export const cashfree = new Cashfree(
  environment,
  CASHFREE_APP_ID,
  CASHFREE_SECRET_KEY
);

export default cashfree;

