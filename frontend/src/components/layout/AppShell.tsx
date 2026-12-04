'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../../lib/auth-context';
import { MobileMenuProvider } from '../../lib/mobile-menu-context';
import { Sidebar } from './Sidebar';
import { LoginPage } from '../auth/LoginPage';
import { Loader2, ShieldAlert, Clock, XCircle, RefreshCw, LogOut, Globe } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, pendingApproval, checkingApproval, recheckIpApproval, logout } = useAuth();

  // Automatically poll every 5 seconds while waiting for Mohit (Admin) approval
  useEffect(() => {
    if (!pendingApproval || pendingApproval.status !== 'PENDING') return;
    const timer = setInterval(() => {
      recheckIpApproval();
    }, 5000);
    return () => clearInterval(timer);
  }, [pendingApproval, recheckIpApproval]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-4">
        <div className="w-12 h-12 rounded-xl bg-orange-600 flex items-center justify-center font-black text-white text-xl tracking-wider mb-4 shadow-lg shadow-orange-600/30">
          AE
        </div>
        <div className="flex items-center gap-2 text-slate-300 text-xs font-semibold tracking-wider uppercase">
          <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />
          <span>Loading Ambica ERP...</span>
        </div>
      </div>
    );
  }

  if (pendingApproval) {
    const isRejected = pendingApproval.status === 'REJECTED';
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/95 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-white">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
                isRejected
                  ? 'bg-red-500/20 border border-red-500/40 text-red-400'
                  : 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
              }`}
            >
              {isRejected ? <XCircle className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                {isRejected ? 'Login IP Rejected' : 'Admin Approval Required'}
              </h1>
              <p className="text-xs text-slate-400">
                {isRejected
                  ? 'Admin blocked access from this network address.'
                  : 'Unrecognized IP detected for your account.'}
              </p>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
              isRejected
                ? 'bg-red-950/60 border-red-800/80 text-red-200'
                : 'bg-amber-950/60 border-amber-800/80 text-amber-200'
            }`}
          >
            {pendingApproval.message}
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Account</span>
              <span className="font-mono text-slate-200 truncate">{pendingApproval.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-slate-500" /> Requested IP
              </span>
              <span className="font-mono font-bold text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-700/60">
                {pendingApproval.requestedIp}
              </span>
            </div>
            {pendingApproval.knownIps.length > 0 && (
              <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-800/80">
                <span className="text-slate-400 flex-shrink-0">Approved IP(s)</span>
                <span className="font-mono text-slate-300 text-right break-all">
                  {pendingApproval.knownIps.join(', ')}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
              <span className="text-slate-400">Approval Status</span>
              <span
                className={`inline-flex items-center gap-1 font-bold uppercase text-[10px] px-2 py-0.5 rounded ${
                  isRejected
                    ? 'bg-red-900/70 text-red-200'
                    : 'bg-amber-900/70 text-amber-200'
                }`}
              >
                {!isRejected && <Clock className="w-3 h-3 animate-pulse" />}
                {pendingApproval.status}
              </span>
            </div>
          </div>

          {!isRejected && (
            <p className="text-[11px] text-slate-400 text-center">
              Ask <b className="text-slate-200">Mohit (Admin)</b> to approve your IP in{' '}
              <span className="text-slate-300 font-medium">Admin &amp; Audit Hub &rarr; Login IP Approvals</span>. This page checks automatically every 5 seconds.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={recheckIpApproval}
              disabled={checkingApproval}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-semibold rounded-lg text-xs transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingApproval ? 'animate-spin' : ''}`} />
              <span>{checkingApproval ? 'Checking...' : 'Check Approval Status'}</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-lg text-xs transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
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
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          {children}
        </div>
      </div>
    </MobileMenuProvider>
  );
}
