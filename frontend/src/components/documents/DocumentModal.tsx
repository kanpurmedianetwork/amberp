'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Edit3,
  History,
  Eye,
  Plus,
  Trash2,
  Save,
  X,
  AlertCircle,
  Shield,
  Clock,
  User,
  Globe,
  Printer,
  RotateCcw,
  CheckCircle2,
  Building2,
  Phone,
  Mail,
  MapPin,
  Truck,
  Hash,
  FileText,
} from 'lucide-react';
import { Quotation, ProformaInvoice, DocumentItem, DocumentVersionSnapshot } from '../../types';
import {
  apiRequest,
  fetchAuthenticatedDocumentBlobUrl,
  openAuthenticatedDocument,
} from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { ProductSelect } from '../common/ProductSelect';
import { CommercialTermsSection, CommercialTermsSummary } from '../common/CommercialTermsSection';
import { calculateDocumentTotals, DEFAULT_COMMERCIAL_TERMS } from '../../lib/pricing';
import { DocumentItemsSummaryTable } from './DocumentItemsSummaryTable';

export type DocumentModalTab = 'details' | 'edit' | 'history' | 'preview';

interface DocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentType: 'QUOTATION' | 'PI';
  document: Quotation | ProformaInvoice;
  initialTab?: DocumentModalTab;
  onSaved: (updatedDoc: any) => void;
}

export function DocumentModal({
  isOpen,
  onClose,
  documentType,
  document,
  initialTab = 'details',
  onSaved,
}: DocumentModalProps) {
  const { user, isAdmin } = useAuth();
  const canEdit = user?.role !== 'VIEWER';
  const effectiveInitialTab: DocumentModalTab =
    initialTab === 'edit' && !canEdit ? 'details' : initialTab;
  const [activeTab, setActiveTab] = useState<DocumentModalTab>(effectiveInitialTab);

  // Edit Tab State
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [remarks, setRemarks] = useState('');
  const [packingForwarding, setPackingForwarding] = useState<number>(0);
  const [paymentTerms, setPaymentTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.payment);
  const [deliveryTerms, setDeliveryTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.delivery);
  const [freightTerms, setFreightTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.freight);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const previewEndpoint = document
    ? `/api/documents/view?type=${documentType === 'QUOTATION' ? 'quotation' : 'pi'}&id=${encodeURIComponent(document.id)}`
    : '';

  useEffect(() => {
    if (!isOpen || activeTab !== 'preview' || !previewEndpoint) return;
    let cancelled = false;
    let createdUrl = '';
    setPreviewLoading(true);
    fetchAuthenticatedDocumentBlobUrl(previewEndpoint)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setPreviewBlobUrl(blobUrl);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load document preview.');
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, activeTab, previewEndpoint, document?.version]);

  useEffect(() => {
    if (isOpen && document) {
      setActiveTab(initialTab === 'edit' && !canEdit ? 'details' : initialTab);
      if (document.items && document.items.length > 0) {
        setItems(
          document.items.map((it) => ({
            description: it.description || '',
            qty: it.qty || 1,
            unitPrice: it.unitPrice || 0,
            amount: it.amount || (it.qty || 1) * (it.unitPrice || 0),
            hsn: it.hsn || '',
          }))
        );
      } else {
        setItems([{ description: '', qty: 1, unitPrice: 0, amount: 0, hsn: '' }]);
      }
      setRemarks(document.remarks || '');
      setPackingForwarding(document.packingForwarding || 0);
      setPaymentTerms(document.paymentTerms || DEFAULT_COMMERCIAL_TERMS.payment);
      setDeliveryTerms(document.deliveryTerms || DEFAULT_COMMERCIAL_TERMS.delivery);
      setFreightTerms(document.freightTerms || DEFAULT_COMMERCIAL_TERMS.freight);
      setChangeNote('');
      setError(null);
      setSuccessToast(null);
    }
  }, [isOpen, document, initialTab]);

  if (!isOpen || !document) return null;

  const isPanels = document.company === 'AMBICA_PANELS' || document.id.includes('APIPL');
  const currentVersion = document.version || 1;
  const historyList = document.versionHistory || [];

  const handleItemChange = (index: number, field: keyof DocumentItem, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      if (field === 'qty' || field === 'unitPrice') {
        const qty = field === 'qty' ? parseFloat(value) || 0 : current.qty || 0;
        const price = field === 'unitPrice' ? parseFloat(value) || 0 : current.unitPrice || 0;
        current.amount = Math.round(qty * price * 100) / 100;
      }

      if (field === 'description' && (!current.hsn || current.hsn === '')) {
        const d = (value || '').toLowerCase();
        if (d.includes('press plate') || d.includes('ss plate') || d.includes('mould') || d.includes('texture')) {
          current.hsn = '73269099';
        } else if (d.includes('cushion') || d.includes('press pad')) {
          current.hsn = '84799090';
        } else if (d.includes('pump')) {
          current.hsn = '84136020';
        } else if (d.includes('valve')) {
          current.hsn = '84812000';
        } else if (d.includes('gear')) {
          current.hsn = '84834000';
        }
      }

      next[index] = current;
      return next;
    });
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        description: '',
        qty: 1,
        unitPrice: 0,
        amount: 0,
        hsn: isPanels ? '73269099' : '84799090',
      },
    ]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRestoreFromHistory = (snapshot: DocumentVersionSnapshot) => {
    if (!snapshot.items || snapshot.items.length === 0) return;
    setItems(
      snapshot.items.map((it) => ({
        description: it.description || '',
        qty: it.qty || 1,
        unitPrice: it.unitPrice || 0,
        amount: it.amount || (it.qty || 1) * (it.unitPrice || 0),
        hsn: it.hsn || '',
      }))
    );
    setChangeNote(`Restored items and pricing configuration from snapshot v${snapshot.version}`);
    setActiveTab('edit');
    setSuccessToast(`Copied items from v${snapshot.version} into the editor. You can review and save.`);
    setTimeout(() => setSuccessToast(null), 5000);
  };

  const totals = calculateDocumentTotals(items, packingForwarding);
  const subTotal = totals.subTotal;
  const gstAmount = totals.gstAmount;
  const totalAmount = totals.grandTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const invalidItem = items.find((it) => !it.description.trim() || it.qty <= 0);
    if (invalidItem) {
      setError('Please provide a valid description and quantity > 0 for all items.');
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        documentType === 'QUOTATION'
          ? `/quotations/${encodeURIComponent(document.id)}`
          : `/pi/${encodeURIComponent(document.id)}`;

      const res = await apiRequest<{
        message: string;
        quotation?: any;
        pi?: any;
      }>(endpoint, {
        method: 'PUT',
        body: JSON.stringify({
          items,
          remarks,
          packingForwarding: totals.packingForwarding,
          paymentTerms: paymentTerms.trim() || DEFAULT_COMMERCIAL_TERMS.payment,
          deliveryTerms: deliveryTerms.trim() || DEFAULT_COMMERCIAL_TERMS.delivery,
          freightTerms: freightTerms.trim() || '',
          changeNote: changeNote.trim() || `Updated pricing & items by ${user?.name || 'Executive'}`,
        }),
      });

      const updated = res.quotation || res.pi;
      onSaved(updated);
      setSuccessToast(`Saved Revision v${updated.version || currentVersion + 1} successfully.`);
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: any) {
      setError(err.message || 'Failed to update document.');
    } finally {
      setSaving(false);
    }
  };

  const quotationDoc = documentType === 'QUOTATION' ? (document as Quotation) : null;
  const piDoc = documentType === 'PI' ? (document as ProformaInvoice) : null;
  const locationText =
    document.city && document.state
      ? `${document.city}, ${document.state}`
      : document.city || document.state || 'Not Specified';

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className={`px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-2 ${isPanels ? 'bg-indigo-50/80' : 'bg-orange-50/80'}`}>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-black uppercase border ${
                  isPanels
                    ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                    : 'bg-orange-100 text-orange-800 border-orange-300'
                }`}
              >
                {isPanels ? 'Ambica Panels' : 'Ambica Engineers'}
              </span>
              <h2 className="text-base font-bold text-slate-900">
                {documentType === 'QUOTATION' ? 'Quotation' : 'Proforma Invoice'}:{' '}
                <span className="font-mono text-slate-900">{document.id}</span>
              </h2>
              <span className="px-2 py-0.5 rounded text-xs bg-slate-200 text-slate-800 font-bold border border-slate-300">
                Active v{currentVersion}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Customer: <b className="text-slate-800">{document.customer}</b> &bull; Date: {document.date}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Respective Tabs Bar */}
        <div className="flex items-center border-b border-slate-200 bg-slate-100/70 px-3 sm:px-6 gap-1 sm:gap-2 text-xs font-semibold overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`py-3 px-4 border-b-2 font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'details'
                ? isPanels
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-orange-600 text-orange-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Full Details</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`py-3 px-4 border-b-2 font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'edit'
                  ? isPanels
                    ? 'border-indigo-600 text-indigo-700 bg-white'
                    : 'border-orange-600 text-orange-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Pricing &amp; Items</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700 font-bold">
                {items.length}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`py-3 px-4 border-b-2 font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'history'
                ? isPanels
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-orange-600 text-orange-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Version History</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                historyList.length > 0 ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {historyList.length > 0 ? `${historyList.length} of 2` : '0'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`py-3 px-4 border-b-2 font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'preview'
                ? isPanels
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-orange-600 text-orange-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Document Preview</span>
          </button>
        </div>

        {/* Modal Body / Tab Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 text-xs">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successToast && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
              <span>{successToast}</span>
            </div>
          )}

          {/* TAB 0: FULL DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50/80 p-4 rounded-lg border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                    <Building2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Customer &amp; Contact Information</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Customer / Organization</span>
                      <span className="font-bold text-slate-900">{document.customer}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                        <User className="w-3 h-3" /> Contact Person
                      </span>
                      <span className="text-slate-800 font-medium">{document.contactPerson || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Location
                      </span>
                      <span className="text-slate-800">{locationText}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Phone
                      </span>
                      <span className="font-mono text-slate-800">{document.phone || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                        <Mail className="w-3 h-3" /> Email
                      </span>
                      <span className="font-mono text-slate-800 break-all">{document.email || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50/80 p-4 rounded-lg border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                    <Hash className="w-3.5 h-3.5 text-slate-500" />
                    <span>Document Metadata &amp; References</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        {quotationDoc ? 'Source Enquiry' : 'Source Order'}
                      </span>
                      {quotationDoc?.sourceEnquiryId ? (
                        <Link
                          href={`/enquiries?id=${encodeURIComponent(quotationDoc.sourceEnquiryId)}`}
                          className="font-mono font-bold text-orange-600 hover:underline"
                        >
                          {quotationDoc.sourceEnquiryId}
                        </Link>
                      ) : piDoc?.sourceOrderId ? (
                        <Link
                          href={`/orders?id=${encodeURIComponent(piDoc.sourceOrderId)}`}
                          className="font-mono font-bold text-emerald-700 hover:underline"
                        >
                          {piDoc.sourceOrderId}
                        </Link>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Status &amp; Version</span>
                      <span className="font-semibold text-slate-800">
                        {document.status || 'Generated'} &bull; v{currentVersion}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Assigned Executive</span>
                      <span className="text-slate-800 font-medium">{document.assignedPerson || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Reference</span>
                      <span className="text-slate-800">{document.reference || '-'}</span>
                    </div>
                    {piDoc && (
                      <>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                            <Truck className="w-3 h-3" /> Transport Via
                          </span>
                          <span className="text-slate-800">{piDoc.transportVia || '-'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">PO Number / Date</span>
                          <span className="font-mono text-slate-800">
                            {piDoc.purchaseOrder || '-'}
                            {piDoc.orderDate ? ` (${piDoc.orderDate})` : ''}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {(document.lastModifiedAt || document.lastChangeNote) && (
                <div className="p-3 bg-amber-50/70 rounded-lg border border-amber-200 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-amber-900">Last Revision:</span>{' '}
                    <span>{document.lastModifiedByName || 'Executive'}</span>
                    {isAdmin && document.lastModifiedByIp && <span className="font-mono text-slate-500"> ({document.lastModifiedByIp})</span>}
                    {document.lastModifiedAt && (
                      <span className="text-slate-500"> on {new Date(document.lastModifiedAt).toLocaleString('en-IN')}</span>
                    )}
                  </div>
                  {document.lastChangeNote && (
                    <span className="italic text-slate-600">&ldquo;{document.lastChangeNote}&rdquo;</span>
                  )}
                </div>
              )}

              {document.allSummary && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Summary Note</span>
                  <span>{document.allSummary}</span>
                </div>
              )}

              <DocumentItemsSummaryTable
                items={document.items}
                packingForwarding={document.packingForwarding}
                title="Itemized Pricing Breakdown"
              />

              <CommercialTermsSummary
                paymentTerms={document.paymentTerms}
                deliveryTerms={document.deliveryTerms}
                freightTerms={document.freightTerms}
                packingForwarding={document.packingForwarding}
              />

              {document.remarks && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Remarks / Terms</span>
                  <span className="whitespace-pre-wrap">{document.remarks}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('edit')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg font-semibold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Edit Pricing &amp; Items</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg font-semibold transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-600" />
                    <span>Preview Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthenticatedDocument(previewEndpoint)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold shadow-xs transition-colors ${
                      isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Open / Print PDF</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: EDIT PRICING & ITEMS */}
          {activeTab === 'edit' && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Audit Identity Notice */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-slate-600 text-[11px]">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span>
                    Editor: <b className="text-slate-800">{user?.name || 'Executive'}</b> ({user?.email || 'authenticated'}) &bull; Role: <b>{user?.role || 'SALES'}</b>
                  </span>
                </div>
                <span className="text-slate-400 italic">Changes are saved to document revision history</span>
              </div>

              {/* Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-bold text-slate-800 text-xs uppercase tracking-wide">
                    Line Items & Pricing ({items.length})
                  </label>
                  <button
                    type="button"
                    onClick={addItem}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold text-white shadow-sm transition-colors ${
                      isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto md:overflow-visible bg-slate-50/50">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 w-8 text-center">#</th>
                        <th className="px-3 py-2 min-w-[200px] w-5/12">Description *</th>
                        <th className="px-3 py-2 w-28">HSN Code</th>
                        <th className="px-3 py-2 w-20 text-center">Qty *</th>
                        <th className="px-3 py-2 w-28 text-right">Unit Price (₹)</th>
                        <th className="px-3 py-2 w-28 text-right">Amount (₹)</th>
                        <th className="px-2 py-2 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {items.map((it, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <ProductSelect
                              value={it.description}
                              company={document.company}
                              onSelectProduct={(prod, suggestedHsn) => {
                                setItems((prev) => {
                                  const next = [...prev];
                                  const currentPrice = prod.defaultPrice && prod.defaultPrice > 0 ? prod.defaultPrice : next[idx].unitPrice || 0;
                                  next[idx] = {
                                    ...next[idx],
                                    description: prod.description,
                                    unitPrice: currentPrice,
                                    amount: Math.round((next[idx].qty || 1) * currentPrice * 100) / 100,
                                    hsn: suggestedHsn || next[idx].hsn || '84799090',
                                  };
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={it.hsn || ''}
                              onChange={(e) => handleItemChange(idx, 'hsn', e.target.value)}
                              placeholder="84799090"
                              className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-slate-700"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              required
                              value={it.qty}
                              onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-center font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={it.unitPrice || ''}
                              onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                              placeholder="0.00"
                              className="w-full px-2 py-1 border border-slate-200 rounded text-right font-mono"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                            ₹ {(it.amount || (it.qty * (it.unitPrice || 0))).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              disabled={items.length <= 1}
                              className="text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed p-1 rounded"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Forwarding, Packaging & Commercial Terms */}
              <CommercialTermsSection
                packingForwarding={packingForwarding}
                onPackingForwardingChange={setPackingForwarding}
                paymentTerms={paymentTerms}
                onPaymentTermsChange={setPaymentTerms}
                deliveryTerms={deliveryTerms}
                onDeliveryTermsChange={setDeliveryTerms}
                freightTerms={freightTerms}
                onFreightTermsChange={setFreightTerms}
                accentColor={isPanels ? 'indigo' : 'orange'}
                compact
              />

              {/* Calculations Summary & Revision Note */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Revision Reason / Change Note *
                  </label>
                  <textarea
                    rows={3}
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="e.g. Revised plate rates per client purchase order, added replacement gasket"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-orange-500 text-xs"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    A copy of current <b>v{currentVersion}</b> will be archived into Version History (up to 2 copies kept).
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-slate-600">
                    <span>Sub Total:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      ₹ {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Forwarding &amp; Packaging:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {totals.packingForwarding > 0
                        ? `₹ ${totals.packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : 'Nil'}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST @ 18%:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      ₹ {gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="border-t border-slate-300 pt-2 flex justify-between font-bold text-slate-900 text-sm">
                    <span>Total Amount:</span>
                    <span className={`font-mono ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`}>
                      ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg font-bold text-white shadow-sm transition-all disabled:opacity-50 ${
                    isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving & Archiving Snapshot...' : `Save Revision v${currentVersion + 1}`}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: VERSION HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              {/* Current Active Version Card */}
              <div className="border-2 border-emerald-300 rounded-xl p-4 bg-emerald-50/30">
                <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-xs font-black uppercase bg-emerald-600 text-white shadow-sm">
                      v{currentVersion} (Current Active)
                    </span>
                    <span className="text-slate-600 text-xs font-medium">
                      {document.lastModifiedAt ? new Date(document.lastModifiedAt).toLocaleString('en-IN') : 'Latest Document State'}
                    </span>
                  </div>
                  <div className="font-mono font-bold text-slate-900 text-sm">
                    Total: ₹ {totalAmount.toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Modified By: <b>{document.lastModifiedByName || 'Executive'}</b> ({document.lastModifiedByEmail || '-'})
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Client IP: <span className="font-mono font-semibold text-slate-700">{document.lastModifiedByIp || 'Direct Session'}</span>
                      </span>
                    </div>
                  )}
                  {document.lastChangeNote && (
                    <div className="col-span-2 text-slate-700 bg-white/80 p-2 rounded border border-emerald-100">
                      Change Note: <i>&ldquo;{document.lastChangeNote}&rdquo;</i>
                    </div>
                  )}
                </div>

                <div className="mt-3 bg-white rounded-lg border border-emerald-200 overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-100/50 text-slate-700 font-semibold border-b border-emerald-200">
                      <tr>
                        <th className="px-3 py-1.5">Description</th>
                        <th className="px-3 py-1.5 text-center">HSN</th>
                        <th className="px-3 py-1.5 text-center">Qty</th>
                        <th className="px-3 py-1.5 text-right">Unit Price</th>
                        <th className="px-3 py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {document.items.map((it, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="px-3 py-1.5 font-medium">{it.description}</td>
                          <td className="px-3 py-1.5 text-center font-mono text-[11px] text-slate-600">{it.hsn || '-'}</td>
                          <td className="px-3 py-1.5 text-center font-semibold">{it.qty}</td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {it.unitPrice ? `₹ ${it.unitPrice.toLocaleString('en-IN')}` : '-'}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-slate-900">
                            {it.amount ? `₹ ${it.amount.toLocaleString('en-IN')}` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Historical Snapshots Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Archived Prior Copies ({historyList.length} of 2)</span>
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Strict FIFO buffer preserving up to 2 prior version copies
                  </span>
                </div>

                {historyList.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-medium text-slate-600">No previous versions archived yet.</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      When you update pricing or add items in the Edit tab, previous versions will be archived here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {historyList.slice().reverse().map((snap, sIdx) => {
                      const snapTotal = snap.totals?.totalAmount ||
                        Math.round(snap.items.reduce((s, it) => s + (it.amount || (it.qty * (it.unitPrice || 0))), 0) * 1.18);

                      return (
                        <div
                          key={sIdx}
                          className="border border-slate-200 rounded-xl p-4 bg-slate-50 hover:bg-slate-100/70 transition-colors shadow-sm"
                        >
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-xs font-bold uppercase bg-slate-200 text-slate-700 border border-slate-300">
                                Snapshot v{snap.version}
                              </span>
                              <span className="text-slate-500 text-xs">
                                {snap.timestamp ? new Date(snap.timestamp).toLocaleString('en-IN') : 'Archived copy'}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-slate-800 text-xs">
                                Total: ₹ {snapTotal.toLocaleString('en-IN')}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRestoreFromHistory(snap)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-200 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 transition-colors shadow-xs"
                                title="Load this snapshot into editor"
                              >
                                <RotateCcw className="w-3 h-3 text-blue-600" />
                                <span>Load in Editor</span>
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              <span>
                                Captured By: <b>{snap.modifiedBy?.name || 'Executive'}</b> ({snap.modifiedBy?.email || '-'})
                              </span>
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-slate-400" />
                                <span>
                                  Client IP: <span className="font-mono font-semibold text-slate-700">{snap.modifiedBy?.ip || 'Direct'}</span>
                                </span>
                              </div>
                            )}
                            {snap.changeNote && (
                              <div className="col-span-2 text-slate-600 bg-white p-2 rounded border border-slate-200">
                                Note: <i>&ldquo;{snap.changeNote}&rdquo;</i>
                              </div>
                            )}
                          </div>

                          <div className="mt-2.5 bg-white rounded-lg border border-slate-200 overflow-hidden">
                            <table className="w-full text-[11px] text-left">
                              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-1">Description</th>
                                  <th className="px-3 py-1 text-center">HSN</th>
                                  <th className="px-3 py-1 text-center">Qty</th>
                                  <th className="px-3 py-1 text-right">Rate</th>
                                  <th className="px-3 py-1 text-right">Amount</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {snap.items.map((it, idx) => (
                                  <tr key={idx}>
                                    <td className="px-3 py-1 text-slate-800">{it.description}</td>
                                    <td className="px-3 py-1 text-center font-mono text-slate-500">{it.hsn || '-'}</td>
                                    <td className="px-3 py-1 text-center font-semibold">{it.qty}</td>
                                    <td className="px-3 py-1 text-right font-mono text-slate-600">
                                      {it.unitPrice ? `₹ ${it.unitPrice.toLocaleString('en-IN')}` : '-'}
                                    </td>
                                    <td className="px-3 py-1 text-right font-mono font-semibold text-slate-800">
                                      {it.amount ? `₹ ${it.amount.toLocaleString('en-IN')}` : '-'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DOCUMENT PREVIEW */}
          {activeTab === 'preview' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="text-slate-600 text-xs">
                  Live View of Generated Document &bull; Version: <b>v{currentVersion}</b>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthenticatedDocument(previewEndpoint)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-white shadow-sm ${
                      isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Open / Print PDF</span>
                  </button>
                </div>
              </div>

              <div className="w-full h-[60vh] sm:h-[520px] rounded-lg border border-slate-200 overflow-hidden bg-white shadow-inner flex items-center justify-center">
                {previewLoading ? (
                  <div className="text-xs text-slate-400">Loading secure document preview...</div>
                ) : previewBlobUrl ? (
                  <iframe src={previewBlobUrl} className="w-full h-full border-none" title="Document Preview" />
                ) : (
                  <div className="text-xs text-slate-400">Preview unavailable. Click Open / Print PDF above.</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
