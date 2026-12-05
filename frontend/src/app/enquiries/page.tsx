'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileQuestion, Search, Plus, FileText, ShoppingCart, CheckCircle2, Clock, Building2, Edit, History, AlertCircle, Eye } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { EnquiryModal, EnquiryModalTab } from '../../components/documents/EnquiryModal';
import { apiRequest } from '../../lib/api';
import { Enquiry, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

export default function EnquiriesPage() {
  const { isAdmin, canCreateEnquiry, canGenerateQuotation, canConvertOrder } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();
  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [allEnquiries, setAllEnquiries] = useState<Enquiry[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal and Revision State
  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [modalTab, setModalTab] = useState<EnquiryModalTab>('overview');
  const [successMsg, setSuccessMsg] = useState('');
  const [handledDeepLinkId, setHandledDeepLinkId] = useState<string | null>(null);

  const handleOpenEnquiry = (enq: Enquiry, tab: EnquiryModalTab = 'overview') => {
    setSelectedEnquiry(enq);
    setModalTab(tab);
  };

  const handleEnquiryUpdated = (updated: Enquiry) => {
    setEnquiries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setAllEnquiries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setSelectedEnquiry(updated);
    setSuccessMsg(`Enquiry ${updated.id} successfully updated to v${updated.version || 2}.`);
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  // Sync tab selection with global header company switch
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchEnquiries = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (statusFilter) params.append('status', statusFilter);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ enquiries: Enquiry[] }>(`/enquiries?${params.toString()}`);
      setEnquiries(res.enquiries);

      // Fetch unfiltered for counts if needed
      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search && !statusFilter) {
        setAllEnquiries(res.enquiries);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnquiries();
  }, [search, statusFilter, selectedCompany]);

  // Keep a baseline count for multi-company tabs only when needed
  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allEnquiries.length === 0) {
      apiRequest<{ enquiries: Enquiry[] }>('/enquiries')
        .then((res) => setAllEnquiries(res.enquiries))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  // Open detail modal automatically when navigated via ?id=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const idParam = new URLSearchParams(window.location.search).get('id');
    if (!idParam || handledDeepLinkId === idParam) return;
    const pool = allEnquiries.length > 0 ? allEnquiries : enquiries;
    const matched = pool.find((e) => e.id === idParam);
    if (matched) {
      setHandledDeepLinkId(idParam);
      handleOpenEnquiry(matched, 'overview');
    } else if (!loading) {
      setHandledDeepLinkId(idParam);
      apiRequest<{ enquiry: Enquiry }>(`/enquiries/${encodeURIComponent(idParam)}`)
        .then((res) => {
          if (res.enquiry) handleOpenEnquiry(res.enquiry, 'overview');
        })
        .catch(() => {});
    }
  }, [enquiries, allEnquiries, loading, handledDeepLinkId]);

  const countEngineers = allEnquiries.filter(
    (e) => e.company === 'AMBICA_ENGINEERS' || (!e.company && !e.id.includes('AP'))
  ).length;
  const countPanels = allEnquiries.filter(
    (e) => e.company === 'AMBICA_PANELS' || e.id.includes('AP')
  ).length;

  return (
    <div>
      <Header
        title="Enquiries"
        subtitle="Track customer requirements, manage item quantities, and initiate quotations"
        actionText="New Enquiry"
        actionHref="/enquiries/new"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allEnquiries.length,
              AMBICA_ENGINEERS: countEngineers,
              AMBICA_PANELS: countPanels,
            }}
          />

          <div className="text-xs text-slate-500 font-medium">
            Active Workspace:{' '}
            <span className="font-bold text-slate-800">
              {selectedCompany === 'ALL'
                ? 'All Companies Consolidated'
                : selectedCompany === 'AMBICA_PANELS'
                ? 'Ambica Panels (India) Pvt. Ltd.'
                : 'Ambica Engineers & Lubricants Ltd.'}
            </span>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by ID, customer name, city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-orange-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Quotation Generated">Quotation Generated</option>
              <option value="Order Created">Order Created</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{enquiries.length}</b> enquiries
            </span>
            {canCreateEnquiry && (
              <Link
                href="/enquiries/new"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Create Enquiry</span>
              </Link>
            )}
          </div>
        </div>

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Enquiries Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Enquiry ID</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden md:table-cell whitespace-nowrap">Date</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Customer</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden xl:table-cell">Location / Contact</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden 2xl:table-cell">Items Summary</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Loading enquiries...
                    </td>
                  </tr>
                ) : enquiries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No matching enquiries found for this view.
                    </td>
                  </tr>
                ) : (
                  enquiries.map((enq, idx) => {
                    const isPanels = enq.company === 'AMBICA_PANELS' || enq.id.includes('AP');
                    return (
                      <tr
                        key={`${enq.id}-${idx}`}
                        onClick={() => handleOpenEnquiry(enq, 'overview')}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className={`px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEnquiry(enq, 'overview');
                            }}
                            className="flex items-center gap-1.5 text-left group hover:underline focus:outline-none cursor-pointer"
                            title="Open full enquiry details, items, and audit history"
                          >
                            <span className="group-hover:opacity-80 underline decoration-dotted underline-offset-2">{enq.id}</span>
                            {enq.version && enq.version > 1 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-300">
                                v{enq.version}
                              </span>
                            ) : (
                              <span className="px-1 py-0.2 rounded text-[9px] font-medium text-slate-400 group-hover:text-slate-600">
                                v1
                              </span>
                            )}
                          </button>
                          <div className="text-[10px] font-normal text-slate-400 md:hidden mt-0.5">{enq.date}</div>
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                              isPanels
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                          >
                            {isPanels ? 'AP' : 'AE'}
                          </span>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 font-mono hidden md:table-cell whitespace-nowrap">{enq.date}</td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 min-w-[150px] max-w-[240px]">
                          <div className="font-semibold text-slate-900 break-words">{enq.customer}</div>
                          <div
                            className="text-[10px] text-slate-500 flex flex-wrap items-center gap-1 mt-0.5"
                            title={
                              isAdmin
                                ? `Generated by ${enq.createdByName || enq.assignedPerson || 'Sales Executive'} • Origin IP: ${enq.createdByIp || 'Recorded'}`
                                : `Generated by ${enq.createdByName || enq.assignedPerson || 'Sales Executive'}`
                            }
                          >
                            <span className="text-slate-400">By:</span>
                            <span className="font-medium text-slate-700">{enq.createdByName || enq.assignedPerson || 'Sales'}</span>
                            {isAdmin && enq.createdByIp && enq.createdByIp !== 'Recorded' && (
                              <span className="font-mono text-slate-400 hidden sm:inline">({enq.createdByIp})</span>
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 hidden xl:table-cell">
                          <div>{enq.city ? `${enq.city}, ${enq.state}` : '-'}</div>
                          {enq.contactPerson && (
                            <div className="text-[10px] text-slate-400">Attn: {enq.contactPerson}</div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-700 max-w-[200px] truncate hidden 2xl:table-cell" title={enq.allSummary}>
                          {enq.allSummary || `${enq.items?.length || 0} item(s)`}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase inline-block ${
                              enq.status === 'Open'
                                ? 'bg-blue-100 text-blue-800'
                                : enq.status === 'Quotation Generated'
                                ? 'bg-orange-100 text-orange-800'
                                : enq.status === 'Order Created'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {enq.status}
                          </span>
                        </td>
                        <td
                          className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEnquiry(enq, 'overview')}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                              title="View full enquiry details"
                            >
                              <Eye className="w-3 h-3 text-slate-600" />
                              <span className="hidden xl:inline">Details</span>
                            </button>
                            {canCreateEnquiry && (
                              <button
                                type="button"
                                onClick={() => handleOpenEnquiry(enq, 'edit')}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                                title="Edit enquiry items and details"
                              >
                                <Edit className="w-3 h-3 text-blue-600" />
                                <span className="hidden lg:inline">Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEnquiry(enq, 'history')}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                                enq.versionHistory && enq.versionHistory.length > 0
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                              title="View version history, creator info, and snapshots"
                            >
                              <History className="w-3 h-3 text-amber-600" />
                              <span className="hidden xl:inline">
                                {enq.versionHistory && enq.versionHistory.length > 0 ? `v${enq.version || 1} (${enq.versionHistory.length})` : `v${enq.version || 1}`}
                              </span>
                            </button>
                            {canGenerateQuotation && (
                              <Link
                                href={`/quotations?enquiry=${encodeURIComponent(enq.id)}`}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors border ${
                                  isPanels
                                    ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                    : 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200'
                                }`}
                                title="Generate quotation"
                              >
                                <FileText className="w-3 h-3" />
                                <span className="hidden sm:inline">Quote</span>
                              </Link>
                            )}
                            {canConvertOrder && (
                              <Link
                                href={`/orders?convert=${encodeURIComponent(enq.id)}`}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold transition-colors"
                                title="Convert to sales order"
                              >
                                <ShoppingCart className="w-3 h-3" />
                                <span className="hidden sm:inline">Order</span>
                              </Link>
                            )}
                            <AdminDeleteButton
                              label={`Enquiry ${enq.id} (${enq.customer})`}
                              endpoint={`/enquiries?id=${encodeURIComponent(enq.id)}&company=${enq.company || (isPanels ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS')}`}
                              onDeleted={fetchEnquiries}
                            />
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

        {/* Unified Tabbed Modal: Edit Enquiry, Version History, Overview */}
        {selectedEnquiry && (
          <EnquiryModal
            isOpen={!!selectedEnquiry}
            onClose={() => setSelectedEnquiry(null)}
            enquiry={selectedEnquiry}
            initialTab={modalTab}
            onSaved={handleEnquiryUpdated}
          />
        )}
      </main>
    </div>
  );
}
