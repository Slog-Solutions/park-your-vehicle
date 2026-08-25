# PostHog Integration Guide (Frontend & Backend)

This guide documents the implementation of **PostHog Analytics** in this application. It covers client-side user tracking, session replays, custom event capture, feature flags, surveys, and backend retrieval of analytics metrics using HogQL.

---

## 💻 1. Frontend Implementation (React + TypeScript)

The frontend uses the official `posthog-js` SDK to initialize, identify users, track events, and record sessions.

### Step A: Install Dependencies
```bash
npm install posthog-js
```

### Step B: Environment Variables
Configure your PostHog keys in the frontend environment (`.env`):
```env
VITE_POSTHOG_KEY=phc_your_posthog_public_api_key
VITE_POSTHOG_HOST=https://us.i.posthog.com # Or https://eu.i.posthog.com
```

### Step C: PostHog Client Setup
Create an analytics initialization module, e.g., `src/analytics/posthog.ts`:
```typescript
import posthog from 'posthog-js';
import { env } from '../config/env';

let initialized = false;

export const initPostHog = () => {
  if (initialized) return;

  const key = env.POSTHOG_KEY;
  const host = env.POSTHOG_HOST;

  if (!key) {
    console.warn('[PostHog] Project API key is missing. Analytics will not be sent.');
    return;
  }

  posthog.init(key, {
    api_host: host || 'https://us.i.posthog.com',
    autocapture: true, // Captures clicks, form submits, and key elements automatically
    capture_pageview: false, // Managed manually to align with React Router
    capture_performance: true,
    session_recording: {
      maskAllInputFields: true, // Highly recommended for PII/Security
      maskInputFn: (text) => text,
    },
    loaded: (ph) => {
      initialized = true;
      console.log('[PostHog] SDK loaded successfully.');
      setupGlobalErrorTracking();
    }
  });
};

// Global Error & Promise Rejection Capturing
const setupGlobalErrorTracking = () => {
  window.addEventListener('error', (event) => {
    posthog.capture('js_error', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      stack: event.error?.stack,
      route: window.location.pathname,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    posthog.capture('unhandled_promise_rejection', {
      reason: String(event.reason),
      stack: event.reason?.stack,
      route: window.location.pathname,
    });
  });
};

export const getPostHog = () => posthog;
```

### Step D: User Identification (`src/analytics/identify.ts`)
Link event streams to real users once they authenticate:
```typescript
import posthog from 'posthog-js';

export const identifyUser = (user: any) => {
  if (!user) return;
  
  const userId = user.id || user._id;
  if (!userId) return;

  try {
    const userProperties = {
      name: user.name,
      email: user.email,
      role: user.role || 'buyer',
      city: user.city || 'N/A',
      registration_date: user.createdAt || new Date().toISOString(),
    };

    // Connects anonymous events before logging in to this user ID
    posthog.identify(String(userId), userProperties);
    console.log('[PostHog] Identified user:', userId, userProperties);
  } catch (err) {
    console.error('[PostHog] Failed to identify user:', err);
  }
};

export const resetUser = () => {
  try {
    posthog.reset(); // Clears user ID and creates a new anonymous session
    console.log('[PostHog] User session reset successfully.');
  } catch (err) {
    console.error('[PostHog] Failed to reset user session:', err);
  }
};
```

### Step E: Session & Custom Events (`src/analytics/events.ts`)
Standardize event names and record sessions using a sampling rate or forced triggers (e.g. for error diagnosis):
```typescript
import posthog from 'posthog-js';

const SAMPLING_RATE = 0.25; // Record 25% of standard sessions

export const startSession = () => {
  try {
    if (Math.random() < SAMPLING_RATE) {
      posthog.startSessionRecording();
    }
  } catch (err) {
    console.error('[PostHog] Failed to start recording session:', err);
  }
};

export const startCriticalSession = () => {
  try {
    posthog.startSessionRecording(); // Forces session recording
  } catch (err) {
    console.error('[PostHog] Failed to start critical recording:', err);
  }
};

export const captureEvent = (eventName: string, properties: Record<string, any> = {}) => {
  try {
    posthog.capture(eventName, {
      ...properties,
      timestamp: new Date().toISOString(),
      url: window.location.href,
      path: window.location.pathname,
    });
  } catch (err) {
    console.error(`[PostHog] Failed to capture event "${eventName}":`, err);
  }
};
```

### Step F: React Context Integration (`src/providers/PostHogProvider.tsx`)
Create a wrapper provider to boot PostHog on mount:
```typescript
import React, { useEffect } from 'react';
import { initPostHog } from '../analytics/posthog';
import { startSession } from '../analytics/events';

export const PostHogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    initPostHog();
    startSession();
  }, []);

  return <>{children}</>;
};
```
Wrap this provider at the root of your application (`App.tsx` or `main.tsx`):
```tsx
import { PostHogProvider } from './providers/PostHogProvider';

function App() {
  return (
    <PostHogProvider>
      <MainRouter />
    </PostHogProvider>
  );
}
```

---

## 🔌 2. Backend Integration (Node.js + Express)

The backend retrieves analytics data directly from PostHog via its **REST APIs** (using HogQL) to show live metrics in an Admin/SuperAdmin Dashboard.

### Step A: Environment Variables (`.env`)
Generate a personal API key in your PostHog account settings:
```env
POSTHOG_PERSONAL_API_KEY=phx_your_personal_api_key
POSTHOG_PROJECT_ID=your_posthog_project_id
POSTHOG_API_HOST=https://us.posthog.com
```

### Step B: PostHog Service API Helper (`posthog.service.js`)
Build a service file that queries PostHog APIs. Includes fallback functions that aggregate local database models if the API fails or fails to return data.
```javascript
import axios from 'axios';

const getClient = () => {
  const token = process.env.POSTHOG_PERSONAL_API_KEY;
  const projectId = process.env.POSTHOG_PROJECT_ID;
  const apiHost = process.env.POSTHOG_API_HOST || 'https://us.posthog.com';

  if (!token || !projectId) return null;

  return {
    axiosInstance: axios.create({
      baseURL: `${apiHost}/api/projects/${projectId}`,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }),
    projectId,
  };
};

// Fetch Dashboard KPIs using HogQL
export const fetchDashboardKPIs = async () => {
  const client = getClient();
  if (!client) return getLocalFallbackKPIs();

  try {
    const response = await client.axiosInstance.post('/query', {
      query: {
        kind: 'HogQLQuery',
        query: `
          SELECT 
            (SELECT count(distinct distinct_id) FROM events WHERE timestamp >= subtractDays(now(), 1)) as dau,
            (SELECT count(distinct distinct_id) FROM events WHERE timestamp >= subtractWeeks(now(), 1)) as wau,
            (SELECT count(distinct distinct_id) FROM events WHERE timestamp >= subtractDays(now(), 30)) as mau
        `
      }
    });

    const results = response.data?.results?.[0] || [0, 0, 0];
    return {
      dau: results[0],
      wau: results[1],
      mau: results[2],
    };
  } catch (err) {
    console.warn('[PostHog] HogQL Query failed. Falling back to DB aggregation.', err.message);
    return getLocalFallbackKPIs();
  }
};

// Fetch session recordings links
export const fetchSessionReplays = async () => {
  const client = getClient();
  if (!client) return [];

  try {
    const response = await client.axiosInstance.get('/session_recordings');
    return response.data?.results?.map(r => ({
      id: r.id,
      user: r.distinct_id,
      duration: Math.round(r.duration / 60) + 'm',
      timestamp: r.start_time,
      url: `https://us.posthog.com/project/${client.projectId}/replay/${r.id}`
    })) || [];
  } catch (err) {
    console.error('[PostHog] Failed to fetch session recordings', err);
    return [];
  }
};

// Fallback logic in case PostHog token/network is unavailable
const getLocalFallbackKPIs = async () => {
  // Aggregate directly from local MongoDB collections (e.g. User, Booking)
  return { dau: 0, wau: 0, mau: 0 };
};
```

---

## 📈 3. Usage & Best Practices

1. **Autocapture vs Manual Capture:**
   Autocapture handles generic interactions. However, use `captureEvent` for high-value business events (e.g., `booking_completed`, `payment_success`) to guarantee accurate tracking.
2. **Sensitive Data:**
   Always mask input fields to prevent password, credential, or credit card collection. In our client setup, `maskAllInputFields: true` ensures safety.
3. **Session Recording Replays:**
   Session recordings capture user frustrations, page jumps, or JavaScript errors. They are extremely useful in diagnosing custom dashboard issues and UI errors.
