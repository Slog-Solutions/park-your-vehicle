import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";

type RequireAuthProps = {
  children: JSX.Element;
  role?: "captain" | "admin" | "buyer" | "seller" | "superadmin" | "police" | "customer" | "customer_care" | "customercare";
};

export default function RequireAuth({ children, role }: RequireAuthProps) {
  const { user, loading } = useAuth() as any;   // adjust if your AuthContext exports types
  const { role: ctxRole } = useRole() as any;
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-400 border-t-transparent" />
      </div>
    );
  }

  // not logged in -> go to login
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // no role requirement
  if (!role) return children;

  const isCustomerCareUser =
    user.role === "customer_care" ||
    user.role === "customercare" ||
    user.role === "customer" ||
    ctxRole === "customer_care" ||
    ctxRole === "customercare" ||
    ctxRole === "customer" ||
    user.isAdmin ||
    user.isSuperAdmin;

  // check role logic
  const allowed =
    (role === "captain" && (user.isCaptain || ctxRole === "captain")) ||
    (role === "admin" && (user.isAdmin || user.role === "admin" || user.isSuperAdmin || ctxRole === "admin")) ||
    (role === "superadmin" && user.isSuperAdmin) || // for super admin
    (role === "police" && user.isPolice) ||
    (role === "buyer" && ctxRole === "buyer") ||
    (role === "seller" && ctxRole === "seller") ||
    ((role === "customer" || role === "customer_care" || role === "customercare") && isCustomerCareUser);

  if (!allowed) {
    return <Navigate to="/" replace />;
  }

  return children;
}
