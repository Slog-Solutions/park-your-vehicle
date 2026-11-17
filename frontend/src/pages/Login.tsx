import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-toastify';
import SEO from '../components/SEO';
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "../firebase";
import { LockKeyhole, Eye, EyeOff, ShieldCheck, MapPin, ArrowRight, Mail, Smartphone, RefreshCw } from 'lucide-react';
import { FcGoogle } from "react-icons/fc";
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
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [timer, setTimer] = useState(0);

  const { login, googleLogin, sendPhoneLoginOtp, verifyPhoneLoginOtp, user } = useAuth();
  const navigate = useNavigate();

  // Timer countdown effect for OTP resend
  useEffect(() => {
    let interval: any = null;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer]);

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

  useEffect(() => {
    if (!user) return;

    if (user.isSuperAdmin) {
      navigate("/super-admin", { replace: true });
    } else if (user.isPolice) {
      navigate("/police", { replace: true });
    } else if (user.isAdmin || (user as any).role === 'admin') {
      navigate("/admin", { replace: true });
    } else {
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  const redirectUser = (loggedInUser: any) => {
    if (loggedInUser?.isSuperAdmin) {
      navigate("/super-admin", { replace: true });
    } else if (loggedInUser?.isPolice) {
      navigate("/police", { replace: true });
    } else if (loggedInUser?.isAdmin) {
      navigate("/admin", { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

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
      } else if (loggedInUser?.isAdmin || loggedInUser?.role === 'admin') {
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

  const handleSendPhoneOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = phone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    setLoading(true);
    try {
      await sendPhoneLoginOtp(clean);
      setOtpSent(true);
      setTimer(60);
      toast.success('OTP sent successfully to your mobile number!');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to send OTP';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length < 4) {
      toast.error('Please enter the OTP code');
      return;
    }
    setLoading(true);
    try {
      const loggedInUser: any = await verifyPhoneLoginOtp(cleanPhone, cleanOtp);
      toast.success('Login successful!');
      redirectUser(loggedInUser);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'OTP verification failed';
      toast.error(msg);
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
      const loggedInUser: any = await googleLogin(idToken);

      localStorage.setItem('rememberMe', String(rememberMe));
      if (!rememberMe) localStorage.removeItem('rememberedEmail');

      toast.success('Google login successful!');
      if (loggedInUser?.isSuperAdmin) {
        navigate("/super-admin", { replace: true });
      } else if (loggedInUser?.isPolice) {
        navigate("/police", { replace: true });
      } else if (loggedInUser?.isAdmin || loggedInUser?.role === 'admin') {
        navigate("/admin", { replace: true });
      } else {
        navigate('/', { replace: true });
      }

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
      <div className="min-h-[calc(100vh-80px)] lg:h-[calc(100vh-80px)] w-full grid lg:grid-cols-12 bg-[#FAF9F7] dark:bg-slate-950 text-[#111215] dark:text-slate-100 antialiased lg:overflow-hidden transition-colors">
        {/* Left Side: Brand Visual Showcase with feature5.png */}
        <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-10 xl:p-14 2xl:p-16 overflow-hidden bg-[#0D0F12] text-white h-full select-none">
          <img
            src={feature5Img}
            alt="ParkYourVehicles Parking Garage"
            className="absolute inset-0 h-full w-full object-cover object-center scale-[1.02] transition-transform duration-1000"
          />
          {/* Subtle gradient overlays to ensure text readability */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/50" />

          {/* Top spacer */}
          <div className="relative z-10" />

          {/* Middle Content */}
          <div className="relative z-10 my-auto max-w-xl space-y-5">
            <h1 className="text-3xl xl:text-5xl 2xl:text-[54px] font-black leading-[1.08] tracking-tight text-white">
              {t("auth.leftHeroTitle")} <br />
              <span className="text-[#E01E42]">{t("auth.leftHeroHighlight")}</span>
            </h1>
            <p className="text-[15px] xl:text-[17px] text-[#D7DAD7] leading-relaxed font-medium max-w-lg">
              {t("auth.leftHeroDesc")}
            </p>

            {/* Feature Value Props - Minimalist, modern cards (No Pills) */}
            <div className="grid grid-cols-2 gap-4 pt-3">
              <div className="rounded-[18px] border-2 border-white/10 bg-black/45 p-4 backdrop-blur-md transition-all hover:border-white/25">
                <div className="w-8 h-8 rounded-[10px] bg-white/10 flex items-center justify-center mb-2.5">
                  <ShieldCheck size={18} className="text-[#E01E42]" />
                </div>
                <p className="text-[14px] font-black text-white tracking-tight">{t("auth.leftHeroGuarantee")}</p>
                <p className="text-[12px] text-[#A0A4A8] font-medium leading-snug mt-0.5">{t("auth.leftHeroGuaranteeDesc")}</p>
              </div>
              <div className="rounded-[18px] border-2 border-white/10 bg-black/45 p-4 backdrop-blur-md transition-all hover:border-white/25">
                <div className="w-8 h-8 rounded-[10px] bg-white/10 flex items-center justify-center mb-2.5">
                  <MapPin size={18} className="text-[#E01E42]" />
                </div>
                <p className="text-[14px] font-black text-white tracking-tight">{t("auth.leftHeroGps")}</p>
                <p className="text-[12px] text-[#A0A4A8] font-medium leading-snug mt-0.5">{t("auth.leftHeroGpsDesc")}</p>
              </div>
            </div>
          </div>

          {/* Bottom Footer Note */}
          <div className="relative z-10 text-[12px] font-semibold text-[#8B9096]">
            © {new Date().getFullYear()} ParkYourVehicle. {t("auth.copyright")}
          </div>
        </div>

        {/* Right Side: Clean Minimalist Login Card Container */}
        <div className="lg:col-span-5 flex min-h-[calc(100vh-80px)] w-full items-center justify-center bg-[#FAF9F7] dark:bg-slate-950 p-5 sm:p-8 lg:p-10">
          <div className="w-full max-w-[430px] bg-white dark:bg-slate-900 p-7 sm:p-9 rounded-[28px] border-2 border-[#E5E5E7] dark:border-slate-800 shadow-xl shadow-black/[0.03] dark:shadow-none">
            {/* Form Header */}
            <div className="text-center mb-5">
              <div className="mx-auto w-12 h-12 rounded-[14px] bg-[#FFF2F4] dark:bg-rose-950/40 border border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] mb-3 shadow-xs">
                <LockKeyhole className="w-6 h-6 stroke-[2.2]" />
              </div>
              <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#111215] dark:text-white">
                {t("auth.welcomeBack")}
              </h2>
              <p className="text-[13px] font-medium text-[#575D64] dark:text-slate-400 mt-1">
                Sign in to manage and book your parking spots
              </p>
            </div>

            {/* Method Switcher: Email vs Mobile OTP */}
            <div className="flex bg-[#F2F4F8] dark:bg-slate-800 p-1 rounded-[16px] mb-5 border border-[#E5E5E7] dark:border-slate-700">
              <button
                type="button"
                onClick={() => setLoginMethod('email')}
                className={`flex-1 py-2.5 rounded-[12px] text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  loginMethod === 'email'
                    ? 'bg-white dark:bg-slate-900 text-[#111215] dark:text-white shadow-xs'
                    : 'text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <Mail size={15} />
                <span>{t("auth.emailLabel", "Email")}</span>
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod('phone')}
                className={`flex-1 py-2.5 rounded-[12px] text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  loginMethod === 'phone'
                    ? 'bg-white dark:bg-slate-900 text-[#E01E42] shadow-xs'
                    : 'text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <Smartphone size={15} />
                <span>{t("auth.mobileOtp", "Mobile OTP")}</span>
              </button>
            </div>

            {loginMethod === 'phone' ? (
              /* Phone Number OTP Flow */
              !otpSent ? (
                <form className="space-y-4" onSubmit={handleSendPhoneOtp}>
                  <div>
                    <label htmlFor="phone" className="block text-[11px] font-black uppercase tracking-wider text-[#64666C] mb-1.5">
                      Mobile Number
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 flex items-center gap-1 text-[13px] font-black text-[#575D64] pointer-events-none border-r border-[#E5E5E7] pr-2.5">
                        <span>🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <input
                        id="phone"
                        type="tel"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                        className="block w-full h-[48px] rounded-[14px] border-2 border-[#E5E5E7] bg-white pl-20 pr-4 text-[14px] font-bold text-[#111215] placeholder:text-[#9A9DA2] placeholder:font-normal focus:border-[#E01E42] focus:bg-white focus:outline-none transition-all"
                        placeholder="98765 43210"
                        autoFocus
                      />
                    </div>
                    <p className="text-[11px] text-[#8E9297] mt-1.5 font-medium">
                      We will send a 6-digit OTP code to verify your phone number
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || phone.replace(/\D/g, '').length !== 10}
                    className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[14px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-[15px] font-black text-white shadow-sm shadow-[#E01E42]/25 disabled:opacity-50 transition-all duration-150 cursor-pointer"
                  >
                    <span>{loading ? 'Sending OTP...' : 'Send Verification OTP'}</span>
                    <ArrowRight size={17} className="stroke-[2.5]" />
                  </button>
                </form>
              ) : (
                <form className="space-y-4" onSubmit={handleVerifyPhoneOtp}>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="otp" className="block text-[11px] font-black uppercase tracking-wider text-[#64666C]">
                        Enter 6-Digit OTP
                      </label>
                      <button
                        type="button"
                        onClick={() => { setOtpSent(false); setOtp(''); }}
                        className="text-[12px] font-bold text-[#E01E42] hover:underline cursor-pointer"
                      >
                        Change (+91 {phone})
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <LockKeyhole size={17} className="absolute left-3.5 text-[#8E9297] pointer-events-none" />
                      <input
                        id="otp"
                        type="text"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        className="block w-full h-[48px] rounded-[14px] border-2 border-[#E5E5E7] bg-white pl-10 pr-4 text-[16px] font-black tracking-[4px] text-[#111215] placeholder:text-[#9A9DA2] placeholder:font-normal placeholder:tracking-normal focus:border-[#E01E42] focus:bg-white focus:outline-none transition-all"
                        placeholder="123456"
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs font-bold text-[#64666C] pt-0.5">
                    <span>Didn't receive code?</span>
                    {timer > 0 ? (
                      <span className="text-gray-400 font-medium">Resend in {timer}s</span>
                    ) : (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleSendPhoneOtp()}
                        className="text-[#E01E42] hover:underline font-black flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                        Resend OTP
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.trim().length < 4}
                    className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[14px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-[15px] font-black text-white shadow-sm shadow-[#E01E42]/25 disabled:opacity-50 transition-all duration-150 cursor-pointer"
                  >
                    <span>{loading ? 'Verifying...' : 'Verify & Sign In'}</span>
                    <ArrowRight size={17} className="stroke-[2.5]" />
                  </button>
                </form>
              )
            ) : (
              /* Email/Password Form */
              <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
                <div>
                  <label htmlFor="email" className="block text-[11px] font-black uppercase tracking-wider text-[#64666C] mb-1.5">
                    {t("auth.emailLabel")}
                  </label>
                  <div className="relative flex items-center">
                    <Mail size={17} className="absolute left-3.5 text-[#8E9297] pointer-events-none" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      className="block w-full h-[48px] rounded-[14px] border-2 border-[#E5E5E7] bg-white pl-10 pr-4 text-[14px] font-bold text-[#111215] placeholder:text-[#9A9DA2] placeholder:font-normal focus:border-[#E01E42] focus:bg-white focus:outline-none transition-all"
                      {...register('email')}
                      placeholder={t("auth.emailPlaceholder")}
                    />
                  </div>
                  {errors.email && (
                    <p className="mt-1.5 text-xs font-bold text-[#E01E42]">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="password" className="block text-[11px] font-black uppercase tracking-wider text-[#64666C]">
                      {t("auth.passwordLabel")}
                    </label>
                    <Link to="/forgot-password" className="text-[12px] font-bold text-[#E01E42] hover:text-[#c91839] hover:underline transition-colors">
                      {t("auth.forgotPassword")}
                    </Link>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="block w-full h-[48px] rounded-[14px] border-2 border-[#E5E5E7] bg-white px-4 pr-11 text-[14px] font-bold text-[#111215] placeholder:text-[#9A9DA2] placeholder:font-normal focus:border-[#E01E42] focus:bg-white focus:outline-none transition-all"
                      {...register('password')}
                      placeholder={t("auth.passwordPlaceholder")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#8E9297] hover:text-[#111215] transition-colors cursor-pointer"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1.5 text-xs font-bold text-[#E01E42]">{errors.password.message}</p>
                  )}
                </div>

                <div className="flex items-center pt-0.5">
                  <label className="flex items-center gap-2.5 text-[13px] font-bold text-[#4C4E55] select-none cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-2 border-[#D0D0D3] text-[#E01E42] focus:ring-[#E01E42] cursor-pointer accent-[#E01E42]"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span>{t("auth.rememberMe")}</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[14px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-[15px] font-black text-white shadow-sm shadow-[#E01E42]/25 disabled:opacity-60 transition-all duration-150 cursor-pointer"
                >
                  <span>{loading ? t("auth.signingIn") : t("auth.signInButton")}</span>
                  <ArrowRight size={17} className="stroke-[2.5]" />
                </button>
              </form>
            )}

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E5E5E7]" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-widest font-black text-[#8E9297]">
                <span className="bg-white px-3">{t("auth.orContinueWith")}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full h-[48px] flex items-center justify-center gap-3 rounded-[14px] border-2 border-[#E5E5E7] bg-white hover:bg-[#F6F6F5] hover:border-[#D0D0D3] active:scale-[0.99] text-[13px] font-black text-[#111215] shadow-xs transition-all duration-150 cursor-pointer"
            >
              <FcGoogle className="h-5 w-5" />
              <span>{t("auth.signInWithGoogle")}</span>
            </button>

            <div className="mt-6 pt-5 border-t border-[#E5E5E7]/80 text-center space-y-2">
              <p className="text-[13px] font-bold text-[#575D64]">
                {t("auth.dontHaveAccount")}{' '}
                <Link to="/register" className="font-black text-[#E01E42] hover:underline transition-colors">
                  {t("auth.registerHere")}
                </Link>
              </p>
              <p className="text-[12px] font-bold text-[#64666C]">
                <Link to="/operator-login" className="hover:text-[#111215] hover:underline transition-colors">
                  Parking operator? Sign in with your username →
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
