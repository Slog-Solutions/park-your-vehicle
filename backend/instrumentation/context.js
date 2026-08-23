// backend/instrumentation/context.js
//
// One AsyncLocalStorage instance shared by the HTTP profiler middleware and
// the Mongoose exec() patch. This is what lets a Mongo query executed three
// service-calls deep get attributed back to the HTTP request that triggered
// it, WITHOUT threading a request object through every controller/service/
// model call — none of that code changes.
//
// This is functionally the same mechanism OpenTelemetry's Node SDK uses
// under the hood (AsyncLocalStorage-based context propagation). We use it
// directly instead of pulling in the full OTel SDK — see README section in
// docs/production-readiness/instrumentation-notes.md for why.

import { AsyncLocalStorage } from 'node:async_hooks';

export const perfContext = new AsyncLocalStorage();

export function getStore() {
  return perfContext.getStore();
}

export function newRequestStore({ requestId, method, route }) {
  return {
    requestId,
    method,
    route,
    startedAt: Date.now(),
    mongoQueries: [], // { collection, op, durationMs, docsReturned, docsExamined, indexUsed, slow, shape, ... }
  };
}
