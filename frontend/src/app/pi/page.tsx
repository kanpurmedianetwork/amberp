'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Receipt, Search, Plus, AlertCircle, CheckCircle, Printer, Edit, History, Eye } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { DocumentModal, DocumentModalTab } from '../../components/documents/DocumentModal';
import { apiRequest, openAuthenticatedDocument } from '../../lib/api';
import { ProformaInvoice, Order, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

function PIContent() {
  const searchParams = useSearchParams();
  const orderParam = searchParams.get('order');
  const piIdParam = searchParams.get('id');
  const { user, canGeneratePI } = useAuth();
  const canEdit = user?.role !== 'VIEWER';
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [pis, setPis] = useState<ProformaInvoice[]>([]);
  const [allPIs, setAllPIs] = useState<ProformaInvoice[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Generate Modal State
  const [showModal, setShowModal] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Edit & Version History Modal State
  const [selectedPI, setSelectedPI] = useState<ProformaInvoice | null>(null);
  const [modalTab, setModalTab] = useState<DocumentModalTab>('details');
  const [handledDeepLinkId, setHandledDeepLinkId] = useState<string | null>(null);

  const handleOpenPI = (pi: ProformaInvoice, tab: DocumentModalTab = 'details') => {
    setSelectedPI(pi);
    setModalTab(tab);
  };

  const handlePIUpdated = (updated: ProformaInvoice) => {
    setPis((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setAllPIs((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSelectedPI(updated);
    setSuccessMsg(`Proforma Invoice ${updated.id} successfully updated to v${updated.version || 2}.`);
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  // Sync tab selection with activeCompany
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchPIs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ pis: ProformaInvoice[] }>(`/pi?${params.toString()}`);
      setPis(res.pis);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search) {
        setAllPIs(res.pis);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load Proforma Invoices.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPIs();
  }, [search, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allPIs.length === 0) {
      apiRequest<{ pis: ProformaInvoice[] }>('/pi')
        .then((res) => setAllPIs(res.pis))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  useEffect(() => {
    if (showModal && orders.length === 0) {
      apiRequest<{ orders: Order[] }>('/orders')
        .then((res) => setOrders(res.orders))
        .catch(() => {});
    }
  }, [showModal, orders.length]);

  useEffect(() => {
    if (orderParam) {
      setSelectedOrderId(orderParam);
      setShowModal(true);
    }
  }, [orderParam]);

  // Open detail modal automatically when navigated via ?id=...
  useEffect(() => {
    if (!piIdParam || handledDeepLinkId === piIdParam) return;
    const pool = allPIs.length > 0 ? allPIs : pis;
    const matched = pool.find((p) => p.id === piIdParam);
    if (matched) {
      setHandledDeepLinkId(piIdParam);
      handleOpenPI(matched, 'details');
    }
  }, [piIdParam, pis, allPIs, handledDeepLinkId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setGenerating(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ docNo: string; pdfUrl: string }>('/pi/generate', {
        method: 'POST',
        body: JSON.stringify({ orderId: selectedOrderId }),
      });
      setSuccessMsg(`Proforma Invoice ${res.docNo} generated successfully!`);
      setShowModal(false);
      fetchPIs();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate Proforma Invoice.');
    } finally {
      setGenerating(false);
    }
  };

  const countEngineers = allPIs.filter(
    (p) => p.company === 'AMBICA_ENGINEERS' || (!p.company && !p.id.includes('APIPL'))
  ).length;
  const countPanels = allPIs.filter(
    (p) => p.company === 'AMBICA_PANELS' || p.id.includes('APIPL')
  ).length;

  return (
    <div>
      <Header
        title="Proforma Invoices"
        subtitle="Create, revise, and print Proforma Invoices with bank &amp; payment terms"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allPIs.length,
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
              placeholder="Search PI No, Customer, Source Order..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{pis.length}</b> Proforma Invoices
            </span>
            {canGeneratePI && (
              <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Generate Proforma Invoice</span>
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

        {/* PI Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">PI Number</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden md:table-cell whitespace-nowrap">Date</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Customer</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden lg:table-cell whitespace-nowrap">Source Order</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden 2xl:table-cell">Items Summary</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Loading Proforma Invoices...
                    </td>
                  </tr>
                ) : pis.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No matching Proforma Invoices found for this view.
                    </td>
                  </tr>
                ) : (
                  pis.map((pi, idx) => {
                    const isPanels = pi.company === 'AMBICA_PANELS' || pi.id.includes('APIPL');
                    return (
                      <tr
                        key={`${pi.id}-${idx}`}
                        onClick={() => handleOpenPI(pi, 'details')}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className={`px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap ${isPanels ? 'text-indigo-600' : 'text-emerald-700'}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPI(pi, 'details');
                            }}
                            className="flex items-center gap-1.5 text-left group hover:underline focus:outline-none cursor-pointer"
                            title="Open full PI details, items, version history, and PDF preview"
                          >
                            <span className="group-hover:opacity-80 underline decoration-dotted underline-offset-2">{pi.id}</span>
                            {pi.version && pi.version > 1 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-300">
                                v{pi.version}
                              </span>
                            ) : (
                              <span className="px-1 py-0.2 rounded text-[9px] font-medium text-slate-400 group-hover:text-slate-600">
                                v1
                              </span>
                            )}
                          </button>
                          <div className="text-[10px] font-normal text-slate-400 md:hidden mt-0.5">{pi.date}</div>
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                              isPanels
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isPanels ? 'AP' : 'AE'}
                          </span>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 font-mono hidden md:table-cell whitespace-nowrap">{pi.date}</td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-semibold text-slate-900 min-w-[140px] max-w-[240px] break-words">
                          {pi.customer}
                          {pi.sourceOrderId && (
                            <div className="text-[10px] font-mono text-slate-500 font-normal lg:hidden mt-0.5">
                              Ref: {pi.sourceOrderId}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono text-slate-600 hidden lg:table-cell whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {pi.sourceOrderId ? (
                            <Link
                              href={`/orders?id=${encodeURIComponent(pi.sourceOrderId)}`}
                              className="bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 px-1.5 py-0.5 rounded border border-slate-200 transition-colors"
                              title="Open source order details"
                            >
                              {pi.sourceOrderId}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-700 max-w-[200px] truncate hidden 2xl:table-cell" title={pi.allSummary}>
                          {pi.allSummary || `${pi.items?.length || 0} item(s)`}
                        </td>
                        <td
                          className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenPI(pi, 'details')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                              title="View complete Proforma Invoice details"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                              <span className="hidden xl:inline">Details</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleOpenPI(pi, 'edit')}
                                className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                                title="Update item prices or add new items"
                              >
                                <Edit className="w-3.5 h-3.5 text-blue-600" />
                                <span className="hidden lg:inline">Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenPI(pi, 'history')}
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                                pi.versionHistory && pi.versionHistory.length > 0
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                              title="View version history and changes"
                            >
                              <History className="w-3.5 h-3.5 text-amber-600" />
                              <span className="hidden xl:inline">{pi.versionHistory && pi.versionHistory.length > 0 ? `v${pi.version || 1} (${pi.versionHistory.length})` : `v${pi.version || 1}`}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openAuthenticatedDocument(
                                  pi.pdfUrl || `/api/documents/view?type=pi&id=${encodeURIComponent(pi.id)}`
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
                              label={`Proforma Invoice ${pi.id} (${pi.customer})`}
                              endpoint={`/pi?id=${encodeURIComponent(pi.id)}&company=${pi.company || (isPanels ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS')}`}
                              onDeleted={fetchPIs}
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
                <h2 className="text-sm font-bold text-slate-900">Generate Proforma Invoice</h2>
                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">
                  &times;
                </button>
              </div>

              <form onSubmit={handleGenerate} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Confirmed Order *</label>
                  <select
                    required
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 bg-white"
                  >
                    <option value="">-- Choose an Order --</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} — {o.customer} ({o.company === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-600 space-y-1">
                  <div>* Loads entity-specific template and bank details.</div>
                  <div>* Populates Item Description, HSN Code, Quantity, Rate, and Amount.</div>
                  <div>* Injects bank account details and delivery terms.</div>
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
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold transition-colors disabled:opacity-50"
                  >
                    {generating ? 'Generating PI...' : 'Generate Proforma Invoice'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Unified Tabbed Modal: Edit Pricing, Version History, Live Preview */}
        {selectedPI && (
          <DocumentModal
            isOpen={!!selectedPI}
            onClose={() => setSelectedPI(null)}
            documentType="PI"
            document={selectedPI}
            initialTab={modalTab}
            onSaved={handlePIUpdated}
          />
        )}
      </main>
    </div>
  );
}

export default function PIPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading Proforma Invoices...</div>}>
      <PIContent />
    </Suspense>
  );
}
