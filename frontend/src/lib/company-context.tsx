'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { CompanyEntity, CompanyProfile } from '../types';
import { useAuth } from './auth-context';
import { getCookie, setCookie } from './cookies';

export const COMPANY_PROFILES: Record<CompanyEntity, CompanyProfile> = {
  AMBICA_ENGINEERS: {
    id: 'AMBICA_ENGINEERS',
    shortName: 'Ambica Engineers',
    fullName: 'AMBICA ENGINEERS & LUBRICANTS LTD.',
    brandTitle: 'Ambica Engineers & Lubricants',
    tagLine: 'Industrial Lubricants, Press Pads & Heavy Machinery Spares',
    email: 'info@ambicaengineers.in',
    phone: '+91 120 3611801 / +91 76000 25020',
    address: '5th Floor, Sovereign Corporate Tower, Plot No.: A-143, Sector - 136, Noida - 201304, Uttar Pradesh, India',
    gstin: '09AAUCA6324J1Z6',
    contactPerson: 'Mohit AbhayRaj Chhajer',
    prefixes: {
      enquiry: 'ENR-',
      quotation: 'AELPL/26-27/',
      order: 'AE/26-27/O',
      pi: 'AELPL/26-27/',
    },
    themeColor: 'orange',
    monogram: 'AE',
    bankDetails: {
      bank: 'HDFC Bank Ltd',
      accountNo: '50200066235641',
      ifsc: 'HDFC0004456',
      branch: 'Bahubali Enclave, Delhi',
    },
  },
  AMBICA_PANELS: {
    id: 'AMBICA_PANELS',
    shortName: 'Ambica Panels',
    fullName: 'AMBICA PANELS (INDIA) PVT. LTD.',
    brandTitle: 'Ambica Panels',
    tagLine: 'Decorative Surfaces, Press Plates & Architectural Panel Solutions',
    email: 'info@ambicapanels.com',
    phone: '+91 120 3611801 / +91 76000 25020',
    address: '5th Floor, Sovereign Corporate Tower, Plot No.: A-143, Sector - 136, Noida - 201304, Uttar Pradesh, India',
    gstin: '09AAUCA6324J1Z6',
    cin: 'U52520UP2022PTC172651',
    contactPerson: 'Mohit AbhayRaj Chhajer',
    prefixes: {
      enquiry: 'ENR-AP-',
      quotation: 'APIPL/26-27/',
      order: 'AP/26-27/O',
      pi: 'APIPL/26-27/',
    },
    themeColor: 'indigo',
    monogram: 'AP',
    bankDetails: {
      bank: 'HDFC Bank Ltd',
      accountNo: '50200066235641',
      ifsc: 'HDFC0004456',
      branch: 'Bahubali Enclave, Delhi',
    },
  },
};

interface CompanyContextType {
  activeCompany: CompanyEntity;
  setActiveCompany: (company: CompanyEntity) => void;
  toggleCompany: () => void;
  companyProfile: CompanyProfile;
  isPanels: boolean;
  isEngineers: boolean;
  canSwitchCompany: boolean;
  companies: CompanyProfile[];
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

const STORAGE_KEY = 'ambica_active_company';

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const { allowedCompanies, canAccessPanels } = useAuth();
  const [activeCompany, setActiveCompanyState] = useState<CompanyEntity>('AMBICA_ENGINEERS');

  useEffect(() => {
    if (!canAccessPanels) {
      setActiveCompanyState('AMBICA_ENGINEERS');
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, 'AMBICA_ENGINEERS');
        setCookie(STORAGE_KEY, 'AMBICA_ENGINEERS', 30 * 24 * 60 * 60);
      }
      return;
    }

    if (typeof window !== 'undefined') {
      const saved = (localStorage.getItem(STORAGE_KEY) || getCookie(STORAGE_KEY)) as CompanyEntity | null;
      if (saved && allowedCompanies.includes(saved)) {
        setActiveCompanyState(saved);
        localStorage.setItem(STORAGE_KEY, saved);
        setCookie(STORAGE_KEY, saved, 30 * 24 * 60 * 60);
      }
    }
  }, [canAccessPanels, allowedCompanies]);

  const setActiveCompany = (company: CompanyEntity) => {
    if (!allowedCompanies.includes(company)) {
      return;
    }
    setActiveCompanyState(company);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, company);
      setCookie(STORAGE_KEY, company, 30 * 24 * 60 * 60);
    }
  };

  const toggleCompany = () => {
    if (!canAccessPanels) return;
    const next = activeCompany === 'AMBICA_ENGINEERS' ? 'AMBICA_PANELS' : 'AMBICA_ENGINEERS';
    setActiveCompany(next);
  };

  const effectiveCompany: CompanyEntity =
    canAccessPanels && allowedCompanies.includes(activeCompany) ? activeCompany : 'AMBICA_ENGINEERS';
  const companyProfile = COMPANY_PROFILES[effectiveCompany];
  const isPanels = effectiveCompany === 'AMBICA_PANELS';
  const isEngineers = effectiveCompany === 'AMBICA_ENGINEERS';
  const companies = allowedCompanies.map((c) => COMPANY_PROFILES[c]);

  return (
    <CompanyContext.Provider
      value={{
        activeCompany: effectiveCompany,
        setActiveCompany,
        toggleCompany,
        companyProfile,
        isPanels,
        isEngineers,
        canSwitchCompany: canAccessPanels,
        companies,
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompany() {
  const context = useContext(CompanyContext);
  if (!context) throw new Error('useCompany must be used within a CompanyProvider');
  return context;
}
