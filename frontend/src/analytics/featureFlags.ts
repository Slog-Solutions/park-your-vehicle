import posthog from 'posthog-js';

export const isFeatureEnabled = (flagKey: string): boolean => {
  try {
    return !!posthog.isFeatureEnabled(flagKey);
  } catch (err) {
    console.error(`[PostHog] Failed to resolve feature flag "${flagKey}":`, err);
    return false;
  }
};

export const getFeatureFlagPayload = (flagKey: string): any => {
  try {
    return posthog.getFeatureFlagPayload(flagKey);
  } catch (err) {
    console.error(`[PostHog] Failed to resolve payload for flag "${flagKey}":`, err);
    return null;
  }
};
