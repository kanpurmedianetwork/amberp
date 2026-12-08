import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { UserRole, CompanyEntity, CompanyProfile } from '../types';

dotenv.config();

const LEGACY_INSECURE_JWT = 'ambica-engineers-production-secret-key-2026';
const resolvedJwtSecret = (() => {
  const envSecret = (process.env.JWT_SECRET || '').trim();
  if (envSecret && envSecret !== LEGACY_INSECURE_JWT && envSecret.length >= 24) {
    return envSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    console.warn(
      '[SECURITY WARNING] Missing or weak JWT_SECRET env var; using ephemeral per-process secret. Configure a strong JWT_SECRET (>=32 chars) in deployment environment.'
    );
  }
  return crypto.randomBytes(32).toString('hex');
})();

export interface AuthorizedUserConfig {
  email: string;
  name: string;
  role: UserRole;
  allowedCompanies: CompanyEntity[];
}

const defaultAuthorizedUsers: AuthorizedUserConfig[] = [
  {
    email: 'mohit@ambicaengineers.in',
    name: 'Mohit AbhayRaj Chhajer',
    role: 'ADMIN',
    allowedCompanies: ['AMBICA_ENGINEERS', 'AMBICA_PANELS'],
  },
  {
    email: 'sales@ambicaengineers.in',
    name: 'Harpreet Singh (Sales)',
    role: 'SALES',
    allowedCompanies: ['AMBICA_ENGINEERS'],
  },
  {
    email: 'operations@ambicaengineers.in',
    name: 'Neha Gope (Operations)',
    role: 'OPERATIONS',
    allowedCompanies: ['AMBICA_ENGINEERS'],
  },
  {
    email: 'marketing@ambicaengineers.in',
    name: 'Saurabh Agnihotri (Marketing)',
    role: 'SALES',
    allowedCompanies: ['AMBICA_ENGINEERS'],
  },
  {
    email: 'accounts@ambicaengineers.in',
    name: 'Accounts Executive',
    role: 'VIEWER',
    allowedCompanies: ['AMBICA_ENGINEERS'],
  },
];

function normalizeAllowedCompanies(raw: unknown): CompanyEntity[] {
  if (!Array.isArray(raw)) return ['AMBICA_ENGINEERS'];
  const valid = raw.filter(
    (c): c is CompanyEntity => c === 'AMBICA_ENGINEERS' || c === 'AMBICA_PANELS'
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : ['AMBICA_ENGINEERS'];
}

let parsedUsers: AuthorizedUserConfig[] = defaultAuthorizedUsers;
if (process.env.AUTHORIZED_USERS_JSON) {
  try {
    const rawList = JSON.parse(process.env.AUTHORIZED_USERS_JSON);
    if (Array.isArray(rawList) && rawList.length > 0) {
      parsedUsers = rawList.map((u: any) => ({
        email: String(u.email || '').toLowerCase().trim(),
        name: String(u.name || u.email || ''),
        role: (['ADMIN', 'SALES', 'OPERATIONS', 'VIEWER'].includes(u.role) ? u.role : 'VIEWER') as UserRole,
        allowedCompanies: normalizeAllowedCompanies(u.allowedCompanies),
      }));
    }
  } catch (err) {
    console.error('Failed to parse AUTHORIZED_USERS_JSON:', err);
  }
}

export interface FirebaseCompanyConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  authEmail: string;
  authPassword: string;
  serviceAccountJson?: string;
}

export const firebaseCompanyConfigs: Record<CompanyEntity, FirebaseCompanyConfig> = {
  AMBICA_ENGINEERS: {
    apiKey: process.env.ENGINEERS_FIREBASE_API_KEY || '',
    authDomain: process.env.ENGINEERS_FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.ENGINEERS_FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.ENGINEERS_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.ENGINEERS_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.ENGINEERS_FIREBASE_APP_ID || '',
    authEmail: process.env.ENGINEERS_FIREBASE_AUTH_EMAIL || '',
    authPassword: process.env.ENGINEERS_FIREBASE_AUTH_PASSWORD || '',
    serviceAccountJson: process.env.ENGINEERS_FIREBASE_SERVICE_ACCOUNT_JSON,
  },
  AMBICA_PANELS: {
    apiKey: process.env.PANELS_FIREBASE_API_KEY || '',
    authDomain: process.env.PANELS_FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.PANELS_FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.PANELS_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.PANELS_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.PANELS_FIREBASE_APP_ID || '',
    authEmail: process.env.PANELS_FIREBASE_AUTH_EMAIL || '',
    authPassword: process.env.PANELS_FIREBASE_AUTH_PASSWORD || '',
    serviceAccountJson: process.env.PANELS_FIREBASE_SERVICE_ACCOUNT_JSON,
  },
};

export const companyProfiles: Record<CompanyEntity, CompanyProfile> = {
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

export function resolveCompanyEntity(identifierOrCompany?: string): CompanyEntity {
  if (!identifierOrCompany) return 'AMBICA_ENGINEERS';
  const val = identifierOrCompany.trim().toUpperCase();
  if (
    val === 'AMBICA_PANELS' ||
    val === 'PANELS' ||
    val.includes('APIPL') ||
    val.startsWith('AP/') ||
    val.includes('ENR-AP')
  ) {
    return 'AMBICA_PANELS';
  }
  return 'AMBICA_ENGINEERS';
}

export function getCompanyProfile(identifierOrCompany?: string): CompanyProfile {
  const entity = resolveCompanyEntity(identifierOrCompany);
  return companyProfiles[entity];
}

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  jwtSecret: resolvedJwtSecret,
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',

  // Dual Dedicated Firebase Projects (Strict Per-Company Isolation)
  firebaseProjects: firebaseCompanyConfigs,

  // Cloudflare R2 Object Storage (10 GB Free Tier, $0 Egress)
  r2AccountId: process.env.R2_ACCOUNT_ID || '',
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || '',
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  r2BucketName: process.env.R2_BUCKET_NAME || 'ambica-erp-docs',
  r2PublicUrl: process.env.R2_PUBLIC_URL || '',
  r2Endpoint: process.env.R2_ENDPOINT || '',

  logoPath: path.resolve(__dirname, '../../assets/logo.png'),

  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000,https://frontend-indol-five-32.vercel.app,https://erp.ambicaengineers.in',
  authorizedUsers: parsedUsers,
  companies: companyProfiles,

  prefixes: {
    enquiry: 'ENR-',
    quotation: 'AELPL/26-27/',
    order: 'AE/26-27/O',
    pi: 'AELPL/26-27/',
  },
};
