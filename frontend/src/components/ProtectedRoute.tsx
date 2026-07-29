import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import GuestLoginPlaceholder from '@/components/GuestLoginPlaceholder';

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

  return <>{children}</>;
}
