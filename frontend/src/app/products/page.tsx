'use client';

import React, { useEffect, useState } from 'react';
import { Package, Search, Plus, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { apiRequest } from '../../lib/api';
import { Product, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

export default function ProductsPage() {
  const { canManageProducts, isAdmin } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [products, setProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [targetCompany, setTargetCompany] = useState<CompanyEntity>(activeCompany);

  const [newDesc, setNewDesc] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [submitLoading, setSubmitLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Sync tab selection with global header company switch
  useEffect(() => {
    setSelectedCompany(activeCompany);
    setTargetCompany(activeCompany);
  }, [activeCompany]);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('q', search);
      if (activeOnly) params.append('active', 'true');
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ products: Product[] }>(`/products?${params.toString()}`);
      setProducts(res.products);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !search && !activeOnly) {
        setAllProducts(res.products);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [search, activeOnly, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allProducts.length === 0) {
      apiRequest<{ products: Product[] }>('/products')
        .then((res) => setAllProducts(res.products))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    setSubmitLoading(true);
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({
          description: newDesc,
          notes: newNotes,
          active: true,
          company: targetCompany,
        }),
      });
      setShowAddModal(false);
      setNewDesc('');
      setNewNotes('');
      fetchProducts();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create product.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const countEngineers = allProducts.filter((p) => p.company === 'AMBICA_ENGINEERS' || !p.company).length;
  const countPanels = allProducts.filter((p) => p.company === 'AMBICA_PANELS').length;

  return (
    <div>
      <Header
        title="Product Master (PRODUCT_MASTER)"
        subtitle="Catalog of industrial components, hydraulic pumps, cushion pads, and press plates"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allProducts.length,
              AMBICA_ENGINEERS: countEngineers,
              AMBICA_PANELS: countPanels,
            }}
          />

          <div className="text-xs text-slate-500 font-medium">
            Active Workspace Scope:{' '}
            <span className="font-bold text-slate-800">
              {selectedCompany === 'ALL'
                ? 'All Companies Consolidated'
                : selectedCompany === 'AMBICA_PANELS'
                ? 'Ambica Panels (India) Pvt. Ltd.'
                : 'Ambica Engineers & Lubricants Ltd.'}
            </span>
          </div>
        </div>

        {/* Compliance Note */}
        <div className="bg-slate-100 border border-slate-300 rounded-lg p-3 text-xs text-slate-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-slate-600 flex-shrink-0" />
          <span>
            <b>Notice:</b> Products are categorized by Operating Entity ({selectedCompany === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers'}).
            Rates and prices are dynamically resolved from the catalog during Quotation and Proforma Invoice generation.
          </span>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Active Only</span>
            </label>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{products.length}</b> items
            </span>
            {canManageProducts && (
              <button
                onClick={() => {
                  setTargetCompany(selectedCompany !== 'ALL' ? selectedCompany : activeCompany);
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Product Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Product ID</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Product / Item Description</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="px-4 py-8 text-center text-slate-400">
                      Loading products from PRODUCT_MASTER...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="px-4 py-8 text-center text-slate-400">
                      No matching products found for this scope.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => {
                    const isPanels = p.company === 'AMBICA_PANELS';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-slate-700">{p.id}</td>
                        <td className="px-4 py-3">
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
                        <td className="px-4 py-3 font-semibold text-slate-900 max-w-lg">{p.description}</td>
                        <td className="px-4 py-3">
                          {p.active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                              <XCircle className="w-3 h-3" />
                              <span>Inactive</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{p.notes || '-'}</td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <AdminDeleteButton
                              label={`Product ${p.id} (${p.description})`}
                              endpoint={`/products?id=${encodeURIComponent(p.id)}&company=${p.company || 'AMBICA_ENGINEERS'}`}
                              onDeleted={fetchProducts}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Product Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="text-sm font-bold text-slate-900">Add New Product</h2>
                <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">
                  &times;
                </button>
              </div>

              <form onSubmit={handleCreateProduct} className="p-6 space-y-4 text-xs">
                {/* Operating Entity Selector */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Operating Entity *</label>
                  <div className={`grid ${canSwitchCompany ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                    <button
                      type="button"
                      onClick={() => setTargetCompany('AMBICA_ENGINEERS')}
                      className={`flex items-center gap-2 p-2 rounded border text-left text-xs font-semibold ${
                        targetCompany === 'AMBICA_ENGINEERS'
                          ? 'bg-orange-50 border-orange-500 text-orange-800 ring-1 ring-orange-500'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-5 h-5 rounded bg-orange-600 text-white font-extrabold flex items-center justify-center text-[10px]">AE</span>
                      <span>Ambica Engineers</span>
                    </button>
                    {canSwitchCompany && (
                      <button
                        type="button"
                        onClick={() => setTargetCompany('AMBICA_PANELS')}
                        className={`flex items-center gap-2 p-2 rounded border text-left text-xs font-semibold ${
                          targetCompany === 'AMBICA_PANELS'
                            ? 'bg-indigo-50 border-indigo-500 text-indigo-800 ring-1 ring-indigo-500'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="w-5 h-5 rounded bg-indigo-600 text-white font-extrabold flex items-center justify-center text-[10px]">AP</span>
                        <span>Ambica Panels</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product / Item Description *</label>
                  <textarea
                    required
                    rows={3}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="e.g. Cushion Press Pad 2750x1470x2.1mm"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                  <input
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="e.g. Standard OEM specification"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitLoading}
                    className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-semibold transition-colors disabled:opacity-50"
                  >
                    {submitLoading ? 'Saving...' : 'Save Product'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
