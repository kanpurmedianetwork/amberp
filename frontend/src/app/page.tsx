'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Package,
  FileQuestion,
  ShoppingCart,
  FileText,
  Receipt,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  ArrowUpRight,
  Printer,
  Plus,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { apiRequest, openAuthenticatedDocument } from '../lib/api';
import { getDocumentDetailHref, getSourceDocumentHref } from '../lib/document-links';
import { DashboardStats, DocLogEntry, CompanyEntity } from '../types';
import { useAuth } from '../lib/auth-context';
import { useCompany } from '../lib/company-context';
import { CompanyTabs } from '../components/common/CompanyTabs';

export default function DashboardPage() {
  const { user, canCreateEnquiry, canGenerateQuotation, canConvertOrder, canManageCustomers } = useAuth();
  const { activeCompany, companyProfile, setActiveCompany, canSwitchCompany } = useCompany();
  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentDocs, setRecentDocs] = useState<DocLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const loadData = async (companyScope?: CompanyEntity | 'ALL', forceRefresh = false) => {
    setLoading(true);
    setError('');
    const scope = companyScope || selectedCompany;
    const reqInit: RequestInit = forceRefresh ? { cache: 'no-store' } : {};
    try {
      const companyParam = scope ? `?company=${scope}` : '';
      const [statsRes, historyRes] = await Promise.all([
        apiRequest<DashboardStats>(`/dashboard${companyParam}`, reqInit),
        apiRequest<{ documents: DocLogEntry[] }>(`/documents/history${companyParam}`, reqInit),
      ]);
      setStats(statsRes);
      setRecentDocs(historyRes.documents.slice(0, 8));
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedCompany);
  }, [selectedCompany]);

  const handleTabChange = (company: CompanyEntity | 'ALL') => {
    setSelectedCompany(company);
    if (company !== 'ALL') {
      setActiveCompany(company);
    }
  };

  const kpiCards = [
    { label: 'Customers', value: stats?.customerCount, href: '/customers', icon: Users },
    { label: 'Products', value: stats?.productCount, href: '/products', icon: Package },
    { label: 'Enquiries', value: stats?.historicalEnquiries, href: '/enquiries', icon: FileQuestion },
    { label: 'Sales Orders', value: stats?.historicalOrders, href: '/orders', icon: ShoppingCart },
    { label: 'Quotations', value: stats?.historicalQuotations, href: '/quotations', icon: FileText },
    { label: 'Proforma Invoices', value: stats?.historicalPIs, href: '/pi', icon: Receipt },
  ];

  const sequenceTiles = [
    { label: 'Next Enquiry', value: stats?.nextEnquiryNo },
    { label: 'Next Quotation', value: stats?.nextQuotationNo },
    { label: 'Next Order', value: stats?.nextOrderNo },
    { label: 'Next PI', value: stats?.nextPINo },
  ];

  const isAdmin = user?.role === 'ADMIN';

  const quickActions = [
    canCreateEnquiry && { label: 'Create Enquiry', href: '/enquiries/new', icon: Plus },
    canGenerateQuotation && { label: 'Quotations', href: '/quotations', icon: FileText },
    canConvertOrder && { label: 'Convert Order', href: '/orders', icon: ShoppingCart },
    isAdmin && { label: 'Manage User Access', href: '/admin?tab=access', icon: ShieldCheck },
    canManageCustomers && { label: 'Customer GST Directory', href: '/customers', icon: Users },
  ].filter(Boolean) as { label: string; href: string; icon: React.ComponentType<{ className?: string }> }[];

  return (
    <div>
      <Header
        title="Overview"
        subtitle={`${user?.name || 'Team Member'} · ${companyProfile.fullName}`}
        actionText="New Enquiry"
        actionHref="/enquiries/new"
      />

      <main className="p-4 sm:p-6 space-y-5 max-w-7xl">
        {/* Top Scope Filter (shown cleanly for multi-company admins) */}
        {canSwitchCompany && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CompanyTabs selectedCompany={selectedCompany} onChange={handleTabChange} />
            <span className="text-xs text-slate-500">
              Showing{' '}
              <b className="font-medium text-slate-800">
                {selectedCompany === 'ALL' ? 'All Entities' : companyProfile.shortName}
              </b>
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* KPI Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                href={card.href}
                className="bg-white p-4 rounded-xl border border-slate-200/80 hover:border-slate-300 transition-all group shadow-2xs"
              >
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">{card.label}</span>
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-slate-700 transition-colors" />
                </div>
                <div className="mt-2.5 flex items-baseline justify-between">
                  {loading && !stats ? (
                    <div className="h-7 w-12 bg-slate-100 rounded animate-pulse" />
                  ) : (
                    <span className="text-2xl font-semibold text-slate-900 tracking-tight tabular-nums">
                      {card.value ?? 0}
                    </span>
                  )}
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
                </div>
              </Link>
            );
          })}
        </div>

        {/* Number Series & Quick Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">Next Document Numbers</h2>
                <p className="text-[11px] text-slate-500">Auto-assigned sequentially per entity</p>
              </div>
              <button
                type="button"
                onClick={() => loadData(undefined, true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {sequenceTiles.map((tile) => (
                <div
                  key={tile.label}
                  className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/70"
                >
                  <div className="text-[11px] text-slate-500">{tile.label}</div>
                  {loading && !stats ? (
                    <div className="h-5 w-24 bg-slate-200/70 rounded animate-pulse mt-1.5" />
                  ) : (
                    <div className="text-xs sm:text-[13px] font-mono font-semibold text-slate-900 mt-1 truncate">
                      {tile.value || '—'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="mb-3">
              <h2 className="text-xs font-semibold text-slate-900">Quick Actions</h2>
              <p className="text-[11px] text-slate-500">Common tasks for your role</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {quickActions.slice(0, isAdmin ? 4 : 3).map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/80 text-xs font-medium text-slate-700 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-slate-500" />
                      <span>{action.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recent Generated Documents */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent Documents</h2>
              <p className="text-[11px] text-slate-500">Latest Quotations, Orders &amp; Proforma Invoices</p>
            </div>
            <Link
              href="/documents"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-auto max-h-[60dvh] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-500 font-medium border-b border-slate-200/80">
                <tr>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Type</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Document No</th>
                  <th className="px-3 sm:px-4 py-2.5 hidden md:table-cell whitespace-nowrap">Source Ref</th>
                  <th className="px-3 sm:px-4 py-2.5">Customer</th>
                  <th className="px-3 sm:px-4 py-2.5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && recentDocs.length === 0 ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={5} className="px-4 py-3">
                        <div className="h-4 bg-slate-100 rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : recentDocs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No recent documents found.
                    </td>
                  </tr>
                ) : (
                  recentDocs.map((doc, idx) => {
                    const detailHref = getDocumentDetailHref(doc.type, doc.documentNo);
                    const sourceHref = getSourceDocumentHref(doc.type, doc.sourceDocument);
                    return (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-medium px-2 py-0.5 rounded-md text-[10px] uppercase border ${
                            doc.type === 'PI'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : doc.type === 'ORDER'
                              ? 'bg-slate-100 text-slate-700 border-slate-200'
                              : 'bg-orange-50 text-orange-700 border-orange-200'
                          }`}
                        >
                          {doc.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                        <Link
                          href={detailHref}
                          className="hover:underline underline decoration-dotted underline-offset-2"
                        >
                          {doc.documentNo}
                        </Link>
                      </td>
                      <td className="px-3 sm:px-4 py-2.5 font-mono text-slate-500 hidden md:table-cell whitespace-nowrap">
                        {doc.sourceDocument ? (
                          <Link href={sourceHref} className="hover:text-slate-900 hover:underline">
                            {doc.sourceDocument}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 sm:px-4 py-2.5 font-medium text-slate-800 min-w-[130px] max-w-[240px] break-words">{doc.customer}</td>
                      <td className="px-3 sm:px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={detailHref}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-md text-[11px] font-medium transition-colors"
                          >
                            <Eye className="w-3 h-3 text-slate-500" />
                            <span className="hidden sm:inline">Details</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              openAuthenticatedDocument(
                                doc.pdfUrl ||
                                  `/api/documents/view?type=${doc.type.toLowerCase()}&id=${encodeURIComponent(
                                    doc.documentNo
                                  )}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-md text-[11px] font-medium transition-colors"
                          >
                            <Printer className="w-3 h-3 text-slate-500" />
                            <span className="hidden sm:inline">PDF</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
