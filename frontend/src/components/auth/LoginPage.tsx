'use client';

import React, { useState } from 'react';
import { Lock, Mail, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../lib/firebase';

export function LoginPage() {
  const { loginWithEmailPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSent(false);
    setLoading(true);

    try {
      await loginWithEmailPassword(email.trim(), password);
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
        setError('Incorrect email or password. Verify your credentials or use Forgot password.');
      } else if (err.code === 'auth/user-not-found') {
        setError('No workspace account matches this email address.');
      } else if (err.code === 'auth/too-many-requests') {
        setError('Too many failed sign-in attempts. Wait a moment before trying again.');
      } else {
        setError(err.message || 'Unable to sign in. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setError('Enter your work email first to receive a password reset link.');
      return;
    }
    setError('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || 'Could not send password reset email.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Enterprise Context Column */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#111318] text-slate-300 flex-col justify-between p-12 border-r border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center shadow-xs flex-shrink-0">
              <img
                src="/favicon.gif"
                alt="Ambica Engineers"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="text-sm font-semibold text-white tracking-tight">Ambica Group</div>
              <div className="text-[11px] text-slate-400">Sales &amp; Operations Portal</div>
            </div>
          </div>

          <div className="mt-16 space-y-4 max-w-sm">
            <h1 className="text-2xl font-semibold text-white tracking-tight leading-snug">
              Unified sales pipeline, quotation &amp; dispatch workspace.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Manage customer profiles, enquiries, revisions, sales orders, and proforma invoices in one place.
            </p>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 max-w-sm">
          <div className="text-[11px] text-slate-500">
            Ambica Engineers &amp; Lubricants Ltd. &bull; Noida, India
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="flex-1 lg:col-span-7 flex flex-col justify-center items-center p-5 sm:p-8">
        <div className="w-full max-w-[400px]">
          {/* Mobile Brand Mark */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 p-1 flex items-center justify-center shadow-xs flex-shrink-0">
              <img
                src="/favicon.gif"
                alt="Ambica Engineers"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">Ambica Group ERP</div>
              <div className="text-[11px] text-slate-500">Operations &amp; Sales Workspace</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-6 sm:p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Sign in</h2>
              <p className="text-xs text-slate-500 mt-1">
                Use your authorized Ambica work email and password.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-800 text-xs">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {resetSent && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2 text-emerald-800 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>Password reset link sent to your work email.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Work email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@ambicaengineers.in"
                    className="w-full h-9 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-9 pl-9 pr-9 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-9 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 font-medium text-white text-xs rounded-lg transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Continue</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
