import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-toastify';
import SEO from '../components/SEO';
import { GoogleLogin } from '@react-oauth/google';
import { UserPlus, Sparkles, ShieldCheck, MapPin, ArrowRight } from 'lucide-react';
import appLogo from '../assest/app_logo.png';
import feature4 from '../assest/feature4.jpg';

export default function Register() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [loading, setLoading] = useState(false);
  const { register, googleLogin } = useAuth();
  const navigate = useNavigate();

  // Guard to prevent duplicate submission and hold the in-flight promise
  const isSubmittingRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await register(formData.name, formData.email, formData.password);
      toast.success('Registration successful! Please log in.');
      navigate('/login', { replace: true });
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: any) => {
    try {
      if (isSubmittingRef.current) {
        toast.info('Please wait until the current request finishes');
        return;
      }
      setLoading(true);
      await googleLogin(credentialResponse.credential);
      toast.success('Google registration successful!');
      navigate('/', { replace: true });
    } catch (error: any) {
      console.error('[WEB DEBUG] googleLogin failed', error);
      toast.error(error?.message || 'Google registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO
        title="Create Account – ParkYourVehicles"
        description="Register for free on ParkYourVehicles. Book parking, manage your vehicles and enjoy hassle-free parking across India."
        keywords="register parking app, create account, sign up ParkYourVehicles, new user registration"
        url="https://parking.slogsolutions.com/register"
        noIndex={true}
      />
      <div className="min-h-screen w-full grid lg:grid-cols-2 bg-slate-950 text-slate-900">
        {/* Left Side: Brand Visual Showcase */}
        <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden bg-slate-900 text-white">
          <img
            src={feature4}
            alt="Parking Background"
            className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-overlay"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-900/40" />

          {/* Top Brand Tag */}
          <div className="relative z-10 flex items-center gap-3">
            <img src={appLogo} alt="ParkYourVehicle" className="h-10 w-10 rounded-2xl border border-slate-700 shadow-md" />
            <span className="text-xl font-black tracking-tight text-white">ParkYourVehicle</span>
          </div>

          {/* Middle Content */}
          <div className="relative z-10 my-auto max-w-lg space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-rose-400 backdrop-blur-md">
              <Sparkles size={14} className="animate-pulse text-rose-400" />
              Join City Mobility Network
            </div>
            <h1 className="text-4xl lg:text-5xl font-black leading-tight tracking-tight text-white">
              Create your account in seconds.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed font-medium">
              Start reserving parking slots, earning rewards, and enjoying smooth urban journeys across India.
            </p>

            <div className="grid grid-cols-2 gap-4 pt-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-md">
                <ShieldCheck size={20} className="text-rose-400 mb-2" />
                <p className="text-sm font-black text-white">Free & Instant</p>
                <p className="text-xs text-slate-400 font-medium">No hidden registration fees</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-md">
                <MapPin size={20} className="text-amber-400 mb-2" />
                <p className="text-sm font-black text-white">Smart Rewards</p>
                <p className="text-xs text-slate-400 font-medium">Earn points on every booking</p>
              </div>
            </div>
          </div>

          {/* Bottom Footer Note */}
          <div className="relative z-10 text-xs font-semibold text-slate-400">
            © {new Date().getFullYear()} ParkYourVehicle. All rights reserved.
          </div>
        </div>

        {/* Right Side: Full Screen Registration Form Container */}
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 p-6 sm:p-12 lg:p-16">
          <div className="w-full max-w-md space-y-6 bg-white p-8 sm:p-10 rounded-3xl shadow-xl border border-slate-100">
            <div className="text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 shadow-sm">
                <UserPlus className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-900">Create Account</h2>
              <p className="mt-1.5 text-xs font-bold text-slate-500">Join today for easy parking bookings</p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="name" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Full Name
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  className="mt-1 block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Email Address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  className="mt-1 block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="name@example.com"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  className="mt-1 block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Create a strong password"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  required
                  className="mt-1 block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder="Repeat your password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 text-sm font-black text-white shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-600/40 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all duration-200 mt-2"
              >
                <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-widest font-black text-slate-400">
                <span className="bg-white px-3">Or continue with</span>
              </div>
            </div>

            <div className="flex justify-center">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => toast.error('Google registration failed')}
              />
            </div>

            <p className="text-center text-xs font-bold text-slate-600 pt-2">
              Already have an account?{' '}
              <Link to="/login" className="font-black text-rose-600 hover:text-rose-500 transition-colors">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
