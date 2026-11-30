import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-toastify';
import SEO from '../components/SEO';
import { GoogleLogin } from '@react-oauth/google';
import { UserPlus, Sparkles, ShieldCheck, MapPin, ArrowRight } from 'lucide-react';
import appLogo from '../assest/app_logo.png';
import feature4 from '../assest/feature4.png';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, RegisterInput } from '../schemas';
import { useTranslation } from 'react-i18next';

export default function Register() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const { register: authRegister, googleLogin } = useAuth();
  const navigate = useNavigate();

  const { register, handleSubmit, formState: { errors } } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    }
  });

  // Guard to prevent duplicate submission and hold the in-flight promise
  const isSubmittingRef = useRef(false);

  const onSubmit = async (data: RegisterInput) => {
    setLoading(true);
    try {
      await authRegister(data.name, data.email, data.password);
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
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 sm:p-12 lg:p-16">
          <div className="w-full max-w-md space-y-6 bg-white dark:bg-slate-900 p-8 sm:p-10 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800">
            <div className="text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 shadow-sm">
                <UserPlus className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white">{t("auth.createAccount")}</h2>
              <p className="mt-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">{t("auth.createAccountSubtitle")}</p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
              <div>
                <label htmlFor="name" className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t("auth.fullNameLabel")}
                </label>
                <input
                  id="name"
                  type="text"
                  className="mt-1 block w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-rose-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  {...register('name')}
                  placeholder={t("auth.fullNamePlaceholder")}
                />
                {errors.name && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.name.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t("auth.emailLabel")}
                </label>
                <input
                  id="email"
                  type="email"
                  className="mt-1 block w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-rose-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  {...register('email')}
                  placeholder={t("auth.emailPlaceholder")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t("auth.passwordLabel")}
                </label>
                <input
                  id="password"
                  type="password"
                  className="mt-1 block w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-rose-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  {...register('password')}
                  placeholder={t("auth.passwordPlaceholder")}
                />
                {errors.password && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t("auth.confirmPasswordLabel")}
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  className="mt-1 block w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-rose-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  {...register('confirmPassword')}
                  placeholder={t("auth.confirmPasswordPlaceholder")}
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.confirmPassword.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 text-sm font-black text-white shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-600/40 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all duration-200 mt-2"
              >
                <span>{loading ? t("auth.creatingAccount") : t("auth.createAccountButton")}</span>
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-widest font-black text-slate-400 dark:text-slate-500">
                <span className="bg-white dark:bg-slate-900 px-3">{t("auth.orContinueWith")}</span>
              </div>
            </div>

            <div className="flex justify-center">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => toast.error('Google registration failed')}
              />
            </div>

            <p className="text-center text-xs font-bold text-slate-600 dark:text-slate-400 pt-2">
              {t("auth.alreadyHaveAccount")}{' '}
              <Link to="/login" className="font-black text-rose-600 dark:text-rose-400 hover:text-rose-500 transition-colors">
                {t("auth.signInHere")}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
