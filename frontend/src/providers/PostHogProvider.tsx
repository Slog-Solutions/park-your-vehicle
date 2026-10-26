import React, { useEffect } from 'react';
import { initPostHog } from '../analytics/posthog';
import { startSession } from '../analytics/events';

interface PostHogProviderProps {
  children: React.ReactNode;
}

export const PostHogProvider: React.FC<PostHogProviderProps> = ({ children }) => {
  useEffect(() => {
    // Initialize PostHog client
    initPostHog();
    
    // Start session recording based on sampling rate
    startSession();
  }, []);

  return <>{children}</>;
};
