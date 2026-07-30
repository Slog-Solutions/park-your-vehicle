import posthog from 'posthog-js';

// Lowercase snake_case event names
export type CustomEventName =
  | 'user_signed_up'
  | 'user_logged_in'
  | 'user_logged_out'
  | 'google_login'
  | 'password_reset'
  | 'search_started'
  | 'search_completed'
  | 'location_selected'
  | 'filters_applied'
  | 'parking_viewed'
  | 'booking_started'
  | 'booking_completed'
  | 'booking_failed'
  | 'booking_cancelled'
  | 'walkin_booking'
  | 'payment_started'
  | 'payment_success'
  | 'payment_failed'
  | 'fastag_payment'
  | 'fastag_failed'
  | 'refund_generated'
  | 'plate_mismatch'
  | 'fastag_mismatch'
  | 'threat_alert'
  | 'manual_override'
  | 'rfid_read'
  | 'rfid_failed'
  | 'anpr_success'
  | 'anpr_failed'
  | 'barrier_open'
  | 'barrier_closed'
  | 'vehicle_entered'
  | 'vehicle_exited'
  | 'parking_search'
  | 'parking_space_created'
  | 'parking_space_updated'
  | 'parking_space_deleted'
  | 'admin_login'
  | 'admin_user_action'
  | 'page_viewed';

// Sampling config: 25% of standard sessions are recorded
const SAMPLING_RATE = 0.25;

export const startSession = () => {
  try {
    const isSampled = Math.random() < SAMPLING_RATE;
    if (isSampled) {
      posthog.startSessionRecording();
      console.log('[PostHog] Session replay started (sampled).');
    }
  } catch (err) {
    console.error('[PostHog] Failed to start recording session:', err);
  }
};

export const startCriticalSession = () => {
  try {
    posthog.startSessionRecording();
    console.log('[PostHog] Critical session replay started (forced).');
  } catch (err) {
    console.error('[PostHog] Failed to start critical recording:', err);
  }
};

export const captureEvent = (eventName: CustomEventName, properties: Record<string, any> = {}) => {
  try {
    const enrichedProperties = {
      ...properties,
      timestamp: new Date().toISOString(),
      url: window.location.href,
      path: window.location.pathname,
    };
    console.log('[PostHog Debug] Capturing event:', eventName, enrichedProperties);
    posthog.capture(eventName, enrichedProperties);
  } catch (err) {
    console.error(`[PostHog Debug] Failed to capture event "${eventName}":`, err);
  }
};

export const capturePage = (pageName: string, properties: Record<string, any> = {}) => {
  try {
    console.log('[PostHog Debug] capturePage called for:', pageName, properties);
    captureEvent('page_viewed', {
      pageName,
      ...properties,
    });
  } catch (err) {
    console.error('[PostHog Debug] Failed to capture page view:', err);
  }
};

export const captureError = (error: Error | any, context: Record<string, any> = {}) => {
  try {
    const msg = error?.message || String(error);
    const stack = error?.stack || 'N/A';

    captureEvent('payment_failed', {
      isErrorEvent: true,
      errorMessage: msg,
      errorStack: stack,
      ...context,
    });

    // Forced recording of error sessions
    startCriticalSession();
  } catch (err) {
    console.error('[PostHog] Failed to log error event:', err);
  }
};
