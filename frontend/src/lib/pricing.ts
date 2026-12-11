import { DocumentItem } from '../types';

export const DEFAULT_COMMERCIAL_TERMS = {
  payment: '100% Advance along with Purchase Order',
  delivery: 'Ready Stock - Subject to prior sale',
  gst: '18% Extra',
  freight: 'To Pay Basis',
  insurance: 'Extra (On your scope)',
} as const;

export interface CalculatedTotals {
  subTotal: number;
  packingForwarding: number;
  taxableTotal: number;
  gstAmount: number;
  roundOff: number;
  grandTotal: number;
}

/**
 * Computes consistent Subtotal, Forwarding & Packaging, 18% GST (on taxable value),
 * round-off, and final Grand Total across all ERP pages and modals.
 */
export function calculateDocumentTotals(
  items: DocumentItem[] = [],
  rawPackingForwarding = 0
): CalculatedTotals {
  const safeItems = Array.isArray(items) ? items : [];
  const subTotal = safeItems.reduce((sum, it) => {
    const lineAmount =
      typeof it.amount === 'number' && it.amount > 0
        ? it.amount
        : (it.qty || 0) * (it.unitPrice || 0);
    return sum + lineAmount;
  }, 0);

  const parsedPF = Number(rawPackingForwarding);
  const packingForwarding =
    Number.isFinite(parsedPF) && parsedPF > 0 ? Math.round(parsedPF * 100) / 100 : 0;

  const taxableTotal = subTotal + packingForwarding;
  const gstAmount = Math.round(taxableTotal * 0.18 * 100) / 100;
  const rawTotal = taxableTotal + gstAmount;
  const grandTotal = Math.round(rawTotal);
  const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

  return {
    subTotal,
    packingForwarding,
    taxableTotal,
    gstAmount,
    roundOff,
    grandTotal,
  };
}

export function resolveFreightDisplay(freightTerms?: string, packingForwarding = 0): string {
  const clean = (freightTerms || '').trim();
  if (clean) return clean;
  if (packingForwarding > 0) {
    return `Packing & Forwarding ₹ ${packingForwarding.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return DEFAULT_COMMERCIAL_TERMS.freight;
}
