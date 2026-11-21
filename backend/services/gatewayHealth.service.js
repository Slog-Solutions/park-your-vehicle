// backend/services/gatewayHealth.service.js
import { logger } from '../utils/logger.js';
import { getRedisClient } from '../config/redis.js';

export const GATEWAY_STATUS = {
  HEALTHY: 'HEALTHY',
  DEGRADED: 'DEGRADED',
  DOWN: 'DOWN',
  HALF_OPEN: 'HALF_OPEN',
};

const FAILURE_THRESHOLD = 3; // Trip circuit after 3 consecutive failures / 500s
const COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes cooldown before probing HALF_OPEN
const DEGRADED_WINDOW_MS = 5 * 60 * 1000; // 5 minute failure window

class GatewayHealthService {
  constructor() {
    this.state = {
      razorpay: {
        status: GATEWAY_STATUS.HEALTHY,
        consecutiveFailures: 0,
        lastFailureTime: null,
        lastSuccessTime: null,
        lastError: null,
        openedAt: null,
        totalRequests: 0,
        totalFailures: 0,
      },
      cashfree: {
        status: GATEWAY_STATUS.HEALTHY,
        consecutiveFailures: 0,
        lastFailureTime: null,
        lastSuccessTime: null,
        lastError: null,
        openedAt: null,
        totalRequests: 0,
        totalFailures: 0,
      },
    };
  }

  /**
   * Evaluates whether an error constitutes a 500 or timeout error.
   */
  isServerErrorOrTimeout(err) {
    if (!err) return false;
    const statusCode = err.statusCode || err.status || err.response?.status || err.code;
    const msg = String(err.message || err.description || err || '').toLowerCase();

    // Check status codes (500, 502, 503, 504)
    if (typeof statusCode === 'number' && statusCode >= 500 && statusCode < 600) {
      return true;
    }

    // Check network / socket timeout error codes
    const timeoutCodes = ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ESOCKETTIMEDOUT', 'EHOSTUNREACH', 'TIMEOUT', 'ABORT_ERR'];
    if (typeof statusCode === 'string' && timeoutCodes.includes(statusCode.toUpperCase())) {
      return true;
    }

    // Check message keywords (word-boundary status codes so "amount 5000" doesn't match)
    if (
      /(500|502|503|504)/.test(msg) ||
      msg.includes('internal server error') ||
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('service unavailable') ||
      msg.includes('bad gateway') ||
      msg.includes('network error') ||
      msg.includes('gateway timeout')
    ) {
      return true;
    }

    return false;
  }

  /**
   * Record a successful response or webhook processing from a gateway.
   */
  recordSuccess(gateway) {
    const key = gateway?.toLowerCase();
    if (!this.state[key]) return;

    const g = this.state[key];
    g.totalRequests += 1;
    g.consecutiveFailures = 0;
    g.lastSuccessTime = new Date().toISOString();
    g.lastError = null;

    if (g.status === GATEWAY_STATUS.HALF_OPEN || g.status === GATEWAY_STATUS.DOWN || g.status === GATEWAY_STATUS.DEGRADED) {
      logger.info(`[GatewayHealth] Gateway '${gateway}' has recovered. State transitioned to HEALTHY.`);
      g.status = GATEWAY_STATUS.HEALTHY;
      g.openedAt = null;
    }

    this._syncRedis(key);
  }

  /**
   * Record a failure (500, timeout, or unexpected error) from a gateway API or webhook.
   */
  recordFailure(gateway, err) {
    const key = gateway?.toLowerCase();
    if (!this.state[key]) return;

    const g = this.state[key];
    g.totalRequests += 1;
    g.totalFailures += 1;
    g.consecutiveFailures += 1;
    g.lastFailureTime = new Date().toISOString();
    g.lastError = err?.message || String(err || 'Unknown gateway error');

    const isSevere = this.isServerErrorOrTimeout(err);

    // If severe 500/timeout or threshold exceeded, open the circuit
    if (g.consecutiveFailures >= FAILURE_THRESHOLD || (isSevere && g.consecutiveFailures >= 2)) {
      if (g.status !== GATEWAY_STATUS.DOWN) {
        logger.warn(
          `[GatewayHealth] Circuit Breaker OPEN: Gateway '${gateway}' marked as DOWN due to repeated failures/500/timeout (${g.consecutiveFailures} consecutive). Last error: ${g.lastError}`
        );
        g.status = GATEWAY_STATUS.DOWN;
        g.openedAt = Date.now();
      }
    } else {
      g.status = GATEWAY_STATUS.DEGRADED;
      logger.warn(
        `[GatewayHealth] Gateway '${gateway}' marked as DEGRADED (${g.consecutiveFailures} failures). Error: ${g.lastError}`
      );
    }

    this._syncRedis(key);
  }

  /**
   * Get the current status for a specific gateway, resolving cooldowns to HALF_OPEN.
   */
  getStatus(gateway) {
    const key = gateway?.toLowerCase();
    if (!this.state[key]) return null;

    const g = this.state[key];

    // If DOWN and cooldown has elapsed, transition to HALF_OPEN
    if (g.status === GATEWAY_STATUS.DOWN && g.openedAt) {
      const elapsed = Date.now() - g.openedAt;
      if (elapsed >= COOLDOWN_MS) {
        g.status = GATEWAY_STATUS.HALF_OPEN;
        logger.info(`[GatewayHealth] Cooldown expired for '${gateway}'. Transitioned to HALF_OPEN to probe.`);
      }
    }

    return {
      name: key,
      status: g.status,
      isAvailable: g.status !== GATEWAY_STATUS.DOWN,
      consecutiveFailures: g.consecutiveFailures,
      lastFailureTime: g.lastFailureTime,
      lastSuccessTime: g.lastSuccessTime,
      lastError: g.lastError,
      totalRequests: g.totalRequests,
      totalFailures: g.totalFailures,
    };
  }

  /**
   * Determine preferred gateway based on health.
   * By default preferred is 'razorpay'. If 'razorpay' is DOWN, returns 'cashfree'.
   * If both are DOWN, defaults to 'razorpay' with best-effort probe.
   */
  getPreferredGateway(preferred = 'razorpay') {
    const primaryKey = preferred?.toLowerCase() === 'cashfree' ? 'cashfree' : 'razorpay';
    const secondaryKey = primaryKey === 'razorpay' ? 'cashfree' : 'razorpay';

    const primaryStatus = this.getStatus(primaryKey);
    const secondaryStatus = this.getStatus(secondaryKey);

    // If primary is available (HEALTHY, DEGRADED, or HALF_OPEN probing), use it
    if (primaryStatus?.isAvailable) {
      return primaryKey;
    }

    // If primary is DOWN but secondary is available, failover!
    if (secondaryStatus?.isAvailable) {
      logger.info(
        `[GatewayHealth] Failover active: Primary '${primaryKey}' is DOWN (${primaryStatus.lastError}). Routing to '${secondaryKey}'.`
      );
      return secondaryKey;
    }

    // If both are DOWN, prefer secondary if it has fewer consecutive failures or half-open
    logger.warn(`[GatewayHealth] Both gateways are degraded/DOWN. Probing '${primaryKey}' as fallback.`);
    return primaryKey;
  }

  /**
   * Returns a snapshot of all gateways and overall system health.
   */
  getAllStatus() {
    const razorpay = this.getStatus('razorpay');
    const cashfree = this.getStatus('cashfree');
    const preferred = this.getPreferredGateway('razorpay');

    return {
      activeGateway: preferred,
      failoverActive: preferred !== 'razorpay',
      gateways: {
        razorpay,
        cashfree,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Reset gateway to HEALTHY state manually (admin/test support).
   */
  resetGateway(gateway) {
    const key = gateway?.toLowerCase();
    if (!this.state[key]) return;

    this.state[key] = {
      status: GATEWAY_STATUS.HEALTHY,
      consecutiveFailures: 0,
      lastFailureTime: null,
      lastSuccessTime: new Date().toISOString(),
      lastError: null,
      openedAt: null,
      totalRequests: this.state[key].totalRequests,
      totalFailures: this.state[key].totalFailures,
    };
    logger.info(`[GatewayHealth] Gateway '${gateway}' manually reset to HEALTHY.`);
    this._syncRedis(key);
  }

  /**
   * Simulates an outage for testing failover mechanisms.
   */
  simulateOutage(gateway, durationMs = 60000) {
    const key = gateway?.toLowerCase();
    if (!this.state[key]) return;

    this.state[key].status = GATEWAY_STATUS.DOWN;
    this.state[key].consecutiveFailures = FAILURE_THRESHOLD;
    this.state[key].lastFailureTime = new Date().toISOString();
    this.state[key].lastError = 'Simulated Outage / 500 error';
    this.state[key].openedAt = Date.now();
    // Clamp: NaN/negative/huge values from the request body must not cause instant reset or permanent outage
    durationMs = Number.isFinite(durationMs) ? Math.min(Math.max(durationMs, 1000), 10 * 60 * 1000) : 60000;

    logger.warn(`[GatewayHealth] Simulated outage activated for '${gateway}' for ${durationMs}ms`);

    setTimeout(() => {
      this.resetGateway(key);
    }, durationMs);
  }

  /**
   * Optional background sync with Redis if connected.
   */
  async _syncRedis(gateway) {
    try {
      const redis = getRedisClient();
      if (!redis) return;
      const key = `gateway_health:${gateway}`;
      await redis.set(key, JSON.stringify(this.state[gateway]), 'EX', 3600);
    } catch {
      // Redis sync failure should not interrupt in-memory circuit breaker
    }
  }
}

export const gatewayHealthService = new GatewayHealthService();
export default gatewayHealthService;
