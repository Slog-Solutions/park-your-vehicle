import React, { useState } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { KeyRound, Mail, ArrowLeft } from 'lucide-react';
import SEO from '../components/SEO';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, ForgotPasswordInput } from '../schemas';
import { useTranslation } from 'react-i18next';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    }
  });

  const onSubmit = async (data: ForgotPasswordInput) => {
    setLoading(true);

    try {
      await axios.post('/api/auth/forgot-password', { email: data.email });
      setEmailSent(true);
      toast.success('Password reset email sent');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO
        title="Forgot Password – ParkYourVehicles"
        description="Reset your ParkYourVehicles account password. Enter your email to receive a secure password reset link."
        keywords="forgot password, reset password, ParkYourVehicles account"
        url="https://parking.slogsolutions.com/forgot-password"
        noIndex={true}
      />
    <div className="min-h-screen bg-gradient-to-b from-red-50 to-red-100 dark:from-slate-950 dark:to-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="bg-red-100 dark:bg-rose-950/40 p-3 rounded-full">
            <KeyRound className="h-8 w-8 text-red-600 dark:text-red-400" />
          </div>
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-white">
          {t('auth.resetPassword', 'Reset your password')}
        </h2>
        <p className="mt-2 text-center text-sm text-gray-600 dark:text-slate-400">
          {emailSent
            ? "We've got you covered"
            : t('auth.enterEmailReset', "Enter your email and we'll send you reset instructions")}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white dark:bg-slate-900 py-8 px-4 shadow-lg shadow-red-100/50 dark:shadow-none sm:rounded-xl sm:px-10 border border-red-100 dark:border-slate-800">
          {emailSent ? (
            <div className="text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 dark:bg-emerald-950/40 mb-4">
                <Mail className="h-6 w-6 text-green-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                {t('auth.checkYourEmail', 'Check your email')}
              </h3>
              <p className="text-sm text-gray-600 dark:text-slate-400 mb-6">
                We've sent you an email with instructions to reset your password.
                Please check your inbox.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:text-red-700 font-medium transition-colors duration-200"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                {t('auth.returnToLogin', 'Return to login')}
              </Link>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-700 dark:text-slate-300"
                >
                  {t('auth.emailLabel', 'Email address')}
                </label>
                <div className="mt-1 relative">
                  <input
                    id="email"
                    type="email"
                    className="appearance-none block w-full px-3 py-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg shadow-sm placeholder-gray-400 dark:placeholder-slate-500 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all duration-200"
                    {...register('email')}
                    placeholder={t('auth.emailPlaceholder', 'Enter your email address')}
                  />
                  <Mail className="absolute right-3 top-2.5 h-5 w-5 text-gray-400 dark:text-slate-500" />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs font-semibold text-red-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 transition-all duration-200"
                >
                  {loading ? t('auth.sendingInstructions', 'Sending reset link...') : t('auth.sendResetInstructions', 'Send reset link')}
                </button>
              </div>

              <div className="text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center text-sm text-red-600 hover:text-red-700 font-medium transition-colors duration-200"
                >
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  {t('auth.returnToLogin', 'Back to login')}
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
    </>
  );
}