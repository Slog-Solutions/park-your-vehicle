export const getCurrentPosition = (): Promise<GeolocationPosition> => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser'));
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 5000,
      maximumAge: 0,
    });
  });
};

let cachedChatCoords: { lat: number; lng: number; ts: number } | null = null;

export type ChatLocationResult = {
  coords: { lat: number; lng: number } | null;
  status: 'ok' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';
};

export const getChatUserLocation = async (): Promise<ChatLocationResult> => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { coords: null, status: 'unsupported' };
  }

  if (cachedChatCoords && Date.now() - cachedChatCoords.ts < 300000) {
    return { coords: { lat: cachedChatCoords.lat, lng: cachedChatCoords.lng }, status: 'ok' };
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ coords: null, status: 'timeout' }), 8200);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        cachedChatCoords = { ...coords, ts: Date.now() };
        resolve({ coords, status: 'ok' });
      },
      (err) => {
        clearTimeout(timer);
        const status =
          err?.code === 1 ? 'denied' : err?.code === 3 ? 'timeout' : 'unavailable';
        resolve({ coords: null, status });
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });
};