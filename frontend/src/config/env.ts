interface EnvConfig {
  GOOGLE_CLIENT_ID: string;
  MAPBOX_TOKEN: string;
  POSTHOG_KEY?: string;
  POSTHOG_HOST?: string;
}

export const env: EnvConfig = {
  GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  MAPBOX_TOKEN: import.meta.env.VITE_MAPBOX_TOKEN,
  POSTHOG_KEY: import.meta.env.VITE_POSTHOG_KEY,
  POSTHOG_HOST: import.meta.env.VITE_POSTHOG_HOST,
};