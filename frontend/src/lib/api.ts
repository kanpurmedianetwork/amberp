const rawPublicApi = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/[>/]+$/, '');
export const API_BASE = rawPublicApi
  ? rawPublicApi.endsWith('/api')
    ? rawPublicApi
    : `${rawPublicApi}/api`
  : '/api';

export class ApiError extends Error {
  status: number;
  data?: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
    this.name = 'ApiError';
  }
}

export function getStoredToken(): string | null {
  return typeof window !== 'undefined' ? localStorage.getItem('ambica_token') : null;
}

function normalizeDocumentApiUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (!rawUrl.startsWith('/api/documents/') && !rawUrl.startsWith('/documents/')) {
    return rawUrl;
  }
  const relativePath = rawUrl.startsWith('/api/') ? rawUrl.slice(4) : rawUrl;
  return `${API_BASE}${relativePath}`;
}

/**
 * Fetches an authenticated document using the Authorization Bearer header
 * (never exposing tokens in URL query strings) and returns a temporary Blob URL.
 */
export async function fetchAuthenticatedDocumentBlobUrl(rawUrl: string): Promise<string> {
  const fullUrl = normalizeDocumentApiUrl(rawUrl);
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(fullUrl, { headers });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new ApiError(errJson.error || res.statusText || 'Failed to load document.', res.status, errJson);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

/**
 * Opens an authenticated document in a new tab using a Bearer-fetched Blob URL.
 */
export async function openAuthenticatedDocument(rawUrl: string): Promise<void> {
  const previewTab = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  try {
    const blobUrl = await fetchAuthenticatedDocumentBlobUrl(rawUrl);
    if (previewTab && !previewTab.closed) {
      previewTab.location.href = blobUrl;
    } else if (typeof window !== 'undefined') {
      window.open(blobUrl, '_blank');
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60 * 1000);
  } catch (err: any) {
    if (previewTab && !previewTab.closed) previewTab.close();
    alert(err?.message || 'Failed to open document.');
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.error || response.statusText || 'Request failed', response.status, data);
  }

  return data as T;
}
