'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { History, Search, Filter, Printer, Eye } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { apiRequest, openAuthenticatedDocument } from '../../lib/api';
import { getDocumentDetailHref, getSourceDocumentHref } from '../../lib/document-links';
import { DocLogEntry, CompanyEntity } from '../../types';
import { useCompany } from '../../lib/company-context';

export default function DocumentHistoryPage() {
  const { activeCompany, canSwitchCompany } = useCompany();
  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [documents, setDocuments] = useState<DocLogEntry[]>([]);
  const [allDocs, setAllDocs] = useState<DocLogEntry[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Sync tab selection with activeCompany
  useEffect(() => {
    setSelectedCompany(activeCompany);
  }, [activeCompany]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (typeFilter) params.append('type', typeFilter);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ documents: DocLogEntry[] }>(`/documents/history?${params.toString()}`);
      setDocuments(res.documents);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search && !typeFilter) {
        setAllDocs(res.documents);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [search, typeFilter, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allDocs.length === 0) {
      apiRequest<{ documents: DocLogEntry[] }>('/documents/history')
        .then((res) => setAllDocs(res.documents))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  const countEngineers = allDocs.filter(
    (d) => d.company === 'AMBICA_ENGINEERS' || (!d.company && !d.documentNo.includes('AP'))
  ).length;
  const countPanels = allDocs.filter(
    (d) => d.company === 'AMBICA_PANELS' || d.documentNo.includes('AP')
  ).length;

  return (
    <div>
      <Header
        title="Document Archive"
        subtitle="History of generated quotations, sales orders, and Proforma Invoices"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allDocs.length,
              AMBICA_ENGINEERS: countEngineers,
              AMBICA_PANELS: countPanels,
            }}
          />

          <div className="text-xs text-slate-500 font-medium">
            Active Workspace:{' '}
            <span className="font-bold text-slate-800">
              {selectedCompany === 'ALL'
                ? 'All Companies Consolidated'
                : selectedCompany === 'AMBICA_PANELS'
                ? 'Ambica Panels (India) Pvt. Ltd.'
                : 'Ambica Engineers & Lubricants Ltd.'}
            </span>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search document no, customer, source..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-orange-500 bg-white"
            >
              <option value="">All Document Types</option>
              <option value="QUOTATION">Quotations</option>
              <option value="PI">Proforma Invoices</option>
              <option value="ORDER">Orders</option>
            </select>
          </div>

          <div className="text-xs text-slate-500 font-medium flex-shrink-0">
            Showing <b>{documents.length}</b> generated logs
          </div>
        </div>

        {/* Documents Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden xl:table-cell whitespace-nowrap">Timestamp</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Type</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Document Number</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden lg:table-cell whitespace-nowrap">Source Ref</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Customer</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Loading documents...
                    </td>
                  </tr>
                ) : documents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No matching document records found for this view.
                    </td>
                  </tr>
                ) : (
                  documents.map((doc, idx) => {
                    const isPanels = doc.company === 'AMBICA_PANELS' || doc.documentNo.includes('AP');
                    const detailHref = getDocumentDetailHref(doc.type, doc.documentNo);
                    const sourceHref = getSourceDocumentHref(doc.type, doc.sourceDocument);
                    return (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-500 font-mono text-[11px] hidden xl:table-cell whitespace-nowrap">
                          {doc.timestamp}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                              isPanels
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                          >
                            {isPanels ? 'AP' : 'AE'}
                          </span>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                              doc.type === 'QUOTATION'
                                ? 'bg-orange-100 text-orange-800'
                                : doc.type === 'PI'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {doc.type}
                          </span>
                        </td>
                        <td className={`px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap ${isPanels ? 'text-indigo-600' : 'text-slate-900'}`}>
                          <Link
                            href={detailHref}
                            className="hover:underline underline decoration-dotted underline-offset-2"
                            title="Open full document details"
                          >
                            {doc.documentNo}
                          </Link>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono text-slate-600 hidden lg:table-cell whitespace-nowrap">
                          {doc.sourceDocument ? (
                            <Link
                              href={sourceHref}
                              className="bg-slate-100 hover:bg-orange-50 hover:text-orange-700 px-1.5 py-0.5 rounded border border-slate-200 transition-colors"
                              title="Open source entry details"
                            >
                              {doc.sourceDocument}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-medium text-slate-800 min-w-[140px] max-w-[240px] break-words">
                          {doc.customer}
                          {doc.sourceDocument && (
                            <div className="text-[10px] font-mono text-slate-500 font-normal lg:hidden mt-0.5">
                              Ref: {doc.sourceDocument}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              href={detailHref}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-xs font-semibold shadow-2xs transition-colors"
                              title="Open full record details"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                              <span className="hidden xl:inline">Details</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                openAuthenticatedDocument(
                                  doc.pdfUrl || `/api/documents/view?type=${doc.type.toLowerCase()}&id=${encodeURIComponent(doc.documentNo)}`
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold shadow-2xs transition-colors border ${
                                isPanels
                                  ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                  : 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200'
                              }`}
                              title="Open, print, or save as PDF"
                            >
                              <Printer className={`w-3.5 h-3.5 ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`} />
                              <span className="hidden sm:inline">PDF</span>
                            </button>
                            <AdminDeleteButton
                              label={`${doc.type} Log ${doc.documentNo}`}
                              endpoint={`/documents/history?type=${encodeURIComponent(doc.type)}&documentNo=${encodeURIComponent(doc.documentNo)}&company=${doc.company || (isPanels ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS')}`}
                              onDeleted={fetchHistory}
                            />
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
      </main>
    </div>
  );
}
