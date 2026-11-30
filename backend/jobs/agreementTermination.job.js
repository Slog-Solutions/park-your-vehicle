import cron from 'node-cron';
import { logger } from '../utils/logger.js';

// Every hour: agreements whose notice period has ended are terminated and their space goes offline.
export const startAgreementTerminationCron = () => {
  logger.info('[Agreement Cron] Notice-period termination cron registered (hourly).');
  cron.schedule('5 * * * *', async () => {
    try {
      const { settleTerminations } = await import('../services/agreement.service.js');
      const n = await settleTerminations();
      if (n) logger.info(`[Agreement Cron] Terminated ${n} agreement(s) after notice period.`);
    } catch (err) {
      logger.error('[Agreement Cron] Error:', err.message);
    }
  });
};
