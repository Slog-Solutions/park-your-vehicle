import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-toastify';
import SEO from '../components/SEO';
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "../firebase";
import { LockKeyhole, Eye, EyeOff, MapPinSearch, Sparkles, ShieldCheck, Car, MapPin, ArrowRight, Mail } from 'lucide-react';
import { FcGoogle } from "react-icons/fc";
import appLogo from '../assest/app_logo.png';
import feature5Img from '../assest/feature5.png';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, LoginInput } from '../schemas';
import { useTranslation } from 'react-i18next';

export default function Login() {
  const { t } = useTranslation();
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
      <div className="min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] w-full grid lg:grid-cols-2 bg-slate-950 text-slate-900 font-lato lg:overflow-hidden">
        {/* Left Side: Brand Visual Showcase with feature5.png */}
        <div className="relative hidden lg:flex flex-col justify-between p-8 xl:p-12 overflow-hidden bg-slate-950 text-white h-full">
          <img
            src={feature5Img}
            alt="ParkYourVehicles Parking Garage"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          {/* Subtle gradient overlays to ensure text readability while letting the neon routes shine */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/40" />

          {/* Middle Content */}
          <div className="relative z-10 my-auto max-w-lg space-y-4 xl:space-y-5">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1 text-xs font-bold text-rose-300 backdrop-blur-md">
              <MapPinSearch size={13} className="text-rose-400 animate-pulse" />
              {t("auth.leftHeroBadge")}
            </div>
            <h1 className="text-3xl xl:text-4xl 2xl:text-5xl font-black leading-tight tracking-tight text-white">
              {t("auth.leftHeroTitle")} <br />
              <span className="text-rose-500">{t("auth.leftHeroHighlight")}</span>
            </h1>
            <p className="text-sm xl:text-base text-slate-300 leading-relaxed font-medium">
              {t("auth.leftHeroDesc")}
            </p>

            <div className="grid grid-cols-2 gap-3.5 pt-2">
              <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 xl:p-4 backdrop-blur-xl shadow-xl">
                <ShieldCheck size={18} className="text-rose-400 mb-1.5" />
                <p className="text-xs xl:text-sm font-black text-white">{t("auth.leftHeroGuarantee")}</p>
                <p className="text-[11px] xl:text-xs text-slate-400 font-medium leading-snug">{t("auth.leftHeroGuaranteeDesc")}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 xl:p-4 backdrop-blur-xl shadow-xl">
                <MapPin size={18} className="text-amber-400 mb-1.5" />
                <p className="text-xs xl:text-sm font-black text-white">{t("auth.leftHeroGps")}</p>
                <p className="text-[11px] xl:text-xs text-slate-400 font-medium leading-snug">{t("auth.leftHeroGpsDesc")}</p>
              </div>
            </div>
          </div>

          {/* Bottom Footer Note */}
          <div className="relative z-10 text-[11px] font-semibold text-slate-400">
            © {new Date().getFullYear()} ParkYourVehicle. {t("auth.copyright")}
          </div>
        </div>

        {/* Right Side: Full Screen Login Form Container */}
        <div className="flex h-full w-full items-center justify-center bg-slate-50 p-4 sm:p-6 lg:p-8">
          <div className="w-full max-w-md bg-white p-6 sm:p-7 rounded-3xl shadow-xl border border-slate-100">
            <div className="text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 shadow-sm">
                <LockKeyhole className="h-6 w-6" />
              </div>
              <h2 className="mt-2.5 text-2xl font-black tracking-tight text-slate-900">{t("auth.welcomeBack")}</h2>
            </div>

            <form className="space-y-3.5 mt-5" onSubmit={handleSubmit(onSubmit)}>
              <div>
                <label htmlFor="email" className="block text-[11px] font-black uppercase tracking-wider text-slate-700">
                  {t("auth.emailLabel")}
                </label>
                <div className="mt-1 relative flex items-center">
                  <Mail size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className="block w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all"
                    {...register('email')}
                    placeholder={t("auth.emailPlaceholder")}
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-[11px] font-black uppercase tracking-wider text-slate-700">
                    {t("auth.passwordLabel")}
                  </label>
                  <Link to="/forgot-password" className="text-xs font-extrabold text-rose-600 hover:text-rose-500 transition-colors">
                    {t("auth.forgotPassword")}
                  </Link>
                </div>
                <div className="mt-1 relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="block w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition-all pr-10"
                    {...register('password')}
                    placeholder={t("auth.passwordPlaceholder")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <div className="flex items-center pt-0.5">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-600 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded-md border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>{t("auth.rememberMe")}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-500 text-sm font-black text-white shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-600/40 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all duration-200"
              >
                <span>{loading ? t("auth.signingIn") : t("auth.signInButton")}</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-widest font-black text-slate-400">
                <span className="bg-white px-3">{t("auth.orContinueWith")}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-2xl border border-slate-200 bg-white text-xs font-black text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
            >
              <FcGoogle className="h-4 w-4" />
              <span>{t("auth.signInWithGoogle")}</span>
            </button>

            <p className="text-center text-xs font-bold text-slate-600 mt-4">
              {t("auth.dontHaveAccount")}{' '}
              <Link to="/register" className="font-black text-rose-600 hover:text-rose-500 transition-colors">
                {t("auth.registerHere")}
              </Link>
            </p>
            <p className="text-center text-xs font-bold text-slate-500 mt-2">
              <Link to="/operator-login" className="hover:text-slate-700 transition-colors">
                Parking operator? Sign in with your username →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
