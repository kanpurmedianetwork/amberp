'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Save, X, AlertCircle, Shield, Sparkles } from 'lucide-react';
import { DocumentItem, CompanyEntity } from '../../types';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { ProductSelect } from '../common/ProductSelect';
import { CommercialTermsSection } from '../common/CommercialTermsSection';
import { calculateDocumentTotals, DEFAULT_COMMERCIAL_TERMS } from '../../lib/pricing';

interface DocumentEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updatedDoc: any) => void;
  documentType: 'QUOTATION' | 'PI';
  documentId: string;
  currentVersion?: number;
  customer: string;
  initialItems: DocumentItem[];
  initialRemarks?: string;
  initialPackingForwarding?: number;
  initialPaymentTerms?: string;
  initialDeliveryTerms?: string;
  initialFreightTerms?: string;
  company?: CompanyEntity;
}

export function DocumentEditModal({
  isOpen,
  onClose,
  onSaved,
  documentType,
  documentId,
  currentVersion = 1,
  customer,
  initialItems,
  initialRemarks = '',
  initialPackingForwarding = 0,
  initialPaymentTerms = DEFAULT_COMMERCIAL_TERMS.payment,
  initialDeliveryTerms = DEFAULT_COMMERCIAL_TERMS.delivery,
  initialFreightTerms = DEFAULT_COMMERCIAL_TERMS.freight,
  company,
}: DocumentEditModalProps) {
  const { user } = useAuth();
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [remarks, setRemarks] = useState(initialRemarks);
  const [packingForwarding, setPackingForwarding] = useState<number>(initialPackingForwarding);
  const [paymentTerms, setPaymentTerms] = useState<string>(initialPaymentTerms);
  const [deliveryTerms, setDeliveryTerms] = useState<string>(initialDeliveryTerms);
  const [freightTerms, setFreightTerms] = useState<string>(initialFreightTerms);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialItems && initialItems.length > 0) {
        setItems(
          initialItems.map((it) => ({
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
      setRemarks(initialRemarks || '');
      setPackingForwarding(initialPackingForwarding || 0);
      setPaymentTerms(initialPaymentTerms || DEFAULT_COMMERCIAL_TERMS.payment);
      setDeliveryTerms(initialDeliveryTerms || DEFAULT_COMMERCIAL_TERMS.delivery);
      setFreightTerms(initialFreightTerms || DEFAULT_COMMERCIAL_TERMS.freight);
      setChangeNote('');
      setError(null);
    }
  }, [isOpen, initialItems, initialRemarks, initialPackingForwarding, initialPaymentTerms, initialDeliveryTerms, initialFreightTerms]);

  if (!isOpen) return null;

  const isPanels = company === 'AMBICA_PANELS' || documentId.includes('APIPL');
  const primaryColor = isPanels ? 'indigo' : 'orange';

  const handleItemChange = (index: number, field: keyof DocumentItem, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      if (field === 'qty' || field === 'unitPrice') {
        const qty = field === 'qty' ? parseFloat(value) || 0 : current.qty || 0;
        const price = field === 'unitPrice' ? parseFloat(value) || 0 : current.unitPrice || 0;
        current.amount = Math.round(qty * price * 100) / 100;
      }

      // Auto-suggest HSN if user typed description and HSN is empty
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

  const totals = calculateDocumentTotals(items, packingForwarding);
  const subTotal = totals.subTotal;
  const gstAmount = totals.gstAmount;
  const totalAmount = totals.grandTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    const invalidItem = items.find((it) => !it.description.trim() || it.qty <= 0);
    if (invalidItem) {
      setError('Please provide a valid description and quantity > 0 for all items.');
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        documentType === 'QUOTATION'
          ? `/quotations/${encodeURIComponent(documentId)}`
          : `/pi/${encodeURIComponent(documentId)}`;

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
          changeNote: changeNote.trim() || `Updated pricing and items by ${user?.name || 'Executive'}`,
        }),
      });

      onSaved(res.quotation || res.pi);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update document.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className={`px-6 py-4 border-b border-slate-200 flex items-center justify-between ${isPanels ? 'bg-indigo-50/70' : 'bg-orange-50/70'}`}>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-black uppercase border ${
                  isPanels
                    ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                    : 'bg-orange-100 text-orange-800 border-orange-300'
                }`}
              >
                {isPanels ? 'Ambica Panels' : 'Ambica Engineers'}
              </span>
              <h2 className="text-base font-bold text-slate-900">
                Update {documentType === 'QUOTATION' ? 'Quotation' : 'Proforma Invoice'}:{' '}
                <span className="font-mono text-slate-800">{documentId}</span>
              </h2>
              <span className="px-2 py-0.5 rounded text-xs bg-slate-200 text-slate-800 font-bold border border-slate-300">
                Current: v{currentVersion} &rarr; Target: v{currentVersion + 1}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Customer: <b className="text-slate-700">{customer}</b> &nbsp;|&nbsp; Modifying items, rates, and version history
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Audit Identity Notice */}
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-slate-600 text-[11px]">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-600" />
              <span>
                Editor Identity: <b className="text-slate-800">{user?.name || 'Authorized User'}</b> ({user?.email || 'authenticated'}) &bull; Role: <b>{user?.role || 'EXECUTIVE'}</b>
              </span>
            </div>
            <span className="text-slate-400 italic">Revisions are saved to document version history</span>
          </div>

          {/* Items Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-slate-800 text-xs uppercase tracking-wide">
                Document Items & Rates ({items.length})
              </label>
              <button
                type="button"
                onClick={addItem}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold text-white shadow-sm transition-colors ${
                  isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 w-8 text-center">#</th>
                    <th className="px-3 py-2 w-5/12">Description *</th>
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
                          company={company}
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Revision / Change Note *
              </label>
              <textarea
                rows={3}
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Describe reason for update (e.g. Revised plate rates per client quote approval, added replacement gasket)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                A snapshot of current version <b>v{currentVersion}</b> will be archived in Version History (up to 2 copies kept).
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

          {/* Footer Controls */}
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
                isPanels
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-orange-600 hover:bg-orange-700'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving & Archiving Snapshot...' : `Save Revision v${currentVersion + 1}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
