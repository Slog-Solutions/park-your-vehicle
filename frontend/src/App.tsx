import React, { useState, useEffect, Suspense } from "react";
import { OrganizationSchema } from "./components/SchemaMarkup";
import { RoleProvider, useRole } from "./context/RoleContext";
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { MapProvider } from "./context/MapContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import OperatorLogin from "./pages/OperatorLogin";
import RequireAuth from "./components/RequireAuth";
import { env } from "./config/env";
import "react-toastify/dist/ReactToastify.css";
import { useFirebaseMessaging } from "./hooks/useFirebaseMessaging";
import { SocketProvider } from "./context/SocketContext";
import { SupportProvider } from "./chatsupport/context/SupportContext";
import SupportBot from "./components/SupportBot";
import SupportWidget from "./chatsupport/SupportWidget";
import ProfileCompletionSheet from "./components/ProfileCompletionSheet";
import RoleSelectionOverlay from "./components/RoleSelectionOverlay";
import ErrorBoundary from "./components/ErrorBoundary";
import { PostHogProvider } from "./providers/PostHogProvider";
import { capturePage } from "./analytics/events";

// Public landing loads eagerly — it is the primary landing path
import PublicLanding from "./pages/PublicLanding";
import ScrollToTop from "./components/ScrollToTop";

// All other pages are lazy-loaded — they are only needed after user interaction
const Login = React.lazy(() => import("./pages/Login"));
const Register = React.lazy(() => import("./pages/Register"));
const KYC = React.lazy(() => import("./pages/KYC"));
const ForgotPassword = React.lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = React.lazy(() => import("./pages/VerifyEmail"));
const RegisterParking = React.lazy(() => import("./pages/RegisterParking"));
const BecomeSeller = React.lazy(() => import("./pages/BecomeSeller"));
const AdminPanel = React.lazy(() => import("./pages/Admin"));
const VehicleDetails = React.lazy(() => import("./pages/VehicleDetails"));
const MyBookings = React.lazy(() => import("./components/parking/MyBookings"));
const ProviderBookings = React.lazy(() => import("./pages/ProivderBookings"));
const AddVehicle = React.lazy(() => import("./pages/AddVechicle"));
const VehicleList = React.lazy(() => import("./pages/VehicleList"));
const TrackNowPage = React.lazy(() => import("./components/parking/TrackNowPage"));
const ParkingDetails = React.lazy(() => import("./pages/ParkinSpaceDetails"));
const Dash = React.lazy(() => import("./Dash"));
const Favorites = React.lazy(() => import("./pages/Favorite"));
const FindParking = React.lazy(() => import("./components/search/FindParking"));
const Profile = React.lazy(() => import("./pages/Profile"));
const EditProfile = React.lazy(() => import("./pages/EditProfile"));
const CaptainDashboard = React.lazy(() => import("./pages/CaptainDashboard"));
const CaptainAgreements = React.lazy(() => import("./pages/CaptainAgreements"));
const SellerAgreement = React.lazy(() => import("./pages/SellerAgreement"));
const PoliceDashboard = React.lazy(() => import("./pages/PoliceDashboard"));
const SuperAdminDashboard = React.lazy(() => import("./pages/SuperAdminDashboard"));
const CustomerDashboard = React.lazy(() => import("./pages/customer/CustomerDashboard"));
const NotificationsScreen = React.lazy(() => import("./pages/NotificationsScreen"));
const DeleteAccount = React.lazy(() => import("./pages/DeleteAccount"));
const GuestLoginPlaceholder = React.lazy(() => import("./components/GuestLoginPlaceholder"));
const TermsAndConditions = React.lazy(() => import("./pages/TermsAndConditions"));
const SupportPage = React.lazy(() => import("./chatsupport/SupportPage"));
const HelpSupport = React.lazy(() => import("./pages/HelpSupport"));
const Enquiry = React.lazy(() => import("./pages/Enquiry"));
const SellerFront = React.lazy(() => import("./pages/SellerFront"));
const RechargeBills = React.lazy(() => import("./pages/RechargeBills"));

// Blog
const BlogList = React.lazy(() => import("./pages/blog/BlogList"));
const BlogDetail = React.lazy(() => import("./pages/blog/BlogDetail"));

// SEO landing pages
const ParkingInDehradun = React.lazy(() => import("./pages/seo/ParkingInDehradun"));
const MonthlyParkingDehradun = React.lazy(() => import("./pages/seo/MonthlyParkingDehradun"));
const ParkingInDelhi = React.lazy(() => import("./pages/seo/ParkingInDelhi"));
const ParkingInNoida = React.lazy(() => import("./pages/seo/ParkingInNoida"));
const ParkingNearIGIAirport = React.lazy(() => import("./pages/seo/ParkingNearIGIAirport"));
const ParkingNearISBTDehradun = React.lazy(() => import("./pages/seo/ParkingNearISBTDehradun"));
const MallOfDehradunParking = React.lazy(() => import("./pages/seo/MallOfDehradunParking"));
const ParkingNearDehradunRailwayStation = React.lazy(() => import("./pages/seo/ParkingNearDehradunRailwayStation"));
const ParkingNearClockTowerDehradun = React.lazy(() => import("./pages/seo/ParkingNearClockTowerDehradun"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-[#d9342b] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SupportProvider>
          <GoogleOAuthProvider clientId={env.GOOGLE_CLIENT_ID}>
            <RoleProvider>
              <MapProvider>
                <SocketProvider>
                  <Router>
                    <PostHogProvider>
                      <AppRoutes />
                    </PostHogProvider>
                  </Router>
                </SocketProvider>
              </MapProvider>
            </RoleProvider>
          </GoogleOAuthProvider>
        </SupportProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

function HomeOrFront() {
  const { user, loading } = useAuth();
  const { role } = useRole();
  const location = useLocation();

  if (loading) return <PageLoader />;

  // Redirect legacy state to modern map search page
  if (location.state?.showHome || location.state?.nearby) {
    return <Navigate to="/find" replace />;
  }

  // Operators (seller-managed staff) work only inside the seller dashboard
  if (role === 'operator') {
    return <Navigate to="/dashboard" replace />;
  }

  // Police users should always be redirected to /police command center
  if ((user as any)?.isPolice) {
    return <Navigate to="/police" replace />;
  }

  // Customer Care agents work only inside the customer care dashboard
  const isCustomerCare =
    role === 'customer_care' ||
    role === 'customercare' ||
    role === 'customer' ||
    (user as any)?.role === 'customer_care' ||
    (user as any)?.role === 'customercare' ||
    (user as any)?.role === 'customer';
  if (isCustomerCare && !(user as any)?.isAdmin && !(user as any)?.isSuperAdmin) {
    return <Navigate to="/ccdashboard" replace />;
  }

  // Super Admin should always be redirected to /super-admin
  if ((user as any)?.isSuperAdmin) {
    return <Navigate to="/super-admin" replace />;
  }

  // Admin users should always be redirected to /admin
  if ((user as any)?.isAdmin || (user as any)?.role === 'admin' || role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  if (role === 'seller') {
    return (
      <Suspense fallback={<PageLoader />}>
        <SellerFront />
      </Suspense>
    );
  }

  return <PublicLanding />;
}

function AppRoutes() {
  const { user } = useAuth();
  const { role } = useRole();
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const profileSheetShown = React.useRef(false);
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    const path = location.pathname;
    let pageName = 'Unknown Page';
    if (path === '/') pageName = 'Home';
    else if (path === '/find' || path === '/search') pageName = 'Search';
    else if (path.startsWith('/parking-details/')) pageName = 'Parking Details';
    else if (path === '/bookings') pageName = 'Booking';
    else if (path === '/checkout') pageName = 'Checkout';
    else if (path === '/payment') pageName = 'Payment';
    else if (path === '/dashboard') pageName = 'Seller Dashboard';
    else if (path === '/ccdashboard' || path === '/customercaredashboard' || path === '/customer/dashboard') pageName = 'Customer Care Dashboard';
    else if (path === '/super-admin') pageName = 'Super Admin Dashboard';
    else if (path === '/history') pageName = 'Booking History';
    else if (path === '/profileuser') pageName = 'Profile';
    else if (path === '/login') pageName = 'Login';
    else if (path === '/register') pageName = 'Register';
    else if (path === '/contact' || path === '/contact-us') pageName = 'Help & Contact';

    capturePage(pageName, { path });
  }, [location.pathname]);

  // Terms gate — redirect new users to /terms if they haven't accepted yet
  React.useEffect(() => {
    if (!user) return;
    if ((user as any).termsAccepted === false) {
      const skip = ['/terms', '/login', '/register', '/guest', '/forgot-password', '/delete-account', '/contact', '/help', '/enquiry'];
      const path = window.location.pathname;
      const isSkip = skip.some((p) => path.startsWith(p))
        || path.startsWith('/reset-password')
        || path.startsWith('/verify-email');
      if (!isSkip) navigate('/terms', { replace: true });
    }
  }, [user]);

  const isAdminUser = Boolean((user as any)?.isAdmin || (user as any)?.isSuperAdmin);

  const isAdminPage =
    location.pathname === '/admin' ||
    location.pathname.startsWith('/admin/') ||
    location.pathname === '/super-admin' ||
    location.pathname.startsWith('/super-admin/');

  // Profile completion gate — show sheet once per session after terms accepted (never for admins or on admin pages)
  React.useEffect(() => {
    if (isAdminUser || isAdminPage) {
      setShowProfileSheet(false);
      return;
    }
    if (!user || (user as any).termsAccepted === false) return;
    if (profileSheetShown.current) return;
    const missingAadhar = (user as any).isAdharNumberGiven === false;
    const missingAddress = (user as any).userAddressStatus === false;
    if (missingAadhar || missingAddress) {
      profileSheetShown.current = true;
      const timer = setTimeout(() => setShowProfileSheet(true), 600);
      return () => clearTimeout(timer);
    }
  }, [user, isAdminUser, isAdminPage]);

  // Register FCM for the whole app session
  useFirebaseMessaging(user);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Navbar />
      <ScrollToTop />

      <Suspense fallback={<PageLoader />}>
        <Routes>

          {/* Super admin */}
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
          <Route path="/operator-login" element={<OperatorLogin />} />
          <Route path="/register" element={<Register />} />
          <Route path="/become-seller" element={<BecomeSeller />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/verify-email/:token" element={<VerifyEmail />} />

          {/* Generic protected */}
          <Route path="/bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
          <Route path="/vehicle-details" element={<ProtectedRoute><VehicleDetails /></ProtectedRoute>} />
          <Route path="/add-vehicle" element={<ProtectedRoute><AddVehicle /></ProtectedRoute>} />
          <Route path="/track" element={<ProtectedRoute><TrackNowPage /></ProtectedRoute>} />
          <Route path="/filter-parking" element={<Navigate to="/find" replace />} />
          <Route path="/check-vehicle" element={<ProtectedRoute><VehicleList /></ProtectedRoute>} />
          <Route path="/kyc" element={<ProtectedRoute><KYC /></ProtectedRoute>} />
          <Route path="/register-parking" element={<ProtectedRoute><RegisterParking /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Dash /></ProtectedRoute>} />
          <Route path="/edit-profile" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsScreen /></ProtectedRoute>} />
          <Route path="/recharge-bills" element={<RequireAuth role="buyer"><RechargeBills /></RequireAuth>} />

          {/* Role-protected */}
          <Route path="/captain" element={<RequireAuth role="captain"><CaptainDashboard /></RequireAuth>} />
          <Route path="/captain/agreements" element={<RequireAuth role="captain"><CaptainAgreements /></RequireAuth>} />
          <Route path="/captain/agreements/:id" element={<RequireAuth role="captain"><CaptainAgreements /></RequireAuth>} />
          <Route path="/agreements/:id" element={<ProtectedRoute><SellerAgreement /></ProtectedRoute>} />
          <Route path="/admin" element={<RequireAuth role="admin"><AdminPanel /></RequireAuth>} />
          <Route path="/police" element={<RequireAuth role="police"><PoliceDashboard /></RequireAuth>} />
          <Route path="/ccdashboard" element={<RequireAuth role="customer_care"><CustomerDashboard /></RequireAuth>} />
          <Route path="/customercaredashboard" element={<Navigate to="/ccdashboard" replace />} />
          <Route path="/customer/dashboard" element={<Navigate to="/ccdashboard" replace />} />

          {/* Seller ops */}
          <Route path="/provider-bookings" element={<ProtectedRoute><ProviderBookings /></ProtectedRoute>} />
          <Route path="/parkingprovider" element={<ProtectedRoute><ProviderBookings /></ProtectedRoute>} />

          {/* Open pages */}
          <Route path="/parking-details/:id" element={<ParkingDetails />} />
          <Route path="/find" element={<FindParking />} />
          <Route path="/search" element={<FindParking />} />
          <Route path="/favorite" element={<Favorites />} />
          <Route path="/contact" element={<HelpSupport />} />
          <Route path="/contact-us" element={<HelpSupport />} />
          <Route path="/help-center" element={<HelpSupport />} />
          <Route path="/help-centre" element={<HelpSupport />} />
          <Route path="/owner-enquiries" element={<HelpSupport />} />
          <Route path="/enquiry" element={<Enquiry />} />
          <Route path="/help" element={<SupportPage />} />
          <Route path="/profileuser" element={<Profile />} />

          {/* Blog */}
          <Route path="/blogs" element={<BlogList />} />
          <Route path="/blog/:slug" element={<BlogDetail />} />

          {/* SEO landing pages */}
          <Route path="/parking-in-dehradun" element={<ParkingInDehradun />} />
          <Route path="/monthly-parking-dehradun" element={<MonthlyParkingDehradun />} />
          <Route path="/parking-in-delhi" element={<ParkingInDelhi />} />
          <Route path="/parking-in-noida" element={<ParkingInNoida />} />
          <Route path="/parking-near-igi-airport" element={<ParkingNearIGIAirport />} />
          <Route path="/parking-near-isbt-dehradun" element={<ParkingNearISBTDehradun />} />
          <Route path="/mall-of-dehradun-parking" element={<MallOfDehradunParking />} />
          <Route path="/parking-near-dehradun-railway-station" element={<ParkingNearDehradunRailwayStation />} />
          <Route path="/parking-near-clock-tower-dehradun" element={<ParkingNearClockTowerDehradun />} />

          {/* Dynamic role-based route groups */}
          {user && role === "buyer" && [
            <Route key="buyer-bookings" path="/bookings" element={<ProtectedRoute guestPlaceholder><MyBookings /></ProtectedRoute>} />,
            <Route key="buyer-profile" path="/profileuser" element={<Profile />} />,
            <Route key="buyer-kyc" path="/kyc" element={<ProtectedRoute guestPlaceholder><KYC /></ProtectedRoute>} />,
          ]}
          {user && role === "seller" && [
            <Route key="seller-provider" path="/parkingprovider" element={<ProtectedRoute><ProviderBookings /></ProtectedRoute>} />,
            <Route key="seller-register" path="/register-parking" element={<ProtectedRoute><RegisterParking /></ProtectedRoute>} />,
            <Route key="seller-dashboard" path="/dashboard" element={<ProtectedRoute><Dash /></ProtectedRoute>} />,
            <Route key="seller-profile" path="/profileuser" element={<Profile />} />,
            <Route key="seller-kyc" path="/kyc" element={<ProtectedRoute><KYC /></ProtectedRoute>} />,
          ]}
        </Routes>
      </Suspense>

      <ToastContainer position="top-right" />

      {showProfileSheet && !isAdminUser && !isAdminPage && (
        <ProfileCompletionSheet
          user={user}
          onClose={() => setShowProfileSheet(false)}
        />
      )}

      {user && (user as any).role === "none" && (
        <RoleSelectionOverlay user={user} />
      )}

      <SupportBot />
      <SupportWidget />
      <OrganizationSchema />
    </div>
  );
}
