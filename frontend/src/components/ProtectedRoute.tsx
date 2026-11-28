import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import GuestLoginPlaceholder from './GuestLoginPlaceholder';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiresAdmin?: boolean;
  guestPlaceholder?: boolean;
}

export default function ProtectedRoute({
  children,
  requiresAdmin = false,
  guestPlaceholder = false,
}: ProtectedRouteProps) {
  const { isAuthenticated, loading, user }:any = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return guestPlaceholder ? <GuestLoginPlaceholder /> : <Navigate to="/login" />;
  }

  if (requiresAdmin && !user?.isAdmin) {
    return <Navigate to="/unauthorized" />;
  }

  // Customer Care agents are restricted to support operations only (allow viewing terms and profile)
  const isCustomerCare =
    user?.role === 'customer_care' ||
    user?.role === 'customercare' ||
    user?.role === 'customer';
  const allowedCustomerCarePaths = ['/ccdashboard', '/terms', '/profile', '/edit-profile'];
  if (isCustomerCare && !user?.isAdmin && !user?.isSuperAdmin && !allowedCustomerCarePaths.includes(location.pathname)) {
    return <Navigate to="/ccdashboard" replace />;
  }

  return <>{children}</>;
}
