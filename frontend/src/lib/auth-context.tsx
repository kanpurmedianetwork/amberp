'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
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

  const clearSession = () => {
    fbSignOut(auth).catch(() => {});
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ambica_token');
      localStorage.removeItem('ambica_user');
    }
  };

  const establishVerifiedSession = async (idToken: string, fbEmail: string): Promise<void> => {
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
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearSession();
        throw new Error(err.message || 'Account is not authorized to access Ambica ERP.');
      }
      verifiedProfile = resolveLocalAuthorizedProfile(fbEmail);
      if (!verifiedProfile) {
        clearSession();
        throw new Error(`Unauthorized: Account ${fbEmail} is not permitted.`);
      }
    }

    if (!verifiedProfile) {
      clearSession();
      throw new Error(`Unauthorized: Account ${fbEmail} is not permitted.`);
    }

    setToken(sessionToken);
    setUser(verifiedProfile);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ambica_token', sessionToken);
      localStorage.setItem('ambica_user', JSON.stringify(verifiedProfile));
    }

    apiRequest('/auth/session', { method: 'POST' }).catch(() => {});
  };

  // Listen to Firebase Auth state and re-hydrate against backend /auth/me or /auth/verify
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
        if (fbUser && fbUser.email) {
          try {
            const idToken = await fbUser.getIdToken();
            await establishVerifiedSession(idToken, fbUser.email);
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

    const savedToken = localStorage.getItem('ambica_token');
    const savedUser = localStorage.getItem('ambica_user');

    if (savedToken && savedUser) {
      try {
        const parsed = JSON.parse(savedUser) as UserProfile;
        const resolved = resolveLocalAuthorizedProfile(parsed.email || '');
        if (resolved) {
          setToken(savedToken);
          setUser({ ...resolved, ...parsed, role: resolved.role, allowedCompanies: resolved.allowedCompanies });
          apiRequest<{ user: UserProfile }>('/auth/me')
            .then((res) => {
              if (res.user) {
                setUser(res.user);
                localStorage.setItem('ambica_user', JSON.stringify(res.user));
              }
            })
            .catch((err) => {
              if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                clearSession();
              }
            });
        } else {
          clearSession();
        }
      } catch {
        clearSession();
      }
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
      const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/verify', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setToken(res.token);
      setUser(res.user);
      localStorage.setItem('ambica_token', res.token);
      localStorage.setItem('ambica_user', JSON.stringify(res.user));
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    clearSession();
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
