interface EnvConfig {
  GOOGLE_CLIENT_ID: string;
  MAPBOX_TOKEN: string;
  POSTHOG_KEY?: string;
  POSTHOG_HOST?: string;
}

export const env: EnvConfig = {
  GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  MAPBOX_TOKEN: (import.meta.env.VITE_MAPBOX_TOKEN && import.meta.env.VITE_MAPBOX_TOKEN.includes('kdWoya3'))
    ? import.meta.env.VITE_MAPBOX_TOKEN
    : 'pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A',
  POSTHOG_KEY: import.meta.env.VITE_POSTHOG_KEY,
  POSTHOG_HOST: import.meta.env.VITE_POSTHOG_HOST,
};