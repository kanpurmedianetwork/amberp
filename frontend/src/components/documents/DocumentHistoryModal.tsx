'use client';

import React from 'react';
import { History, X, Clock, User, Globe, Shield, ArrowRight, CheckCircle2 } from 'lucide-react';
import { DocumentItem, DocumentVersionSnapshot, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';

interface DocumentHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentType: 'QUOTATION' | 'PI';
  documentId: string;
  customer: string;
  company?: CompanyEntity;
  currentVersion: number;
  currentItems: DocumentItem[];
  lastModified?: {
    by?: string;
    email?: string;
    role?: string;
    ip?: string;
    at?: string;
    note?: string;
  };
  versionHistory: DocumentVersionSnapshot[];
}

export function DocumentHistoryModal({
  isOpen,
  onClose,
  documentType,
  documentId,
  customer,
  company,
  currentVersion,
  currentItems,
  lastModified,
  versionHistory = [],
}: DocumentHistoryModalProps) {
  const { isAdmin } = useAuth();
  if (!isOpen) return null;

  const isPanels = company === 'AMBICA_PANELS' || documentId.includes('APIPL');
  const primaryColor = isPanels ? 'indigo' : 'orange';

  const currentSubTotal = (currentItems || []).reduce(
    (sum, it) => sum + (it.amount || (it.qty || 1) * (it.unitPrice || 0)),
    0
  );
  const currentTotal = Math.round(currentSubTotal * 1.18);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className={`px-6 py-4 border-b border-slate-200 flex items-center justify-between ${isPanels ? 'bg-indigo-50/70' : 'bg-orange-50/70'}`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg ${isPanels ? 'bg-indigo-100 text-indigo-700' : 'bg-orange-100 text-orange-700'}`}>
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Version History & Audit Log:{' '}
                  <span className="font-mono text-slate-800">{documentId}</span>
                </h2>
                <span className="px-2 py-0.5 rounded text-xs bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                  Active v{currentVersion}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Customer: <b className="text-slate-700">{customer}</b> &nbsp;&bull;&nbsp; Retaining up to 2 prior version copies
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 text-xs max-h-[75vh] overflow-y-auto">
          {/* Active Version Card */}
          <div className="border-2 border-emerald-300 rounded-xl p-4 bg-emerald-50/30">
            <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-xs font-black uppercase bg-emerald-600 text-white shadow-sm">
                  v{currentVersion} (Current Active)
                </span>
                <span className="text-slate-600 text-xs font-medium">
                  {lastModified?.at ? new Date(lastModified.at).toLocaleString('en-IN') : 'Latest Document State'}
                </span>
              </div>
              <div className="font-mono font-bold text-slate-900 text-sm">
                Total: ₹ {currentTotal.toLocaleString('en-IN')}
              </div>
            </div>

            {/* Who modified current version */}
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Modified By: <b>{lastModified?.by || 'Executive'}</b> ({lastModified?.email || '-'})
                </span>
              </div>
              {isAdmin && (
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Client IP: <span className="font-mono font-semibold text-slate-700">{lastModified?.ip || 'Direct Session'}</span>
                  </span>
                </div>
              )}
              {lastModified?.note && (
                <div className="col-span-2 text-slate-700 bg-white/80 p-2 rounded border border-emerald-100">
                  Change Note: <i>&ldquo;{lastModified.note}&rdquo;</i>
                </div>
              )}
            </div>

            {/* Current Items List */}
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
                  {currentItems.map((it, idx) => (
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

          {/* Historical Versions Section */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Archived Prior Copies ({versionHistory.length} of 2)</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                Automatic rolling buffer: older snapshots pruned after 2 copies
              </span>
            </div>

            {versionHistory.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl text-slate-400">
                <History className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="font-medium text-slate-600">No previous versions archived yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  When you update pricing or add items, a snapshot of the current state will be preserved here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {versionHistory.slice().reverse().map((snap, sIdx) => {
                  const snapTotal = snap.totals?.totalAmount || 
                    Math.round(snap.items.reduce((s, it) => s + (it.amount || (it.qty * (it.unitPrice || 0))), 0) * 1.18);

                  return (
                    <div
                      key={sIdx}
                      className="border border-slate-200 rounded-xl p-4 bg-slate-50 hover:bg-slate-100/60 transition-colors shadow-sm"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-xs font-bold uppercase bg-slate-200 text-slate-700 border border-slate-300">
                            Snapshot v{snap.version}
                          </span>
                          <span className="text-slate-500 text-xs">
                            {snap.timestamp ? new Date(snap.timestamp).toLocaleString('en-IN') : 'Archived snapshot'}
                          </span>
                        </div>
                        <div className="font-mono font-bold text-slate-700 text-xs">
                          Total: ₹ {snapTotal.toLocaleString('en-IN')}
                        </div>
                      </div>

                      {/* Who modified this version */}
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
                            Snapshot Note: <i>&ldquo;{snap.changeNote}&rdquo;</i>
                          </div>
                        )}
                      </div>

                      {/* Snapshot Items Table */}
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

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold text-xs transition-colors"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
}
