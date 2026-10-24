import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Banknote, LayoutDashboard, LogOut, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SEO from '../components/SEO';

// Account type (buyer / seller) is chosen once and is permanent per account —
// enforced by POST /api/auth/select-role on the backend. A buyer who wants
// to list parking needs a separate seller account (different email or
// phone), not a toggle on this one. This page explains that and gets them
// there in one click.
export default function BecomeSeller() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogoutAndRegister = async () => {
    await logout?.();
    navigate('/register', { state: { intent: 'seller' } });
  };

  return (
    <>
      <SEO
        title="Become a Seller – ParkYourVehicles"
        description="List your parking space and start earning with ParkYourVehicles."
        url="https://parking.slogsolutions.com/become-seller"
      />
      <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-slate-50 to-white dark:from-gray-950 dark:to-gray-900 px-4 py-10 sm:py-16">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-xs font-bold">
              <MapPin className="h-3.5 w-3.5" /> List your parking space
            </span>
            <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">Want to become a seller?</h1>
            <p className="mt-2 text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Earn money by renting out your parking space, with full control over pricing, availability and bookings.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 sm:p-8 shadow-sm">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {user ? (
                <>Your account <b>{user.email}</b> is a <b>buyer</b> account. To keep things simple and secure, each account is permanently either a buyer or a seller — it can't be switched.</>
              ) : (
                <>Each ParkYourVehicles account is permanently either a buyer or a seller — it can't be switched after sign-up.</>
              )}
            </p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              To start listing parking, create a new seller account with a different email address or phone number. You can keep using your current account to book parking as a buyer.
            </p>

            <div className="grid sm:grid-cols-3 gap-3 my-6">
              {[
                { icon: LayoutDashboard, text: 'Manage spaces, slots & bookings' },
                { icon: Banknote, text: 'Get paid out automatically' },
                { icon: ShieldCheck, text: 'Give staff their own logins' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-gray-800">
                  <Icon className="h-4 w-4 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{text}</span>
                </div>
              ))}
            </div>

            {user ? (
              <button
                onClick={handleLogoutAndRegister}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-sm font-black shadow-md hover:opacity-95 transition"
              >
                <LogOut className="h-4 w-4" /> Sign out & create a seller account <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <Link
                to="/register"
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-sm font-black shadow-md hover:opacity-95 transition"
              >
                Create a seller account <ArrowRight className="h-4 w-4" />
              </Link>
            )}

            <p className="mt-4 text-center text-xs text-slate-400">
              Changed your mind? <Link to="/" className="font-bold text-teal-600 hover:underline">Go back home</Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
