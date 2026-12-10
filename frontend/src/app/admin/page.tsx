'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Download,
  AlertTriangle,
  FileJson,
  FileText,
  Search,
  RefreshCw,
  Globe,
  Clock,
  Lock,
  User,
  CheckCircle,
  Activity,
  ShieldAlert,
  XCircle,
  Trash2,
  Users,
  Save,
  Building2,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';
import { apiRequest, API_BASE } from '../../lib/api';
import {
  ExportLogEntry,
  LoginLogEntry,
  EditLogEntry,
  AuditStats,
  CompanyEntity,
  IpApprovalRequest,
  TrustedIpRecord,
  ManagedUserAccess,
  LoginSecurityRecord,
  UserRole,
} from '../../types';

export default function AdminAuditPage() {
  const { user, token, isLoading } = useAuth();
  const { activeCompany } = useCompany();
  const isAdmin = user?.role === 'ADMIN';

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [activeTab, setActiveTab] = useState<'access' | 'export' | 'exportHistory' | 'logins' | 'edits' | 'ipApprovals'>('export');
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [exportLogs, setExportLogs] = useState<ExportLogEntry[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLogEntry[]>([]);
  const [editLogs, setEditLogs] = useState<EditLogEntry[]>([]);
  const [ipApprovals, setIpApprovals] = useState<IpApprovalRequest[]>([]);
  const [trustedIps, setTrustedIps] = useState<TrustedIpRecord[]>([]);
  const [pendingIpCount, setPendingIpCount] = useState(0);
  const [securityLimits, setSecurityLimits] = useState<LoginSecurityRecord[]>([]);
  const [activeLockCount, setActiveLockCount] = useState(0);
  const [managedUsers, setManagedUsers] = useState<ManagedUserAccess[]>([]);
  const [accessDrafts, setAccessDrafts] = useState<Record<string, { role: UserRole; allowedCompanies: CompanyEntity[] }>>({});
  const [savingUserEmail, setSavingUserEmail] = useState<string | null>(null);
  const [accessNotice, setAccessNotice] = useState('');
  const [accessError, setAccessError] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState('');

  // Support deep links like /admin?tab=access or /admin?tab=ipApprovals
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'access' ||
      tabParam === 'export' ||
      tabParam === 'exportHistory' ||
      tabParam === 'logins' ||
      tabParam === 'edits' ||
      tabParam === 'ipApprovals'
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [editSearch, setEditSearch] = useState('');
  const [editEntityFilter, setEditEntityFilter] = useState('ALL');
  const [ipChangeOnly, setIpChangeOnly] = useState(false);

  // Sync tab selection with global header company switch
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchAuditData = async (forceRefresh = false) => {
    if (!isAdmin) return;
    setLoading(true);
    const reqInit: RequestInit = forceRefresh ? { cache: 'no-store' } : {};
    try {
      const compParam = selectedCompany !== 'ALL' ? `?company=${selectedCompany}` : '';
      const [statsRes, exportsRes, loginsRes, editsRes, approvalsRes, usersRes, limitsRes] = await Promise.allSettled([
        apiRequest<{ stats: AuditStats }>(`/admin/audit/stats${compParam}`, reqInit),
        apiRequest<{ logs: ExportLogEntry[] }>(`/admin/audit/exports${compParam}`, reqInit),
        apiRequest<{ logs: LoginLogEntry[] }>(`/admin/audit/logins${compParam}`, reqInit),
        apiRequest<{ logs: EditLogEntry[] }>(`/admin/audit/edits${compParam}`, reqInit),
        apiRequest<{ approvals: IpApprovalRequest[]; trustedIps: TrustedIpRecord[]; pendingCount: number }>('/admin/ip-approvals', reqInit),
        apiRequest<{ users: ManagedUserAccess[] }>('/admin/users', reqInit),
        apiRequest<{ limits: LoginSecurityRecord[]; activeLockCount: number }>('/admin/security/limits', reqInit),
      ]);

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.stats);
      }
      if (exportsRes.status === 'fulfilled') {
        setExportLogs(exportsRes.value.logs || []);
      }
      if (loginsRes.status === 'fulfilled') {
        setLoginLogs(loginsRes.value.logs || []);
      }
      if (editsRes.status === 'fulfilled') {
        setEditLogs(editsRes.value.logs || []);
      }
      if (approvalsRes.status === 'fulfilled') {
        setIpApprovals(approvalsRes.value.approvals || []);
        setTrustedIps(approvalsRes.value.trustedIps || []);
        setPendingIpCount(approvalsRes.value.pendingCount || 0);
      }
      if (limitsRes.status === 'fulfilled') {
        setSecurityLimits(limitsRes.value.limits || []);
        setActiveLockCount(limitsRes.value.activeLockCount || 0);
      }
      if (usersRes.status === 'fulfilled') {
        const usersList: ManagedUserAccess[] = usersRes.value.users || [];
        setManagedUsers(usersList);
        const initialDrafts: Record<string, { role: UserRole; allowedCompanies: CompanyEntity[] }> = {};
        for (const u of usersList) {
          initialDrafts[u.email] = {
            role: u.role,
            allowedCompanies: [...(u.allowedCompanies || ['AMBICA_ENGINEERS'])],
          };
        }
        setAccessDrafts(initialDrafts);
      }
    } catch (err) {
      console.warn('Failed to load audit data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchAuditData();
    }
  }, [isAdmin, token, selectedCompany]);

  const handleDraftRoleChange = (email: string, role: UserRole) => {
    setAccessNotice('');
    setAccessError('');
    setAccessDrafts((prev) => {
      const current = prev[email] || { role: 'VIEWER', allowedCompanies: ['AMBICA_ENGINEERS'] };
      return {
        ...prev,
        [email]: { ...current, role },
      };
    });
  };

  const handleToggleCompanyAccess = (email: string, company: CompanyEntity) => {
    setAccessNotice('');
    setAccessError('');
    setAccessDrafts((prev) => {
      const current = prev[email] || { role: 'VIEWER', allowedCompanies: ['AMBICA_ENGINEERS'] };
      const exists = current.allowedCompanies.includes(company);
      const nextCompanies = exists
        ? current.allowedCompanies.filter((c) => c !== company)
        : [...current.allowedCompanies, company];

      if (nextCompanies.length === 0) {
        setAccessError('Each employee must retain access to at least one company workspace.');
        return prev;
      }

      return {
        ...prev,
        [email]: { ...current, allowedCompanies: nextCompanies },
      };
    });
  };

  const handleSaveUserAccess = async (emp: ManagedUserAccess) => {
    const draft = accessDrafts[emp.email];
    if (!draft) return;

    setSavingUserEmail(emp.email);
    setAccessNotice('');
    setAccessError('');
    try {
      const res = await apiRequest<{ user: ManagedUserAccess; message: string }>('/admin/users/access', {
        method: 'PUT',
        body: JSON.stringify({
          email: emp.email,
          role: draft.role,
          allowedCompanies: draft.allowedCompanies,
        }),
      });
      setAccessNotice(res.message);
      await fetchAuditData(true);
    } catch (err: any) {
      setAccessError(err.message || 'Failed to update employee access level.');
    } finally {
      setSavingUserEmail(null);
    }
  };

  const handleApprovalDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setActionBusyId(id);
    setApprovalNotice('');
    try {
      const res = await apiRequest<{ message: string }>(`/admin/ip-approvals/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setApprovalNotice(res.message);
      await fetchAuditData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to resolve IP approval.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRevokeIp = async (email: string, ip: string) => {
    setActionBusyId(`${email}:${ip}`);
    setApprovalNotice('');
    try {
      const res = await apiRequest<{ message: string }>('/admin/trusted-ips/revoke', {
        method: 'POST',
        body: JSON.stringify({ email, ip }),
      });
      setApprovalNotice(res.message);
      await fetchAuditData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to revoke IP.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUnlockSecurityLimit = async (id: string) => {
    setActionBusyId(id);
    try {
      await apiRequest<{ message: string }>('/admin/security/unlock', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      await fetchAuditData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to clear login lockout.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownload = async (url: string, defaultFilename: string, typeKey: string) => {
    setDownloading(typeKey);
    try {
      const activeToken = token || (typeof window !== 'undefined' ? localStorage.getItem('ambica_token') : null);
      const headers: Record<string, string> = {};
      let fetchUrl = url;

      if (selectedCompany !== 'ALL') {
        const sep = fetchUrl.includes('?') ? '&' : '?';
        fetchUrl = `${fetchUrl}${sep}company=${selectedCompany}`;
      }

      if (activeToken) {
        headers['Authorization'] = `Bearer ${activeToken}`;
      }

      const res = await fetch(fetchUrl, { headers });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Download failed with status ${res.status}`);
      }

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;

      // Dynamic entity naming for file
      let finalName = defaultFilename;
      if (selectedCompany === 'AMBICA_PANELS') {
        finalName = defaultFilename.replace('Ambica_Engineers_', 'Ambica_Panels_').replace('Ambica_', 'Ambica_Panels_');
      } else if (selectedCompany === 'AMBICA_ENGINEERS') {
        finalName = defaultFilename.replace('Ambica_', 'Ambica_Engineers_');
      }

      a.download = finalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);

      // Refresh audit logs to reflect new export event
      setTimeout(() => fetchAuditData(true), 600);
    } catch (err: any) {
      alert(`Export Error: ${err.message}`);
    } finally {
      setDownloading(null);
    }
  };

  if (isLoading) {
    return (
      <div>
        <Header title="Security & Audit Hub" subtitle="Verifying administrator credentials..." />
        <main className="p-12 max-w-xl mx-auto mt-12 bg-white rounded-lg border border-slate-200 shadow-sm text-center space-y-4">
          <RefreshCw className="w-8 h-8 text-orange-600 animate-spin mx-auto" />
          <h2 className="text-sm font-semibold text-slate-800">Authenticating Session</h2>
          <p className="text-xs text-slate-500">
            Validating employee credentials and administrative RBAC authorizations...
          </p>
        </main>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div>
        <Header title="Access Restricted" subtitle="Security & Audit Hub requires Administrator credentials" />
        <main className="p-8 max-w-xl mx-auto mt-12 bg-white rounded-lg border border-red-200 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Administrator Access Required</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            The Master Database Export Center, IP Anomaly Logs, and Audit Trail are restricted strictly to Executive
            Leadership.
          </p>
          <div className="text-[11px] text-slate-400 font-mono bg-slate-50 p-2.5 rounded border border-slate-200">
            Your current logged in account ({user?.email || 'Guest'}) has role: <b>{user?.role || 'NONE'}</b>.
          </div>
        </main>
      </div>
    );
  }

  const isPanels = selectedCompany === 'AMBICA_PANELS';
  const companyLabel =
    selectedCompany === 'ALL'
      ? 'Consolidated Master'
      : isPanels
      ? 'Ambica Panels'
      : 'Ambica Engineers';

  const filteredLoginLogs = ipChangeOnly ? loginLogs.filter((l) => l.ipChanged) : loginLogs;

  const filteredEditLogs = editLogs.filter((l) => {
    if (editEntityFilter !== 'ALL' && l.entityType.toUpperCase() !== editEntityFilter.toUpperCase()) {
      return false;
    }
    if (editSearch.trim()) {
      const q = editSearch.toLowerCase().trim();
      return (
        l.entityId.toLowerCase().includes(q) ||
        l.userName.toLowerCase().includes(q) ||
        l.userEmail.toLowerCase().includes(q) ||
        l.ipAddress.includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div>
      <Header
        title="Admin Security, Audit & Master Export Center"
        subtitle="Download entire ERP database, review export history, monitor login IP changes, and audit all data edits"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Pending IP Approval Alert Banner */}
        {pendingIpCount > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-100 text-red-700 flex items-center justify-center flex-shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-red-900">
                  {pendingIpCount} Pending Login IP Approval{pendingIpCount > 1 ? 's' : ''} Waiting
                </div>
                <p className="text-[11px] text-red-700">
                  Staff member(s) signed in from an unrecognized IP address and are blocked until you approve.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('ipApprovals')}
              className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-bold shadow-sm whitespace-nowrap"
            >
              Review IP Requests ({pendingIpCount})
            </button>
          </div>
        )}

        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: stats?.totalExports,
              AMBICA_ENGINEERS: selectedCompany === 'AMBICA_ENGINEERS' ? stats?.totalExports : undefined,
              AMBICA_PANELS: selectedCompany === 'AMBICA_PANELS' ? stats?.totalExports : undefined,
            }}
          />

          <div className="text-xs text-slate-500 font-medium">
            Active Workspace Scope:{' '}
            <span className="font-bold text-slate-800">
              {selectedCompany === 'ALL'
                ? 'All Companies Consolidated'
                : isPanels
                ? 'Ambica Panels (India) Pvt. Ltd.'
                : 'Ambica Engineers & Lubricants Ltd.'}
            </span>
          </div>
        </div>

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Master Exports</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{stats?.totalExports ?? exportLogs.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">JSON & CSV Backups</div>
            </div>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isPanels ? 'bg-indigo-100 text-indigo-600' : 'bg-orange-100 text-orange-600'}`}>
              <Download className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Logins</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{stats?.totalLogins ?? loginLogs.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Tracked with Client IP</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">IP Change Alerts</div>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {stats?.ipChangesCount ?? loginLogs.filter((l) => l.ipChanged).length}
              </div>
              <div className="text-[10px] text-amber-600 font-medium mt-0.5">Logins from New IPs</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">System Edits</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{stats?.totalEdits ?? editLogs.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Logged with User IP & Time</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 pt-2 rounded-t-lg shadow-sm overflow-x-auto whitespace-nowrap">
          <button
            onClick={() => setActiveTab('access')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'access'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Access Control ({managedUsers.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('ipApprovals')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'ipApprovals'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Login IP Approvals</span>
            {pendingIpCount > 0 && (
              <span className="bg-red-600 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black animate-pulse">
                {pendingIpCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('export')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'export'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Download {companyLabel} Data</span>
          </button>

          <button
            onClick={() => setActiveTab('exportHistory')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'exportHistory'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Export History ({exportLogs.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('logins')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'logins'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Login IP Tracking ({loginLogs.length})</span>
            {activeLockCount > 0 && (
              <span className="bg-red-100 text-red-800 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                {activeLockCount} Blocked
              </span>
            )}
            {stats && stats.ipChangesCount > 0 && (
              <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                {stats.ipChangesCount} Alerts
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('edits')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 flex-shrink-0 ${
              activeTab === 'edits'
                ? isPanels ? 'border-indigo-600 text-indigo-600' : 'border-orange-600 text-orange-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Edits via IP Audit ({editLogs.length})</span>
          </button>

          <div className="ml-auto pb-2 pl-2 flex-shrink-0">
            <button
              onClick={() => fetchAuditData(true)}
              disabled={loading}
              className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* TAB: ACCESS CONTROL & ROLE MANAGEMENT */}
        {activeTab === 'access' && (
          <div className="space-y-4">
            {accessNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{accessNotice}</span>
              </div>
            )}
            {accessError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{accessError}</span>
              </div>
            )}

            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Team Role &amp; Company Workspace Permissions
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Update an employee&apos;s ERP role or toggle Ambica Engineers / Ambica Panels access. Changes take effect immediately on their next request.
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 self-start sm:self-center">
                  Admin Control · Audited
                </span>
              </div>

              <div className="overflow-auto max-h-[65dvh] w-full">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Role / Access Level</th>
                      <th className="px-4 py-3">Allowed Companies</th>
                      <th className="px-4 py-3">Last Updated</th>
                      <th className="px-4 py-3 text-right">Save Changes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {managedUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400 text-xs">
                          Loading employee directory...
                        </td>
                      </tr>
                    ) : (
                      managedUsers.map((emp) => {
                        const draft = accessDrafts[emp.email] || {
                          role: emp.role,
                          allowedCompanies: emp.allowedCompanies,
                        };
                        const isLockedPrimary = Boolean(emp.isPrimaryAdmin);
                        const companiesChanged =
                          [...draft.allowedCompanies].sort().join(',') !==
                          [...(emp.allowedCompanies || [])].sort().join(',');
                        const isDirty = draft.role !== emp.role || companiesChanged;
                        const isSaving = savingUserEmail === emp.email;

                        return (
                          <tr key={emp.email} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{emp.name}</span>
                                {isLockedPrimary && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    Primary Admin
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">{emp.email}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <select
                                aria-label={`Role for ${emp.email}`}
                                value={draft.role}
                                disabled={isLockedPrimary || isSaving}
                                onChange={(e) => handleDraftRoleChange(emp.email, e.target.value as UserRole)}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800 font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                              >
                                <option value="ADMIN">ADMIN — Full Access &amp; Deletes</option>
                                <option value="SALES">SALES — Enquiries, Quotes, PIs</option>
                                <option value="OPERATIONS">OPERATIONS — Enquiries, PIs &amp; Dispatches</option>
                                <option value="VIEWER">VIEWER — Read-Only Access</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isLockedPrimary || isSaving}
                                  onClick={() => handleToggleCompanyAccess(emp.email, 'AMBICA_ENGINEERS')}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors disabled:opacity-70 ${
                                    draft.allowedCompanies.includes('AMBICA_ENGINEERS')
                                      ? 'bg-orange-50 text-orange-800 border-orange-300'
                                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  <Building2 className="w-3 h-3" />
                                  <span>Ambica Engineers</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isLockedPrimary || isSaving}
                                  onClick={() => handleToggleCompanyAccess(emp.email, 'AMBICA_PANELS')}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors disabled:opacity-70 ${
                                    draft.allowedCompanies.includes('AMBICA_PANELS')
                                      ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  <Building2 className="w-3 h-3" />
                                  <span>Ambica Panels</span>
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-[11px] text-slate-500">
                              {emp.updatedAt ? (
                                <div>
                                  <div className="font-mono text-slate-700">
                                    {new Date(emp.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                                  </div>
                                  {emp.updatedBy && <div className="text-[10px]">by {emp.updatedBy}</div>}
                                </div>
                              ) : (
                                <span>Default allowlist</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right">
                              {isLockedPrimary ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                  <Lock className="w-3.5 h-3.5" />
                                  Protected
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isDirty || isSaving}
                                  onClick={() => handleSaveUserAccess(emp)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                    isDirty
                                      ? isPanels
                                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                                        : 'bg-orange-600 hover:bg-orange-700 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  }`}
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>{isSaving ? 'Saving...' : 'Save Access'}</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-2 text-[11px] text-slate-600">
                <div className="p-2.5 rounded bg-amber-50/70 border border-amber-200/70">
                  <span className="font-bold text-amber-900 block">ADMIN</span>
                  Full access, approvals, user access control, exports &amp; record deletion.
                </div>
                <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200/70">
                  <span className="font-bold text-blue-900 block">SALES</span>
                  Create enquiries, quotations, PIs, convert orders &amp; manage customers/products.
                </div>
                <div className="p-2.5 rounded bg-emerald-50/70 border border-emerald-200/70">
                  <span className="font-bold text-emerald-900 block">OPERATIONS</span>
                  Create enquiries &amp; PIs, manage customers/products, fulfill dispatches.
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <span className="font-bold text-slate-800 block">VIEWER</span>
                  Read-only visibility across permitted company workspaces.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 0: LOGIN IP APPROVALS & TRUSTED IP MANAGER */}
        {activeTab === 'ipApprovals' && (
          <div className="space-y-6">
            {approvalNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{approvalNotice}</span>
              </div>
            )}

            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden p-4 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  New IP Login Approval Queue
                </h3>
                <p className="text-[11px] text-slate-500">
                  Staff members signing in from a different IP address wait here until approved or rejected by Mohit (Admin).
                </p>
              </div>

              <div className="overflow-auto max-h-[65dvh] w-full">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Requested At</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">New / Requested IP</th>
                      <th className="px-4 py-3">Known IP(s)</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Admin Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ipApprovals.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-xs">
                          No new-IP login approval requests recorded yet.
                        </td>
                      </tr>
                    ) : (
                      ipApprovals.map((reqItem) => (
                        <tr key={reqItem.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                            {new Date(reqItem.requestedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{reqItem.userName}</div>
                            <div className="text-[10px] text-slate-500">
                              {reqItem.email} ({reqItem.userRole})
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-[11px] font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              {reqItem.requestedIp}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                            {reqItem.knownIps?.length ? reqItem.knownIps.join(', ') : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                reqItem.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : reqItem.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-red-100 text-red-800 border-red-300'
                              }`}
                            >
                              {reqItem.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                            {reqItem.status !== 'APPROVED' && (
                              <button
                                type="button"
                                disabled={actionBusyId === reqItem.id}
                                onClick={() => handleApprovalDecision(reqItem.id, 'APPROVED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                            )}
                            {reqItem.status !== 'REJECTED' && (
                              <button
                                type="button"
                                disabled={actionBusyId === reqItem.id}
                                onClick={() => handleApprovalDecision(reqItem.id, 'REJECTED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[11px] font-bold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Approved / Trusted IPs per Employee */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden p-4 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Trusted IP Directory per Employee
                </h3>
                <p className="text-[11px] text-slate-500">
                  Revoking an IP immediately blocks active sessions from that network address until re-approved.
                </p>
              </div>

              <div className="overflow-auto max-h-[65dvh] w-full">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Approved IPs</th>
                      <th className="px-4 py-3">Last Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {trustedIps.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-400 text-xs">
                          Trusted IPs are recorded automatically as employees sign in.
                        </td>
                      </tr>
                    ) : (
                      trustedIps.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{rec.userName}</div>
                            <div className="text-[10px] text-slate-500">{rec.email}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                              {rec.userRole}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {rec.ips.length === 0 ? (
                              <span className="text-[11px] text-red-600 font-semibold">All IPs revoked (Approval Required)</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {rec.ips.map((ip) => (
                                  <span
                                    key={ip}
                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded font-mono text-[11px] text-slate-800"
                                  >
                                    <span>{ip}</span>
                                    {rec.userRole !== 'ADMIN' && (
                                      <button
                                        type="button"
                                        disabled={actionBusyId === `${rec.email}:${ip}`}
                                        onClick={() => handleRevokeIp(rec.email, ip)}
                                        className="text-red-500 hover:text-red-700"
                                        title={`Revoke ${ip}`}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                            {new Date(rec.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: DOWNLOAD ALL DATA (MASTER EXPORT) */}
        {activeTab === 'export' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6">
              {/* Full JSON Database Dump Card */}
              <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                    <FileJson className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{companyLabel} JSON Database Dump</h3>
                    <p className="text-[11px] text-slate-500">Structured Cloud Firestore backup scoped strictly to {companyLabel}</p>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1.5 bg-slate-50 p-3 rounded border border-slate-100">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                    <span>Complete JSON schema of {companyLabel} entities & line items</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                    <span>Scoped export history, login security events & IP audit records</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                    <span>One-click restore package compatible with Firestore backup</span>
                  </div>
                </div>

                <button
                  onClick={() =>
                    handleDownload(
                      `${API_BASE}/admin/export/all-json`,
                      `Ambica_${isPanels ? 'Panels' : 'Engineers'}_ERP_FULL_DUMP_${new Date().toISOString().split('T')[0]}.json`,
                      'master-json'
                    )
                  }
                  disabled={downloading !== null}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloading === 'master-json'
                      ? 'Generating JSON...'
                      : `Download ${companyLabel} JSON Database (.json)`}
                  </span>
                </button>
              </div>
            </div>

            {/* Individual Module CSV Exports */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Individual Module CSV Exports ({companyLabel})</h3>
                <p className="text-[11px] text-slate-500">Export granular tables filtered strictly for {companyLabel}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { key: 'customers', label: 'Customers', color: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' },
                  { key: 'products', label: 'Product Master', color: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
                  { key: 'enquiries', label: 'Enquiries', color: 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100' },
                  { key: 'orders', label: 'Orders', color: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100' },
                  { key: 'quotations', label: 'Quotations', color: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' },
                  { key: 'pi', label: 'Proforma Invoices', color: 'bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100' },
                ].map((mod) => (
                  <button
                    key={mod.key}
                    onClick={() =>
                      handleDownload(
                        `${API_BASE}/admin/export/csv/${mod.key}`,
                        `Ambica_${isPanels ? 'Panels' : 'Engineers'}_${mod.key.toUpperCase()}_${new Date().toISOString().split('T')[0]}.csv`,
                        mod.key
                      )
                    }
                    disabled={downloading !== null}
                    className={`flex flex-col items-center justify-center p-3 rounded border text-xs font-bold transition-all shadow-sm ${mod.color}`}
                  >
                    <Download className="w-4 h-4 mb-1" />
                    <span>{mod.label}</span>
                    <span className="text-[9px] font-normal opacity-80 mt-0.5">
                      {downloading === mod.key ? 'Exporting...' : 'CSV'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EXPORT HISTORY */}
        {activeTab === 'exportHistory' && (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Export Activity Trail ({companyLabel})</h3>
                <p className="text-[11px] text-slate-500">Record of all administrator database downloads and file transfers</p>
              </div>
              <span className="text-xs text-slate-500 font-semibold">{exportLogs.length} total export event(s)</span>
            </div>

            <div className="overflow-auto max-h-[65dvh] w-full">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">User / Admin</th>
                    <th className="px-4 py-3">Export Dataset</th>
                    <th className="px-4 py-3 text-center">Format</th>
                    <th className="px-4 py-3 text-center">File Size</th>
                    <th className="px-4 py-3">Client IP Address</th>
                    <th className="px-4 py-3">Device / User Agent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exportLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No export operations recorded for this scope.
                      </td>
                    </tr>
                  ) : (
                    exportLogs.map((log) => {
                      const logIsPanels = log.company === 'AMBICA_PANELS' || log.exportType.includes('PANEL');
                      return (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                            {new Date(log.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                                logIsPanels
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-orange-50 text-orange-700 border-orange-200'
                              }`}
                            >
                              {logIsPanels ? 'AP' : 'AE'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{log.userName}</div>
                            <div className="text-[10px] text-slate-500">{log.userEmail}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">
                            {log.exportType.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-center">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {log.format}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-center text-slate-600 font-medium">
                            {log.fileSize}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-[11px] font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {log.ipAddress}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-xs truncate text-[11px] text-slate-500" title={log.userAgent}>
                            {log.userAgent}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: LOGIN IP TRACKING */}
        {activeTab === 'logins' && (
          <div className="space-y-6">
            {/* Active Attack Blocks & Login Rate Limits */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden space-y-4 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-red-600" />
                    <span>Login Attack Protection &amp; Active Lockouts</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Automatic brute-force, password-spraying, and reset-flood limits active across all endpoints.
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {activeLockCount} Active Lock{activeLockCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="overflow-auto max-h-[38dvh] w-full">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">Scope</th>
                      <th className="px-4 py-2.5">Target (IP / Account)</th>
                      <th className="px-4 py-2.5">Reason / Shield</th>
                      <th className="px-4 py-2.5">Failures / Strikes</th>
                      <th className="px-4 py-2.5">Lock Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {securityLimits.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-400 text-xs">
                          No recent failed login bursts, spray attempts, or active lockouts detected.
                        </td>
                      </tr>
                    ) : (
                      securityLimits.map((lim) => {
                        const isLockedNow = lim.lockedUntil > Date.now();
                        return (
                          <tr key={lim.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                {lim.scope}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-slate-900">{lim.target}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-[11px] text-slate-700">
                              {lim.reason || 'RATE_TRACKED'}
                              {lim.distinctEmails && lim.distinctEmails.length > 1 && (
                                <span className="ml-1.5 text-[10px] text-amber-700 font-semibold">
                                  ({lim.distinctEmails.length} emails)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[11px] text-slate-600">
                              {lim.failCount} fails &bull; {lim.strikeCount} strikes
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              {isLockedNow ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 text-[10px] font-bold">
                                  <Lock className="w-3 h-3" />
                                  <span>Until {new Date(lim.lockedUntil).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  Monitoring
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-right">
                              <button
                                type="button"
                                disabled={actionBusyId === lim.id}
                                onClick={() => handleUnlockSecurityLimit(lim.id)}
                                className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[10px] font-bold"
                              >
                                {actionBusyId === lim.id ? 'Clearing...' : 'Unlock / Clear'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden space-y-4 p-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Login Audit & IP Change Alerts
                </h3>
                <p className="text-[11px] text-slate-500">
                  Real-time detection of executive location changes, remote sessions, and IP variations
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3 py-1.5 rounded hover:bg-slate-100">
                  <input
                    type="checkbox"
                    checked={ipChangeOnly}
                    onChange={(e) => setIpChangeOnly(e.target.checked)}
                    className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                  />
                  <span>Show IP Changes Only</span>
                </label>
              </div>
            </div>

            <div className="overflow-auto max-h-[65dvh] w-full">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Current Login IP</th>
                    <th className="px-4 py-3">IP Security Status</th>
                    <th className="px-4 py-3">Device / User Agent</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLoginLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No login events recorded matching current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLoginLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{log.userName}</div>
                          <div className="text-[10px] text-slate-500">{log.userEmail}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-semibold text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                            {log.userRole}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-mono text-[11px] font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {log.ipAddress}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {log.ipChanged ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-700" />
                              <span>⚠️ IP Changed</span>
                              {log.previousIp && (
                                <span className="font-normal opacity-90 text-[10px]">
                                  (from {log.previousIp})
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-emerald-700 text-[11px] font-medium">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                              <span>Verified IP</span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-xs truncate text-[11px] text-slate-500" title={log.userAgent}>
                          {log.userAgent}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              log.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        )}

        {/* TAB 4: EDITS VIA IP AUDIT */}
        {activeTab === 'edits' && (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden space-y-4 p-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  System Mutations & Activity Audit Trail ({companyLabel})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Granular audit log of all document generations, customer records, and enquiry edits with client IP
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-60">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by ID, user, IP, or details..."
                    value={editSearch}
                    onChange={(e) => setEditSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <select
                  value={editEntityFilter}
                  onChange={(e) => setEditEntityFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white text-slate-700 font-medium"
                >
                  <option value="ALL">All Entity Types</option>
                  <option value="ENQUIRY">Enquiries</option>
                  <option value="QUOTATION">Quotations</option>
                  <option value="PI">Proforma Invoices</option>
                  <option value="CUSTOMER">Customers</option>
                  <option value="PRODUCT">Products</option>
                  <option value="USER">User Access</option>
                </select>
              </div>
            </div>

            <div className="overflow-auto max-h-[65dvh] w-full">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">User / Executive</th>
                    <th className="px-4 py-3 text-center">Action</th>
                    <th className="px-4 py-3">Entity Type & ID</th>
                    <th className="px-4 py-3">Client IP Address</th>
                    <th className="px-4 py-3">Mutation Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No system edits found matching criteria for this scope.
                      </td>
                    </tr>
                  ) : (
                    filteredEditLogs.map((log) => {
                      const logIsPanels =
                        log.company === 'AMBICA_PANELS' ||
                        log.entityId.includes('AP') ||
                        log.details.toLowerCase().includes('panel');
                      return (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                            {new Date(log.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                                logIsPanels
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-orange-50 text-orange-700 border-orange-200'
                              }`}
                            >
                              {logIsPanels ? 'AP' : 'AE'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{log.userName}</div>
                            <div className="text-[10px] text-slate-500">
                              {log.userEmail} ({log.userRole})
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                log.action === 'CREATE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : log.action === 'UPDATE'
                                  ? 'bg-blue-100 text-blue-800'
                                  : log.action === 'GENERATE'
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-slate-900">{log.entityType}: </span>
                            <span className={`font-mono font-bold ${logIsPanels ? 'text-indigo-600' : 'text-orange-600'}`}>
                              {log.entityId}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-[11px] font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {log.ipAddress}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 max-w-md truncate" title={log.details}>
                            {log.details}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
