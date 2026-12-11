'use client';

import React from 'react';
import { DocumentItem } from '../../types';
import { calculateDocumentTotals } from '../../lib/pricing';

interface DocumentItemsSummaryTableProps {
  items?: DocumentItem[];
  packingForwarding?: number;
  title?: string;
}

/**
 * Shared read-only line-items and GST calculation table for detailed inspection modals.
 */
export function DocumentItemsSummaryTable({
  items = [],
  packingForwarding = 0,
  title = 'Line Items & Valuation Summary',
}: DocumentItemsSummaryTableProps) {
  const safeItems = Array.isArray(items) ? items : [];
  const totals = calculateDocumentTotals(safeItems, packingForwarding);
  const subTotal = totals.subTotal;
  const gstAmount = totals.gstAmount;
  const grandTotal = totals.grandTotal;
  const hasPricing = totals.taxableTotal > 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
          {title} ({safeItems.length})
        </span>
        {hasPricing && (
          <span className="text-[11px] font-mono font-semibold text-slate-600">
            Subtotal: ₹ {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        )}
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 w-10 text-center">#</th>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2 text-center w-24">HSN</th>
              <th className="px-3 py-2 text-center w-16">Qty</th>
              <th className="px-3 py-2 text-right w-28">Unit Rate</th>
              <th className="px-3 py-2 text-right w-32">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {safeItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center text-slate-400">
                  No line items recorded for this entry.
                </td>
              </tr>
            ) : (
              safeItems.map((it, idx) => {
                const lineAmount =
                  typeof it.amount === 'number' && it.amount > 0
                    ? it.amount
                    : (it.qty || 0) * (it.unitPrice || 0);
                return (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{it.description || '-'}</td>
                    <td className="px-3 py-2 text-center font-mono text-slate-500">{it.hsn || '-'}</td>
                    <td className="px-3 py-2 text-center font-bold text-slate-800">{it.qty ?? '-'}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-600">
                      {it.unitPrice
                        ? `₹ ${it.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                      {lineAmount > 0
                        ? `₹ ${lineAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '-'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {hasPricing && (
          <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-end gap-5 text-[11px]">
            <div className="text-slate-600">
              Subtotal:{' '}
              <span className="font-mono font-semibold text-slate-900">
                ₹ {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="text-slate-600">
              Forwarding &amp; Packaging:{' '}
              <span className="font-mono font-semibold text-slate-900">
                {totals.packingForwarding > 0
                  ? `₹ ${totals.packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : 'Nil'}
              </span>
            </div>
            <div className="text-slate-600">
              GST (18%):{' '}
              <span className="font-mono font-semibold text-slate-900">
                ₹ {gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="text-slate-900 font-bold text-xs">
              Grand Total:{' '}
              <span className="font-mono text-emerald-700">
                ₹ {grandTotal.toLocaleString('en-IN')}.00
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
