import { logger } from '../utils/logger.js';
import cron from 'node-cron';

// ─── RECHARGE SYNC CRON ───────────────────────────────────────────────────────
export const startRechargeSyncCron = () => {
  logger.info('[Recharge Cron] Weekly operator + plan sync cron registered.');

  // Sync Prepaid + DTH operator list every Sunday 3:00 AM
  cron.schedule('0 3 * * 0', async () => {
    logger.info('[Recharge Cron] Syncing operators...');
    try {
      const { syncRechargeOperators } = await import('../services/recharge.service.js');
      const result = await syncRechargeOperators();
      logger.info('[Recharge Cron] Operators sync done:', result);
    } catch (err) {
      logger.error('[Recharge Cron] Operator sync error:', err.message);
    }
  });

  // Sync mobile plans in batch — daily 4:00 AM (10 combos per run)
  cron.schedule('0 4 * * *', async () => {
    logger.info('[Recharge Cron] Syncing mobile plans batch...');
    try {
      const { syncAllMobilePlansBatch } = await import('../services/recharge.service.js');
      const result = await syncAllMobilePlansBatch(10);
      logger.info('[Recharge Cron] Mobile plans sync done:', result);
    } catch (err) {
      logger.error('[Recharge Cron] Mobile plans sync error:', err.message);
    }
  });

  // Sync DTH plans in batch — daily 4:30 AM (15 operators per run)
  cron.schedule('30 4 * * *', async () => {
    logger.info('[Recharge Cron] Syncing DTH plans batch...');
    try {
      const { syncAllDthPlansBatch } = await import('../services/recharge.service.js');
      const result = await syncAllDthPlansBatch(15);
      logger.info('[Recharge Cron] DTH plans sync done:', result);
    } catch (err) {
      logger.error('[Recharge Cron] DTH plans sync error:', err.message);
    }
  });
};
