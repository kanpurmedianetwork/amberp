import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { UserRole, CompanyEntity, CompanyProfile } from '../types';

dotenv.config();

export interface AuthorizedUserConfig {
  email: string;
  name: string;
  role: UserRole;
}

const defaultAuthorizedUsers: AuthorizedUserConfig[] = [
  {
    email: 'mohit@ambicaengineers.in',
    name: 'Mohit AbhayRaj Chhajer',
    role: 'ADMIN',
  },
  {
    email: 'sales@ambicaengineers.in',
    name: 'Harpreet Singh (Sales)',
    role: 'SALES',
  },
  {
    email: 'operations@ambicaengineers.in',
    name: 'Saurabh Agnihotri (Operations)',
    role: 'OPERATIONS',
  },
  {
    email: 'accounts@ambicaengineers.in',
    name: 'Accounts Executive',
    role: 'VIEWER',
  },
];

let parsedUsers: AuthorizedUserConfig[] = defaultAuthorizedUsers;
if (process.env.AUTHORIZED_USERS_JSON) {
  try {
    parsedUsers = JSON.parse(process.env.AUTHORIZED_USERS_JSON);
  } catch (err) {
    console.error('Failed to parse AUTHORIZED_USERS_JSON:', err);
  }
}

// Auto-detect service-account.json or credentials.json if present
let detectedSaEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '';
let detectedSaKey = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n');

if (!detectedSaEmail || !detectedSaKey) {
  const candidateKeyPaths = [
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    path.resolve(__dirname, '../../service-account.json'),
    path.resolve(__dirname, '../../google-credentials.json'),
    path.resolve(__dirname, '../../credentials.json'),
    path.resolve(__dirname, '../../../service-account.json'),
  ].filter(Boolean) as string[];

  for (const candidatePath of candidateKeyPaths) {
    if (fs.existsSync(candidatePath)) {
      try {
        const rawJson = fs.readFileSync(candidatePath, 'utf8');
        const parsed = JSON.parse(rawJson);
        if (parsed.client_email && parsed.private_key) {
          detectedSaEmail = detectedSaEmail || parsed.client_email;
          detectedSaKey = detectedSaKey || parsed.private_key;
          console.log(`[Config] Loaded Google Service Account credentials from: ${candidatePath} (${parsed.client_email})`);
          break;
        }
      } catch (e) {
        console.warn(`[Config] Failed reading service account key from ${candidatePath}:`, e);
      }
    }
  }
}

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
  jwtSecret: process.env.JWT_SECRET || 'ambica-engineers-production-secret-key-2026',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleServiceAccountEmail: detectedSaEmail,
  googleServiceAccountPrivateKey: detectedSaKey,
  
  googleSheetId: process.env.GOOGLE_SHEET_ID || '',
  googleDriveOutputFolderId: process.env.GOOGLE_DRIVE_OUTPUT_FOLDER_ID || '1cYj1YtJ0XoZV9omI09H-BiP7XajGHKz0',
  googleQuoteTemplateId: process.env.GOOGLE_QUOTE_TEMPLATE_ID || '1gqy9ayxgQXSs7S28vMegrA7QCNE6Eks7',
  googlePiTemplateId: process.env.GOOGLE_PI_TEMPLATE_ID || '14wE8Y4asvGfqsIJpBneMIeOWInoENamH',
  
  // Cloudflare R2 Object Storage (10 GB Free Tier, $0 Egress)
  r2AccountId: process.env.R2_ACCOUNT_ID || '',
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || '',
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  r2BucketName: process.env.R2_BUCKET_NAME || 'ambica-erp-docs',
  r2PublicUrl: process.env.R2_PUBLIC_URL || '',

  localWorkbookPath: path.resolve(__dirname, '../../data/Ambica_Engineers_ERP_2026-2027_fixed.xlsx'),
  quotationTemplatePath: path.resolve(__dirname, '../../templates/quotation_template.xlsx'),
  piTemplatePath: path.resolve(__dirname, '../../templates/pi_template.xlsx'),
  logoPath: path.resolve(__dirname, '../../assets/logo.png'),
  
  corsOrigin: process.env.CORS_ORIGIN || '*',
  authorizedUsers: parsedUsers,
  companies: companyProfiles,
  
  prefixes: {
    enquiry: 'ENR-',
    quotation: 'AELPL/26-27/',
    order: 'AE/26-27/O',
    pi: 'AELPL/26-27/',
  },
};
