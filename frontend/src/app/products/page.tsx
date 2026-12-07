'use client';

import React, { useEffect, useState } from 'react';
import { Package, Search, Plus, CheckCircle2, XCircle, AlertCircle, Edit, Check } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { apiRequest } from '../../lib/api';
import { Product, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

interface ProductFormState {
  description: string;
  defaultPrice: string;
  oldPrice: string;
  notes: string;
  active: boolean;
}

const EMPTY_FORM: ProductFormState = {
  description: '',
  defaultPrice: '',
  oldPrice: '',
  notes: '',
  active: true,
};

function formatInr(amount?: number): string {
  if (!amount || Number(amount) <= 0) return '—';
  return `₹ ${Number(amount).toLocaleString('en-IN')}`;
}

export default function ProductsPage() {
  const { canManageProducts, isAdmin } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [products, setProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [targetCompany, setTargetCompany] = useState<CompanyEntity>(activeCompany);
  const [formState, setFormState] = useState<ProductFormState>(EMPTY_FORM);

  const [submitLoading, setSubmitLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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
    const delay = search.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      fetchProducts();
    }, delay);
    return () => clearTimeout(timer);
  }, [search, activeOnly, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allProducts.length === 0) {
      apiRequest<{ products: Product[] }>('/products')
        .then((res) => setAllProducts(res.products))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  const openCreateModal = () => {
    setModalError('');
    setEditingProduct(null);
    setTargetCompany(selectedCompany !== 'ALL' ? selectedCompany : activeCompany);
    setFormState(EMPTY_FORM);
    setModalMode('create');
  };

  const openEditModal = (prod: Product) => {
    if (!canManageProducts) return;
    setModalError('');
    setEditingProduct(prod);
    setTargetCompany(prod.company || 'AMBICA_ENGINEERS');
    setFormState({
      description: prod.description || '',
      defaultPrice: prod.defaultPrice ? String(prod.defaultPrice) : '',
      oldPrice: prod.oldPrice ? String(prod.oldPrice) : '',
      notes: prod.notes || '',
      active: prod.active !== false,
    });
    setModalMode('edit');
  };

  const closeModal = () => {
    if (submitLoading) return;
    setModalMode(null);
    setEditingProduct(null);
    setModalError('');
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.description.trim()) {
      setModalError('Product description is required.');
      return;
    }

    setSubmitLoading(true);
    setModalError('');
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const parsedDefault = formState.defaultPrice.trim() ? Number(formState.defaultPrice) : 0;
      const parsedOld = formState.oldPrice.trim() ? Number(formState.oldPrice) : undefined;

      if (Number.isNaN(parsedDefault) || parsedDefault < 0) {
        setModalError('Current price must be a valid non-negative number.');
        setSubmitLoading(false);
        return;
      }
      if (parsedOld !== undefined && (Number.isNaN(parsedOld) || parsedOld < 0)) {
        setModalError('Old price must be a valid non-negative number.');
        setSubmitLoading(false);
        return;
      }

      if (modalMode === 'create') {
        const res = await apiRequest<{ product: Product }>('/products', {
          method: 'POST',
          body: JSON.stringify({
            description: formState.description.trim(),
            defaultPrice: parsedDefault,
            oldPrice: parsedOld ?? 0,
            notes: formState.notes.trim(),
            active: formState.active,
            company: targetCompany,
          }),
        });
        setSuccessMsg(`Created product ${res.product.id}.`);
      } else if (modalMode === 'edit' && editingProduct) {
        // Only send explicit oldPrice if user changed it or filled a value,
        // so changing defaultPrice alone auto-preserves prior price in backend
        const origOldStr = editingProduct.oldPrice ? String(editingProduct.oldPrice) : '';
        const oldPriceChanged = formState.oldPrice.trim() !== origOldStr;

        const payload: any = {
          description: formState.description.trim(),
          defaultPrice: parsedDefault,
          notes: formState.notes.trim(),
          active: formState.active,
          company: editingProduct.company || targetCompany,
        };
        if (oldPriceChanged) {
          payload.oldPrice = parsedOld ?? 0;
        }

        const res = await apiRequest<{ product: Product }>(
          `/products/${encodeURIComponent(editingProduct.id)}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        setSuccessMsg(`Updated ${res.product.id} pricing & details.`);
      }

      setModalMode(null);
      setEditingProduct(null);
      setFormState(EMPTY_FORM);
      await fetchProducts();
    } catch (err: any) {
      setModalError(err.message || 'Failed to save product.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const countEngineers = allProducts.filter((p) => p.company === 'AMBICA_ENGINEERS' || !p.company).length;
  const countPanels = allProducts.filter((p) => p.company === 'AMBICA_PANELS').length;

  return (
    <div>
      <Header
        title="Products"
        subtitle="Catalog of industrial components, hydraulic pumps, cushion pads, and press plates"
      />

      <main className="p-3 sm:p-6 space-y-5 max-w-7xl">
        {/* Company Partitioning Tabs */}
        {canSwitchCompany && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CompanyTabs
              selected={selectedCompany}
              onChange={setSelectedCompany}
              counts={{
                ALL: allProducts.length,
                AMBICA_ENGINEERS: countEngineers,
                AMBICA_PANELS: countPanels,
              }}
            />

            <div className="text-xs text-slate-500">
              Showing{' '}
              <span className="font-medium text-slate-800">
                {selectedCompany === 'ALL'
                  ? 'All Entities'
                  : selectedCompany === 'AMBICA_PANELS'
                  ? 'Ambica Panels'
                  : 'Ambica Engineers'}
              </span>
            </div>
          </div>
        )}

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search products by name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-4 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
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

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium tabular-nums">
              Showing <b>{products.length}</b> items
            </span>
            {canManageProducts && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Product Table */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-medium border-b border-slate-200/80">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Product ID</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Product Description</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Current Price</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right hidden md:table-cell whitespace-nowrap">Old Price</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Status</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden 2xl:table-cell">Notes</th>
                  {isAdmin && <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-slate-400">
                      Loading products...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-slate-400">
                      No matching products found for this scope.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => {
                    const isPanels = p.company === 'AMBICA_PANELS';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                          {canManageProducts ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="hover:underline text-slate-900 cursor-pointer"
                            >
                              {p.id}
                            </button>
                          ) : (
                            p.id
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              isPanels
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                          >
                            {isPanels ? 'AP' : 'AE'}
                          </span>
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-medium text-slate-900 min-w-[160px] max-w-[300px]">
                          {canManageProducts ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="text-left hover:text-orange-700 hover:underline cursor-pointer break-words"
                            >
                              {p.description}
                            </button>
                          ) : (
                            <span className="break-words">{p.description}</span>
                          )}
                          {p.notes && (
                            <div className="text-[10px] text-slate-500 font-normal truncate 2xl:hidden mt-0.5">
                              {p.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          <div>{formatInr(p.defaultPrice)}</div>
                          {p.oldPrice && p.oldPrice > 0 ? (
                            <div className="text-[10px] text-slate-400 line-through md:hidden">
                              {formatInr(p.oldPrice)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-right font-mono text-slate-500 tabular-nums hidden md:table-cell whitespace-nowrap">
                          {p.oldPrice && p.oldPrice > 0 ? (
                            <span className="line-through decoration-slate-400">{formatInr(p.oldPrice)}</span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">
                          {p.active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              <XCircle className="w-3 h-3" />
                              <span>Inactive</span>
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-500 max-w-[180px] truncate hidden 2xl:table-cell">{p.notes || '—'}</td>
                        {isAdmin && (
                          <td className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-medium transition-colors"
                                title="Edit product description & pricing"
                              >
                                <Edit className="w-3 h-3 text-slate-600" />
                                <span className="hidden sm:inline">Edit</span>
                              </button>
                              <AdminDeleteButton
                                label={`Product ${p.id} (${p.description})`}
                                endpoint={`/products?id=${encodeURIComponent(p.id)}&company=${p.company || 'AMBICA_ENGINEERS'}`}
                                onDeleted={fetchProducts}
                              />
                            </div>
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

        {/* Create / Edit Product & Pricing Modal */}
        {modalMode && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
            onClick={closeModal}
          >
            <div
              className="bg-white rounded-xl shadow-xl max-w-md w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-4 h-4 text-slate-700 flex-shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    {modalMode === 'create'
                      ? 'Add Product'
                      : `Edit ${editingProduct?.id}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-slate-400 hover:text-slate-600 text-lg leading-none px-1"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleSubmitProduct} className="p-4 sm:p-5 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
                {modalError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                {modalMode === 'create' && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Operating Entity *</label>
                    <div className={`grid ${canSwitchCompany ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                      <button
                        type="button"
                        onClick={() => setTargetCompany('AMBICA_ENGINEERS')}
                        className={`flex items-center gap-2 p-2 rounded-lg border text-left text-xs font-medium ${
                          targetCompany === 'AMBICA_ENGINEERS'
                            ? 'bg-orange-50 border-orange-500 text-orange-900 ring-1 ring-orange-500'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="w-5 h-5 rounded bg-orange-600 text-white font-bold flex items-center justify-center text-[10px]">
                          AE
                        </span>
                        <span>Ambica Engineers</span>
                      </button>
                      {canSwitchCompany && (
                        <button
                          type="button"
                          onClick={() => setTargetCompany('AMBICA_PANELS')}
                          className={`flex items-center gap-2 p-2 rounded-lg border text-left text-xs font-medium ${
                            targetCompany === 'AMBICA_PANELS'
                              ? 'bg-indigo-50 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className="w-5 h-5 rounded bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px]">
                            AP
                          </span>
                          <span>Ambica Panels</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Product Description *</label>
                  <textarea
                    required
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                    placeholder="e.g. Cushion Press Pad 2750x1470x2.1mm"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Current Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formState.defaultPrice}
                      onChange={(e) => setFormState({ ...formState, defaultPrice: e.target.value })}
                      placeholder="e.g. 55000"
                      className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Old Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formState.oldPrice}
                      onChange={(e) => setFormState({ ...formState, oldPrice: e.target.value })}
                      placeholder="e.g. 48000"
                      className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono focus:ring-1 focus:ring-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                {modalMode === 'edit' && (
                  <p className="text-[11px] text-slate-500">
                    Tip: If you update Current Price without changing Old Price, the previous Current Price is saved automatically as Old Price.
                  </p>
                )}

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Notes (Optional)</label>
                  <input
                    type="text"
                    value={formState.notes}
                    onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                    placeholder="e.g. Standard OEM specification"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.active}
                    onChange={(e) => setFormState({ ...formState, active: e.target.checked })}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Product active in catalog</span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="h-9 px-3.5 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitLoading}
                    className="h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    {submitLoading ? 'Saving...' : modalMode === 'create' ? 'Save Product' : 'Save Changes'}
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
