import axios from 'axios';
import {
  attachAuthRefreshInterceptor,
  getApiBaseUrl,
  setAuthHeader,
} from './authRefresh';

const api = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
});

// Request interceptor to add auth token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    setAuthHeader(config, token);
  }
  return config;
});

// Response interceptor to automatically refresh expired 15m access tokens
attachAuthRefreshInterceptor(api);

export default api;
