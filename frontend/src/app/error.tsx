'use client';

import React, { useEffect } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkError =
    error?.name === 'ChunkLoadError' ||
    /Loading chunk .* failed/i.test(error?.message || '') ||
    /Failed to fetch dynamically imported module/i.test(error?.message || '');

  useEffect(() => {
    // Auto-recover once when a stale webpack chunk is requested after a rebuild/deploy
    if (isChunkError && typeof window !== 'undefined') {
      const key = 'erp_chunk_reload_at';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 10000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  }, [isChunkError]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl shadow-sm p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 text-amber-600" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900">
            {isChunkError ? 'Application Updated — Reload Required' : 'Something went wrong'}
          </h2>
          <p className="text-xs text-slate-600">
            {isChunkError
              ? 'A cached page chunk is out of sync with the running server. Reloading fetches the latest bundle.'
              : error?.message || 'An unexpected error occurred while rendering this page.'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Page</span>
          </button>
          {!isChunkError && (
            <button
              type="button"
              onClick={() => reset()}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md text-xs font-semibold transition-colors"
            >
              Try Again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
