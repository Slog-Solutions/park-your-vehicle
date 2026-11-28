// Express 5 compatibility helpers.
//
// Express 5 changed two things the app relied on:
//   1. `req.query` is now a getter-only property that re-parses the URL on every access, so
//      `req.query = x` throws and in-place edits of `req.query` are lost on the next read.
//      `express-mongo-sanitize@2` does `req[key] = target` for every key and therefore crashes.
//   2. `req.body` is `undefined` (not `{}`) when no body parser matched the request.
import mongoSanitize from 'express-mongo-sanitize';

const { sanitize } = mongoSanitize;

/** Pin `req.query` to a plain, writable own property so it can be sanitised and later replaced. */
export function setRequestQuery(req, value) {
  Object.defineProperty(req, 'query', {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

/**
 * Same protection as `express-mongo-sanitize` (strips keys starting with `$` or containing `.`
 * from body/params/headers/query), implemented without assigning to getter-only request fields.
 */
export function sanitizeRequest() {
  return (req, res, next) => {
    if (req.body && typeof req.body === 'object') sanitize(req.body);
    if (req.params && typeof req.params === 'object') sanitize(req.params);
    if (req.headers && typeof req.headers === 'object') sanitize(req.headers);

    const query = req.query;
    if (query && typeof query === 'object') {
      sanitize(query);
      setRequestQuery(req, query);
    }
    next();
  };
}

/** Express 4 parity: handlers can keep destructuring `req.body` on body-less requests. */
export function defaultEmptyBody(req, res, next) {
  if (req.body === undefined) req.body = {};
  next();
}
