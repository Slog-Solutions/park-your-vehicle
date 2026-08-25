import { captureEvent, captureError, capturePage } from '../analytics/events';
import { identifyUser, resetUser } from '../analytics/identify';
import { isFeatureEnabled, getFeatureFlagPayload } from '../analytics/featureFlags';
import { trackSurveySubmission } from '../analytics/surveys';

export const useAnalytics = () => {
  return {
    captureEvent,
    captureError,
    capturePage,
    identifyUser,
    resetUser,
    isFeatureEnabled,
    getFeatureFlagPayload,
    trackSurveySubmission,
  };
};
