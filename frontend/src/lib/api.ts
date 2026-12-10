import { deleteCookie, getCookie } from './cookies';

const rawPublicApi = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/[>/]+$/, '');
export const API_BASE = rawPublicApi
  ? rawPublicApi.endsWith('/api')
    ? rawPublicApi
    : `${rawPublicApi}/api`
  : '/api';

const CACHE_STORAGE_PREFIX = 'ambica_api_cache_v1:';
const memoryCache = new Map<string, { data: any; expiresAt: number }>();
const inFlightGets = new Map<string, Promise<any>>();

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
  if (typeof window === 'undefined') return null;
  const fromLs = localStorage.getItem('ambica_token');
  if (fromLs) return fromLs;
  const fromCookie = getCookie('ambica_token');
  if (fromCookie) {
    try {
      localStorage.setItem('ambica_token', fromCookie);
    } catch {}
    return fromCookie;
  }
  return null;
}

function getTokenNamespace(token: string | null): string {
  if (!token) return 'anon';
  return token.slice(-16);
}

function getCacheTtlMs(endpoint: string): number {
  const pathOnly = endpoint.split('?')[0];
  if (
    pathOnly.startsWith('/auth/verify') ||
    pathOnly.startsWith('/auth/session') ||
    pathOnly.startsWith('/documents/view') ||
    pathOnly.startsWith('/admin/export/')
  ) {
    return 0;
  }
  if (
    pathOnly.startsWith('/customers') ||
    pathOnly.startsWith('/products') ||
    pathOnly.startsWith('/settings') ||
    pathOnly.startsWith('/auth/users') ||
    pathOnly.startsWith('/auth/me') ||
    pathOnly.startsWith('/admin/users')
  ) {
    return 5 * 60 * 1000;
  }
  if (pathOnly.startsWith('/admin/')) {
    return 90 * 1000;
  }
  return 2 * 60 * 1000;
}

function readCachedResponse<T>(cacheKey: string): T | undefined {
  const now = Date.now();
  const mem = memoryCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.data as T;
    }
    memoryCache.delete(cacheKey);
  }

  if (typeof window === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(`${CACHE_STORAGE_PREFIX}${cacheKey}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { data: T; expiresAt: number };
    if (parsed && parsed.expiresAt > now) {
      memoryCache.set(cacheKey, parsed);
      return parsed.data;
    }
    sessionStorage.removeItem(`${CACHE_STORAGE_PREFIX}${cacheKey}`);
  } catch {}
  return undefined;
}

function writeCachedResponse(cacheKey: string, data: any, ttlMs: number): void {
  if (ttlMs <= 0) return;
  const entry = { data, expiresAt: Date.now() + ttlMs };
  memoryCache.set(cacheKey, entry);
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`${CACHE_STORAGE_PREFIX}${cacheKey}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function invalidateApiCache(prefixes: string[]): void {
  const normalized = prefixes.map((p) => p.toLowerCase());
  const matches = (key: string) => {
    const endpointPart = key.split(':').slice(1).join(':').toLowerCase();
    return normalized.some((prefix) => endpointPart.startsWith(prefix));
  };

  for (const key of Array.from(memoryCache.keys())) {
    if (matches(key)) memoryCache.delete(key);
  }
  for (const key of Array.from(inFlightGets.keys())) {
    if (matches(key)) inFlightGets.delete(key);
  }

  if (typeof window === 'undefined') return;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const storageKey = sessionStorage.key(i);
      if (!storageKey || !storageKey.startsWith(CACHE_STORAGE_PREFIX)) continue;
      const cacheKey = storageKey.slice(CACHE_STORAGE_PREFIX.length);
      if (matches(cacheKey)) {
        sessionStorage.removeItem(storageKey);
      }
    }
  } catch {}
}

export function clearApiCache(): void {
  memoryCache.clear();
  inFlightGets.clear();
  if (typeof window === 'undefined') return;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const storageKey = sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(CACHE_STORAGE_PREFIX)) {
        sessionStorage.removeItem(storageKey);
      }
    }
  } catch {}
}

function invalidateForMutation(endpoint: string): void {
  const pathOnly = endpoint.split('?')[0].toLowerCase();
  const targets = new Set<string>(['/dashboard', '/documents', '/admin/audit']);

  if (pathOnly.startsWith('/customers')) targets.add('/customers');
  if (pathOnly.startsWith('/products')) targets.add('/products');
  if (pathOnly.startsWith('/enquiries')) targets.add('/enquiries');
  if (pathOnly.startsWith('/orders')) {
    targets.add('/orders');
    targets.add('/enquiries');
  }
  if (pathOnly.startsWith('/quotations')) {
    targets.add('/quotations');
    targets.add('/enquiries');
  }
  if (pathOnly.startsWith('/pi')) {
    targets.add('/pi');
    targets.add('/orders');
  }
  if (pathOnly.startsWith('/admin')) {
    targets.add('/admin');
    targets.add('/auth/users');
    targets.add('/customers');
    targets.add('/products');
    targets.add('/enquiries');
    targets.add('/orders');
    targets.add('/quotations');
    targets.add('/pi');
  }

  invalidateApiCache(Array.from(targets));
}

function normalizeDocumentApiUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (!rawUrl.startsWith('/api/documents/') && !rawUrl.startsWith('/documents/')) {
    return rawUrl;
  }
  const relativePath = rawUrl.startsWith('/api/') ? rawUrl.slice(4) : rawUrl;
  return `${API_BASE}${relativePath}`;
}

function notifySessionExpired(endpoint: string, message?: string) {
  if (typeof window === 'undefined') return;
  const pathOnly = endpoint.split('?')[0].toLowerCase();
  if (
    pathOnly.startsWith('/auth/login') ||
    pathOnly.startsWith('/auth/verify') ||
    pathOnly.startsWith('/auth/forgot-password') ||
    pathOnly.startsWith('/auth/recheck-approval')
  ) {
    return;
  }
  window.dispatchEvent(
    new CustomEvent('ambica:session-expired', {
      detail: { message: message || 'Session terminated after 180 seconds of inactivity. Please sign in again.' },
    })
  );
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
    if (res.status === 401) {
      deleteCookie('ambica_session_verified');
      notifySessionExpired('/documents/view', errJson.error);
    }
    throw new ApiError(errJson.error || res.statusText || 'Failed to load document.', res.status, errJson);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

/**
 * Opens an authenticated document in a new tab using a Bearer-fetched Blob URL.
 */
export async function openAuthenticatedDocument(rawUrl: string): Promise<void> {
  const isExternalUrl = /^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith(API_BASE);
  if (isExternalUrl) {
    if (typeof window !== 'undefined') {
      window.open(rawUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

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
  const method = (options.method || 'GET').toUpperCase();
  const bypassCache = options.cache === 'no-store' || options.cache === 'reload';
  const ttlMs = method === 'GET' && !bypassCache ? getCacheTtlMs(endpoint) : 0;
  const cacheKey = `${getTokenNamespace(token)}:${endpoint}`;

  if (ttlMs > 0) {
    const cached = readCachedResponse<T>(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    const existingFlight = inFlightGets.get(cacheKey);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;

  const execute = async (): Promise<T> => {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401) {
        deleteCookie('ambica_session_verified');
        notifySessionExpired(endpoint, data?.error);
      }
      throw new ApiError(data.error || response.statusText || 'Request failed', response.status, data);
    }

    if (ttlMs > 0) {
      writeCachedResponse(cacheKey, data, ttlMs);
    } else if (method !== 'GET') {
      invalidateForMutation(endpoint);
    }

    return data as T;
  };

  if (ttlMs > 0) {
    const promise = execute().finally(() => {
      inFlightGets.delete(cacheKey);
    });
    inFlightGets.set(cacheKey, promise);
    return promise;
  }

  return execute();
}
