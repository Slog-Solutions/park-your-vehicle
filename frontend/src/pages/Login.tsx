import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'react-toastify';
import SEO from '@/components/SEO';
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "@/firebase";
import { LockKeyhole, Eye, EyeOff, Sparkles, ShieldCheck, Car, MapPin, ArrowRight } from 'lucide-react';
import { FcGoogle } from "react-icons/fc";
import appLogo from '@/assest/app_logo.png';
import feature1 from '@/assest/feature1.jpg';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, LoginInput } from '@/schemas/index';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(false);

  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();

  const { register, handleSubmit, formState: { errors }, setValue } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    }
  });

  // Prefill remembered email + checkbox on mount
  useEffect(() => {
    const remembered = localStorage.getItem('rememberMe') === 'true';
    const rememberedEmail = localStorage.getItem('rememberedEmail') || '';
    setRememberMe(remembered);
    if (remembered && rememberedEmail) {
      setValue('email', rememberedEmail);
    }
  }, [setValue]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    if (user.isSuperAdmin) {
      navigate("/super-admin", { replace: true });
    } else if (user.isPolice) {
      navigate("/police", { replace: true });
    } else if (user.isAdmin) {
      navigate("/admin", { replace: true });
    } else {
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    try {
      const loggedInUser: any = await login(data.email, data.password);

      // Persist preference + email locally
      localStorage.setItem('rememberMe', String(rememberMe));
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', data.email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }

      toast.success('Login successful!');
      if (loggedInUser?.isSuperAdmin) {
        navigate("/super-admin", { replace: true });
      } else if (loggedInUser?.isPolice) {
        navigate("/police", { replace: true });
      } else if (loggedInUser?.isAdmin) {
        navigate("/admin", { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (error: any) {
      const message =
        error?.response?.data?.message || // axios case
        error?.message ||                // fetch / thrown error
        "Something went wrong";

      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();

      // Send Firebase token to backend
      await googleLogin(idToken);

      localStorage.setItem('rememberMe', String(rememberMe));
      if (!rememberMe) localStorage.removeItem('rememberedEmail');

      toast.success('Google login successful!');
      navigate('/', { replace: true });

    } catch (error: any) {
      toast.error(error?.message || 'Google login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO
        title="Login – ParkYourVehicles"
        description="Sign in to your ParkYourVehicles account to book and manage parking spaces quickly and securely."
        keywords="parking login, sign in parking app, ParkYourVehicles login"
        url="https://parking.slogsolutions.com/login"
        noIndex={true}
      />
      <div className="min-h-screen w-full grid lg:grid-cols-2 bg-slate-950 text-slate-900">
        {/* Left Side: Brand Visual Showcase */}
        <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden bg-slate-900 text-white">
          <img
            src={feature1}
            alt="Parking Background"
            className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-overlay"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-900/40" />

          {/* Middle Content */}
          <div className="relative z-10 my-auto max-w-lg space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-rose-400 backdrop-blur-md">
              <Sparkles size={14} className="animate-pulse text-rose-400" />
              Smart Mobility & Parking
            </div>
            <h1 className="text-4xl lg:text-5xl font-black leading-tight tracking-tight text-white">
              Instant parking reservations in seconds.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed font-medium">
              Join thousands of drivers accessing verified parking spaces, live slot tracking, and turn-by-turn entrance guidance.
            </p>

            <div className="grid grid-cols-2 gap-4 pt-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-md">
                <ShieldCheck size={20} className="text-rose-400 mb-2" />
                <p className="text-sm font-black text-white">100% Guaranteed</p>
                <p className="text-xs text-slate-400 font-medium">Reserved space waiting for you</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-md">
                <MapPin size={20} className="text-amber-400 mb-2" />
                <p className="text-sm font-black text-white">Real-Time GPS</p>
                <p className="text-xs text-slate-400 font-medium">Turn-by-turn entrance navigation</p>
              </div>
            </div>
          </div>

          {/* Bottom Footer Note */}
          <div className="relative z-10 text-xs font-semibold text-slate-400">
            © {new Date().getFullYear()} ParkYourVehicle. All rights reserved.
          </div>
        </div>

        {/* Right Side: Full Screen Login Form Container */}
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 p-6 sm:p-12 lg:p-16">
          <div className="w-full max-w-md space-y-8 bg-white p-8 sm:p-10 rounded-3xl shadow-xl border border-slate-100">
            <div className="text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 shadow-sm">
                <LockKeyhole className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-900">Welcome back</h2>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
              <div>
                <label htmlFor="email" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="mt-1.5 block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                  {...register('email')}
                  placeholder="name@example.com"
                />
                {errors.email && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-xs font-black uppercase tracking-wider text-slate-700">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs font-extrabold text-rose-600 hover:text-rose-500 transition-colors">
                    Forgot password?
                  </Link>
                </div>
                <div className="mt-1.5 relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all pr-12"
                    {...register('password')}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-600 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded-md border-slate-300 text-rose-600 focus:ring-rose-500"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me on this device</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 text-sm font-black text-white shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-600/40 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all duration-200"
              >
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-widest font-black text-slate-400">
                <span className="bg-white px-3">Or continue with</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-slate-200 bg-white text-xs font-black text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
            >
              <FcGoogle className="h-5 w-5" />
              <span>Sign in with Google</span>
            </button>

            <p className="text-center text-xs font-bold text-slate-600">
              Don’t have an account?{' '}
              <Link to="/register" className="font-black text-rose-600 hover:text-rose-500 transition-colors">
                Register here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
