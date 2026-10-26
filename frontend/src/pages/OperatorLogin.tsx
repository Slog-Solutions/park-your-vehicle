import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, UserCog } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { firstAllowedPage } from '../utils/operatorAccess';

export default function OperatorLogin() {
  const { operatorLogin, user } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if ((user as any)?.role === 'operator') {
      navigate(`/dashboard?page=${firstAllowedPage(user)}`, { replace: true });
    }
  }, [user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const u = await operatorLogin(username.trim(), password);
      toast.success(`Welcome, ${u.name}`);
      navigate(`/dashboard?page=${firstAllowedPage(u)}`, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Could not sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4 py-10">
      <div className="w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="h-12 w-12 rounded-full bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center mb-3">
            <UserCog className="h-6 w-6 text-teal-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Operator sign in</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Use the username and password your seller gave you.</p>
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">{error}</div>}

          <div>
            <label htmlFor="op-username" className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Username</label>
            <input
              id="op-username"
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoCapitalize="none"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="op-password" className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Password</label>
            <div className="relative">
              <input
                id="op-password"
                type={show ? 'text' : 'password'}
                className="w-full px-3 py-2.5 pr-11 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-500">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 transition-colors"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
          </button>
        </form>

        <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-5">
          Forgot your password? Ask your seller to reset it.
          <br />
          Not an operator? <Link to="/login" className="font-semibold text-teal-600 hover:underline">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}
