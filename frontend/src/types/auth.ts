export interface User {
  id: string;
  _id?: string;
  email: string;
  name: string;
  isVerified: boolean;
  kycCompleted: boolean;
  phoneVerified: boolean;
  role?: 'buyer' | 'seller' | 'none' | 'operator' | 'customer' | 'customer_care' | 'customercare';
  // Operator-only (seller-managed staff login)
  username?: string;
  permissions?: string[];
  mustChangePassword?: boolean;
  seller?: { id: string; name: string | null } | null;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials extends LoginCredentials {
  name: string;
  confirmPassword: string;
}
