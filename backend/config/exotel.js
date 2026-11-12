import { logger } from '../utils/logger.js';
import axios from "axios";

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
};

const isPlaceholder = (value) =>
  !value || /^your[_-]/i.test(value) || /replace[_-]?me/i.test(value);

const getExotelApiOrigin = () => {
  const directBaseUrl = readEnv("EXOTEL_API_BASE_URL");
  if (directBaseUrl) return directBaseUrl.replace(/\/+$/, "");

  const region = readEnv("EXOTEL_REGION").toLowerCase();
  if (region === "mumbai" || region === "in" || region === "india") {
    return "https://api.in.exotel.com";
  }

  return "https://api.exotel.com";
};

export const getExotelClient = () => {
  const sid = readEnv("EXOTEL_SID");
  const apiKey = readEnv("EXOTEL_API_KEY");
  const apiToken = readEnv("EXOTEL_API_TOKEN");

  if (isPlaceholder(sid) || isPlaceholder(apiKey) || isPlaceholder(apiToken)) {
    logger.warn("Exotel credentials are missing or placeholder values; voice calling disabled");
    return null;
  }

  const baseURL = `${getExotelApiOrigin()}/v1/Accounts/${sid}`;

  return {
    calls: {
      create: async ({ from, to, callerId, statusCallback, record }) => {
        const params = new URLSearchParams({
          From: from,
          To: to,
          CallerId: callerId,
          StatusCallback: statusCallback,
          StatusCallbackMethod: "POST",
          Record: record ? "true" : "false",
        });

        try {
          const response = await axios.post(`${baseURL}/Calls/connect`, params.toString(), {
            auth: { username: apiKey, password: apiToken },
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
          });

          return response.data?.Call || response.data;
        } catch (error) {
          const status = error.response?.status;
          const apiOrigin = getExotelApiOrigin();
          const exotelMessage =
            error.response?.data?.RestException?.Message ||
            error.response?.data?.message ||
            error.message;
          const message =
            status === 401
              ? `Exotel authentication failed (401 Unauthorized) against ${apiOrigin}. Check EXOTEL_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, and region/base URL settings.`
              : exotelMessage;
          throw Object.assign(new Error(message), { status });
        }
      },
    },
  };
};

export const getExotelStatusCallbackUrl = () => {
  const directWebhookUrl = readEnv("EXOTEL_STATUS_WEBHOOK_URL");
  if (directWebhookUrl) return directWebhookUrl;

  const baseUrl = readEnv("BASE_URL");
  if (!baseUrl) return "";

  return `${baseUrl.replace(/\/+$/, "")}/webhooks/exotel/call-status`;
};

export const validateExotelWebhook = (_req, _res, next) => {
  next();
};
