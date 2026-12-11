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
  RotateCcw,
  CheckCircle2,
  FileText,
  ShoppingCart,
  Building,
  Phone,
  Mail,
  MapPin,
  Hash,
} from 'lucide-react';
import { Enquiry, DocumentItem, DocumentVersionSnapshot } from '../../types';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { ProductSelect } from '../common/ProductSelect';
import { CommercialTermsSection, CommercialTermsSummary } from '../common/CommercialTermsSection';
import { calculateDocumentTotals, DEFAULT_COMMERCIAL_TERMS } from '../../lib/pricing';
import { DocumentItemsSummaryTable } from './DocumentItemsSummaryTable';

export type EnquiryModalTab = 'edit' | 'history' | 'overview';

interface EnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry;
  initialTab?: EnquiryModalTab;
  onSaved: (updatedEnquiry: Enquiry) => void;
}

export function EnquiryModal({
  isOpen,
  onClose,
  enquiry,
  initialTab = 'overview',
  onSaved,
}: EnquiryModalProps) {
  const { user, isAdmin, canCreateEnquiry, canGenerateQuotation, canConvertOrder } = useAuth();
  const effectiveInitialTab: EnquiryModalTab =
    initialTab === 'edit' && !canCreateEnquiry ? 'overview' : initialTab;
  const [activeTab, setActiveTab] = useState<EnquiryModalTab>(effectiveInitialTab);

  // Edit Tab Form State
  const [customer, setCustomer] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [status, setStatus] = useState('Open');
  const [assignedPerson, setAssignedPerson] = useState('');
  const [remarks, setRemarks] = useState('');
  const [packingForwarding, setPackingForwarding] = useState<number>(0);
  const [paymentTerms, setPaymentTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.payment);
  const [deliveryTerms, setDeliveryTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.delivery);
  const [freightTerms, setFreightTerms] = useState<string>(DEFAULT_COMMERCIAL_TERMS.freight);
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && enquiry) {
      setActiveTab(initialTab === 'edit' && !canCreateEnquiry ? 'overview' : initialTab);
      setCustomer(enquiry.customer || '');
      setContactPerson(enquiry.contactPerson || '');
      setPhone(enquiry.phone || '');
      setEmail(enquiry.email || '');
      setCity(enquiry.city || '');
      setState(enquiry.state || '');
      setStatus(enquiry.status || 'Open');
      setAssignedPerson(enquiry.assignedPerson || '');
      setRemarks(enquiry.remarks || '');
      setPackingForwarding(enquiry.packingForwarding || 0);
      setPaymentTerms(enquiry.paymentTerms || DEFAULT_COMMERCIAL_TERMS.payment);
      setDeliveryTerms(enquiry.deliveryTerms || DEFAULT_COMMERCIAL_TERMS.delivery);
      setFreightTerms(enquiry.freightTerms || DEFAULT_COMMERCIAL_TERMS.freight);
      setChangeNote('');
      setError(null);
      setSuccessToast(null);

      if (enquiry.items && enquiry.items.length > 0) {
        setItems(
          enquiry.items.map((it) => ({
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
    }
  }, [isOpen, enquiry, initialTab]);

  if (!isOpen || !enquiry) return null;

  const isPanels = enquiry.company === 'AMBICA_PANELS' || enquiry.id.includes('AP');
  const currentVersion = enquiry.version || 1;
  const historyList = enquiry.versionHistory || [];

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
          current.hsn = '59119090';
        }
      }

      next[index] = current;
      return next;
    });
  };

  const handleAddItem = () => {
    setItems((prev) => [...prev, { description: '', qty: 1, unitPrice: 0, amount: 0, hsn: '' }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length === 1) {
      setError('An enquiry must contain at least one item.');
      return;
    }
    setError(null);
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRestoreFromHistory = (snap: DocumentVersionSnapshot) => {
    if (!snap.items || snap.items.length === 0) return;
    setItems(
      snap.items.map((it) => ({
        description: it.description || '',
        qty: it.qty || 1,
        unitPrice: it.unitPrice || 0,
        amount: it.amount || (it.qty || 1) * (it.unitPrice || 0),
        hsn: it.hsn || '',
      }))
    );
    setChangeNote(`Restored item configuration from Version v${snap.version}`);
    setActiveTab('edit');
    setSuccessToast(`Loaded configuration from snapshot v${snap.version} into editor.`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const totals = calculateDocumentTotals(items, packingForwarding);
  const subTotal = totals.subTotal;
  const gstAmount = totals.gstAmount;
  const grandTotal = totals.grandTotal;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim()) {
      setError('Customer name is required.');
      return;
    }
    if (items.length === 0) {
      setError('At least one item is required.');
      return;
    }
    for (let i = 0; i < items.length; i++) {
      if (!items[i].description.trim()) {
        setError(`Item #${i + 1} description cannot be empty.`);
        return;
      }
      if (!items[i].qty || items[i].qty <= 0) {
        setError(`Item #${i + 1} quantity must be greater than zero.`);
        return;
      }
    }
    if (!changeNote.trim()) {
      setError('A revision note / change reason is mandatory for the audit trail.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ enquiry: Enquiry; message: string }>(`/enquiries/${encodeURIComponent(enquiry.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          customer: customer.trim(),
          contactPerson: contactPerson.trim() || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          city: city.trim() || undefined,
          state: state.trim() || undefined,
          status,
          assignedPerson: assignedPerson.trim() || undefined,
          remarks: remarks.trim() || undefined,
          packingForwarding: totals.packingForwarding,
          paymentTerms: paymentTerms.trim() || DEFAULT_COMMERCIAL_TERMS.payment,
          deliveryTerms: deliveryTerms.trim() || DEFAULT_COMMERCIAL_TERMS.delivery,
          freightTerms: freightTerms.trim() || '',
          items,
          changeNote: changeNote.trim(),
        }),
      });

      setSuccessToast(`Enquiry ${enquiry.id} updated successfully to v${res.enquiry.version || currentVersion + 1}!`);
      onSaved(res.enquiry);
      setChangeNote('');
      setTimeout(() => {
        setSuccessToast(null);
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'Failed to update enquiry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-5xl w-full border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-extrabold uppercase border ${
                isPanels ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-orange-50 text-orange-700 border-orange-200'
              }`}
            >
              {isPanels ? 'Ambica Panels' : 'Ambica Engineers'}
            </span>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 font-mono tracking-tight">{enquiry.id}</h2>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-slate-200 text-slate-800 border border-slate-300">
                v{currentVersion}
              </span>
            </div>
            <span className="text-xs text-slate-500 hidden sm:inline">&bull;</span>
            <span className="text-xs font-semibold text-slate-700 truncate max-w-xs hidden sm:inline">
              {enquiry.customer}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CREATOR & AUDIT METADATA STRIP */}
        <div className="px-5 py-2 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-500" />
              <span>
                Generated By: <b>{enquiry.createdByName || enquiry.assignedPerson || 'Sales Executive'}</b>
              </span>
            </div>
            {isAdmin && (
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  Origin IP: <span className="font-mono font-semibold text-slate-800">{enquiry.createdByIp || 'Recorded'}</span>
                </span>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>Created: {enquiry.createdAt ? new Date(enquiry.createdAt).toLocaleString() : enquiry.date}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            <span className="font-medium text-emerald-800">Audit Trail Active (Max 2 History Copies)</span>
          </div>
        </div>

        {/* TABS NAVIGATION */}
        <div className="flex items-center border-b border-slate-200 bg-white px-5 gap-2 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'overview'
                ? isPanels
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                  : 'border-orange-600 text-orange-700 bg-orange-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Full Details</span>
          </button>

          {canCreateEnquiry && (
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === 'edit'
                  ? isPanels
                    ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                    : 'border-orange-600 text-orange-700 bg-orange-50/40'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Enquiry &amp; Items</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'history'
                ? 'border-amber-600 text-amber-800 bg-amber-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <History className="w-4 h-4 text-amber-600" />
            <span>
              Version History &amp; Audit
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 border border-amber-300">
                v{currentVersion} &bull; {historyList.length} prior {historyList.length === 1 ? 'copy' : 'copies'}
              </span>
            </span>
          </button>
        </div>

        {/* NOTIFICATIONS & TOASTS */}
        {error && (
          <div className="mx-5 mt-3 p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successToast && (
          <div className="mx-5 mt-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* MODAL BODY */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 bg-slate-50/50">
          {/* TAB 1: EDIT ENQUIRY & ITEMS */}
          {activeTab === 'edit' && (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Customer and Contact Details Grid */}
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <Building className="w-4 h-4 text-slate-500" />
                  <span>Customer & Contact Information</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="md:col-span-2">
                    <label className="block text-slate-700 font-semibold mb-1">Customer / Organization *</label>
                    <input
                      type="text"
                      required
                      value={customer}
                      onChange={(e) => setCustomer(e.target.value)}
                      placeholder="e.g. Greenlam Industries Ltd."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Contact Person</label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="e.g. Mr. Rajesh Sharma"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 bg-white font-semibold"
                    >
                      <option value="Open">Open</option>
                      <option value="Quotation Generated">Quotation Generated</option>
                      <option value="Order Created">Order Created</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Phone / Mobile</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="contact@customer.com"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Yamuna Nagar"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">State</label>
                    <input
                      type="text"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      placeholder="e.g. Haryana"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Items & Requirements Table */}
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="text-xs font-bold text-slate-800">Item Requirements & Specifications ({items.length})</div>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="overflow-x-auto md:overflow-visible">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-2 w-10 text-center">#</th>
                        <th className="px-2.5 py-2 min-w-[200px]">Item Description / Specifications *</th>
                        <th className="px-2.5 py-2 w-28 text-center">HSN Code</th>
                        <th className="px-2.5 py-2 w-24 text-center">Qty *</th>
                        <th className="px-2.5 py-2 w-32 text-right">Unit Rate (₹)</th>
                        <th className="px-2.5 py-2 w-32 text-right">Total (₹)</th>
                        <th className="px-2 py-2 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/60">
                          <td className="px-2.5 py-2 text-center font-mono text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="px-2.5 py-2">
                            <ProductSelect
                              value={item.description}
                              company={enquiry.company}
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
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              placeholder="73269099"
                              value={item.hsn || ''}
                              onChange={(e) => handleItemChange(idx, 'hsn', e.target.value)}
                              className="w-full px-2 py-1 text-center font-mono border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              value={item.qty || ''}
                              onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                              className="w-full px-2 py-1 text-center font-bold border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="relative">
                              <span className="absolute left-2 top-1 text-slate-400 font-mono">₹</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.unitPrice || ''}
                                onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                                className="w-full pl-5 pr-2 py-1 text-right font-mono border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                              />
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-800">
                            {item.amount && item.amount > 0 ? `₹ ${item.amount.toLocaleString('en-IN')}` : '-'}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors"
                              title="Delete row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Subtotals if rates provided */}
                {(subTotal > 0 || totals.packingForwarding > 0) && (
                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <div className="w-72 space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Items Subtotal:</span>
                        <span className="font-mono">₹ {subTotal.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Forwarding &amp; Packaging:</span>
                        <span className="font-mono">
                          {totals.packingForwarding > 0
                            ? `₹ ${totals.packingForwarding.toLocaleString('en-IN')}`
                            : 'Nil'}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>GST (18% Fixed):</span>
                        <span className="font-mono">₹ {gstAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-slate-900 font-bold border-t border-slate-200 pt-1">
                        <span>Est. Grand Total:</span>
                        <span className="font-mono text-sm">₹ {grandTotal.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                )}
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

              {/* Remarks & Mandatory Revision Note */}
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">General Remarks / Notes</label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Technical specifications, customer payment timeline, or dispatch constraints..."
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                  <label className="block text-xs font-bold text-amber-900 mb-1">
                    Revision Reason / Change Note *
                  </label>
                  <input
                    type="text"
                    required
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Explain why this enquiry is being revised (e.g. Added 2 textured plates per customer WhatsApp, corrected contact phone)..."
                    className="w-full px-3 py-1.5 text-xs border border-amber-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                  />
                  <div className="mt-1 text-[11px] text-amber-700 flex items-center gap-1.5">
                    <Shield className="w-3 h-3" />
                    <span>
                      Saving will archive current state as a historical copy (capped at 2 copies) and increment to <b>v{currentVersion + 1}</b>.
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-white shadow-sm transition-colors ${
                    isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                  } disabled:opacity-50`}
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving Changes...' : `Save as Version v${currentVersion + 1}`}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: VERSION HISTORY & AUDIT TRAIL */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-700" />
                  <span>
                    Immutable audit trail tracking <b>who generated this record</b> and subsequent modifications.
                  </span>
                </div>
                <span className="font-bold text-[11px] bg-blue-100 px-2 py-0.5 rounded border border-blue-300">
                  Rolling 2-Copy Buffer
                </span>
              </div>

              {/* 1. INITIAL RECORD GENERATION CARD */}
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase rounded border border-emerald-300">
                      Record Generated
                    </span>
                    <span className="text-xs font-bold text-slate-800">Origin Creation Event</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {enquiry.createdAt ? new Date(enquiry.createdAt).toLocaleString() : enquiry.date}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px] text-slate-600 pt-1">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Generated By: <b>{enquiry.createdByName || enquiry.assignedPerson || 'Sales Executive'}</b>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-slate-400" />
                    <span>Role: <b>{enquiry.createdByRole || 'SALES'}</b></span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Client IP: <span className="font-mono font-bold text-slate-700">{enquiry.createdByIp || 'Recorded'}</span>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Initial Date: {enquiry.date}</span>
                  </div>
                </div>
              </div>

              {/* 2. CURRENT ACTIVE VERSION CARD */}
              <div className="bg-white p-4 rounded-lg border-2 border-emerald-500/40 shadow-xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-emerald-500 text-white text-[10px] font-black uppercase rounded">
                      Active Live Record
                    </span>
                    <span className="text-xs font-bold text-slate-900">Version v{currentVersion}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {enquiry.lastModifiedAt ? new Date(enquiry.lastModifiedAt).toLocaleString() : enquiry.date}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px] text-slate-600 pt-1">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Modified By: <b>{enquiry.lastModifiedByName || enquiry.createdByName || enquiry.assignedPerson || 'Initial Author'}</b>
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Client IP: <span className="font-mono font-bold text-slate-700">{enquiry.lastModifiedByIp || enquiry.createdByIp || 'Recorded'}</span>
                      </span>
                    </div>
                  )}
                  <div className="col-span-2 text-slate-600 bg-slate-50 p-1.5 rounded border border-slate-200">
                    Latest Note: <i>&ldquo;{enquiry.lastChangeNote || 'Active live configuration'}&rdquo;</i>
                  </div>
                </div>
              </div>

              {/* 3. PRIOR VERSION SNAPSHOTS (MAX 2 COPIES) */}
              <div className="space-y-3 pt-2">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Archived Historical Snapshots (Max 2 Copies Retained)</span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    {historyList.length === 0 ? 'No prior revisions yet' : `${historyList.length} of 2 copies stored`}
                  </span>
                </div>

                {historyList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-white rounded-lg border border-slate-200">
                    This enquiry is currently on its initial version (v1). When edited, previous snapshots will appear here.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {historyList.map((snap, idx) => (
                      <div key={idx} className="bg-slate-50 p-4 rounded-lg border border-slate-200 shadow-2xs space-y-2">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-black uppercase rounded border border-amber-300">
                              Snapshot v{snap.version}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">
                              Archived on {new Date(snap.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRestoreFromHistory(snap)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-200 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 transition-colors shadow-2xs"
                            title="Load this snapshot into editor"
                          >
                            <RotateCcw className="w-3 h-3 text-blue-600" />
                            <span>Load in Editor</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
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

                        <div className="mt-2 bg-white rounded border border-slate-200 overflow-hidden">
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
                              {snap.items.map((it, itemIdx) => (
                                <tr key={itemIdx}>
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
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: FULL DETAILS & ACTIONS */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{enquiry.customer}</h3>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {enquiry.city || enquiry.state ? `${enquiry.city || ''}${enquiry.city && enquiry.state ? ', ' : ''}${enquiry.state || ''}` : 'Location Not Specified'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" />
                        Attn: {enquiry.contactPerson || '-'}
                      </span>
                      {enquiry.phone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {enquiry.phone}
                        </span>
                      )}
                      {enquiry.email && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Mail className="w-3 h-3 text-slate-400" />
                          {enquiry.email}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`font-bold px-2.5 py-1 rounded text-xs uppercase ${
                      enquiry.status === 'Open'
                        ? 'bg-blue-100 text-blue-800'
                        : enquiry.status === 'Quotation Generated'
                        ? 'bg-orange-100 text-orange-800'
                        : enquiry.status === 'Order Created'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {enquiry.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded border border-slate-100">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">Enquiry ID</span>
                    <span className="font-mono font-bold text-slate-800">{enquiry.id}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded border border-slate-100">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">Document Date</span>
                    <span className="font-mono font-medium text-slate-800">{enquiry.date || '-'}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded border border-slate-100">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">Assigned Executive</span>
                    <span className="font-semibold text-slate-800">{enquiry.assignedPerson || enquiry.createdByName || '-'}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded border border-slate-100">
                    <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1 flex items-center gap-1">
                      <Hash className="w-3 h-3" /> Reference / Version
                    </span>
                    <span className="font-semibold text-slate-800">
                      {enquiry.reference ? `${enquiry.reference} · ` : ''}v{currentVersion}
                    </span>
                  </div>
                </div>

                {(enquiry.lastModifiedAt || enquiry.lastChangeNote) && (
                  <div className="p-3 bg-amber-50/60 rounded border border-amber-200/70 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-amber-900">Last Revision:</span>{' '}
                      <span>{enquiry.lastModifiedByName || 'Executive'}</span>
                      {isAdmin && enquiry.lastModifiedByIp && <span className="font-mono text-slate-500"> ({enquiry.lastModifiedByIp})</span>}
                      {enquiry.lastModifiedAt && (
                        <span className="text-slate-500"> on {new Date(enquiry.lastModifiedAt).toLocaleString('en-IN')}</span>
                      )}
                    </div>
                    {enquiry.lastChangeNote && (
                      <span className="italic text-slate-600">&ldquo;{enquiry.lastChangeNote}&rdquo;</span>
                    )}
                  </div>
                )}

                {enquiry.allSummary && (
                  <div className="p-3 bg-slate-50 rounded border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold text-slate-500 text-[10px] uppercase block mb-1">Summary</span>
                    <span>{enquiry.allSummary}</span>
                  </div>
                )}

                <DocumentItemsSummaryTable
                  items={enquiry.items}
                  packingForwarding={enquiry.packingForwarding}
                  title="Enquiry Items & Valuation"
                />

                <CommercialTermsSummary
                  paymentTerms={enquiry.paymentTerms}
                  deliveryTerms={enquiry.deliveryTerms}
                  freightTerms={enquiry.freightTerms}
                  packingForwarding={enquiry.packingForwarding}
                />

                {enquiry.remarks && (
                  <div className="p-3 bg-slate-50 rounded border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold text-slate-500 text-[10px] uppercase block mb-1">Remarks</span>
                    <span className="whitespace-pre-wrap">{enquiry.remarks}</span>
                  </div>
                )}

                {/* Quick Workflow Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {canCreateEnquiry && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('edit')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-2xs transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                        <span>Edit Enquiry</span>
                      </button>
                    )}
                    {canGenerateQuotation && (
                      <Link
                        href={`/quotations?enquiry=${encodeURIComponent(enquiry.id)}`}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm transition-colors ${
                          isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                        <span>Generate Quotation</span>
                      </Link>
                    )}

                    {canConvertOrder && (
                      <Link
                        href={`/orders?convert=${encodeURIComponent(enquiry.id)}`}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>Convert to Order</span>
                      </Link>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
