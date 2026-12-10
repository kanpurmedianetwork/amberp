'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../../lib/auth-context';
import { MobileMenuProvider } from '../../lib/mobile-menu-context';
import { initAnimatedFavicon } from '../../lib/animatedFavicon';
import { Sidebar } from './Sidebar';
import { LoginPage } from '../auth/LoginPage';
import { Loader2, ShieldAlert, Clock, XCircle, RefreshCw, LogOut } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    isLoading,
    pendingApproval,
    checkingApproval,
    inactivityWarningSec,
    staySignedIn,
    recheckIpApproval,
    logout,
  } = useAuth();

  useEffect(() => {
    return initAnimatedFavicon('/favicon.gif');
  }, []);

  // Automatically poll every 10 seconds while waiting for Admin approval
  useEffect(() => {
    if (!pendingApproval || pendingApproval.status !== 'PENDING') return;
    const timer = setInterval(() => {
      recheckIpApproval();
    }, 10000);
    return () => clearInterval(timer);
  }, [pendingApproval, recheckIpApproval]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center p-1.5 mb-3">
          <img
            src="/favicon.gif"
            alt="Ambica Engineers"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
          <Loader2 className="w-3.5 h-3.5 text-slate-600 animate-spin" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (pendingApproval) {
    const isRejected = pendingApproval.status === 'REJECTED';
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                isRejected
                  ? 'bg-red-50 border border-red-200 text-red-600'
                  : 'bg-amber-50 border border-amber-200 text-amber-600'
              }`}
            >
              {isRejected ? <XCircle className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900 tracking-tight">
                {isRejected ? 'Session access declined' : 'Workspace approval required'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isRejected
                  ? 'Your administrator declined access for this session.'
                  : 'Signing in from a new device or session requires administrator confirmation.'}
              </p>
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs leading-relaxed ${
              isRejected
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {pendingApproval.message}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Account</span>
              <span className="font-mono text-slate-900 truncate">{pendingApproval.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
              <span className="text-slate-500">Status</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold uppercase text-[10px] px-2 py-0.5 rounded border ${
                  isRejected
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {!isRejected && <Clock className="w-3 h-3 animate-pulse" />}
                {pendingApproval.status}
              </span>
            </div>
          </div>

          {!isRejected && (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Ask <b className="text-slate-700">Mohit (Admin)</b> to approve your sign-in request. Checking automatically every 5 seconds.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={recheckIpApproval}
              disabled={checkingApproval}
              className="flex-1 h-9 flex items-center justify-center gap-2 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-medium rounded-lg text-xs transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingApproval ? 'animate-spin' : ''}`} />
              <span>{checkingApproval ? 'Checking...' : 'Check status'}</span>
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="h-9 flex items-center justify-center gap-2 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-medium rounded-lg text-xs transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <MobileMenuProvider>
      <div className="flex min-h-[100dvh] w-full max-w-full bg-[#F8F9FB] overflow-x-clip">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 w-full">
          {inactivityWarningSec !== null && (
            <div className="bg-amber-600 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm z-40">
              <div className="flex items-center gap-2 font-medium">
                <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                <span>
                  Inactivity auto-lock in <b className="font-mono">{inactivityWarningSec}s</b> (180s idle limit).
                </span>
              </div>
              <button
                type="button"
                onClick={() => staySignedIn()}
                className="px-2.5 py-1 bg-white text-amber-800 hover:bg-amber-50 rounded font-semibold text-[11px] transition-colors"
              >
                Keep Session Active
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </MobileMenuProvider>
  );
}
