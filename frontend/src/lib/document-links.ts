import { DocLogEntry } from '../types';

/**
 * Returns the route that opens the detailed inspection modal for a document log entry.
 */
export function getDocumentDetailHref(type: DocLogEntry['type'], documentNo: string): string {
  const encoded = encodeURIComponent(documentNo);
  if (type === 'QUOTATION') return `/quotations?id=${encoded}`;
  if (type === 'PI') return `/pi?id=${encoded}`;
  return `/orders?id=${encoded}`;
}

/**
 * Returns the route that opens the upstream source enquiry or order for a document log entry.
 */
export function getSourceDocumentHref(type: DocLogEntry['type'], sourceDocument?: string): string {
  if (!sourceDocument) return '';
  const encoded = encodeURIComponent(sourceDocument);
  return type === 'PI' ? `/orders?id=${encoded}` : `/enquiries?id=${encoded}`;
}
