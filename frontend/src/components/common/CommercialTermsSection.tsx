'use client';

import React from 'react';
import { Lock, Package, FileCheck2 } from 'lucide-react';
import { DEFAULT_COMMERCIAL_TERMS, resolveFreightDisplay } from '../../lib/pricing';

interface CommercialTermsSectionProps {
  packingForwarding: number;
  onPackingForwardingChange: (val: number) => void;
  paymentTerms: string;
  onPaymentTermsChange: (val: string) => void;
  deliveryTerms: string;
  onDeliveryTermsChange: (val: string) => void;
  freightTerms: string;
  onFreightTermsChange: (val: string) => void;
  accentColor?: 'orange' | 'indigo';
  compact?: boolean;
}

const AUTO_PF_FREIGHT_LABEL = 'Extra (Forwarding & Packaging Included)';

export function CommercialTermsSection({
  packingForwarding,
  onPackingForwardingChange,
  paymentTerms,
  onPaymentTermsChange,
  deliveryTerms,
  onDeliveryTermsChange,
  freightTerms,
  onFreightTermsChange,
  accentColor = 'orange',
  compact = false,
}: CommercialTermsSectionProps) {
  const focusRing =
    accentColor === 'indigo'
      ? 'focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500'
      : 'focus:ring-1 focus:ring-orange-500 focus:border-orange-500';

  const handlePFChange = (raw: string) => {
    const num = Math.max(0, parseFloat(raw) || 0);
    onPackingForwardingChange(num);
    const curFreight = freightTerms.trim();
    if (num > 0 && (!curFreight || curFreight === DEFAULT_COMMERCIAL_TERMS.freight)) {
      onFreightTermsChange(AUTO_PF_FREIGHT_LABEL);
    } else if (num === 0 && curFreight === AUTO_PF_FREIGHT_LABEL) {
      onFreightTermsChange(DEFAULT_COMMERCIAL_TERMS.freight);
    }
  };

  return (
    <div className={`bg-white rounded-lg border border-slate-200 shadow-xs space-y-3 ${compact ? 'p-3.5' : 'p-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
          <Package className="w-4 h-4 text-slate-500" />
          <span>Forwarding, Packaging &amp; Commercial Terms</span>
        </div>
        <span className="text-[10px] font-medium text-slate-500">
          Reflected in Quotation, PI &amp; Final Total
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {/* Forwarding & Packaging Amount */}
        <div>
          <label className="block text-slate-700 font-semibold mb-1">
            Forwarding &amp; Packaging (₹)
          </label>
          <div className="relative">
            <span className="absolute left-2.5 top-1.5 text-slate-400 font-mono">₹</span>
            <input
              type="number"
              min="0"
              step="any"
              placeholder="0.00"
              value={packingForwarding || ''}
              onChange={(e) => handlePFChange(e.target.value)}
              className={`w-full pl-6 pr-3 py-1.5 border border-slate-300 rounded font-mono text-right font-semibold text-slate-900 bg-white ${focusRing} focus:outline-none`}
            />
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Added before 18% GST into Grand Total (0 = Nil).
          </p>
        </div>

        {/* Payment Terms (Editable) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-700 font-semibold">Payment Terms</label>
            <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
              Editable
            </span>
          </div>
          <input
            type="text"
            value={paymentTerms}
            onChange={(e) => onPaymentTermsChange(e.target.value)}
            placeholder={DEFAULT_COMMERCIAL_TERMS.payment}
            className={`w-full px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-900 bg-white ${focusRing} focus:outline-none`}
          />
        </div>

        {/* Delivery Terms (Editable) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-700 font-semibold">Delivery Terms</label>
            <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
              Editable
            </span>
          </div>
          <input
            type="text"
            value={deliveryTerms}
            onChange={(e) => onDeliveryTermsChange(e.target.value)}
            placeholder={DEFAULT_COMMERCIAL_TERMS.delivery}
            className={`w-full px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-900 bg-white ${focusRing} focus:outline-none`}
          />
        </div>

        {/* Freight Basis */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-700 font-semibold">Freight (Forwarding &amp; Packaging)</label>
            <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
              Editable
            </span>
          </div>
          <input
            type="text"
            value={freightTerms}
            onChange={(e) => onFreightTermsChange(e.target.value)}
            placeholder={DEFAULT_COMMERCIAL_TERMS.freight}
            className={`w-full px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-900 bg-white ${focusRing} focus:outline-none`}
          />
        </div>

        {/* GST (Fixed) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-600 font-semibold">GST</label>
            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-600 font-semibold bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
              <Lock className="w-2.5 h-2.5" /> Fixed
            </span>
          </div>
          <div className="w-full px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-700 bg-slate-50 font-semibold">
            {DEFAULT_COMMERCIAL_TERMS.gst}
          </div>
        </div>

        {/* Insurance (Fixed) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-600 font-semibold">Insurance</label>
            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-600 font-semibold bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
              <Lock className="w-2.5 h-2.5" /> Fixed
            </span>
          </div>
          <div className="w-full px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-700 bg-slate-50 font-semibold">
            {DEFAULT_COMMERCIAL_TERMS.insurance}
          </div>
        </div>
      </div>
    </div>
  );
}

interface CommercialTermsSummaryProps {
  paymentTerms?: string;
  deliveryTerms?: string;
  freightTerms?: string;
  packingForwarding?: number;
}

export function CommercialTermsSummary({
  paymentTerms,
  deliveryTerms,
  freightTerms,
  packingForwarding = 0,
}: CommercialTermsSummaryProps) {
  return (
    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-2">
      <div className="text-[10px] font-bold uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
        <FileCheck2 className="w-3.5 h-3.5 text-slate-500" />
        <span>Commercial Terms &amp; Forwarding Basis</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
        <div>
          <span className="text-slate-500 font-medium">Payment: </span>
          <span className="text-slate-800 font-semibold">{paymentTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.payment}</span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Delivery: </span>
          <span className="text-slate-800 font-semibold">{deliveryTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.delivery}</span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">GST: </span>
          <span className="text-slate-800 font-semibold">{DEFAULT_COMMERCIAL_TERMS.gst}</span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Freight: </span>
          <span className="text-slate-800 font-semibold">{resolveFreightDisplay(freightTerms, packingForwarding)}</span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Insurance: </span>
          <span className="text-slate-800 font-semibold">{DEFAULT_COMMERCIAL_TERMS.insurance}</span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Forwarding &amp; Packaging: </span>
          <span className="font-mono text-slate-900 font-bold">
            {packingForwarding > 0
              ? `₹ ${packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : 'Nil'}
          </span>
        </div>
      </div>
    </div>
  );
}
