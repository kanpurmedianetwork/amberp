'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Truck,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  PackageCheck,
  Navigation,
  ExternalLink,
  AlertCircle,
  Eye,
  Edit3,
  ShoppingCart,
  MapPin,
  X,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { OrderModal } from '../../components/documents/OrderModal';
import { apiRequest } from '../../lib/api';
import { CompanyEntity, DispatchStage, Order } from '../../types';
import { DISPATCH_STAGES, getDispatchStageMeta, getOrderDispatchStage } from '../../lib/dispatch';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

interface DispatchFormState {
  dispatchStatus: DispatchStage;
  modeOfDispatch: string;
  transporterName: string;
  docketNumber: string;
  vehicleNumber: string;
  trackingUrl: string;
  dispatchDate: string;
  expectedDeliveryDate: string;
  deliveredDate: string;
  dispatchRemarks: string;
}

const DISPATCH_MODES = ['Transport', 'Courier', 'Part Load', 'Full Truck', 'By Hand', 'Self Pickup'];

function DispatchContent() {
  const searchParams = useSearchParams();
  const orderIdParam = searchParams.get('id');
  const { canConvertOrder } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [orders, setOrders] = useState<Order[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [stageFilter, setStageFilter] = useState<DispatchStage | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [inspectOrder, setInspectOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [handledDeepLinkId, setHandledDeepLinkId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [formState, setFormState] = useState<DispatchFormState>({
    dispatchStatus: 'PENDING',
    modeOfDispatch: 'Transport',
    transporterName: '',
    docketNumber: '',
    vehicleNumber: '',
    trackingUrl: '',
    dispatchDate: '',
    expectedDeliveryDate: '',
    deliveredDate: '',
    dispatchRemarks: '',
  });

  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchOrders = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);
      const reqInit: RequestInit = forceRefresh ? { cache: 'no-store' } : {};
      const res = await apiRequest<{ orders: Order[] }>(`/orders?${params.toString()}`, reqInit);
      setOrders(res.orders || []);
      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search.trim()) {
        setAllOrders(res.orders || []);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load orders for dispatch tracking.');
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
        .then((res) => setAllOrders(res.orders || []))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  const openDispatchModal = (ord: Order) => {
    setModalError('');
    setEditingOrder(ord);
    setFormState({
      dispatchStatus: getOrderDispatchStage(ord),
      modeOfDispatch: ord.modeOfDispatch || 'Transport',
      transporterName: ord.transporterName || '',
      docketNumber: ord.docketNumber || '',
      vehicleNumber: ord.vehicleNumber || '',
      trackingUrl: ord.trackingUrl || '',
      dispatchDate: ord.dispatchDate || '',
      expectedDeliveryDate: ord.expectedDeliveryDate || '',
      deliveredDate: ord.deliveredDate || '',
      dispatchRemarks: ord.dispatchRemarks || '',
    });
  };

  useEffect(() => {
    if (!orderIdParam || handledDeepLinkId === orderIdParam) return;
    const pool = allOrders.length > 0 ? allOrders : orders;
    const matched = pool.find((o) => o.id === orderIdParam || o.orderId === orderIdParam);
    if (matched) {
      setHandledDeepLinkId(orderIdParam);
      if (canConvertOrder) {
        openDispatchModal(matched);
      } else {
        setInspectOrder(matched);
      }
    }
  }, [orderIdParam, orders, allOrders, handledDeepLinkId, canConvertOrder]);

  const handleSaveDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSaving(true);
    setModalError('');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const targetCompany: CompanyEntity =
        editingOrder.company || (editingOrder.id.includes('AP/') ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS');

      const res = await apiRequest<{ order: Order; message: string }>('/orders/dispatch', {
        method: 'PUT',
        body: JSON.stringify({
          id: editingOrder.id,
          company: targetCompany,
          ...formState,
        }),
      });
      setSuccessMsg(res.message || `Dispatch tracking updated for ${editingOrder.id}.`);
      setEditingOrder(null);
      await fetchOrders(true);
    } catch (err: any) {
      setModalError(err.message || 'Failed to update dispatch details.');
    } finally {
      setSaving(false);
    }
  };

  const countEngineers = allOrders.filter(
    (o) => o.company === 'AMBICA_ENGINEERS' || (!o.company && !o.id.includes('AP/'))
  ).length;
  const countPanels = allOrders.filter(
    (o) => o.company === 'AMBICA_PANELS' || o.id.includes('AP/')
  ).length;

  const stageCounts = orders.reduce<Record<DispatchStage, number>>(
    (acc, o) => {
      const st = getOrderDispatchStage(o);
      acc[st] += 1;
      return acc;
    },
    { PENDING: 0, READY_TO_DISPATCH: 0, DISPATCHED: 0, IN_TRANSIT: 0, DELIVERED: 0 }
  );

  const visibleOrders =
    stageFilter === 'ALL' ? orders : orders.filter((o) => getOrderDispatchStage(o) === stageFilter);

  const stageIcons: Record<DispatchStage, React.ReactNode> = {
    PENDING: <Clock className="w-4 h-4 text-slate-500" />,
    READY_TO_DISPATCH: <PackageCheck className="w-4 h-4 text-amber-600" />,
    DISPATCHED: <Truck className="w-4 h-4 text-blue-600" />,
    IN_TRANSIT: <Navigation className="w-4 h-4 text-indigo-600" />,
    DELIVERED: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
  };

  return (
    <div>
      <Header
        title="Dispatch Flow & Order Tracking"
        subtitle="Track Purchase Orders from packing readiness through transporter dispatch and final delivery"
        actionText="Purchase Orders"
        actionHref="/orders"
      />

      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CompanyTabs
            selected={selectedCompany}
            onChange={(val) => setSelectedCompany(val)}
            counts={
              allOrders.length > 0
                ? { ALL: allOrders.length, AMBICA_ENGINEERS: countEngineers, AMBICA_PANELS: countPanels }
                : undefined
            }
          />
          <div className="flex items-center gap-2">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-slate-500" />
              <span>View All Orders</span>
            </Link>
            <button
              type="button"
              onClick={() => fetchOrders(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Interactive Stage Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => setStageFilter('ALL')}
            className={`text-left p-3.5 rounded-xl border transition-all ${
              stageFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-medium opacity-75">Total Orders</div>
            <div className="text-xl font-bold tabular-nums mt-1">{orders.length}</div>
          </button>

          {DISPATCH_STAGES.map((stage) => {
            const active = stageFilter === stage.value;
            return (
              <button
                key={stage.value}
                type="button"
                onClick={() => setStageFilter(active ? 'ALL' : stage.value)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-[11px] font-medium ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                    {stage.shortLabel}
                  </span>
                  {!active && stageIcons[stage.value]}
                </div>
                <div className="text-xl font-bold tabular-nums mt-1">{stageCounts[stage.value]}</div>
              </button>
            );
          })}
        </div>

        {/* Feedback Banners */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Search Toolbar */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order No, Customer, Docket/LR No, or Transporter..."
              className="w-full h-9 pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900 focus:bg-white transition-colors"
            />
          </div>
          <div className="text-[11px] text-slate-500">
            Showing <b className="text-slate-800">{visibleOrders.length}</b> of {orders.length} orders
            {stageFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStageFilter('ALL')}
                className="ml-2 text-orange-600 hover:underline font-medium"
              >
                Clear filter
              </button>
            )}
          </div>
        </div>

        {/* Dispatch Tracking Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3.5">Order No</th>
                  <th className="py-3 px-2.5 hidden sm:table-cell">Entity</th>
                  <th className="py-3 px-3.5">Customer &amp; Destination</th>
                  <th className="py-3 px-3.5 hidden lg:table-cell">Progress</th>
                  <th className="py-3 px-3.5 hidden md:table-cell">Mode / Transporter &amp; Docket</th>
                  <th className="py-3 px-3.5 hidden xl:table-cell">Dispatch / Delivery</th>
                  <th className="py-3 px-3.5">Stage</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Loading dispatch pipeline...
                    </td>
                  </tr>
                ) : visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No orders match this dispatch filter.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((ord, idx) => {
                    const isPanels = ord.company === 'AMBICA_PANELS' || ord.id.includes('AP/');
                    const stage = getOrderDispatchStage(ord);
                    const meta = getDispatchStageMeta(stage);
                    const location = [ord.city, ord.state].filter(Boolean).join(', ');
                    return (
                      <tr
                        key={`${ord.id}-${idx}`}
                        className="hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setInspectOrder(ord)}
                            className={`font-mono font-bold hover:underline text-left ${
                              isPanels ? 'text-indigo-600' : 'text-emerald-700'
                            }`}
                          >
                            {ord.id}
                          </button>
                          <div className="text-[10px] text-slate-400 font-mono">{ord.date}</div>
                        </td>
                        <td className="py-2.5 px-2.5 hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              isPanels
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                          >
                            {isPanels ? 'AP' : 'AE'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 max-w-[240px]">
                          <div className="font-semibold text-slate-900 truncate" title={ord.customer}>
                            {ord.customer}
                          </div>
                          {location && (
                            <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" />
                              <span className="truncate">{location}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 hidden lg:table-cell whitespace-nowrap">
                          <div className="flex items-center gap-1" title={meta.label}>
                            {DISPATCH_STAGES.map((s) => {
                              const done = s.step <= meta.step;
                              return (
                                <span
                                  key={s.value}
                                  className={`h-1.5 w-5 rounded-full transition-colors ${
                                    done ? meta.dotClass : 'bg-slate-200'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            Step {meta.step + 1} of {DISPATCH_STAGES.length}
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 hidden md:table-cell">
                          <div className="text-slate-800 font-medium">
                            {ord.modeOfDispatch || 'Not assigned'}
                            {ord.transporterName && (
                              <span className="text-slate-500 font-normal"> &bull; {ord.transporterName}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                            {ord.docketNumber ? (
                              <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">
                                Dk: {ord.docketNumber}
                              </span>
                            ) : (
                              <span className="text-slate-400">No docket yet</span>
                            )}
                            {ord.trackingUrl && (
                              <a
                                href={ord.trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-medium"
                              >
                                <span>Track</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 hidden xl:table-cell whitespace-nowrap text-[11px] font-mono text-slate-600">
                          <div>Disp: {ord.dispatchDate || '-'}</div>
                          <div className="text-slate-400">
                            {ord.deliveredDate
                              ? `Deliv: ${ord.deliveredDate}`
                              : ord.expectedDeliveryDate
                              ? `ETA: ${ord.expectedDeliveryDate}`
                              : 'ETA: -'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectOrder(ord)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded text-[11px] font-medium transition-colors"
                              title="View full order"
                            >
                              <Eye className="w-3 h-3" />
                              <span className="hidden xl:inline">Order</span>
                            </button>
                            {canConvertOrder && (
                              <button
                                type="button"
                                onClick={() => openDispatchModal(ord)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-white transition-colors ${
                                  isPanels
                                    ? 'bg-indigo-600 hover:bg-indigo-700'
                                    : 'bg-slate-900 hover:bg-slate-800'
                                }`}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Update</span>
                              </button>
                            )}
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
      </div>

      {/* Update Dispatch Tracking Modal */}
      {editingOrder && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-orange-600" />
                  <span>Update Dispatch Tracking — {editingOrder.id}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{editingOrder.customer}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDispatch} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Dispatch Stage</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {DISPATCH_STAGES.map((st) => {
                    const active = formState.dispatchStatus === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => setFormState((prev) => ({ ...prev, dispatchStatus: st.value }))}
                        className={`px-2 py-2 rounded-lg border text-[11px] font-semibold transition-all text-center ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mode of Dispatch</label>
                  <select
                    value={formState.modeOfDispatch}
                    onChange={(e) => setFormState((prev) => ({ ...prev, modeOfDispatch: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                  >
                    {DISPATCH_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transporter / Courier</label>
                  <input
                    type="text"
                    value={formState.transporterName}
                    onChange={(e) => setFormState((prev) => ({ ...prev, transporterName: e.target.value }))}
                    placeholder="e.g. VRL Logistics, BlueDart, TCI"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Docket / LR / AWB No.</label>
                  <input
                    type="text"
                    value={formState.docketNumber}
                    onChange={(e) => setFormState((prev) => ({ ...prev, docketNumber: e.target.value }))}
                    placeholder="e.g. LR-984512"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vehicle Number (Optional)</label>
                  <input
                    type="text"
                    value={formState.vehicleNumber}
                    onChange={(e) => setFormState((prev) => ({ ...prev, vehicleNumber: e.target.value }))}
                    placeholder="e.g. UP16AB1234"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono uppercase focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Live Tracking URL (Optional)</label>
                <input
                  type="url"
                  value={formState.trackingUrl}
                  onChange={(e) => setFormState((prev) => ({ ...prev, trackingUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dispatch Date</label>
                  <input
                    type="date"
                    value={formState.dispatchDate}
                    onChange={(e) => setFormState((prev) => ({ ...prev, dispatchDate: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={formState.expectedDeliveryDate}
                    onChange={(e) => setFormState((prev) => ({ ...prev, expectedDeliveryDate: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Delivered Date</label>
                  <input
                    type="date"
                    value={formState.deliveredDate}
                    onChange={(e) => setFormState((prev) => ({ ...prev, deliveredDate: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dispatch Notes / POD Remarks</label>
                <textarea
                  rows={2}
                  value={formState.dispatchRemarks}
                  onChange={(e) => setFormState((prev) => ({ ...prev, dispatchRemarks: e.target.value }))}
                  placeholder="Packing count, challan reference, or delivery confirmation notes..."
                  className="w-full p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="h-9 px-4 border border-slate-300 rounded-lg text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors"
                >
                  {saving ? 'Saving...' : 'Save Tracking Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inspectOrder && (
        <OrderModal isOpen={Boolean(inspectOrder)} onClose={() => setInspectOrder(null)} order={inspectOrder} />
      )}
    </div>
  );
}

export default function DispatchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400 text-xs">Loading Dispatch Flow...</div>}>
      <DispatchContent />
    </Suspense>
  );
}
