'use client';

import React, { useState, useEffect } from 'react';
import { Lock, Mail, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, ApiError } from '../../lib/api';

function formatCooldown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export function LoginPage() {
  const { loginWithEmailPassword, sessionNotice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setTimeout(() => setCooldownSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSec > 0) return;
    setError('');
    setResetSent('');
    setLoading(true);

    try {
      await loginWithEmailPassword(email.trim(), password);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 429) {
        const retrySec = Number(err.data?.retryAfterSec) || 60;
        setCooldownSec(retrySec);
        setError(err.message || 'Too many unsuccessful login attempts. Access is temporarily locked.');
      } else {
        setError(err.message || 'Invalid email or password. Please verify your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (cooldownSec > 0) return;
    if (!email.trim()) {
      setError('Enter your work email first to receive a password reset link.');
      return;
    }
    setError('');
    setResetSent('');
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setResetSent(res.message || 'If an authorized workspace account matches this email, a password reset link has been sent.');
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 429) {
        const retrySec = Number(err.data?.retryAfterSec) || 60;
        setCooldownSec(retrySec);
      }
      setError(err.message || 'Unable to process password reset request right now.');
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

            {sessionNotice && !error && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-amber-900 text-xs">
                <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {cooldownSec > 0 && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-amber-900 text-xs">
                <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Login temporarily locked</div>
                  <div className="text-[11px] text-amber-800 mt-0.5">
                    Security limit active. Try again in <span className="font-mono font-bold">{formatCooldown(cooldownSec)}</span>.
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-800 text-xs">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {resetSent && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2 text-emerald-800 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{resetSent}</span>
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
                disabled={loading || cooldownSec > 0}
                className="w-full h-9 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 font-medium text-white text-xs rounded-lg transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : cooldownSec > 0 ? (
                  <span>Locked ({formatCooldown(cooldownSec)})</span>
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
