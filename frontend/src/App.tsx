import React, { useState, useEffect } from "react";
import { OrganizationSchema } from "./components/SchemaMarkup";
import { RoleProvider, useRole } from "./context/RoleContext";
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { MapProvider } from "./context/MapContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import KYC from "./pages/KYC";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import VerifyEmail from "./pages/VerifyEmail";
import RegisterParking from "./pages/RegisterParking";
import { env } from "./config/env";
import "react-toastify/dist/ReactToastify.css";
import "mapbox-gl/dist/mapbox-gl.css";
import AdminPanel from "./pages/Admin";
import VehicleDetails from "./pages/VehicleDetails";
import MyBookings from "./components/parking/MyBookings";
import ProviderBookings from "./pages/ProivderBookings";
import AddVehicle from "./pages/AddVechicle";
import VehicleList from "./pages/VehicleList";
import TrackNowPage from "./components/parking/TrackNowPage";
import FilterParkingPage from "./pages/FilterParkingPage";
import ParkingDetails from "./pages/ParkinSpaceDetails";
import Dash from "./Dash";
import Front from "./pages/Front";
import Favorites from "./pages/Favorite";
import FindParking from "./components/search/FindParking";
import Profile from "./pages/Profile";
import { buyerRoutes } from "./routes/BuyerRoutes";
import { sellerRoutes } from "./routes/SellerRoutes";
import { useFirebaseMessaging } from "./hooks/useFirebaseMessaging";
import EditProfile from "./pages/EditProfile";

import CaptainDashboard from "./pages/CaptainDashboard";
import RequireAuth from "./components/RequireAuth";

import SuperAdminDashboard from "./pages/SuperAdminDashboard";
import SupportBot from "./components/SupportBot";
import SupportWidget from "./chatsupport/SupportWidget";
import DeleteAccount from "./pages/DeleteAccount";
import NotificationsScreen from "./pages/NotificationsScreen";
import { SocketProvider } from "./context/SocketContext";
import GuestLoginPlaceholder from "./components/GuestLoginPlaceholder";
import TermsAndConditions from "./pages/TermsAndConditions";
import ProfileCompletionSheet from "./components/ProfileCompletionSheet";
import { SupportProvider } from "./chatsupport/context/SupportContext";
import SupportPage from "./chatsupport/SupportPage";

export default function App() {
  return (
    <AuthProvider>
      <SupportProvider  >
      <GoogleOAuthProvider clientId={env.GOOGLE_CLIENT_ID}>
        <RoleProvider>
          <MapProvider>
            <SocketProvider >
                          <Router>
              <AppRoutes />
            </Router>
            </SocketProvider>

          </MapProvider>
        </RoleProvider>
      </GoogleOAuthProvider>
      </SupportProvider>

    </AuthProvider>
  );
}

function HomeOrFront() {
  const [showHome, setShowHome] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (location.state?.showFront) {
      setShowHome(false);
    } else if (location.state?.showHome) {
      setShowHome(true);
    }
  }, [location.state]);

  try {
    if (showHome) return <Home />;
    return <Front onProceed={() => setShowHome(true)} />;
  } catch (err) {
    console.error("Error rendering HomeOrFront:", err);
    return (
      <div style={{ padding: 24 }}>
        <h2>Something went wrong while rendering the front page.</h2>
        <p>Check the browser console for details.</p>
      </div>
    );
  }
}

function AppRoutes() {
  const { user } = useAuth();
  const { role } = useRole();
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const profileSheetShown = React.useRef(false);
  const navigate = useNavigate();

  // Terms gate — redirect new users to /terms if they haven't accepted yet
  React.useEffect(() => {
    if (!user) return;
    if ((user as any).termsAccepted === false) {
      const skip = ['/terms', '/login', '/register', '/guest', '/forgot-password', '/delete-account'];
      const path = window.location.pathname;
      const isSkip = skip.some((p) => path.startsWith(p))
        || path.startsWith('/reset-password')
        || path.startsWith('/verify-email');
      if (!isSkip) navigate('/terms', { replace: true });
    }
  }, [user]);

  // Profile completion gate — show sheet once per session after terms accepted
  React.useEffect(() => {
    if (!user || (user as any).termsAccepted === false) return;
    if (profileSheetShown.current) return;
    const missingAadhar = (user as any).isAdharNumberGiven === false;
    const missingAddress = (user as any).userAddressStatus === false;
    if (missingAadhar || missingAddress) {
      profileSheetShown.current = true;
      // Small delay so the home page renders first
      setTimeout(() => setShowProfileSheet(true), 600);
    }
  }, [user]);

  // Register FCM for the whole app session
  useFirebaseMessaging(user);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <Routes>

      {/* for super admin */}

<Route
  path="/super-admin"
  element={
    <RequireAuth role="superadmin">
      <SuperAdminDashboard />
    </RequireAuth>
  }
/>

        {/* Public / landing */}
        <Route path="/" element={<HomeOrFront />} />
        <Route path="/guest" element={<GuestLoginPlaceholder />} />
        <Route path="/terms" element={<ProtectedRoute><TermsAndConditions /></ProtectedRoute>} />
        <Route path="/delete-account" element={<DeleteAccount />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/verify-email/:token" element={<VerifyEmail />} />

        {/* Generic protected */}
        <Route
          path="/bookings"
          element={
            <ProtectedRoute>
              <MyBookings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vehicle-details"
          element={
            <ProtectedRoute>
              <VehicleDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/add-vehicle"
          element={
            <ProtectedRoute>
              <AddVehicle />
            </ProtectedRoute>
          }
        />
        <Route
          path="/track"
          element={
            <ProtectedRoute>
              <TrackNowPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/filter-parking"
          element={
            <ProtectedRoute>
              <FilterParkingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/check-vehicle"
          element={
            <ProtectedRoute>
              <VehicleList />
            </ProtectedRoute>
          }
        />
        <Route
          path="/kyc"
          element={
            <ProtectedRoute>
              <KYC />
            </ProtectedRoute>
          }
        />
        <Route
          path="/register-parking"
          element={
            <ProtectedRoute>
              <RegisterParking />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dash />
            </ProtectedRoute>
          }
        />
        <Route
          path="/edit-profile"
          element={
            <ProtectedRoute>
              <EditProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsScreen />
            </ProtectedRoute>
          }
        />

        {/* Role-protected */}
        <Route
          path="/captain"
          element={
            <RequireAuth role="captain">
              <CaptainDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth role="admin">
              <AdminPanel />
            </RequireAuth>
          }
        />

        {/* Seller ops */}
        <Route
          path="/provider-bookings"
          element={
            <ProtectedRoute>
              <ProviderBookings />
            </ProtectedRoute>
          }
        />

        <Route path="/parking-details/:id" element={<ParkingDetails />} />
        <Route path="/find" element={<FindParking />} />

        {/* Misc open pages */}
        <Route path="/favorite" element={<Favorites />} />
        <Route path="/help" element={<SupportPage />} />
        <Route path="/profileuser" element={<Profile />} />

        {/* Dynamic role-based route groups */}
        {user && role === "buyer" && buyerRoutes}
        {user && role === "seller" && sellerRoutes}
      </Routes>


      <ToastContainer position="top-right" />

      {/* Profile completion sheet — shown once per session for incomplete profiles */}
      {showProfileSheet && (
        <ProfileCompletionSheet
          user={user}
          onClose={() => setShowProfileSheet(false)}
        />
      )}

       <SupportBot />
       <SupportWidget />
       {/* Global JSON-LD schema — rendered once for all pages */}
       <OrganizationSchema />
    </div>
  );
}