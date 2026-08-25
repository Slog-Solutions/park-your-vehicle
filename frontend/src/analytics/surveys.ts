import posthog from 'posthog-js';

export const trackSurveySubmission = (
  surveyName: string,
  rating: number,
  feedback: string,
  suggestions?: string
) => {
  try {
    posthog.capture('survey_response', {
      surveyName,
      rating,
      feedback,
      suggestions: suggestions || '',
      submittedAt: new Date().toISOString(),
    });
    console.log('[PostHog] Logged survey submission:', surveyName);
  } catch (err) {
    console.error('[PostHog] Failed to log survey submission:', err);
  }
};
