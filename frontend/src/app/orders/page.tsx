'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ShoppingCart, Search, Plus, Receipt, AlertCircle, CheckCircle, Truck, Eye } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { OrderModal } from '../../components/documents/OrderModal';
import { apiRequest } from '../../lib/api';
import { getDispatchStageMeta, getOrderDispatchStage } from '../../lib/dispatch';
import { Order, Enquiry, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

function OrdersContent() {
  const searchParams = useSearchParams();
  const convertEnquiryId = searchParams.get('convert');
  const orderIdParam = searchParams.get('id');
  const { canConvertOrder, canGeneratePI } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [orders, setOrders] = useState<Order[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [handledDeepLinkId, setHandledDeepLinkId] = useState<string | null>(null);

  // Conversion Modal State
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState('');
  const [modeOfDispatch, setModeOfDispatch] = useState('Transport');
  const [docketNumber, setDocketNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Sync tab selection with activeCompany
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ orders: Order[] }>(`/orders?${params.toString()}`);
      setOrders(res.orders);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search) {
        setAllOrders(res.orders);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delay = search.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      fetchOrders();
    }, delay);
    return () => clearTimeout(timer);
  }, [search, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allOrders.length === 0) {
      apiRequest<{ orders: Order[] }>('/orders')
        .then((res) => setAllOrders(res.orders))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  useEffect(() => {
    if (showConvertModal && enquiries.length === 0) {
      apiRequest<{ enquiries: Enquiry[] }>('/enquiries')
        .then((res) => setEnquiries(res.enquiries))
        .catch(() => {});
    }
  }, [showConvertModal, enquiries.length]);

  useEffect(() => {
    if (convertEnquiryId) {
      setSelectedEnquiryId(convertEnquiryId);
      setShowConvertModal(true);
    }
  }, [convertEnquiryId]);

  // Open detail modal automatically when navigated via ?id=...
  useEffect(() => {
    if (!orderIdParam || handledDeepLinkId === orderIdParam) return;
    const pool = allOrders.length > 0 ? allOrders : orders;
    const matched = pool.find((o) => o.id === orderIdParam || o.orderId === orderIdParam);
    if (matched) {
      setHandledDeepLinkId(orderIdParam);
      setSelectedOrder(matched);
    }
  }, [orderIdParam, orders, allOrders, handledDeepLinkId]);

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiryId) return;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ order: Order; message: string }>('/orders/convert', {
        method: 'POST',
        body: JSON.stringify({
          enquiryId: selectedEnquiryId,
          modeOfDispatch,
          docketNumber,
        }),
      });
      setSuccessMsg(`Enquiry ${selectedEnquiryId} converted into Order ${res.order.id}.`);
      setShowConvertModal(false);
      fetchOrders();
    } catch (err: any) {
      setErrorMsg(err.message || 'Conversion failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const countEngineers = allOrders.filter(
    (o) => o.company === 'AMBICA_ENGINEERS' || (!o.company && !o.id.includes('AP/'))
  ).length;
  const countPanels = allOrders.filter(
    (o) => o.company === 'AMBICA_PANELS' || o.id.includes('AP/')
  ).length;

  return (
    <div>
      <Header
        title="Order Management (ORDERS)"
        subtitle="Track sales orders, maintain source enquiry relationships, and generate Proforma Invoices"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allOrders.length,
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
              placeholder="Search by Order ID, Customer, Source Ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{orders.length}</b> orders
            </span>
            {canConvertOrder && (
              <button
                onClick={() => setShowConvertModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Convert Enquiry to Order</span>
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

        {/* Orders Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Order ID</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden md:table-cell whitespace-nowrap">Date</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Customer</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden lg:table-cell whitespace-nowrap">Source Enquiry</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden xl:table-cell">Dispatch Info</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden 2xl:table-cell">Items Summary</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Loading sales orders...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No matching orders found for this view.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord, idx) => {
                    const isPanels = ord.company === 'AMBICA_PANELS' || ord.id.includes('AP/');
                    return (
                      <tr
                        key={`${ord.id}-${idx}`}
                        onClick={() => setSelectedOrder(ord)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className={`px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap ${isPanels ? 'text-indigo-600' : 'text-emerald-700'}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrder(ord);
                            }}
                            className="text-left hover:underline underline decoration-dotted underline-offset-2 focus:outline-none cursor-pointer"
                            title="View complete order details and items"
                          >
                            {ord.id}
                          </button>
                          <div className="text-[10px] font-normal text-slate-400 md:hidden mt-0.5">{ord.date}</div>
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
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 font-mono hidden md:table-cell whitespace-nowrap">{ord.date}</td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-semibold text-slate-900 min-w-[140px] max-w-[230px] break-words">
                          {ord.customer}
                          {ord.sourceEnquiryId && (
                            <div className="text-[10px] font-mono text-slate-500 font-normal lg:hidden mt-0.5">
                              Ref: {ord.sourceEnquiryId}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono text-slate-600 hidden lg:table-cell whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {ord.sourceEnquiryId ? (
                            <Link
                              href={`/enquiries?id=${encodeURIComponent(ord.sourceEnquiryId)}`}
                              className="bg-slate-100 hover:bg-orange-50 hover:text-orange-700 px-1.5 py-0.5 rounded border border-slate-200 transition-colors"
                              title="Open source enquiry details"
                            >
                              {ord.sourceEnquiryId}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 hidden xl:table-cell">
                          {ord.modeOfDispatch ? (
                            <div>
                              <span>{ord.modeOfDispatch}</span>
                              {ord.docketNumber && <span className="font-mono text-[10px] text-slate-400 block">Dk: {ord.docketNumber}</span>}
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-700 max-w-[200px] truncate hidden 2xl:table-cell" title={ord.allSummary}>
                          {ord.allSummary || `${ord.items?.length || 0} item(s)`}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">
                          {(() => {
                            const meta = getDispatchStageMeta(getOrderDispatchStage(ord));
                            return (
                              <span
                                className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase border ${meta.badgeClass}`}
                              >
                                {ord.status || meta.shortLabel}
                              </span>
                            );
                          })()}
                        </td>
                        <td
                          className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(ord)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                              title="View full order details"
                            >
                              <Eye className="w-3 h-3 text-slate-600" />
                              <span className="hidden xl:inline">Details</span>
                            </button>
                            <Link
                              href={`/dispatch?id=${encodeURIComponent(ord.id)}`}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-medium transition-colors"
                              title="Track or update order dispatch"
                            >
                              <Truck className="w-3 h-3" />
                              <span className="hidden sm:inline">Dispatch</span>
                            </Link>
                            {canGeneratePI && (
                              <Link
                                href={`/pi?order=${ord.id}`}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors border ${
                                  isPanels
                                    ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                }`}
                                title="Generate Proforma Invoice"
                              >
                                <Receipt className="w-3 h-3" />
                                <span className="hidden sm:inline">Generate PI</span>
                              </Link>
                            )}
                            <AdminDeleteButton
                              label={`Order ${ord.id} (${ord.customer})`}
                              endpoint={`/orders?id=${encodeURIComponent(ord.id)}&company=${ord.company || (isPanels ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS')}`}
                              onDeleted={fetchOrders}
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

        {/* Convert Modal */}
        {showConvertModal && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
            onClick={() => setShowConvertModal(false)}
          >
            <div
              className="bg-white rounded-lg shadow-xl max-w-lg w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="text-sm font-bold text-slate-900">Convert Enquiry to Order</h2>
                <button onClick={() => setShowConvertModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">
                  &times;
                </button>
              </div>

              <form onSubmit={handleConvert} className="p-6 space-y-4 text-xs">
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mode of Dispatch</label>
                    <input
                      type="text"
                      placeholder="e.g. Transport, Courier, By Hand"
                      value={modeOfDispatch}
                      onChange={(e) => setModeOfDispatch(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Docket / LR Number</label>
                    <input
                      type="text"
                      placeholder="e.g. VRL-982310"
                      value={docketNumber}
                      onChange={(e) => setDocketNumber(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-600 space-y-1">
                  <div>* Automatically inherits entity from the source enquiry.</div>
                  <div>* Allocates entity-specific order sequence (AE/26-27/O or AP/26-27/O).</div>
                  <div>* Links order details cleanly to the source enquiry history.</div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowConvertModal(false)}
                    className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold transition-colors disabled:opacity-50"
                  >
                    {submitting ? 'Converting...' : 'Confirm Order Conversion'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Order Detail Inspection Modal */}
        {selectedOrder && (
          <OrderModal
            isOpen={!!selectedOrder}
            onClose={() => setSelectedOrder(null)}
            order={selectedOrder}
          />
        )}
      </main>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading Orders...</div>}>
      <OrdersContent />
    </Suspense>
  );
}
