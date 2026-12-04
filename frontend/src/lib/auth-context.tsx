'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from './firebase';
import { CompanyEntity, UserProfile, UserRole } from '../types';
import { apiRequest, ApiError } from './api';

export interface EmployeeAccount {
  email: string;
  name: string;
  role: UserRole;
  allowedCompanies: CompanyEntity[];
  description: string;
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

export const PRECONFIGURED_EMPLOYEES: EmployeeAccount[] = [
  {
    email: 'mohit@ambicaengineers.in',
    name: 'Mohit AbhayRaj Chhajer',
    role: 'ADMIN',
    allowedCompanies: ['AMBICA_ENGINEERS', 'AMBICA_PANELS'],
    description: 'Full Access — Executive Management (Ambica Engineers & Ambica Panels)',
  },
  {
    email: 'sales@ambicaengineers.in',
    name: 'Harpreet Singh (Sales)',
    role: 'SALES',
    allowedCompanies: ['AMBICA_ENGINEERS'],
    description: 'Sales Desk — Customers, Enquiries & Quotations (Ambica Engineers Only)',
  },
  {
    email: 'operations@ambicaengineers.in',
    name: 'Neha Gope (Operations)',
    role: 'OPERATIONS',
    allowedCompanies: ['AMBICA_ENGINEERS'],
    description: 'Operations — Order Conversion & PI Generation (Ambica Engineers Only)',
  },
  {
    email: 'marketing@ambicaengineers.in',
    name: 'Saurabh Agnihotri (Marketing)',
    role: 'SALES',
    allowedCompanies: ['AMBICA_ENGINEERS'],
    description: 'Marketing & Sales — Customers, Enquiries & Quotations (Ambica Engineers Only)',
  },
  {
    email: 'accounts@ambicaengineers.in',
    name: 'Accounts Executive',
    role: 'VIEWER',
    allowedCompanies: ['AMBICA_ENGINEERS'],
    description: 'Financial Audit & Document Archive — Read-Only (Ambica Engineers Only)',
  },
];

function resolveLocalAuthorizedProfile(email: string): UserProfile | null {
  const norm = email.toLowerCase().trim();
  const emp = PRECONFIGURED_EMPLOYEES.find((e) => e.email.toLowerCase() === norm);
  if (!emp) return null;
  return {
    email: emp.email,
    name: emp.name,
    role: emp.role,
    allowedCompanies: [...emp.allowedCompanies],
  };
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
  const pendingEmailRef = useRef<string>('');
  const inFlightVerifyRef = useRef<{ token: string; promise: Promise<boolean> } | null>(null);
  const lastVerifiedRef = useRef<{ email: string; at: number } | null>(null);

  const clearSession = (signOutFirebase = true) => {
    if (signOutFirebase) {
      fbSignOut(auth).catch(() => {});
      setPendingApproval(null);
      pendingTokenRef.current = null;
      pendingEmailRef.current = '';
      lastVerifiedRef.current = null;
    }
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ambica_token');
      localStorage.removeItem('ambica_user');
    }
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
          pendingEmailRef.current = err.data.email || fbEmail;
          clearSession(false);
          setPendingApproval({
            approvalId: err.data.approvalId || '',
            email: err.data.email || fbEmail,
            name: err.data.name,
            requestedIp: err.data.requestedIp || 'Unknown',
            knownIps: Array.isArray(err.data.knownIps) ? err.data.knownIps : [],
            status: err.data.status === 'REJECTED' ? 'REJECTED' : 'PENDING',
            message: err.message || 'Login from a new IP address requires Admin approval.',
          });
          return false;
        }

        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearSession(true);
          throw new Error(err.message || 'Account is not authorized to access Ambica ERP.');
        }

        verifiedProfile = resolveLocalAuthorizedProfile(fbEmail);
        if (!verifiedProfile) {
          clearSession(true);
          throw new Error(`Unauthorized: Account ${fbEmail} is not permitted.`);
        }
      }

      if (!verifiedProfile) {
        clearSession(true);
        throw new Error(`Unauthorized: Account ${fbEmail} is not permitted.`);
      }

      lastVerifiedRef.current = { email: verifiedProfile.email.toLowerCase(), at: Date.now() };
      setPendingApproval(null);
      pendingTokenRef.current = null;
      pendingEmailRef.current = '';
      setToken(sessionToken);
      setUser(verifiedProfile);
      if (typeof window !== 'undefined') {
        localStorage.setItem('ambica_token', sessionToken);
        localStorage.setItem('ambica_user', JSON.stringify(verifiedProfile));
      }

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
    const savedToken = localStorage.getItem('ambica_token');
    const savedUser = localStorage.getItem('ambica_user');

    // Hydrate cached session immediately so pages fetch data without waiting on Firebase Auth handshake
    if (savedToken && savedUser) {
      try {
        const parsed = JSON.parse(savedUser) as UserProfile;
        const resolved = resolveLocalAuthorizedProfile(parsed.email || '');
        if (resolved) {
          hydratedEmail = resolved.email.toLowerCase();
          setToken(savedToken);
          setUser({ ...resolved, ...parsed, role: resolved.role, allowedCompanies: resolved.allowedCompanies });
          setIsLoading(false);

          apiRequest<{ user: UserProfile }>('/auth/me')
            .then((res) => {
              if (res.user) {
                setUser(res.user);
                localStorage.setItem('ambica_user', JSON.stringify(res.user));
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
              } else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                clearSession(true);
              }
            });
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
    setIsLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const fbUser = userCredential.user;
      const normEmail = (fbUser.email || email).toLowerCase().trim();
      const idToken = await fbUser.getIdToken();
      await establishVerifiedSession(idToken, normEmail);
    } finally {
      setIsLoading(false);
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
