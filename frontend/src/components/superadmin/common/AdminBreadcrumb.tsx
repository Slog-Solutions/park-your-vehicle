import React from "react";
import { Link, useLocation } from "react-router-dom";
import { MdChevronRight, MdHome } from "react-icons/md";

const ROUTE_LABELS: Record<string, string> = {
  "super-admin": "Enterprise Admin",
  dashboard: "Dashboard & Analytics",
  users: "User Management",
  parkings: "Parking Management",
  bookings: "Booking Management",
  payments: "Payment Management",
  owners: "Captain & Owner Management",
  finance: "Finance & Payouts",
  reports: "Reports & Export",
  support: "Support & Disputes",
  system: "System Audit & Logs",
  settings: "Settings & Configurations",
};

export default function AdminBreadcrumb() {
  const location = useLocation();
  const pathSegments = location.pathname.split("/").filter(Boolean);

  return (
    <nav className="flex items-center space-x-2 text-xs text-gray-500 py-2" aria-label="Breadcrumb">
      <Link
        to="/super-admin"
        className="flex items-center gap-1 hover:text-purple-600 transition-colors font-medium"
      >
        <MdHome className="text-base" />
        <span>Home</span>
      </Link>

      {pathSegments.map((segment, index) => {
        const isLast = index === pathSegments.length - 1;
        const routePath = "/" + pathSegments.slice(0, index + 1).join("/");
        const label = ROUTE_LABELS[segment] || segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

        return (
          <React.Fragment key={routePath}>
            <MdChevronRight className="text-gray-400 text-sm" />
            {isLast ? (
              <span className="text-gray-900 font-semibold truncate max-w-[200px]" aria-current="page">
                {label}
              </span>
            ) : (
              <Link
                to={routePath}
                className="hover:text-purple-600 transition-colors font-medium truncate max-w-[160px]"
              >
                {label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
