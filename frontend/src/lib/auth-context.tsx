'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from './firebase';
import { CompanyEntity, UserProfile } from '../types';
import { API_BASE, apiRequest, ApiError, clearApiCache, getStoredToken } from './api';
import { deleteCookie, getCookie, setCookie } from './cookies';

export const SESSION_INACTIVITY_LIMIT_SEC = 180;
const INACTIVITY_LIMIT_MS = SESSION_INACTIVITY_LIMIT_SEC * 1000;
const WARNING_THRESHOLD_SEC = 30;
const ACTIVITY_STORAGE_KEY = 'ambica_last_activity';
const LOGOUT_NOTICE_STORAGE_KEY = 'ambica_logout_notice';

function decodeJwtExpMs(token: string | null): number | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json);
    if (typeof payload?.exp === 'number') {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export interface PendingIpApproval {
  approvalId: string;
  email: string;
  name?: string;
  requestedIp: string;
  knownIps: string[];
  status: 'PENDING' | 'REJECTED';
  message: string;
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  pendingApproval: PendingIpApproval | null;
  checkingApproval: boolean;
  inactivityWarningSec: number | null;
  sessionNotice: string;
  clearSessionNotice: () => void;
  staySignedIn: () => Promise<void>;
  recheckIpApproval: () => Promise<void>;
  loginWithEmailPassword: (email: string, password: string) => Promise<void>;
  loginWithGoogleToken: (idToken: string) => Promise<void>;
  logout: (reason?: string) => void;
  allowedCompanies: CompanyEntity[];
  canAccessPanels: boolean;
  canManageCustomers: boolean;
  canManageProducts: boolean;
  canCreateEnquiry: boolean;
  canGenerateQuotation: boolean;
  canConvertOrder: boolean;
  canGeneratePI: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingApproval, setPendingApproval] = useState<PendingIpApproval | null>(null);
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [inactivityWarningSec, setInactivityWarningSec] = useState<number | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string>('');

  const pendingTokenRef = useRef<string | null>(null);
  const pendingApprovalTokenRef = useRef<string | null>(null);
  const pendingEmailRef = useRef<string>('');
  const inFlightVerifyRef = useRef<{ token: string; promise: Promise<boolean> } | null>(null);
  const lastVerifiedRef = useRef<{ email: string; at: number } | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastStorageSyncRef = useRef<number>(0);
  const keepaliveInFlightRef = useRef<boolean>(false);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(LOGOUT_NOTICE_STORAGE_KEY);
    }
  }, []);

  const markUserActivity = useCallback((forcePersist = false) => {
    const now = Date.now();
    lastActivityRef.current = now;
    setInactivityWarningSec(null);
    if (typeof window !== 'undefined' && (forcePersist || now - lastStorageSyncRef.current >= 4000)) {
      lastStorageSyncRef.current = now;
      try {
        localStorage.setItem(ACTIVITY_STORAGE_KEY, String(now));
      } catch {}
    }
  }, []);

  const clearSession = useCallback((signOutFirebase = true, noticeMessage = '') => {
    const tokenToRevoke = tokenRef.current || getStoredToken();
    if (signOutFirebase && tokenToRevoke) {
      fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
        keepalive: true,
      }).catch(() => {});
    }

    if (signOutFirebase) {
      fbSignOut(auth).catch(() => {});
      setPendingApproval(null);
      pendingTokenRef.current = null;
      pendingApprovalTokenRef.current = null;
      pendingEmailRef.current = '';
      lastVerifiedRef.current = null;
    }

    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setInactivityWarningSec(null);

    if (noticeMessage) {
      setSessionNotice(noticeMessage);
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(LOGOUT_NOTICE_STORAGE_KEY, noticeMessage);
        } catch {}
      }
    }

    if (typeof window !== 'undefined') {
      localStorage.removeItem('ambica_token');
      localStorage.removeItem('ambica_user');
      localStorage.removeItem(ACTIVITY_STORAGE_KEY);
      deleteCookie('ambica_token');
      deleteCookie('ambica_session_verified');
      clearApiCache();
    }
  }, []);

  const applyVerifiedProfile = useCallback(
    (sessionToken: string, verifiedProfile: UserProfile) => {
      lastVerifiedRef.current = { email: verifiedProfile.email.toLowerCase(), at: Date.now() };
      setPendingApproval(null);
      pendingTokenRef.current = null;
      pendingApprovalTokenRef.current = null;
      pendingEmailRef.current = '';
      clearSessionNotice();
      tokenRef.current = sessionToken;
      setToken(sessionToken);
      setUser(verifiedProfile);
      markUserActivity(true);
      if (typeof window !== 'undefined') {
        localStorage.setItem('ambica_token', sessionToken);
        localStorage.setItem('ambica_user', JSON.stringify(verifiedProfile));
        setCookie('ambica_token', sessionToken, SESSION_INACTIVITY_LIMIT_SEC);
        setCookie('ambica_session_verified', '1', SESSION_INACTIVITY_LIMIT_SEC);
      }
    },
    [clearSessionNotice, markUserActivity]
  );

  const handleApprovalBlock = useCallback(
    (err: ApiError, fallbackEmail: string) => {
      if (err.data?.pendingApprovalToken) {
        pendingApprovalTokenRef.current = err.data.pendingApprovalToken;
      }
      pendingEmailRef.current = err.data?.email || fallbackEmail;
      clearSession(false);
      setPendingApproval({
        approvalId: err.data?.approvalId || '',
        email: err.data?.email || fallbackEmail,
        name: err.data?.name,
        requestedIp: err.data?.requestedIp || 'Unknown',
        knownIps: Array.isArray(err.data?.knownIps) ? err.data.knownIps : [],
        status: err.data?.status === 'REJECTED' ? 'REJECTED' : 'PENDING',
        message: err.message || 'Workspace verification required. Waiting for administrator approval.',
      });
    },
    [clearSession]
  );

  const refreshKeepalive = useCallback(async () => {
    const activeToken = tokenRef.current;
    if (!activeToken || keepaliveInFlightRef.current) return;
    keepaliveInFlightRef.current = true;
    try {
      const res = await apiRequest<{ token: string; user?: UserProfile }>('/auth/keepalive', {
        method: 'POST',
      });
      if (res?.token) {
        tokenRef.current = res.token;
        setToken(res.token);
        if (res.user) {
          setUser(res.user);
          localStorage.setItem('ambica_user', JSON.stringify(res.user));
        }
        if (typeof window !== 'undefined') {
          localStorage.setItem('ambica_token', res.token);
          setCookie('ambica_token', res.token, SESSION_INACTIVITY_LIMIT_SEC);
          setCookie('ambica_session_verified', '1', SESSION_INACTIVITY_LIMIT_SEC);
        }
      }
    } catch {
      // If keepalive fails with 401, api.ts emits ambica:session-expired cleanly
    } finally {
      keepaliveInFlightRef.current = false;
    }
  }, []);

  const staySignedIn = useCallback(async () => {
    markUserActivity(true);
    await refreshKeepalive();
  }, [markUserActivity, refreshKeepalive]);

  const establishVerifiedSession = useCallback(
    async (idToken: string, fbEmail: string): Promise<boolean> => {
      if (inFlightVerifyRef.current && inFlightVerifyRef.current.token === idToken) {
        return inFlightVerifyRef.current.promise;
      }

      const verifyPromise = (async (): Promise<boolean> => {
        let sessionToken = idToken;
        let verifiedProfile: UserProfile | null = null;

        try {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/verify', {
            method: 'POST',
            body: JSON.stringify({ idToken }),
          });
          if (res.token) sessionToken = res.token;
          if (res.user) verifiedProfile = res.user;
        } catch (err: any) {
          if (err instanceof ApiError && err.status === 403 && err.data?.approvalRequired) {
            pendingTokenRef.current = idToken;
            handleApprovalBlock(err, fbEmail);
            return false;
          }

          if (err instanceof ApiError && err.status === 429) {
            clearSession(false);
            throw err;
          }

          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            clearSession(true);
            throw new Error(err.message || 'Account is not authorized to access Ambica ERP.');
          }

          clearSession(true);
          throw new Error(err?.message || 'Unable to verify session with authentication server.');
        }

        if (!verifiedProfile) {
          clearSession(true);
          throw new Error(`Unauthorized: Account ${fbEmail} is not permitted.`);
        }

        applyVerifiedProfile(sessionToken, verifiedProfile);
        return true;
      })();

      inFlightVerifyRef.current = { token: idToken, promise: verifyPromise };
      try {
        return await verifyPromise;
      } finally {
        if (inFlightVerifyRef.current?.token === idToken) {
          inFlightVerifyRef.current = null;
        }
      }
    },
    [applyVerifiedProfile, clearSession, handleApprovalBlock]
  );

  const recheckIpApproval = useCallback(async () => {
    if (checkingApproval) return;
    setCheckingApproval(true);
    try {
      if (pendingApprovalTokenRef.current) {
        try {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/recheck-approval', {
            method: 'POST',
            body: JSON.stringify({ pendingApprovalToken: pendingApprovalTokenRef.current }),
          });
          if (res.token && res.user) {
            applyVerifiedProfile(res.token, res.user);
            return;
          }
        } catch (err: any) {
          if (err instanceof ApiError && err.status === 403 && err.data?.approvalRequired) {
            handleApprovalBlock(err, pendingEmailRef.current || pendingApproval?.email || '');
            return;
          }
          if (err instanceof ApiError && err.status === 429) {
            return;
          }
          clearSession(true);
          return;
        }
      }

      let activeIdToken = pendingTokenRef.current;
      let activeEmail = pendingEmailRef.current || pendingApproval?.email || '';
      if (auth.currentUser) {
        activeIdToken = await auth.currentUser.getIdToken(true);
        activeEmail = auth.currentUser.email || activeEmail;
      }
      if (!activeIdToken || !activeEmail) {
        clearSession(true);
        return;
      }
      await establishVerifiedSession(activeIdToken, activeEmail);
    } catch (err) {
      console.warn('Approval recheck note:', err);
    } finally {
      setCheckingApproval(false);
    }
  }, [applyVerifiedProfile, checkingApproval, clearSession, establishVerifiedSession, handleApprovalBlock, pendingApproval?.email]);

  // Initial hydration + strict 180s expiry check
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const priorNotice = sessionStorage.getItem(LOGOUT_NOTICE_STORAGE_KEY);
      if (priorNotice) setSessionNotice(priorNotice);
    }

    let hydratedEmail = '';
    const savedToken = getStoredToken();
    const savedUser = typeof window !== 'undefined' ? localStorage.getItem('ambica_user') : null;
    const sessionVerifiedCookie = getCookie('ambica_session_verified') === '1';
    const storedLastAct = typeof window !== 'undefined' ? Number(localStorage.getItem(ACTIVITY_STORAGE_KEY) || 0) : 0;
    const tokenExpMs = decodeJwtExpMs(savedToken);
    const now = Date.now();

    const expiredByJwt = Boolean(tokenExpMs && tokenExpMs <= now);
    const expiredByIdle = Boolean(storedLastAct > 0 && now - storedLastAct >= INACTIVITY_LIMIT_MS);

    if (savedToken && (expiredByJwt || expiredByIdle)) {
      clearSession(
        true,
        `Session terminated after ${SESSION_INACTIVITY_LIMIT_SEC} seconds of inactivity. Please sign in again.`
      );
      setIsLoading(false);
      return;
    }

    if (savedToken && savedUser) {
      try {
        const parsed = JSON.parse(savedUser) as UserProfile;
        if (parsed?.email) {
          hydratedEmail = parsed.email.toLowerCase().trim();
          lastActivityRef.current = storedLastAct > 0 ? storedLastAct : now;
          tokenRef.current = savedToken;
          setToken(savedToken);
          setCookie('ambica_token', savedToken, SESSION_INACTIVITY_LIMIT_SEC);

          if (sessionVerifiedCookie) {
            setUser(parsed);
            setIsLoading(false);
          } else {
            apiRequest<{ user: UserProfile }>('/auth/me', { cache: 'no-store' })
              .then((res) => {
                if (res.user) {
                  setUser(res.user);
                  localStorage.setItem('ambica_user', JSON.stringify(res.user));
                  setCookie('ambica_session_verified', '1', SESSION_INACTIVITY_LIMIT_SEC);
                  markUserActivity(true);
                } else {
                  clearSession(true);
                }
              })
              .catch(() => {
                clearSession(
                  true,
                  `Session terminated after ${SESSION_INACTIVITY_LIMIT_SEC} seconds of inactivity. Please sign in again.`
                );
              })
              .finally(() => {
                setIsLoading(false);
              });
          }
        } else {
          clearSession(true);
        }
      } catch {
        clearSession(true);
      }
    }

    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
        if (fbUser && fbUser.email) {
          const normFbEmail = fbUser.email.toLowerCase().trim();
          const recentlyVerified =
            lastVerifiedRef.current &&
            lastVerifiedRef.current.email === normFbEmail &&
            Date.now() - lastVerifiedRef.current.at < 30_000;

          if (hydratedEmail === normFbEmail || recentlyVerified) {
            setIsLoading(false);
            return;
          }

          try {
            const idToken = await fbUser.getIdToken();
            await establishVerifiedSession(idToken, normFbEmail);
          } catch (e) {
            console.warn('Auth state rejection:', e);
          } finally {
            setIsLoading(false);
          }
          return;
        }

        setIsLoading(false);
      });
    } catch (err) {
      console.warn('Firebase auth listener init notice:', err);
      setIsLoading(false);
    }

    return () => unsubscribe();
  }, [clearSession, establishVerifiedSession, markUserActivity]);

  // Cross-tab idle enforcement, 180s termination timer, keepalive, and server 401 listener
  useEffect(() => {
    if (!user || !token) return;

    const getEffectiveLastActivity = () => {
      if (typeof window === 'undefined') return lastActivityRef.current;
      const fromLs = Number(localStorage.getItem(ACTIVITY_STORAGE_KEY) || 0);
      return Math.max(lastActivityRef.current, fromLs);
    };

    const terminateInactive = (customMsg?: string) => {
      clearSession(
        true,
        customMsg || `Session terminated after ${SESSION_INACTIVITY_LIMIT_SEC} seconds of inactivity. Please sign in again.`
      );
    };

    const checkSessionHealth = () => {
      const now = Date.now();
      const idleMs = now - getEffectiveLastActivity();
      const remainingSec = Math.max(0, Math.ceil((INACTIVITY_LIMIT_MS - idleMs) / 1000));
      const expMs = decodeJwtExpMs(tokenRef.current);

      if (idleMs >= INACTIVITY_LIMIT_MS || (expMs !== null && expMs <= now)) {
        terminateInactive();
        return;
      }

      if (remainingSec <= WARNING_THRESHOLD_SEC) {
        setInactivityWarningSec(remainingSec);
      } else {
        setInactivityWarningSec(null);
      }

      // Silently slide active sessions forward before 180s JWT expires
      if (expMs !== null && expMs - now < 85_000 && idleMs < 95_000) {
        refreshKeepalive();
      }
    };

    const onActivityEvent = () => {
      const idleMs = Date.now() - getEffectiveLastActivity();
      if (idleMs >= INACTIVITY_LIMIT_MS) {
        terminateInactive();
        return;
      }
      markUserActivity(false);
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSessionHealth();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVITY_STORAGE_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (!Number.isNaN(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          setInactivityWarningSec(null);
        }
      } else if (e.key === 'ambica_token') {
        if (!e.newValue) {
          clearSession(false);
        } else if (e.newValue !== tokenRef.current) {
          tokenRef.current = e.newValue;
          setToken(e.newValue);
        }
      }
    };

    const onServerExpired = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      terminateInactive(detail?.message);
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'pointerdown', 'click'];
    activityEvents.forEach((evt) => window.addEventListener(evt, onActivityEvent, { passive: true }));
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('storage', onStorage);
    window.addEventListener('ambica:session-expired', onServerExpired);

    const intervalId = setInterval(checkSessionHealth, 1000);

    return () => {
      clearInterval(intervalId);
      activityEvents.forEach((evt) => window.removeEventListener(evt, onActivityEvent));
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('ambica:session-expired', onServerExpired);
    };
  }, [user, token, clearSession, markUserActivity, refreshKeepalive]);

  const loginWithEmailPassword = async (email: string, password: string) => {
    const normalizedEmail = email.toLowerCase().trim();
    clearSessionNotice();
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
      if (!res.token || !res.user) {
        throw new Error('Authentication server did not return a valid session.');
      }
      applyVerifiedProfile(res.token, res.user);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403 && err.data?.approvalRequired) {
        handleApprovalBlock(err, normalizedEmail);
        return;
      }
      throw err;
    }
  };

  const loginWithGoogleToken = async (idToken: string) => {
    setIsLoading(true);
    try {
      await establishVerifiedSession(idToken, '');
    } finally {
      setIsLoading(false);
    }
  };

  const logout = (reason?: string) => {
    clearSession(true, typeof reason === 'string' ? reason : '');
  };

  const role = user?.role || 'VIEWER';
  const isAdmin = role === 'ADMIN';
  const isSales = role === 'SALES';
  const isOperations = role === 'OPERATIONS';

  const allowedCompanies: CompanyEntity[] =
    user?.allowedCompanies && user.allowedCompanies.length > 0
      ? user.allowedCompanies
      : ['AMBICA_ENGINEERS'];
  const canAccessPanels = allowedCompanies.includes('AMBICA_PANELS');

  const canManageCustomers = isAdmin || isSales;
  const canManageProducts = isAdmin;
  const canCreateEnquiry = isAdmin || isSales;
  const canGenerateQuotation = isAdmin || isSales;
  const canConvertOrder = isAdmin || isOperations;
  const canGeneratePI = isAdmin || isOperations;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        pendingApproval,
        checkingApproval,
        inactivityWarningSec,
        sessionNotice,
        clearSessionNotice,
        staySignedIn,
        recheckIpApproval,
        loginWithEmailPassword,
        loginWithGoogleToken,
        logout,
        allowedCompanies,
        canAccessPanels,
        canManageCustomers,
        canManageProducts,
        canCreateEnquiry,
        canGenerateQuotation,
        canConvertOrder,
        canGeneratePI,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
