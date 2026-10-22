import React, { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'react-toastify';
import { authService } from '../services/auth.service';
import { useAuth } from '../context/AuthContext';

// Shown (instead of the dashboard) while an operator still has a temporary password.
export default function OperatorChangePassword() {
  const { applyOperatorToken, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const strong = next.length >= 8 && /[A-Za-z]/.test(next) && /\d/.test(next);
  const matches = next === confirm;
  const different = next !== current;
  const valid = !!current && strong && matches && different;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setLoading(true);
    setError('');
    try {
      const res: any = await authService.operatorChangePassword(current, next);
      await applyOperatorToken(res.token);
      toast.success('Password updated');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not change password');
    } finally {
      setLoading(false);
    }
  };

  const cls = 'w-full px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 sm:p-8 space-y-4" noValidate>
        <div className="text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center mb-3">
            <ShieldCheck className="h-6 w-6 text-teal-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Set your own password</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">You're using a temporary password. Choose a new one to continue.</p>
        </div>

        {error && <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">{error}</div>}

        <div>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Temporary password</label>
          <input type="password" className={cls} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" autoFocus />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">New password</label>
          <input type="password" className={cls} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          <p className={`text-xs mt-1 ${next && !strong ? 'text-red-600' : 'text-gray-500 dark:text-gray-400'}`}>At least 8 characters, with a letter and a number.</p>
          {next && !different && <p className="text-xs text-red-600 mt-1">Must be different from the temporary password.</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Confirm new password</label>
          <input type="password" className={cls} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          {confirm && !matches && <p className="text-xs text-red-600 mt-1">Passwords don't match.</p>}
        </div>

        <button type="submit" disabled={!valid || loading}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} Save and continue
        </button>
        <button type="button" onClick={() => logout?.()} className="w-full text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
          Sign out
        </button>
      </form>
    </div>
  );
}
