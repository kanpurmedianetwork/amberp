'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileText, Search, Plus, AlertCircle, CheckCircle, Printer, Edit, History, Eye, RefreshCw } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { DocumentModal, DocumentModalTab } from '../../components/documents/DocumentModal';
import { apiRequest, openAuthenticatedDocument } from '../../lib/api';
import { Quotation, Enquiry, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

function QuotationsContent() {
  const searchParams = useSearchParams();
  const enqParam = searchParams.get('enquiry');
  const docIdParam = searchParams.get('id');
  const { user, canGenerateQuotation } = useAuth();
  const canEdit = user?.role !== 'VIEWER';
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [allQuotations, setAllQuotations] = useState<Quotation[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Generate Modal State
  const [showModal, setShowModal] = useState(false);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Edit & Version History Modal State
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [modalTab, setModalTab] = useState<DocumentModalTab>('details');
  const [handledDeepLinkId, setHandledDeepLinkId] = useState<string | null>(null);

  const handleOpenQuotation = (q: Quotation, tab: DocumentModalTab = 'details') => {
    setSelectedQuotation(q);
    setModalTab(tab);
  };

  const handleQuotationUpdated = (updated: Quotation) => {
    setQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    setAllQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    setSelectedQuotation(updated);
    setSuccessMsg(`Quotation ${updated.id} successfully updated to v${updated.version || 2}.`);
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  // Sync tab selection with activeCompany
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  // Debounce search input (300ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchQuotations = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.append('search', debouncedSearch);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);
      const query = params.toString();
      const opts = forceRefresh ? { cache: 'no-store' as RequestCache } : undefined;

      const res = await apiRequest<{ quotations: Quotation[] }>(
        query ? `/quotations?${query}` : '/quotations',
        opts
      );
      setQuotations(res.quotations);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !debouncedSearch) {
        setAllQuotations(res.quotations);
      } else if (forceRefresh && canSwitchCompany && selectedCompany !== 'ALL') {
        apiRequest<{ quotations: Quotation[] }>('/quotations', { cache: 'no-store' })
          .then((allRes) => setAllQuotations(allRes.quotations))
          .catch(() => {});
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load quotations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
  }, [debouncedSearch, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allQuotations.length === 0) {
      apiRequest<{ quotations: Quotation[] }>('/quotations')
        .then((res) => setAllQuotations(res.quotations))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  useEffect(() => {
    if (showModal) {
      apiRequest<{ enquiries: Enquiry[] }>('/enquiries', { cache: 'no-store' })
        .then((res) => setEnquiries(res.enquiries))
        .catch(() => {});
    }
  }, [showModal]);

  useEffect(() => {
    if (enqParam) {
      setSelectedEnquiryId(enqParam);
      setShowModal(true);
    }
  }, [enqParam]);

  // Open detail modal automatically when navigated via ?id=...
  useEffect(() => {
    if (!docIdParam || handledDeepLinkId === docIdParam) return;
    const pool = allQuotations.length > 0 ? allQuotations : quotations;
    const matched = pool.find((q) => q.id === docIdParam);
    if (matched) {
      setHandledDeepLinkId(docIdParam);
      handleOpenQuotation(matched, 'details');
    }
  }, [docIdParam, quotations, allQuotations, handledDeepLinkId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiryId) return;
    setGenerating(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ docNo: string; pdfUrl: string }>('/quotations/generate', {
        method: 'POST',
        body: JSON.stringify({ enquiryId: selectedEnquiryId }),
      });
      setSuccessMsg(`Quotation ${res.docNo} generated successfully!`);
      setShowModal(false);
      setSelectedEnquiryId('');
      fetchQuotations(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate quotation.');
    } finally {
      setGenerating(false);
    }
  };

  const countEngineers = allQuotations.filter(
    (q) => q.company === 'AMBICA_ENGINEERS' || (!q.company && !q.id.includes('APIPL'))
  ).length;
  const countPanels = allQuotations.filter(
    (q) => q.company === 'AMBICA_PANELS' || q.id.includes('APIPL')
  ).length;

  return (
    <div>
      <Header
        title="Quotations"
        subtitle="Create, revise, and print Quotations"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allQuotations.length,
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
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search Quotation No, Customer, Source ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{quotations.length}</b> quotations
            </span>
            <button
              onClick={() => fetchQuotations(true)}
              disabled={loading}
              title="Refresh quotations"
              className="p-1.5 text-slate-500 hover:text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {canGenerateQuotation && (
              <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Generate Quotation</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md flex items-center gap-2">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Quotations Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Quotation No</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden md:table-cell whitespace-nowrap">Date</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Customer</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden lg:table-cell whitespace-nowrap">Source Enquiry</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden 2xl:table-cell">Items Summary</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Loading quotations...
                    </td>
                  </tr>
                ) : quotations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No matching quotations found for this view.
                    </td>
                  </tr>
                ) : (
                  quotations.map((q, idx) => {
                    const isPanels = q.company === 'AMBICA_PANELS' || q.id.includes('APIPL');
                    return (
                      <tr
                        key={`${q.id}-${idx}`}
                        onClick={() => handleOpenQuotation(q, 'details')}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className={`px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenQuotation(q, 'details');
                            }}
                            className="flex items-center gap-1.5 text-left group hover:underline focus:outline-none cursor-pointer"
                            title="Open full quotation details, items, version history, and PDF preview"
                          >
                            <span className="group-hover:opacity-80 underline decoration-dotted underline-offset-2">{q.id}</span>
                            {q.version && q.version > 1 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-300">
                                v{q.version}
                              </span>
                            ) : (
                              <span className="px-1 py-0.2 rounded text-[9px] font-medium text-slate-400 group-hover:text-slate-600">
                                v1
                              </span>
                            )}
                          </button>
                          <div className="text-[10px] font-normal text-slate-400 md:hidden mt-0.5">{q.date}</div>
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
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 font-mono hidden md:table-cell whitespace-nowrap">{q.date}</td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-semibold text-slate-900 min-w-[140px] max-w-[240px] break-words">
                          {q.customer}
                          {q.sourceEnquiryId && (
                            <div className="text-[10px] font-mono text-slate-500 font-normal lg:hidden mt-0.5">
                              Ref: {q.sourceEnquiryId}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono text-slate-600 hidden lg:table-cell whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {q.sourceEnquiryId ? (
                            <Link
                              href={`/enquiries?id=${encodeURIComponent(q.sourceEnquiryId)}`}
                              className="bg-slate-100 hover:bg-orange-50 hover:text-orange-700 px-1.5 py-0.5 rounded border border-slate-200 transition-colors"
                              title="Open source enquiry details"
                            >
                              {q.sourceEnquiryId}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-700 max-w-[200px] truncate hidden 2xl:table-cell" title={q.allSummary}>
                          {q.allSummary || `${q.items?.length || 0} item(s)`}
                        </td>
                        <td
                          className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenQuotation(q, 'details')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                              title="View complete quotation details"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                              <span className="hidden xl:inline">Details</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleOpenQuotation(q, 'edit')}
                                className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                                title="Update item prices or add new items"
                              >
                                <Edit className="w-3.5 h-3.5 text-blue-600" />
                                <span className="hidden lg:inline">Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenQuotation(q, 'history')}
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                                q.versionHistory && q.versionHistory.length > 0
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                              title="View version history and changes"
                            >
                              <History className="w-3.5 h-3.5 text-amber-600" />
                              <span className="hidden xl:inline">{q.versionHistory && q.versionHistory.length > 0 ? `v${q.version || 1} (${q.versionHistory.length})` : `v${q.version || 1}`}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openAuthenticatedDocument(
                                  q.pdfUrl || `/api/documents/view?type=quotation&id=${encodeURIComponent(q.id)}`
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-semibold shadow-2xs transition-colors border ${
                                isPanels
                                  ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                  : 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200'
                              }`}
                              title="Open, print, or save as PDF"
                            >
                              <Printer className={`w-3.5 h-3.5 ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`} />
                              <span className="hidden sm:inline">PDF</span>
                            </button>
                            <AdminDeleteButton
                              label={`Quotation ${q.id} (${q.customer})`}
                              endpoint={`/quotations?id=${encodeURIComponent(q.id)}&company=${q.company || (isPanels ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS')}`}
                              onDeleted={fetchQuotations}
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

        {/* Generate Modal */}
        {showModal && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
            onClick={() => setShowModal(false)}
          >
            <div
              className="bg-white rounded-lg shadow-xl max-w-md w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="text-sm font-bold text-slate-900">Generate Quotation</h2>
                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">
                  &times;
                </button>
              </div>

              <form onSubmit={handleGenerate} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Source Enquiry *</label>
                  <select
                    required
                    value={selectedEnquiryId}
                    onChange={(e) => setSelectedEnquiryId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 bg-white"
                  >
                    <option value="">-- Choose an Enquiry --</option>
                    {enquiries.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.id} — {e.customer} ({e.company === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-600 space-y-1">
                  <div>* Loads entity-specific template and seller details.</div>
                  <div>* Populates Item Description, HSN Code, and Quantity.</div>
                  <div>* Applies rate lookups and 18% GST automatic calculations.</div>
                  <div>* Produces pixel-perfect letterhead PDF & HTML document.</div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={generating}
                    className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-semibold transition-colors disabled:opacity-50"
                  >
                    {generating ? 'Generating Documents...' : 'Generate Quotation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Unified Tabbed Modal: Edit Pricing, Version History, Live Preview */}
        {selectedQuotation && (
          <DocumentModal
            isOpen={!!selectedQuotation}
            onClose={() => setSelectedQuotation(null)}
            documentType="QUOTATION"
            document={selectedQuotation}
            initialTab={modalTab}
            onSaved={handleQuotationUpdated}
          />
        )}
      </main>
    </div>
  );
}

export default function QuotationsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading Quotations...</div>}>
      <QuotationsContent />
    </Suspense>
  );
}
