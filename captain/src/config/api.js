import axios from "axios";

const API_BASE_URL = (import.meta.env.VITE_REACT_BASE_URL || "").replace(/\/+$/, "");

const AUTH_BYPASS_PATHS = [
  "/api/auth/refresh-token",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
];

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

let inflightRefresh = null;

const refreshAccessToken = () => {
  if (inflightRefresh) return inflightRefresh;
  inflightRefresh = refreshClient
    .post("/api/auth/refresh-token", {})
    .then(({ data }) => {
      const newToken = data?.accessToken || data?.token;
      if (!newToken) throw new Error("No access token returned");
      localStorage.setItem("token", newToken);
      return newToken;
    })
    .catch((err) => {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (typeof window !== "undefined" && window.location.pathname !== "/") {
        window.location.href = "/";
      }
      throw err;
    })
    .finally(() => {
      inflightRefresh = null;
    });
  return inflightRefresh;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const url = (originalRequest?.url || "").toLowerCase();
    const isBypass = AUTH_BYPASS_PATHS.some((path) => url.includes(path));

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isBypass &&
      localStorage.getItem("token")
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      return api(originalRequest);
    }

    return Promise.reject(error);
  }
);

export { api };