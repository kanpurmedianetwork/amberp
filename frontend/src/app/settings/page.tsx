'use client';

import React, { useState, useEffect } from 'react';
import {
  Database,
  Users,
  Shield,
  CheckCircle2,
  AlertCircle,
  Cloud,
  RefreshCw,
  FileText,
  Lock,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PRECONFIGURED_EMPLOYEES, useAuth } from '../../lib/auth-context';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

interface CompanyDbStatus {
  company: 'AMBICA_ENGINEERS' | 'AMBICA_PANELS';
  configured: boolean;
  connected: boolean;
  projectId: string | null;
  mode: 'admin' | 'client' | 'unconfigured';
  error?: string;
}

interface SystemStatus {
  storageMode: string;
  googleSheetsEnabled: boolean;
  excelExportsEnabled: boolean;
  documentFormat: string;
  databases: {
    AMBICA_ENGINEERS: CompanyDbStatus;
    AMBICA_PANELS: CompanyDbStatus;
  };
  r2Configured: boolean;
  r2BucketName: string | null;
}

export default function SettingsPage() {
  const { canAccessPanels } = useAuth();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/settings/status`);
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch (e) {
      console.warn('Failed to load system status:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const aeDb = status?.databases?.AMBICA_ENGINEERS;
  const apDb = status?.databases?.AMBICA_PANELS;

  return (
    <div>
      <Header
        title="System Configuration & Dual-Database Status"
        subtitle="Dedicated per-company Cloud Firestore databases, PDF document engine, and employee access directory"
      />

      <main className="p-6 space-y-6 max-w-5xl">
        {/* Dual Separate Company Databases Card */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Strict Per-Company Database Isolation (Zero Google Sheets)
              </h2>
            </div>
            <button
              onClick={fetchStatus}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          </div>

          <div className={`grid grid-cols-1 ${canAccessPanels ? 'md:grid-cols-2' : ''} gap-4 text-xs`}>
            {/* Ambica Engineers DB */}
            <div className="p-4 bg-orange-50/40 border border-orange-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">1. Ambica Engineers & Lubricants</span>
                {aeDb?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
                    <AlertCircle className="w-3.5 h-3.5" /> Disconnected
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600 space-y-1">
                <div>
                  Firebase Project: <span className="font-mono font-bold text-slate-900">{aeDb?.projectId || 'erp0120'}</span>
                </div>
                <div>
                  Auth Mode: <span className="font-mono uppercase text-slate-700">{aeDb?.mode || 'checking...'}</span>
                </div>
                <div className="text-emerald-700 font-medium flex items-center gap-1 pt-1">
                  <Lock className="w-3 h-3" /> Stores only Ambica Engineers records
                </div>
              </div>
            </div>

            {/* Ambica Panels DB (Only visible to Panels-authorized admin) */}
            {canAccessPanels && (
              <div className="p-4 bg-indigo-50/40 border border-indigo-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">2. Ambica Panels (India) Pvt. Ltd.</span>
                  {apDb?.connected ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      <AlertCircle className="w-3.5 h-3.5" /> Setup Required
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-600 space-y-1">
                  <div>
                    Firebase Project:{' '}
                    <span className="font-mono font-bold text-slate-900">
                      {apDb?.projectId || 'Not configured yet'}
                    </span>
                  </div>
                  <div>
                    Auth Mode: <span className="font-mono uppercase text-slate-700">{apDb?.mode || 'unconfigured'}</span>
                  </div>
                  <div className="text-indigo-700 font-medium flex items-center gap-1 pt-1">
                    <Shield className="w-3 h-3" /> Completely isolated from Ambica Engineers DB
                  </div>
                </div>
              </div>
            )}
          </div>

          {canAccessPanels && apDb && !apDb.configured && (
            <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-lg text-xs space-y-2">
              <div className="font-bold text-amber-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-700" />
                <span>Connect Your Second Firebase Project for Ambica Panels</span>
              </div>
              <p className="text-amber-800 text-[11px] leading-relaxed">
                To enforce strict separation, Ambica Panels never reads from or writes to <code className="font-mono">erp0120</code>.
                Create a second Firebase project in Firebase Console, add these keys to{' '}
                <code className="font-mono bg-white px-1 py-0.5 rounded border border-amber-200">backend/.env</code>, and run{' '}
                <code className="font-mono bg-white px-1 py-0.5 rounded border border-amber-200">npm run migrate:panels</code>:
              </p>
              <div className="p-3 bg-white rounded border border-amber-200 font-mono text-[10px] text-slate-800 space-y-0.5">
                <div>PANELS_FIREBASE_PROJECT_ID=your-panels-project-id</div>
                <div>PANELS_FIREBASE_API_KEY=...</div>
                <div>PANELS_FIREBASE_AUTH_DOMAIN=your-panels-project-id.firebaseapp.com</div>
                <div>PANELS_FIREBASE_STORAGE_BUCKET=your-panels-project-id.firebasestorage.app</div>
                <div>PANELS_FIREBASE_MESSAGING_SENDER_ID=...</div>
                <div>PANELS_FIREBASE_APP_ID=...</div>
                <div>PANELS_FIREBASE_AUTH_EMAIL=... (or PANELS_FIREBASE_SERVICE_ACCOUNT_JSON)</div>
                <div>PANELS_FIREBASE_AUTH_PASSWORD=...</div>
              </div>
            </div>
          )}
        </div>

        {/* Document & Storage Configuration */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText className="w-5 h-5 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">Document Engine & Object Storage</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-slate-500 font-semibold mb-1">Generated Document Format</div>
              <div className="font-bold text-slate-900">PDF & HTML Letterhead Engine</div>
              <div className="text-[10px] text-emerald-700 mt-1 flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Google Sheets & Excel exports permanently disabled</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-slate-600" />
                <span>Cloudflare R2 PDF Storage</span>
              </div>
              <div className="font-mono font-bold text-slate-900">
                {status?.r2Configured ? `Connected (${status.r2BucketName})` : 'Dynamic On-Demand PDF Fallback'}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {status?.r2Configured
                  ? 'Generated PDFs are archived to company-prefixed R2 keys.'
                  : 'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in backend/.env to archive PDFs on R2.'}
              </div>
            </div>
          </div>
        </div>

        {/* Authorized Employee Directory */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Users className="w-5 h-5 text-orange-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Authorized Employee Allowlist ({PRECONFIGURED_EMPLOYEES.length} Accounts)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Employee Name</th>
                  <th className="px-4 py-2.5">Account Email</th>
                  <th className="px-4 py-2.5">System Role</th>
                  <th className="px-4 py-2.5">Company Access</th>
                  <th className="px-4 py-2.5">Permissions & Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PRECONFIGURED_EMPLOYEES.map((emp) => {
                  const hasPanelsAccess = emp.allowedCompanies.includes('AMBICA_PANELS');
                  return (
                    <tr key={emp.email} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-semibold text-slate-900">{emp.name}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{emp.email}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase border ${
                            emp.role === 'ADMIN'
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : emp.role === 'SALES'
                              ? 'bg-blue-100 text-blue-800 border-blue-300'
                              : emp.role === 'OPERATIONS'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-slate-100 text-slate-800 border-slate-300'
                          }`}
                        >
                          {emp.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase border ${
                            hasPanelsAccess
                              ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                              : 'bg-orange-50 text-orange-800 border-orange-200'
                          }`}
                        >
                          {hasPanelsAccess ? 'Engineers & Panels' : 'Engineers Only'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{emp.description}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
