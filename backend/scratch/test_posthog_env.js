import dotenv from 'dotenv';
import path from 'path';
import { fetchDashboardKPIs, fetchCohorts, fetchSessionReplays } from '../services/posthog/posthog.service.js';

dotenv.config();

console.log('--- PostHog Environment Settings ---');
console.log('POSTHOG_PERSONAL_API_KEY exists:', !!process.env.POSTHOG_PERSONAL_API_KEY);
if (process.env.POSTHOG_PERSONAL_API_KEY) {
  console.log('POSTHOG_PERSONAL_API_KEY length:', process.env.POSTHOG_PERSONAL_API_KEY.length);
  console.log('POSTHOG_PERSONAL_API_KEY starts with:', process.env.POSTHOG_PERSONAL_API_KEY.substring(0, 10));
}
console.log('POSTHOG_PROJECT_ID:', process.env.POSTHOG_PROJECT_ID);
console.log('POSTHOG_API_HOST:', process.env.POSTHOG_API_HOST);

const runTest = async () => {
  try {
    console.log('\n--- Testing fetchDashboardKPIs() ---');
    const kpis = await fetchDashboardKPIs();
    console.log('KPIs Result:', JSON.stringify(kpis, null, 2));

    console.log('\n--- Testing fetchCohorts() ---');
    const cohorts = await fetchCohorts();
    console.log('Cohorts Result:', JSON.stringify(cohorts, null, 2));

    console.log('\n--- Testing fetchSessionReplays() ---');
    const replays = await fetchSessionReplays();
    console.log('Replays Result:', JSON.stringify(replays, null, 2));
  } catch (err) {
    console.error('Test run failed:', err);
  }
};

runTest();
