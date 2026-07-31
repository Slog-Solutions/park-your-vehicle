import cron from 'node-cron';

// ─── BBPS SYNC CRON ───────────────────────────────────────────────────────────
// Runs every Sunday at 2:00 AM to refresh all biller data from KwikAPI.
// Biller details are fetched in batches (15/run) to stay within rate limits.
// Full biller-details sync may take several runs over the week if there are many billers.

export const startBbpsSyncCron = () => {
  console.log('[BBPS Cron] Weekly sync cron registered (Sun 2:00 AM).');

  // Step 1 & 2: Sync categories + biller list — every Sunday 2:00 AM
  cron.schedule('0 2 * * 0', async () => {
    console.log('[BBPS Cron] Starting weekly category + biller list sync...');
    try {
      const { syncServiceCategories, syncBillerList } = await import('../services/bbps.service.js');
      await syncServiceCategories();
      await syncBillerList();
      console.log('[BBPS Cron] Category + biller list sync complete.');
    } catch (err) {
      console.error('[BBPS Cron] Sync error:', err.message);
    }
  });

  // Step 3: Fetch biller details in batches — every day at 3:00 AM
  // Will process 15 pending billers per run until all are fetched.
  // Once all fetched, does nothing (details_fetched = true skips them).
  cron.schedule('0 3 * * *', async () => {
    console.log('[BBPS Cron] Running biller details batch sync...');
    try {
      const { syncBillerDetails } = await import('../services/bbps.service.js');
      const result = await syncBillerDetails(15);
      console.log('[BBPS Cron] Biller details batch result:', result);
    } catch (err) {
      console.error('[BBPS Cron] Biller details sync error:', err.message);
    }
  });
};
