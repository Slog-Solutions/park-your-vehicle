// backend/instrumentation/mongoosePatch.js
//
// DEV-only Mongoose instrumentation (Parts 2, 3, 4, 9, 10 of the spec).
//
// WHY THIS INSTEAD OF RAW MONGODB DRIVER COMMAND MONITORING:
// The task mentions both Mongoose-level capture and the driver's
// `monitorCommands` command-monitoring events. We deliberately instrument at
// the Mongoose Query/Aggregate `exec()` level instead of (not in addition
// to) raw driver command monitoring, for one concrete reason: request
// correlation (Part 11) needs to know *which HTTP request* a query belongs
// to, via AsyncLocalStorage. `exec()` is called synchronously from inside
// the controller/service code that is itself running inside the request's
// async context, so `als.getStore()` inside the exec() wrapper reliably
// resolves to the right request. The driver's `commandStarted`/
// `commandSucceeded` events, by contrast, fire from the connection pool's
// own socket read-loop — a different async lineage — and are NOT reliably
// inside the originating request's AsyncLocalStorage context. Instrumenting
// there would give accurate wire-level durations but frequently misattribute
// queries to the wrong request (or none), which defeats Part 11 entirely.
//
// This is also functionally what an APM's Mongoose integration does
// (Sentry/Datadog/OTel's mongoose auto-instrumentation all patch exec()
// for the same reason).
//
// This file patches shared prototypes ONCE. It does not touch any model,
// controller, or service file, and does not change what any query returns —
// it only observes.

import mongoose from 'mongoose';
import { PERF_CONFIG, classifySlowness } from './config.js';
import { getStore } from './context.js';
import { redactDeep, shapeSignature } from './redact.js';
import { recordMongoQuery } from './collector.js';
import { perfLogger } from './perfLogger.js';
import { mongoQueryDuration, mongoQueriesTotal } from './metrics.js';

let patched = false;

const READ_OPS_SUPPORTING_EXPLAIN = new Set(['find', 'findOne', 'countDocuments', 'distinct']);

// ── Runaway-explain guard ────────────────────────────────────────────
// The slow-query explain() below re-runs the ORIGINAL query/pipeline as an
// explain. That replacement object is built from the same shared prototypes
// this file patches, so without a marker it re-enters patchedExec, is timed
// again, is found slow again, and fires yet another explain — an unbounded
// self-feeding chain. It never surfaced in normal dev because a fast local
// query finishes under slowQueryMs and no explain fires at all. Against a
// slow/remote cluster EVERY operation clears the 100ms threshold, so every
// single query spawns a chain that never terminates: measured in production
// as ~250-400 aggregate ops/sec sustained with no users online, several
// Mbit/s of egress (executionStats payloads are large), and connection
// count climbing in steps as each live chain holds one.
//
// Two independent brakes, because one is a correctness fix and the other is
// a blast-radius cap:
//   1. PROBE_FLAG — the explain re-run is marked and skipped by the patch,
//      which removes the recursion entirely.
//   2. canExplain() — even non-recursively, explain() doubles DB load on
//      exactly the workload that is already struggling. Capped per minute so
//      a degraded cluster can't be pushed further by its own diagnostics.
const PROBE_FLAG = '__perfExplainProbe';

const MAX_EXPLAINS_PER_MIN = Number(process.env.PERF_MAX_EXPLAINS_PER_MIN ?? 20);
let explainCount = 0;
let explainWindowStart = Date.now();

function canExplain() {
  const now = Date.now();
  if (now - explainWindowStart >= 60_000) {
    explainWindowStart = now;
    explainCount = 0;
  }
  if (explainCount >= MAX_EXPLAINS_PER_MIN) return false;
  explainCount += 1;
  return true;
}

function safeGet(fn, fallback = undefined) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Best-effort walk of Mongo's explain output — shape varies by server version
 *  and operation type, so instead of a strict schema we search for the keys
 *  we actually need wherever they appear. This is a diagnostic tool, not a
 *  general-purpose explain parser. */
function analyzeExplain(explainResult) {
  const out = { indexUsed: null, indexName: null, docsExamined: null, docsReturned: null, stage: null };
  if (!explainResult) return out;

  const asString = safeGet(() => JSON.stringify(explainResult), '');
  if (asString.includes('"COLLSCAN"')) {
    out.indexUsed = false;
    out.stage = 'COLLSCAN';
  } else if (asString.includes('"IXSCAN"')) {
    out.indexUsed = true;
    out.stage = 'IXSCAN';
  }

  function walk(node, depth) {
    if (!node || typeof node !== 'object' || depth > 12) return;
    if (out.indexName == null && typeof node.indexName === 'string') out.indexName = node.indexName;
    if (out.docsExamined == null && typeof node.totalDocsExamined === 'number') out.docsExamined = node.totalDocsExamined;
    if (out.docsExamined == null && typeof node.docsExamined === 'number') out.docsExamined = node.docsExamined;
    if (out.docsReturned == null && typeof node.nReturned === 'number') out.docsReturned = node.nReturned;
    for (const key of Object.keys(node)) {
      walk(node[key], depth + 1);
    }
  }
  walk(explainResult, 0);

  return out;
}

function extractResultMeta(op, result) {
  switch (op) {
    case 'find':
    case 'distinct':
      return { docsReturned: Array.isArray(result) ? result.length : null, resultMeta: null };
    case 'findOne':
    case 'findById':
    case 'findOneAndUpdate':
    case 'findOneAndDelete':
    case 'findOneAndRemove':
      return { docsReturned: result ? 1 : 0, resultMeta: null };
    case 'countDocuments':
    case 'estimatedDocumentCount':
      return { docsReturned: typeof result === 'number' ? result : null, resultMeta: null };
    case 'exists':
      return { docsReturned: result ? 1 : 0, resultMeta: null };
    case 'updateOne':
    case 'updateMany':
      return {
        docsReturned: null,
        resultMeta: result ? { matchedCount: result.matchedCount, modifiedCount: result.modifiedCount } : null,
      };
    case 'deleteOne':
    case 'deleteMany':
      return { docsReturned: null, resultMeta: result ? { deletedCount: result.deletedCount } : null };
    default:
      return { docsReturned: Array.isArray(result) ? result.length : null, resultMeta: null };
  }
}

function analyzeAggregatePipeline(pipeline) {
  const stages = (pipeline || []).map((s) => Object.keys(s || {})[0]).filter(Boolean);
  const firstMatchIdx = stages.indexOf('$match');
  return {
    stages,
    hasLookup: stages.includes('$lookup'),
    hasSort: stages.includes('$sort'),
    hasGroup: stages.includes('$group'),
    hasUnwind: stages.includes('$unwind'),
    matchIsEarly: firstMatchIdx === -1 ? null : firstMatchIdx <= 1,
    matchIndex: firstMatchIdx,
  };
}

async function afterQueryExec({ query, op, collection, startedAtNs, result, error }) {
  const durationMs = Number(process.hrtime.bigint() - startedAtNs) / 1e6;
  const store = getStore();

  const filter = safeGet(() => query.getQuery(), {});
  const projection = safeGet(() => query.projection(), {});
  const options = safeGet(() => query.getOptions(), {});

  const { docsReturned, resultMeta } = error ? { docsReturned: null, resultMeta: null } : extractResultMeta(op, result);
  const shape = shapeSignature(collection, op, filter);

  const record = {
    requestId: store?.requestId ?? null,
    route: store ? `${store.method} ${store.route}` : null,
    collection,
    op,
    filter: redactDeep(filter),
    projection: redactDeep(projection),
    options: redactDeep(options),
    durationMs: Math.round(durationMs * 100) / 100,
    docsReturned,
    resultMeta,
    error: error ? error.message : null,
    shape,
    timestamp: Date.now(),
  };

  // Explain only for slow reads (Part 3/4/9) — never on every query.
  if (!error && durationMs >= PERF_CONFIG.slowQueryMs && READ_OPS_SUPPORTING_EXPLAIN.has(op) && canExplain()) {
    try {
      const explainQuery = query.toConstructor()();
      explainQuery[PROBE_FLAG] = true; // don't let the probe re-enter the patch
      const explainResult = await explainQuery.explain('executionStats');
      const analyzed = analyzeExplain(explainResult);
      record.docsExamined = analyzed.docsExamined;
      record.indexUsed = analyzed.indexUsed;
      record.indexName = analyzed.indexName;
      record.planStage = analyzed.stage;
      if (analyzed.docsReturned != null && record.docsReturned == null) {
        record.docsReturned = analyzed.docsReturned;
      }
    } catch (explainErr) {
      record.explainError = explainErr.message;
    }
  }

  const finalRecord = recordMongoQuery(record);

  if (store) {
    store.mongoQueries.push(finalRecord);
  }

  mongoQueryDuration.observe({ collection, op }, durationMs);
  mongoQueriesTotal.inc({ collection, op });

  if (PERF_CONFIG.mongoQueryLogging) {
    const line = `[MONGO${store ? ' ' + store.requestId : ''}] ${collection}.${op} duration=${record.durationMs}ms docs=${docsReturned ?? '-'}${record.indexUsed === false ? ' COLLSCAN' : ''}`;
    if (durationMs >= PERF_CONFIG.slowQueryMs) {
      perfLogger.warn({ ...record }, line + ` [${classifySlowness(durationMs)}]`);
    } else {
      perfLogger.debug({ ...record }, line);
    }
  }
}

async function afterAggregateExec({ agg, startedAtNs, result, error, collection }) {
  const durationMs = Number(process.hrtime.bigint() - startedAtNs) / 1e6;
  const store = getStore();

  const pipeline = safeGet(() => agg.pipeline(), []);
  const pipelineAnalysis = analyzeAggregatePipeline(pipeline);
  const shape = shapeSignature(collection, 'aggregate', { stages: pipelineAnalysis.stages.join('>') });

  const record = {
    requestId: store?.requestId ?? null,
    route: store ? `${store.method} ${store.route}` : null,
    collection,
    op: 'aggregate',
    filter: redactDeep({ pipeline: pipelineAnalysis.stages }),
    projection: null,
    options: null,
    durationMs: Math.round(durationMs * 100) / 100,
    docsReturned: !error && Array.isArray(result) ? result.length : null,
    resultMeta: null,
    error: error ? error.message : null,
    shape,
    pipelineAnalysis,
    timestamp: Date.now(),
  };

  if (!error && durationMs >= PERF_CONFIG.slowQueryMs && canExplain()) {
    try {
      const explainAgg = agg.model.aggregate(pipeline);
      explainAgg[PROBE_FLAG] = true; // don't let the probe re-enter the patch
      const explainResult = await explainAgg.explain('executionStats');
      const analyzed = analyzeExplain(explainResult);
      record.docsExamined = analyzed.docsExamined;
      record.indexUsed = analyzed.indexUsed;
      record.indexName = analyzed.indexName;
      record.planStage = analyzed.stage;
    } catch (explainErr) {
      record.explainError = explainErr.message;
    }
  }

  const finalRecord = recordMongoQuery(record);
  if (store) store.mongoQueries.push(finalRecord);

  mongoQueryDuration.observe({ collection, op: 'aggregate' }, durationMs);
  mongoQueriesTotal.inc({ collection, op: 'aggregate' });

  if (PERF_CONFIG.mongoQueryLogging) {
    const line = `[MONGO${store ? ' ' + store.requestId : ''}] ${collection}.aggregate duration=${record.durationMs}ms stages=[${pipelineAnalysis.stages.join(',')}]`;
    if (durationMs >= PERF_CONFIG.slowQueryMs) {
      perfLogger.warn({ ...record }, line + ` [${classifySlowness(durationMs)}]`);
    } else {
      perfLogger.debug({ ...record }, line);
    }
  }
}

export function patchMongooseInstrumentation() {
  if (patched) return;
  if (!PERF_CONFIG.enabled) return;
  patched = true;

  const QueryProto = mongoose.Query.prototype;
  const originalQueryExec = QueryProto.exec;
  QueryProto.exec = function patchedExec(...args) {
    // An explain probe issued by afterQueryExec — run it untouched, or it is
    // timed, judged slow, and spawns another probe, without end.
    if (this[PROBE_FLAG]) return originalQueryExec.apply(this, args);

    const startedAtNs = process.hrtime.bigint();
    const op = this.op;
    const collection = safeGet(() => this.mongooseCollection?.name, 'unknown');

    const execPromise = originalQueryExec.apply(this, args);
    // originalQueryExec may return a Promise (no callback) — that's the only
    // form used anywhere in this codebase (no callback-style Mongoose calls).
    return execPromise
      .then((result) => {
        afterQueryExec({ query: this, op, collection, startedAtNs, result, error: null }).catch(() => {});
        return result;
      })
      .catch((error) => {
        afterQueryExec({ query: this, op, collection, startedAtNs, result: null, error }).catch(() => {});
        throw error;
      });
  };

  const AggregateProto = mongoose.Aggregate.prototype;
  const originalAggExec = AggregateProto.exec;
  AggregateProto.exec = function patchedAggExec(...args) {
    // Same guard as the Query path — this is the one that actually ran away
    // in production, because aggregations increment MongoDB's `command`
    // opcounter (not `query`), which is why the metrics showed 250-400
    // command/sec with query/insert/update/delete all sitting at zero.
    if (this[PROBE_FLAG]) return originalAggExec.apply(this, args);

    const startedAtNs = process.hrtime.bigint();
    const collection = safeGet(() => this._model?.collection?.collectionName, 'unknown');

    const execPromise = originalAggExec.apply(this, args);
    return execPromise
      .then((result) => {
        afterAggregateExec({ agg: this, startedAtNs, result, error: null, collection }).catch(() => {});
        return result;
      })
      .catch((error) => {
        afterAggregateExec({ agg: this, startedAtNs, result: null, error, collection }).catch(() => {});
        throw error;
      });
  };

  perfLogger.info('[instrumentation] Mongoose Query/Aggregate exec() instrumented (DEV only)');
}
