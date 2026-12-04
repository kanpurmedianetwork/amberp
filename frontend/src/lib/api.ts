const rawPublicApi = process.env.NEXT_PUBLIC_API_URL || '';
const API_BASE = rawPublicApi
  ? rawPublicApi.replace(/\/+$/, '').endsWith('/api')
    ? rawPublicApi.replace(/\/+$/, '')
    : `${rawPublicApi.replace(/\/+$/, '')}/api`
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

/**
 * Appends the active bearer token as a ?token= query param for browser tabs/iframes
 * pointing at authenticated /api/documents/* endpoints.
 */
export function getAuthenticatedDocumentUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (!rawUrl.startsWith('/api/documents/') && !rawUrl.startsWith('/documents/')) {
    return rawUrl;
  }
  const relativePath = rawUrl.startsWith('/api/') ? rawUrl.slice(4) : rawUrl;
  const fullUrl = `${API_BASE}${relativePath}`;
  const token = getStoredToken();
  if (!token || fullUrl.includes('token=')) {
    return fullUrl;
  }
  const separator = fullUrl.includes('?') ? '&' : '?';
  return `${fullUrl}${separator}token=${encodeURIComponent(token)}`;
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
