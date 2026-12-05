'use client';

import React, { useState } from 'react';
import { Trash2, AlertTriangle, Loader2, X } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { apiRequest } from '../../lib/api';

interface AdminDeleteButtonProps {
  label: string;
  endpoint: string;
  onDeleted: () => void;
  title?: string;
}

export function AdminDeleteButton({
  label,
  endpoint,
  onDeleted,
  title = 'Delete record permanently (Admin only)',
}: AdminDeleteButtonProps) {
  const { isAdmin } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  if (!isAdmin) return null;

  const handleConfirmDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await apiRequest(endpoint, { method: 'DELETE' });
      setConfirmOpen(false);
      onDeleted();
    } catch (err: any) {
      setError(err.message || 'Failed to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('');
          setConfirmOpen(true);
        }}
        title={title}
        className="inline-flex items-center gap-1 px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded text-[11px] font-semibold transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Delete</span>
      </button>

      {confirmOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-center items-start sm:items-center p-3 sm:p-4 z-50 overflow-y-auto text-left whitespace-normal">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-red-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col">
            <div className="px-5 py-3.5 bg-red-50 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                <span>Confirm Permanent Deletion</span>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setConfirmOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                Are you sure you want to permanently delete{' '}
                <span className="font-bold text-slate-900">{label}</span>?
              </p>
              <p className="text-[11px] text-red-700 bg-red-50/70 border border-red-100 rounded-md p-2.5">
                This removes the record from Cloud Firestore immediately and records the deletion in Admin Audit History.
              </p>

              {error && (
                <div className="p-2.5 bg-red-100 border border-red-300 text-red-900 rounded text-[11px] font-medium">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmOpen(false)}
                  className="px-3.5 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-md font-bold shadow-sm"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{deleting ? 'Deleting...' : 'Delete Permanently'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
