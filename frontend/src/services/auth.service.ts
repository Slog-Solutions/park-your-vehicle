import api from '../utils/api';

export const authService = {
  async login(email: string, password: string) {
    const response = await api.post('auth/login', { email, password });
    return response.data;
  },

  async register(name: string, email: string, password: string) {
    const response = await api.post('auth/register', { name, email, password });
    return { ...(response.data || {}), status: response.status };

  },

  async googleLogin(token: string) {
    const response = await api.post('auth/firebase-login', { token });
    return response.data;
  },
  async forgotPassword(email: string) {
    const response = await api.post('auth/forgot-password', { email });
    return response.data;
  },

  async resetPassword(token: string, password: string) {
    const response = await api.post(`auth/reset-password/${token}`, { password });
    return response.data;
  },

  async verifyEmail(token: string) {
    const response = await api.get(`auth/verify-email/${token}`);
    return response.data;
  },

  async getMe() {
    const response = await api.get('auth/me');
    const d = response.data;
    // Operators receive { user } (never the seller's document); unwrap it.
    return d?.user?.role === 'operator' ? d.user : d;
  },

  async operatorLogin(username: string, password: string) {
    const response = await api.post('auth/operator/login', { username, password });
    return response.data;
  },

  async operatorChangePassword(currentPassword: string, newPassword: string) {
    const response = await api.post('auth/operator/change-password', { currentPassword, newPassword });
    return response.data;
  },

  async setOnline(online: boolean) {
    const response = await api.patch('auth/online', { online });
    return response.data;
  },

  // ---- Phone OTP methods ----
  // Sends an OTP to the provided phone number (expects authenticated user)
  async sendPhoneOtp(phone: string) {
    const response = await api.post('auth/send-phone-otp', { phone });
    return response.data;
  },

  // Verifies the OTP code for the provided phone (expects authenticated user)
  async verifyPhoneOtp(phone: string, code: string) {
    const response = await api.post('auth/verify-phone-otp', { phone, code });
    return response.data;
  },

  // Sends an OTP to mobile number for login (unauthenticated)
  async sendPhoneOtpLogin(phone: string) {
    const response = await api.post('auth/send-otp-login', { phone });
    return response.data;
  },

  // Verifies the mobile login OTP and returns { token, user }
  async verifyPhoneOtpLogin(phone: string, code: string, name?: string) {
    const response = await api.post('auth/verify-phone-otp-login', { phone, code, name });
    return response.data;
  },

  async selectRole(role: 'buyer' | 'seller') {
    const response = await api.post('auth/select-role', { role });
    return response.data;
  },
};
