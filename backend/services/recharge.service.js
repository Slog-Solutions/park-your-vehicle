/**
 * recharge.service.js
 * -------------------
 * All KwikAPI calls for Mobile Prepaid & DTH recharge.
 *
 * DB-first strategy:
 *  - Operator list  → synced weekly, served from RechargeOperator collection
 *  - Recharge plans → synced weekly per operator+circle, served from RechargePlan collection
 *  - Operator detect (mobile) → always live (user's number changes carrier via MNP)
 *  - Actual recharge → always live (real money transaction)
 */

import axios from 'axios';
import RechargeOperator from '../models/RechargeOperator.js';
import RechargePlan from '../models/RechargePlan.js';

const KWIK_BASE = 'https://uat.kwikapi.com/api/v2';
const KWIK_API_KEY = process.env.KWIK_API_KEY || '752597-923973-42d523-010a18-78b8ee';

// Helper
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── PHASE 1: SETUP SYNC ──────────────────────────────────────────────────────

/**
 * Sync operator list for Prepaid and DTH from KwikAPI.
 * Uses paginated biller list API (same as BBPS).
 * Stored in RechargeOperator collection.
 */
export async function syncRechargeOperators() {
  console.log('[Recharge Sync] Fetching Prepaid + DTH operators...');
  let totalUpserted = 0;

  for (const service of ['Prepaid', 'DTH']) {
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      try {
        const { data } = await axios.get(`${KWIK_BASE}/operator_codes.php`, {
          params: { api_key: KWIK_API_KEY, service, page },
        });

        const operators = data?.response || [];
        if (!operators.length) { hasMore = false; break; }

        const ops = operators.map((o) => ({
          updateOne: {
            filter: { opid: String(o.operator_id) },
            update: {
              $set: {
                opid: String(o.operator_id),
                operator_name: o.operator_name || '',
                service_type: service,
                status: o.status || '1',
                biller_status: o.biller_status || 'on',
                bill_fetch: o.bill_fetch || 'NO',
                bbps_enabled: o.bbps_enabled || 'NO',
                amount_minimum: o.amount_minimum || '10',
                amount_maximum: o.amount_maximum || '10000',
                support_validation: o.supportValidation || null,
                description: o.description || null,
                is_active: true,
                last_synced_at: new Date(),
              },
            },
            upsert: true,
          },
        }));

        if (ops.length) {
          await RechargeOperator.bulkWrite(ops);
          totalUpserted += ops.length;
        }

        const pagination = data?.pagination || {};
        if (pagination.has_next) page++;
        else hasMore = false;

        await sleep(300);
      } catch (err) {
        console.error(`[Recharge Sync] Operator fetch error (${service} page ${page}):`, err.message);
        hasMore = false;
      }
    }
  }

  console.log(`[Recharge Sync] Operators upserted: ${totalUpserted}`);
  return { totalUpserted };
}

/**
 * Sync mobile recharge plans for a specific operator + circle.
 * Called by cron (batch) or on-demand when plan not in DB.
 *
 * @param {string} opid
 * @param {string} circle_code  - state/circle code from operator detect
 * @param {string} operator_name
 * @param {string} circle_name
 */
export async function syncMobilePlans(opid, circle_code, operator_name = '', circle_name = '') {
  try {
    const { data } = await axios.post(
      `${KWIK_BASE}/recharge_plans.php`,
      new URLSearchParams({ api_key: KWIK_API_KEY, opid, state_code: circle_code }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    if (!data?.success) {
      console.warn(`[Recharge Sync] Mobile plans failed for opid=${opid} circle=${circle_code}`);
      return null;
    }

    await RechargePlan.findOneAndUpdate(
      { opid: String(opid), circle_code: String(circle_code) },
      {
        $set: {
          opid: String(opid),
          operator_name,
          service_type: 'Prepaid',
          circle_code: String(circle_code),
          circle_name,
          plans: data.plans || {},
          last_synced_at: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    return data.plans;
  } catch (err) {
    console.error(`[Recharge Sync] Mobile plan sync error opid=${opid}:`, err.message);
    return null;
  }
}

/**
 * Sync DTH plans for a specific operator.
 * @param {string} opid
 * @param {string} operator_name
 */
export async function syncDthPlans(opid, operator_name = '') {
  try {
    const { data } = await axios.post(
      `${KWIK_BASE}/DTH_plans.php`,
      new URLSearchParams({ api_key: KWIK_API_KEY, opid }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    if (!data?.success) {
      console.warn(`[Recharge Sync] DTH plans failed for opid=${opid}`);
      return null;
    }

    await RechargePlan.findOneAndUpdate(
      { opid: String(opid), circle_code: null },
      {
        $set: {
          opid: String(opid),
          operator_name,
          service_type: 'DTH',
          circle_code: null,
          plans: data.plans || {},
          last_synced_at: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    return data.plans;
  } catch (err) {
    console.error(`[Recharge Sync] DTH plan sync error opid=${opid}:`, err.message);
    return null;
  }
}

/**
 * Batch sync all mobile plans (all operators × all circles).
 * Runs in small batches to respect rate limits.
 * Called by cron daily until all combinations are covered.
 * @param {number} batchSize
 */
export async function syncAllMobilePlansBatch(batchSize = 10) {
  // Get all active prepaid operators
  const operators = await RechargeOperator.find({ service_type: 'Prepaid', is_active: true }).lean();
  // Common circle codes (1-30 roughly, use most popular ones)
  const CIRCLE_CODES = ['1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22'];

  let synced = 0;
  let checked = 0;

  for (const op of operators) {
    for (const circle of CIRCLE_CODES) {
      if (synced >= batchSize) break;
      checked++;

      // Check if already synced recently (within 7 days)
      const existing = await RechargePlan.findOne({
        opid: op.opid,
        circle_code: circle,
        last_synced_at: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      }).lean();

      if (!existing) {
        await syncMobilePlans(op.opid, circle, op.operator_name);
        synced++;
        await sleep(400);
      }
    }
    if (synced >= batchSize) break;
  }

  return { synced, checked };
}

/**
 * Batch sync all DTH plans (one per operator).
 * @param {number} batchSize
 */
export async function syncAllDthPlansBatch(batchSize = 15) {
  const operators = await RechargeOperator.find({ service_type: 'DTH', is_active: true }).lean();
  let synced = 0;

  for (const op of operators) {
    if (synced >= batchSize) break;

    const existing = await RechargePlan.findOne({
      opid: op.opid,
      service_type: 'DTH',
      last_synced_at: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    }).lean();

    if (!existing) {
      await syncDthPlans(op.opid, op.operator_name);
      synced++;
      await sleep(400);
    }
  }

  return { synced };
}

// ─── PHASE 2: LIVE APIs ───────────────────────────────────────────────────────

/**
 * Detect operator + circle for a mobile number (MNP-aware).
 * ALWAYS live — number can have been ported.
 * Returns: { provider, opid, circle_code, circle_name }
 */
export async function detectOperator(mobile) {
  const { data } = await axios.post(
    `${KWIK_BASE}/operator_fetch_v2.php`,
    new URLSearchParams({ api_key: KWIK_API_KEY, number: mobile }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (!data?.success || !data?.details) {
    throw new Error(data?.message || 'Operator detection failed');
  }

  return {
    provider: data.details.provider,
    opid: data.details.opid,
    circle_code: data.details.circle_code,
    circle_name: data.details.circle_name,
  };
}

/**
 * Execute the actual recharge (Mobile or DTH).
 * Both use the same recharge.php endpoint.
 *
 * @param {object} params
 * @param {string} params.number      - mobile number or DTH subscriber ID
 * @param {number} params.amount
 * @param {string} params.opid
 * @param {string} params.order_id    - unique, max 14 alphanumeric
 * @param {string} [params.state_code] - required for mobile, optional for DTH
 */
export async function executeRecharge({ number, amount, opid, order_id, state_code }) {
  const params = {
    api_key: KWIK_API_KEY,
    number,
    amount,
    opid,
    order_id,
  };
  if (state_code) params.state_code = state_code;

  const { data } = await axios.get(`${KWIK_BASE}/recharge.php`, { params });
  return data;
}

/**
 * Fetch transaction status by order_id.
 */
export async function fetchRechargeStatus(order_id) {
  const { data } = await axios.get(`${KWIK_BASE}/status.php`, {
    params: { api_key: KWIK_API_KEY, order_id },
  });
  return data;
}

/**
 * Generate unique order_id — max 14 alphanumeric (KwikAPI limit).
 */
export function generateRechargeOrderId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 14; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
