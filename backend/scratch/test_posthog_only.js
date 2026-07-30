import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const token = process.env.POSTHOG_PERSONAL_API_KEY;
const projectId = process.env.POSTHOG_PROJECT_ID;
const apiHost = process.env.POSTHOG_API_HOST || 'https://us.posthog.com';

console.log('Token:', token);
console.log('Project ID:', projectId);
console.log('API Host:', apiHost);

const runTest = async () => {
  if (!token || !projectId) {
    console.log('Missing token or project ID.');
    return;
  }

  try {
    const url = `${apiHost}/api/projects/${projectId}/query`;
    console.log('Sending query request to:', url);
    const response = await axios.post(
      url,
      {
        query: {
          kind: 'HogQLQuery',
          query: 'SELECT count() FROM events'
        }
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
      }
    );
    console.log('Query Succeeded:', response.data);
  } catch (err) {
    console.error('Query Failed!');
    if (err.response) {
      console.error('Status:', err.response.status);
      console.error('Headers:', err.response.headers);
      console.error('Data:', err.response.data);
    } else {
      console.error('Error message:', err.message);
    }
  }
};

runTest();
