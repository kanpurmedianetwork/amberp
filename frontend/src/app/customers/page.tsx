'use client';

import React, { useEffect, useState } from 'react';
import { Search, Plus, AlertCircle, Check, Edit, Eye, Building2 } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { CompanyTabs } from '../../components/common/CompanyTabs';
import { AdminDeleteButton } from '../../components/common/AdminDeleteButton';
import { apiRequest } from '../../lib/api';
import { Customer, CompanyEntity } from '../../types';
import { useAuth } from '../../lib/auth-context';
import { useCompany } from '../../lib/company-context';

interface CustomerFormState {
  name: string;
  gstin: string;
  contactPerson: string;
  designation: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  notes: string;
}

const EMPTY_FORM: CustomerFormState = {
  name: '',
  gstin: '',
  contactPerson: '',
  designation: '',
  phone: '',
  email: '',
  city: '',
  state: '',
  notes: '',
};

export default function CustomersPage() {
  const { canManageCustomers } = useAuth();
  const { activeCompany, canSwitchCompany } = useCompany();

  const [selectedCompany, setSelectedCompany] = useState<CompanyEntity | 'ALL'>(activeCompany);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [targetCompany, setTargetCompany] = useState<CompanyEntity>(activeCompany);
  const [formState, setFormState] = useState<CustomerFormState>(EMPTY_FORM);

  const [submitLoading, setSubmitLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Sync tab selection with global header company switch
  useEffect(() => {
    setSelectedCompany(activeCompany);
    setTargetCompany(activeCompany);
  }, [activeCompany]);

  const fetchCustomers = async (q?: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.append('q', q);
      if (selectedCompany !== 'ALL') params.append('company', selectedCompany);

      const res = await apiRequest<{ customers: Customer[] }>(`/customers?${params.toString()}`);
      setCustomers(res.customers);

      if ((selectedCompany === 'ALL' || !canSwitchCompany) && !q) {
        setAllCustomers(res.customers);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delay = search.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      fetchCustomers(search);
    }, delay);
    return () => clearTimeout(timer);
  }, [search, selectedCompany]);

  useEffect(() => {
    if (canSwitchCompany && selectedCompany !== 'ALL' && allCustomers.length === 0) {
      apiRequest<{ customers: Customer[] }>('/customers')
        .then((res) => setAllCustomers(res.customers))
        .catch(() => {});
    }
  }, [canSwitchCompany]);

  const openCreateModal = () => {
    setModalError('');
    setEditingCustomer(null);
    setTargetCompany(selectedCompany !== 'ALL' ? selectedCompany : activeCompany);
    setFormState(EMPTY_FORM);
    setModalMode('create');
  };

  const openEditModal = (cust: Customer) => {
    setModalError('');
    setEditingCustomer(cust);
    setTargetCompany(cust.company || 'AMBICA_ENGINEERS');
    setFormState({
      name: cust.name || '',
      gstin: cust.gstin || '',
      contactPerson: cust.contactPerson || '',
      designation: cust.designation || '',
      phone: cust.phone || '',
      email: cust.email || '',
      city: cust.city || '',
      state: cust.state || '',
      notes: cust.notes || '',
    });
    setModalMode('edit');
  };

  const closeModal = () => {
    if (submitLoading) return;
    setModalMode(null);
    setEditingCustomer(null);
    setModalError('');
  };

  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) {
      setModalError('Company / Customer name is required.');
      return;
    }

    setSubmitLoading(true);
    setModalError('');
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (modalMode === 'create') {
        const res = await apiRequest<{ customer: Customer; message: string }>('/customers', {
          method: 'POST',
          body: JSON.stringify({
            ...formState,
            gstin: formState.gstin.trim().toUpperCase(),
            company: targetCompany,
          }),
        });
        setSuccessMsg(`Customer ${res.customer.name} created successfully.`);
      } else if (modalMode === 'edit' && editingCustomer) {
        const res = await apiRequest<{ customer: Customer; message: string }>(
          `/customers/${encodeURIComponent(editingCustomer.id)}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              ...formState,
              gstin: formState.gstin.trim().toUpperCase(),
              company: editingCustomer.company || targetCompany,
            }),
          }
        );
        setSuccessMsg(`Updated ${res.customer.name}${res.customer.gstin ? ` (GSTIN: ${res.customer.gstin})` : ''}.`);
      }

      setModalMode(null);
      setEditingCustomer(null);
      setFormState(EMPTY_FORM);
      await fetchCustomers(search);
    } catch (err: any) {
      setModalError(err.message || 'Error saving company details.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const countEngineers = allCustomers.filter((c) => c.company === 'AMBICA_ENGINEERS' || !c.company).length;
  const countPanels = allCustomers.filter((c) => c.company === 'AMBICA_PANELS').length;
  const isReadOnlyEdit = modalMode === 'edit' && !canManageCustomers;

  return (
    <div>
      <Header
        title="Customers"
        subtitle="Manage customer companies, GSTIN details, contact persons, and locations"
      />

      <main className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl">
        {/* Company Partitioning Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CompanyTabs
            selected={selectedCompany}
            onChange={setSelectedCompany}
            counts={{
              ALL: allCustomers.length,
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

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm">
          <div className="relative flex-1 min-w-[200px] sm:max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by company name, GSTIN, city, contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-shrink-0">
            <span className="text-xs text-slate-500 font-medium">
              Showing <b>{customers.length}</b> parties
            </span>
            {canManageCustomers && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Customer</span>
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

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md flex items-center gap-2">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Customer Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-16rem)] min-h-[280px] w-full">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">Customer ID</th>
                  <th className="px-2.5 sm:px-3 py-2.5 hidden sm:table-cell whitespace-nowrap">Entity</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5">Company / Customer Name</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">GSTIN</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden xl:table-cell">Contact Person</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden md:table-cell">Location</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 hidden xl:table-cell whitespace-nowrap">Phone</th>
                  <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Loading customers...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No matching customers found for this scope.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => {
                    const isPanels = c.company === 'AMBICA_PANELS';
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono font-bold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className={`hover:underline cursor-pointer ${isPanels ? 'text-indigo-600' : 'text-orange-600'}`}
                            title="Open company profile & GST details"
                          >
                            {c.id}
                          </button>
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
                        <td className="px-2.5 sm:px-3.5 py-2.5 min-w-[160px] max-w-[260px]">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="font-semibold text-slate-900 hover:text-orange-700 text-left hover:underline cursor-pointer break-words"
                            title="Click to open and edit GST / contact details"
                          >
                            {c.name}
                          </button>
                          {c.email && <div className="text-[10px] text-slate-400 truncate max-w-xs">{c.email}</div>}
                          {(c.city || c.state) && (
                            <div className="text-[10px] text-slate-500 md:hidden mt-0.5">
                              {c.city ? `${c.city}${c.state ? `, ${c.state}` : ''}` : c.state}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 whitespace-nowrap">
                          {c.gstin ? (
                            <span className="font-mono text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                              {c.gstin}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="text-[11px] text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded font-medium"
                            >
                              {canManageCustomers ? '+ Add GSTIN' : 'Not set'}
                            </button>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-700 hidden xl:table-cell">
                          {c.contactPerson ? (
                            <div>
                              <div>{c.contactPerson}</div>
                              {c.designation && <div className="text-[10px] text-slate-400">{c.designation}</div>}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-slate-600 hidden md:table-cell">
                          {c.city || c.state ? `${c.city ? c.city + ', ' : ''}${c.state || ''}` : '-'}
                        </td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 font-mono text-slate-700 hidden xl:table-cell whitespace-nowrap">{c.phone || '-'}</td>
                        <td className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold transition-colors shadow-2xs"
                              title={canManageCustomers ? 'Open & edit company GST / details' : 'View company details'}
                            >
                              {canManageCustomers ? (
                                <Edit className="w-3 h-3 text-blue-600" />
                              ) : (
                                <Eye className="w-3 h-3 text-slate-600" />
                              )}
                              <span className="hidden sm:inline">{canManageCustomers ? 'Edit / GST' : 'View'}</span>
                            </button>
                            <AdminDeleteButton
                              label={`Customer ${c.id} (${c.name})`}
                              endpoint={`/customers?id=${encodeURIComponent(c.id)}&company=${c.company || 'AMBICA_ENGINEERS'}`}
                              onDeleted={() => fetchCustomers(search)}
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

        {/* Unified Create / View & Edit Customer + GST Modal */}
        {modalMode && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex justify-center items-start sm:items-center p-2 sm:p-4 z-50 overflow-y-auto"
            onClick={closeModal}
          >
            <div
              className="bg-white rounded-xl shadow-xl max-w-lg w-full border border-slate-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-4 h-4 text-orange-600 flex-shrink-0" />
                  <h3 className="font-bold text-slate-900 text-sm truncate">
                    {modalMode === 'create'
                      ? 'Add New Company / Customer'
                      : `${editingCustomer?.id} — ${editingCustomer?.name}`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-slate-400 hover:text-slate-600 text-lg leading-none px-1"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleSubmitCustomer} className="p-4 sm:p-6 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
                {modalError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded flex items-center gap-2 text-xs">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                {modalMode === 'create' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Company Operating Entity *</label>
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
                        <span className="w-5 h-5 rounded bg-orange-600 text-white font-extrabold flex items-center justify-center text-[10px]">
                          AE
                        </span>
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
                          <span className="w-5 h-5 rounded bg-indigo-600 text-white font-extrabold flex items-center justify-center text-[10px]">
                            AP
                          </span>
                          <span>Ambica Panels</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-600">
                    <span>
                      Entity:{' '}
                      <b className="text-slate-900">
                        {editingCustomer?.company === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers'}
                      </b>
                    </span>
                    {editingCustomer?.latestActivity && (
                      <span>
                        Last Updated: <b className="font-mono text-slate-800">{editingCustomer.latestActivity}</b>
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Company / Customer Name *</label>
                    <input
                      type="text"
                      required
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. Modern Surface Tech Pvt. Ltd."
                      value={formState.name}
                      onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">GSTIN (15-Digit GST No.)</label>
                    <input
                      type="text"
                      maxLength={15}
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. 09AAUCA6324J1Z6"
                      value={formState.gstin}
                      onChange={(e) => setFormState({ ...formState, gstin: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Contact Person</label>
                    <input
                      type="text"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. Mr. Sharma"
                      value={formState.contactPerson}
                      onChange={(e) => setFormState({ ...formState, contactPerson: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. Purchase Manager"
                      value={formState.designation}
                      onChange={(e) => setFormState({ ...formState, designation: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. Yamuna Nagar"
                      value={formState.city}
                      onChange={(e) => setFormState({ ...formState, city: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">State</label>
                    <input
                      type="text"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. Haryana"
                      value={formState.state}
                      onChange={(e) => setFormState({ ...formState, state: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. 9812000000"
                      value={formState.phone}
                      onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      disabled={isReadOnlyEdit}
                      placeholder="e.g. purchase@company.com"
                      value={formState.email}
                      onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes / Remarks</label>
                  <textarea
                    rows={2}
                    disabled={isReadOnlyEdit}
                    placeholder="Specific requirements, billing address notes..."
                    value={formState.notes}
                    onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition-colors"
                  >
                    {isReadOnlyEdit ? 'Close' : 'Cancel'}
                  </button>
                  {!isReadOnlyEdit && (
                    <button
                      type="submit"
                      disabled={submitLoading}
                      className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-semibold transition-colors disabled:opacity-50"
                    >
                      {submitLoading ? 'Saving...' : modalMode === 'create' ? 'Save Customer' : 'Save Changes'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
