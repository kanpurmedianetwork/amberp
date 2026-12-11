'use client';

import React from 'react';
import Link from 'next/link';
import {
  X,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  Truck,
  Calendar,
  FileQuestion,
  Receipt,
  Hash,
  ExternalLink,
} from 'lucide-react';
import { Order } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { getDispatchStageMeta, getOrderDispatchStage } from '../../lib/dispatch';
import { CommercialTermsSummary } from '../common/CommercialTermsSection';
import { DocumentItemsSummaryTable } from './DocumentItemsSummaryTable';

interface OrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order;
}

/**
 * Full-detail inspection modal for a Sales Order record.
 */
export function OrderModal({ isOpen, onClose, order }: OrderModalProps) {
  const { canGeneratePI, canConvertOrder } = useAuth();

  if (!isOpen || !order) return null;

  const isPanels = order.company === 'AMBICA_PANELS' || order.id.includes('AP/');
  const dispatchMeta = getDispatchStageMeta(getOrderDispatchStage(order));
  const locationText =
    order.city && order.state
      ? `${order.city}, ${order.state}`
      : order.city || order.state || 'Not Specified';

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className={`px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 ${
            isPanels ? 'bg-indigo-50/80' : 'bg-emerald-50/80'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-black uppercase border ${
                  isPanels
                    ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                }`}
              >
                {isPanels ? 'Ambica Panels' : 'Ambica Engineers'}
              </span>
              <h2 className="text-base font-bold text-slate-900 font-mono tracking-tight">{order.id}</h2>
              <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                {order.status || 'Open'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 truncate">
              Customer: <b className="text-slate-900">{order.customer}</b> &bull; Order Date: {order.date || '-'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
            title="Close order details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 bg-slate-50/60 space-y-5 text-xs">
          {/* Customer & Order Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-2.5">
              <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Customer &amp; Contact Details</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Customer / Organization</span>
                  <span className="font-bold text-slate-900">{order.customer}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                    <User className="w-3 h-3" /> Contact Person
                  </span>
                  <span className="text-slate-800 font-medium">{order.contactPerson || '-'}</span>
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
                  <span className="font-mono text-slate-800">{order.phone || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Email
                  </span>
                  <span className="font-mono text-slate-800 break-all">{order.email || '-'}</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-2.5">
              <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Truck className="w-3.5 h-3.5 text-slate-500" />
                <span>Order &amp; Dispatch Information</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Source Enquiry
                  </span>
                  {order.sourceEnquiryId ? (
                    <Link
                      href={`/enquiries?id=${encodeURIComponent(order.sourceEnquiryId)}`}
                      className="font-mono font-bold text-orange-600 hover:underline inline-flex items-center gap-1"
                    >
                      {order.sourceEnquiryId}
                    </Link>
                  ) : (
                    <span className="text-slate-500">-</span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Order Date
                  </span>
                  <span className="font-mono text-slate-800">{order.date || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Mode of Dispatch</span>
                  <span className="font-semibold text-slate-800">
                    {order.modeOfDispatch || '-'}
                    {order.transporterName ? ` (${order.transporterName})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Docket / LR No.</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-slate-800">{order.docketNumber || '-'}</span>
                    {order.trackingUrl && (
                      <a
                        href={order.trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] text-blue-600 hover:underline font-medium"
                      >
                        <span>Track</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Dispatch Stage</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border mt-0.5 ${dispatchMeta.badgeClass}`}>
                    {dispatchMeta.label}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Dispatch / Delivery Dates</span>
                  <span className="font-mono text-slate-800 text-[11px]">
                    {order.dispatchDate || '-'} {order.deliveredDate ? `→ Deliv ${order.deliveredDate}` : order.expectedDeliveryDate ? `→ ETA ${order.expectedDeliveryDate}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Assigned Executive</span>
                  <span className="text-slate-800 font-medium">{order.assignedPerson || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Vehicle / Reference</span>
                  <span className="text-slate-800">{[order.vehicleNumber, order.reference].filter(Boolean).join(' • ') || '-'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Items Summary Text if any */}
          {order.allSummary && (
            <div className="bg-white p-3.5 rounded-lg border border-slate-200 text-xs text-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Order Summary Note</span>
              <p className="leading-relaxed">{order.allSummary}</p>
            </div>
          )}

          {/* Itemized Line Items */}
          <DocumentItemsSummaryTable
            items={order.items}
            packingForwarding={order.packingForwarding}
            title="Ordered Items"
          />

          <CommercialTermsSummary
            paymentTerms={order.paymentTerms}
            deliveryTerms={order.deliveryTerms}
            freightTerms={order.freightTerms}
            packingForwarding={order.packingForwarding}
          />

          {/* Remarks */}
          {order.remarks && (
            <div className="bg-white p-3.5 rounded-lg border border-slate-200 text-xs text-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Remarks / Instructions</span>
              <p className="leading-relaxed whitespace-pre-wrap">{order.remarks}</p>
            </div>
          )}

          {/* Quick Actions Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              {order.sourceEnquiryId && (
                <Link
                  href={`/enquiries?id=${encodeURIComponent(order.sourceEnquiryId)}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors"
                >
                  <FileQuestion className="w-4 h-4 text-orange-600" />
                  <span>Open Source Enquiry ({order.sourceEnquiryId})</span>
                </Link>
              )}
              <Link
                href={`/dispatch?id=${encodeURIComponent(order.id)}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold transition-colors"
              >
                <Truck className="w-4 h-4 text-blue-600" />
                <span>{canConvertOrder ? 'Update Dispatch Tracking' : 'View Dispatch Tracking'}</span>
              </Link>
              {canGeneratePI && (
                <Link
                  href={`/pi?order=${encodeURIComponent(order.id)}`}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold shadow-xs transition-colors ${
                    isPanels ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Receipt className="w-4 h-4" />
                  <span>Generate Proforma Invoice</span>
                </Link>
              )}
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
      </div>
    </div>
  );
}
