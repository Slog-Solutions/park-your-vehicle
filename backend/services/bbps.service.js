/**
 * bbps.service.js
 * ---------------
 * Handles all KwikAPI BBPS interactions:
 *  - Phase 1: Sync categories, billers, biller-details into DB (run via cron weekly)
 *  - Phase 2: Per-user bill fetch + payment
 *
 * Only these 14 service categories are supported (as per product requirement):
 *   Prepaid, DTH, Postpaid, Fastag, eChallan, EV Recharge, ELC (Electricity),
 *   Prepaid Meter, GAS, Water, Insurance, Broadband, Landline, GAS_Cylinder, Credit Card
 */

import axios from 'axios';
import BbpsCategory from '../models/BbpsCategory.js';
import BbpsBiller from '../models/BbpsBiller.js';

const KWIK_BASE = 'https://uat.kwikapi.com/api/v2';
const KWIK_API_KEY = process.env.KWIK_API_KEY || '752597-923973-42d523-010a18-78b8ee';

// The 14 allowed service types (must match KwikAPI's exact service_name values)
export const ALLOWED_SERVICES = [
  'Prepaid',
  'DTH',
  'Postpaid',
  'Fastag',
  'eChallan',
  'EV Recharge',
  'ELC',           // Electricity
  'Prepaid Meter',
  'GAS',
  'Water',
  'Insurance',
  'Broadband',
  'Landline',
  'GAS_Cylinder',
  'Credit Card',
];

// ─── PHASE 1: SETUP SYNC ──────────────────────────────────────────────────────

/**
 * Step 1 — Fetch service categories from KwikAPI and upsert into DB.
 * Only saves the 14 allowed categories.
 */
export async function syncServiceCategories() {
  console.log('[BBPS Sync] Fetching service categories...');

  const { data } = await axios.post(
    `${KWIK_BASE}/Service-Category-List.php`,
    new URLSearchParams({ api_key: KWIK_API_KEY }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (data?.status !== 'SUCCESS' && data?.success !== true) {
    throw new Error(`Service category fetch failed: ${JSON.stringify(data)}`);
  }

  const categories = (data.categories || []).filter((c) =>
    ALLOWED_SERVICES.includes(c.service_name)
  );

  const ops = categories.map((cat) => ({
    updateOne: {
      filter: { service_name: cat.service_name },
      update: {
        $set: {
          service_name: cat.service_name,
          total_operators: cat.total_operators,
          is_active: true,
          last_synced_at: new Date(),
        },
      },
      upsert: true,
    },
  }));

  if (ops.length) await BbpsCategory.bulkWrite(ops);

  console.log(`[BBPS Sync] Categories upserted: ${ops.length}`);
  return { synced: ops.length, categories };
}

/**
 * Step 2 — Fetch biller list per allowed service from KwikAPI.
 * Paginated — keeps fetching until all pages exhausted.
 */
export async function syncBillerList() {
  console.log('[BBPS Sync] Fetching biller list for allowed services...');

  let totalUpserted = 0;

  for (const service of ALLOWED_SERVICES) {
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      try {
        const { data } = await axios.get(`${KWIK_BASE}/operator_codes.php`, {
          params: { api_key: KWIK_API_KEY, service, page },
        });

        // Confirmed from Postman: response key is "response", operator id is "operator_id"
        const billers = data?.response || [];

        if (!billers.length) {
          hasMore = false;
          break;
        }

        const ops = billers.map((b) => ({
          updateOne: {
            filter: { opid: String(b.operator_id) },
            update: {
              $set: {
                opid: String(b.operator_id),
                operator_name: b.operator_name || '',
                service_type: service,
                bill_fetch: b.bill_fetch || 'NO',
                bill_fetch_supported: b.bill_fetch === 'YES',
                bbps_enabled: b.bbps_enabled || 'NO',
                status: b.status || '1',
                biller_status: b.biller_status || 'on',
                amount_minimum: b.amount_minimum || '1',
                amount_maximum: b.amount_maximum || '100000',
                support_validation: b.supportValidation || null,
                message: b.message || null,
                description: b.description || null,
                is_active: true,
                last_synced_at: new Date(),
              },
            },
            upsert: true,
          },
        }));

        if (ops.length) {
          await BbpsBiller.bulkWrite(ops);
          totalUpserted += ops.length;
        }

        // Use pagination from Postman response — has_next is reliable
        const pagination = data?.pagination || {};
        if (pagination.has_next) {
          page++;
        } else {
          hasMore = false;
        }

        // Small delay to respect rate limits
        await sleep(300);
      } catch (err) {
        console.error(`[BBPS Sync] Biller list error for ${service} page ${page}:`, err.message);
        hasMore = false;
      }
    }
  }

  console.log(`[BBPS Sync] Billers upserted: ${totalUpserted}`);
  return { totalUpserted };
}

/**
 * Step 3 — Fetch biller details (bill_fetch flag, parameters) for each biller.
 * Runs in small batches to stay within rate limits.
 * @param {number} batchSize - billers per run (default 15 to stay safe)
 */
export async function syncBillerDetails(batchSize = 15) {
  console.log('[BBPS Sync] Fetching biller details (batch)...');

  // Only fetch details for billers that haven't been fetched yet
  const pending = await BbpsBiller.find({ details_fetched: false, is_active: true })
    .limit(batchSize)
    .lean();

  if (!pending.length) {
    console.log('[BBPS Sync] All biller details already fetched.');
    return { fetched: 0 };
  }

  let fetched = 0;

  for (const biller of pending) {
    try {
      const formData = new URLSearchParams({
        api_key: KWIK_API_KEY,
        opid: biller.opid,
      });

      const { data } = await axios.post(`${KWIK_BASE}/operatorFetch.php`, formData, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (data?.STATUS === 'SUCCESS' || data?.success === true) {
        await BbpsBiller.updateOne(
          { opid: biller.opid },
          {
            $set: {
              bill_fetch: data.bill_fetch || 'NO',
              bill_fetch_supported: data.bill_fetch === 'YES',
              bbps_enabled: data.bbps_enabled || 'NO',
              status: data.status || '1',
              biller_status: data.biller_status || 'on',
              amount_minimum: data.amount_minimum || '1',
              amount_maximum: data.amount_maximum || '100000',
              parameters: data.parameters || [],
              payment_modes: data.biller_payment_modes || [],
              payment_channels: data.payment_channel_info || [],
              raw_details: data,
              details_fetched: true,
              last_synced_at: new Date(),
            },
          }
        );
        fetched++;
      }

      await sleep(400);
    } catch (err) {
      console.error(`[BBPS Sync] Detail fetch error for opid ${biller.opid}:`, err.message);
    }
  }

  console.log(`[BBPS Sync] Biller details fetched: ${fetched}/${pending.length}`);
  return { fetched, remaining: pending.length - fetched };
}

/**
 * fetchAndCacheBillerDetails (on-demand)
 * ---------------------------------------
 * Called when user hits GET /bbps/biller/:opid and details_fetched = false.
 * Fetches live from KwikAPI, saves to DB in background, returns updated biller.
 * Next user hitting same opid gets it from DB instantly - no KwikAPI call.
 */
export async function fetchAndCacheBillerDetails(opid) {
  try {
    const formData = new URLSearchParams({
      api_key: KWIK_API_KEY,
      opid: String(opid),
    });

    const { data } = await axios.post(`${KWIK_BASE}/operatorFetch.php`, formData, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    if (data?.STATUS === 'SUCCESS' || data?.success === true) {
      const updated = await BbpsBiller.findOneAndUpdate(
        { opid: String(opid) },
        {
          $set: {
            bill_fetch: data.bill_fetch || 'NO',
            bill_fetch_supported: data.bill_fetch === 'YES',
            bbps_enabled: data.bbps_enabled || 'NO',
            status: data.status || '1',
            biller_status: data.biller_status || 'on',
            amount_minimum: data.amount_minimum || '1',
            amount_maximum: data.amount_maximum || '100000',
            parameters: data.parameters || [],
            payment_modes: data.biller_payment_modes || [],
            payment_channels: data.payment_channel_info || [],
            raw_details: data,
            details_fetched: true,
            last_synced_at: new Date(),
          },
        },
        { new: true }
      ).lean();

      console.log(`[BBPS] On-demand details cached for opid: ${opid}`);
      return updated;
    }

    console.warn(`[BBPS] On-demand fetch failed for opid: ${opid}`, data?.message);
    return null;
  } catch (err) {
    console.error(`[BBPS] fetchAndCacheBillerDetails error for opid ${opid}:`, err.message);
    return null;
  }
}

// ─── PHASE 2: LIVE TRANSACTIONS ───────────────────────────────────────────────

/**
 * Bill Fetch — fetch outstanding bill amount for a consumer number.
 * Only callable when biller.bill_fetch_supported === true.
 *
 * @param {object} params
 * @param {string} params.opid
 * @param {string} params.number       - consumer number
 * @param {string} params.order_id     - unique transaction ID (1-20 digits)
 * @param {number} [params.amount]
 * @param {string} [params.opt1-opt10]
 */
export async function fetchBill(params) {
  const { opid, number, order_id, amount = 1, mobile, ...opts } = params;

  const queryParams = {
    api_key: KWIK_API_KEY,
    number,
    opid,
    order_id,
    amount,
    ...(mobile ? { mobile } : {}),
    ...buildOptParams(opts),
  };

  const { data } = await axios.get(`${KWIK_BASE}/bills/validation.php`, {
    params: queryParams,
  });

  return data;
}

/**
 * Utility Payment — executes the actual bill payment via KwikAPI BBPS.
 *
 * @param {object} params
 * @param {string} params.opid
 * @param {string} params.number        - consumer number
 * @param {string} params.order_id      - unique transaction ID
 * @param {number} params.amount        - amount in rupees
 * @param {string} [params.mobile]
 * @param {string} [params.refrence_id] - from bill fetch response
 * @param {string} [params.opt1-opt10]
 */
export async function payBill(params) {
  const { opid, number, order_id, amount, mobile, refrence_id, ...opts } = params;

  const queryParams = {
    api_key: KWIK_API_KEY,
    number,
    opid,
    order_id,
    amount,
    refrence_id: refrence_id || 0,   // docs: pass 0 if bill fetch not supported
    ...(mobile ? { mobile } : {}),
    ...buildOptParams(opts),
  };

  const { data } = await axios.get(`${KWIK_BASE}/bills/payments.php`, {
    params: queryParams,
  });

  return data;
}

/**
 * Transaction Status — poll payment status by order_id.
 */
export async function fetchTransactionStatus(order_id) {
  const { data } = await axios.get(`${KWIK_BASE}/bills/transaction-status.php`, {
    params: { api_key: KWIK_API_KEY, order_id },
  });
  return data;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function buildOptParams(opts = {}) {
  const result = {};
  for (let i = 1; i <= 10; i++) {
    const key = `opt${i}`;
    if (opts[key] != null) result[key] = opts[key];
  }
  return result;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Generate a unique alphanumeric order_id.
 * KwikAPI rule: min 5, max 14 alphanumeric characters.
 */
export function generateOrderId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 14; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result; // e.g. "A3XK91BZ7MQP4T"
}