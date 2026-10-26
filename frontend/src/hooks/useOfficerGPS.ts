import { useEffect, useRef, useCallback } from 'react';
import api from '../utils/api';

/**
 * Smart GPS Polling Hook for Police Officers
 * Updates location every 15 seconds while tab is visible.
 * Pauses when tab is hidden (Page Visibility API) to conserve battery.
 */
export function useOfficerGPS(enabled: boolean = true) {
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const sendLocationUpdate = useCallback(async () => {
    if (!enabled || !navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          await api.patch('/police/location', {
            lat: latitude,
            lng: longitude,
          });
        } catch (err) {
          console.error('[useOfficerGPS] Failed to update location:', err);
        }
      },
      (error) => {
        console.warn('[useOfficerGPS] Geolocation error:', error.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000,
      }
    );
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    // Send initial update immediately
    sendLocationUpdate();

    const startPolling = () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(sendLocationUpdate, 15000);
    };

    const stopPolling = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    startPolling();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        sendLocationUpdate();
        startPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, sendLocationUpdate]);
}
