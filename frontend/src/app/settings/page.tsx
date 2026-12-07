'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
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
  UserCheck,
  Building2,
  KeyRound,
  Mail,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Header } from '../../components/layout/Header';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';
import { apiRequest } from '../../lib/api';
import { auth } from '../../lib/firebase';
import { CompanyEntity, UserProfile } from '../../types';

interface CompanyDbStatus {
  company: CompanyEntity;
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
  const {
    user,
    isAdmin,
    canAccessPanels,
    canManageCustomers,
    canManageProducts,
    canCreateEnquiry,
    canGenerateQuotation,
    canConvertOrder,
    canGeneratePI,
  } = useAuth();
  const { companyProfile } = useCompany();

  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');

  const fetchAdminSettings = async (forceRefresh = false) => {
    if (!isAdmin) return;
    setLoading(true);
    const reqInit: RequestInit = forceRefresh ? { cache: 'no-store' } : {};
    try {
      const [statusData, usersData] = await Promise.all([
        apiRequest<SystemStatus>('/settings/status', reqInit),
        apiRequest<{ users: UserProfile[] }>('/auth/users', reqInit).catch(() => ({ users: [] })),
      ]);
      setStatus(statusData);
      if (usersData.users) {
        setDirectoryUsers(usersData.users);
      }
    } catch (e) {
      console.warn('Failed to load admin system settings:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchAdminSettings();
    }
  }, [isAdmin]);

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setResetLoading(true);
    setResetMessage('');
    setResetError('');
    try {
      await sendPasswordResetEmail(auth, user.email);
      setResetMessage(`Password reset link sent to ${user.email}. Check your inbox to set a new password.`);
    } catch (err: any) {
      setResetError(err.message || 'Could not send password reset email.');
    } finally {
      setResetLoading(false);
    }
  };

  const aeDb = status?.databases?.AMBICA_ENGINEERS;
  const apDb = status?.databases?.AMBICA_PANELS;

  const permissions = [
    { label: 'View Dashboard, Orders & Documents', allowed: true },
    { label: 'Create / Edit Customers', allowed: canManageCustomers },
    { label: 'Create & Edit Enquiries', allowed: canCreateEnquiry },
    { label: 'Generate Quotations', allowed: canGenerateQuotation },
    { label: 'Convert Enquiries to Sales Orders', allowed: canConvertOrder },
    { label: 'Generate Proforma Invoices (PI)', allowed: canGeneratePI },
    { label: 'Manage Product Catalog', allowed: canManageProducts },
  ];

  return (
    <div>
      <Header
        title={isAdmin ? 'System Configuration & Settings' : 'Account & Workspace Settings'}
        subtitle={
          isAdmin
            ? 'Account preferences, per-company Cloud Firestore status, PDF engine, and employee access directory'
            : 'Your profile details, active permissions, password settings, and company letterhead defaults'
        }
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-5xl">
        {/* Generic Section 1: My Profile & Permissions */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-orange-600" />
              <h2 className="text-sm font-bold text-slate-900">My Profile & Access Permissions</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold uppercase bg-slate-100 text-slate-800 border border-slate-200">
              {user?.role || 'VIEWER'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div>
                <div className="text-[11px] text-slate-500">Full Name</div>
                <div className="font-bold text-slate-900 text-sm">{user?.name || 'Employee'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Signed-In Work Email</div>
                <div className="font-mono text-slate-800">{user?.email || '-'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Workspace Scope</div>
                <div className="font-semibold text-slate-800">
                  {canAccessPanels ? 'Ambica Engineers & Ambica Panels' : 'Ambica Engineers Only'}
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Active Role Capabilities
              </div>
              {permissions.map((perm) => (
                <div key={perm.label} className="flex items-center justify-between text-[11px]">
                  <span className={perm.allowed ? 'text-slate-800 font-medium' : 'text-slate-400'}>
                    {perm.label}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                      perm.allowed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {perm.allowed ? 'Allowed' : 'Restricted'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Generic Section 2: Security & Password Management */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <KeyRound className="w-5 h-5 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900">Account Security & Password</h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-slate-800">Update Your Login Password</div>
              <p className="text-[11px] text-slate-500">
                Receive a secure password reset link at <span className="font-mono text-slate-700">{user?.email}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={resetLoading || !user?.email}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-md font-semibold text-xs transition-colors flex-shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{resetLoading ? 'Sending Link...' : 'Send Password Reset Email'}</span>
            </button>
          </div>

          {resetMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{resetMessage}</span>
            </div>
          )}

          {resetError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span>{resetError}</span>
            </div>
          )}
        </div>

        {/* Generic Section 3: Company Profile & Document Defaults */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-5 h-5 text-orange-600" />
            <h2 className="text-sm font-bold text-slate-900">Company Information & Document Defaults</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div>
                <span className="text-slate-500">Registered Entity:</span>{' '}
                <span className="font-bold text-slate-900">{companyProfile.fullName}</span>
              </div>
              <div>
                <span className="text-slate-500">GSTIN:</span>{' '}
                <span className="font-mono font-semibold text-slate-800">{companyProfile.gstin}</span>
              </div>
              <div>
                <span className="text-slate-500">Contact Email / Phone:</span>{' '}
                <span className="text-slate-800">
                  {companyProfile.email} &bull; {companyProfile.phone}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Registered Office:</span>{' '}
                <span className="text-slate-700">{companyProfile.address}</span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Active Document Series & Format
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-700">
                <div>Enquiry: <b>{companyProfile.prefixes.enquiry}</b></div>
                <div>Quotation: <b>{companyProfile.prefixes.quotation}</b></div>
                <div>Order: <b>{companyProfile.prefixes.order}</b></div>
                <div>PI: <b>{companyProfile.prefixes.pi}</b></div>
              </div>
              <div className="text-[11px] text-slate-500 pt-1">
                Standard format: Print-ready PDF & HTML letterhead
              </div>
            </div>
          </div>
        </div>

        {/* ADMIN-ONLY SECTIONS (Mohit's Executive Account Only) */}
        {isAdmin && (
          <>
            {/* Dual Separate Company Databases Card */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Strict Per-Company Database Isolation (Admin Only)
                  </h2>
                </div>
                <button
                  onClick={() => fetchAdminSettings(true)}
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

                {/* Ambica Panels DB */}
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
            </div>

            {/* Document & Storage Configuration (Admin Only) */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileText className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">Document Engine & Object Storage (Admin Only)</h2>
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
                      : 'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in env to archive PDFs on R2.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Authorized Employee Directory (Admin Only) */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-orange-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Authorized Employee Allowlist ({directoryUsers.length} Accounts — Admin Only)
                  </h2>
                </div>
                <Link
                  href="/admin?tab=access"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Edit Roles &amp; Company Access</span>
                </Link>
              </div>

              <div className="overflow-auto max-h-[65dvh] w-full">
                <table className="w-full text-xs text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Employee Name</th>
                      <th className="px-4 py-2.5">Account Email</th>
                      <th className="px-4 py-2.5">System Role</th>
                      <th className="px-4 py-2.5">Company Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {directoryUsers.map((emp) => {
                      const hasPanelsAccess = emp.allowedCompanies?.includes('AMBICA_PANELS');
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
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
