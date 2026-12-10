'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from './firebase';
import { CompanyEntity, UserProfile, UserRole } from '../types';
import { apiRequest, ApiError, clearApiCache, getStoredToken } from './api';
import { deleteCookie, getCookie, setCookie } from './cookies';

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
  recheckIpApproval: () => Promise<void>;
  loginWithEmailPassword: (email: string, password: string) => Promise<void>;
  loginWithGoogleToken: (idToken: string) => Promise<void>;
  logout: () => void;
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
  const pendingTokenRef = useRef<string | null>(null);
  const pendingApprovalTokenRef = useRef<string | null>(null);
  const pendingEmailRef = useRef<string>('');
  const inFlightVerifyRef = useRef<{ token: string; promise: Promise<boolean> } | null>(null);
  const lastVerifiedRef = useRef<{ email: string; at: number } | null>(null);

  const clearSession = (signOutFirebase = true) => {
    if (signOutFirebase) {
      fbSignOut(auth).catch(() => {});
      setPendingApproval(null);
      pendingTokenRef.current = null;
      pendingApprovalTokenRef.current = null;
      pendingEmailRef.current = '';
      lastVerifiedRef.current = null;
    }
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ambica_token');
      localStorage.removeItem('ambica_user');
      deleteCookie('ambica_token');
      deleteCookie('ambica_session_verified');
      clearApiCache();
    }
  };

  const applyVerifiedProfile = (sessionToken: string, verifiedProfile: UserProfile) => {
    lastVerifiedRef.current = { email: verifiedProfile.email.toLowerCase(), at: Date.now() };
    setPendingApproval(null);
    pendingTokenRef.current = null;
    pendingApprovalTokenRef.current = null;
    pendingEmailRef.current = '';
    setToken(sessionToken);
    setUser(verifiedProfile);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ambica_token', sessionToken);
      localStorage.setItem('ambica_user', JSON.stringify(verifiedProfile));
      setCookie('ambica_token', sessionToken, 7 * 24 * 60 * 60);
      setCookie('ambica_session_verified', '1', 300);
    }
  };

  const handleApprovalBlock = (err: ApiError, fallbackEmail: string) => {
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
  };

  const establishVerifiedSession = async (idToken: string, fbEmail: string): Promise<boolean> => {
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
  };

  const recheckIpApproval = async () => {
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
  };

  useEffect(() => {
    let hydratedEmail = '';
    const savedToken = getStoredToken();
    const savedUser = localStorage.getItem('ambica_user');
    const sessionVerifiedCookie = getCookie('ambica_session_verified') === '1';

    // Hydrate immediately from verified cookie within 5-min window; otherwise revalidate /auth/me once
    if (savedToken && savedUser) {
      try {
        const parsed = JSON.parse(savedUser) as UserProfile;
        if (parsed?.email) {
          hydratedEmail = parsed.email.toLowerCase().trim();
          setToken(savedToken);
          setCookie('ambica_token', savedToken, 7 * 24 * 60 * 60);

          if (sessionVerifiedCookie) {
            setUser(parsed);
            setIsLoading(false);
          } else {
            apiRequest<{ user: UserProfile }>('/auth/me', { cache: 'no-store' })
              .then((res) => {
                if (res.user) {
                  setUser(res.user);
                  localStorage.setItem('ambica_user', JSON.stringify(res.user));
                  setCookie('ambica_session_verified', '1', 300);
                } else {
                  clearSession(true);
                }
              })
              .catch(async (err) => {
                if (err instanceof ApiError && err.status === 403 && err.data?.approvalRequired) {
                  if (auth.currentUser && auth.currentUser.email) {
                    const idToken = await auth.currentUser.getIdToken(true);
                    await establishVerifiedSession(idToken, auth.currentUser.email);
                  } else {
                    clearSession(true);
                  }
                } else {
                  clearSession(true);
                }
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
          // Skip redundant /auth/verify if already hydrated from localStorage or verified seconds ago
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
  }, []);

  const loginWithEmailPassword = async (email: string, password: string) => {
    const normalizedEmail = email.toLowerCase().trim();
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

  const logout = () => {
    clearSession(true);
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
