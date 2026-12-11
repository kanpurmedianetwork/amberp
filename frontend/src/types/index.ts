export type UserRole = 'ADMIN' | 'SALES' | 'OPERATIONS' | 'VIEWER';
export type CompanyEntity = 'AMBICA_ENGINEERS' | 'AMBICA_PANELS';

export interface CompanyProfile {
  id: CompanyEntity;
  shortName: string;
  fullName: string;
  brandTitle: string;
  tagLine: string;
  email: string;
  phone: string;
  address: string;
  gstin: string;
  cin?: string;
  contactPerson: string;
  prefixes: {
    enquiry: string;
    quotation: string;
    order: string;
    pi: string;
  };
  themeColor: 'orange' | 'indigo';
  monogram: string;
  bankDetails: {
    bank: string;
    accountNo: string;
    ifsc: string;
    branch: string;
  };
}

export interface UserProfile {
  email: string;
  name: string;
  role: UserRole;
  allowedCompanies?: CompanyEntity[];
  picture?: string;
}

export interface Customer {
  id: string;
  name: string;
  contactPerson?: string;
  designation?: string;
  phone?: string;
  email?: string;
  city?: string;
  state?: string;
  gstin?: string;
  firstActivity?: string;
  latestActivity?: string;
  notes?: string;
  company?: CompanyEntity;
}

export interface Product {
  id: string;
  description: string;
  normalizedKey?: string;
  defaultPrice?: number;
  oldPrice?: number;
  notes?: string;
  active: boolean;
  company?: CompanyEntity;
}

export interface DocumentItem {
  description: string;
  qty: number;
  unitPrice?: number;
  amount?: number;
  hsn?: string;
}

export interface Enquiry {
  id: string;
  date: string;
  customer: string;
  contactPerson?: string;
  assignedPerson?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  reference?: string;
  status: string;
  remarks?: string;
  packingForwarding?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  freightTerms?: string;
  items: DocumentItem[];
  allSummary?: string;
  company?: CompanyEntity;

  // Creator Tracking (Who generated the record)
  createdByName?: string;
  createdByEmail?: string;
  createdByRole?: string;
  createdByIp?: string;
  createdAt?: string;

  // Versioning & Modifications (Max 2 historical copies retained)
  version?: number;
  versionHistory?: DocumentVersionSnapshot[];
  lastModifiedByName?: string;
  lastModifiedByEmail?: string;
  lastModifiedByRole?: string;
  lastModifiedByIp?: string;
  lastModifiedAt?: string;
  lastChangeNote?: string;
}

export type DispatchStage =
  | 'PENDING'
  | 'READY_TO_DISPATCH'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'DELIVERED';

export interface Order {
  id: string;
  orderId?: string;
  sourceEnquiryId: string;
  date: string;
  customer: string;
  contactPerson?: string;
  assignedPerson?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  status: string;
  dispatchStatus?: DispatchStage;
  modeOfDispatch?: string;
  transporterName?: string;
  docketNumber?: string;
  vehicleNumber?: string;
  trackingUrl?: string;
  dispatchDate?: string;
  expectedDeliveryDate?: string;
  deliveredDate?: string;
  dispatchRemarks?: string;
  dispatchUpdatedBy?: string;
  dispatchUpdatedAt?: string;
  reference?: string;
  remarks?: string;
  packingForwarding?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  freightTerms?: string;
  items: DocumentItem[];
  allSummary?: string;
  company?: CompanyEntity;
}

export interface DocumentVersionSnapshot {
  version: number;
  timestamp: string;
  modifiedBy: {
    name: string;
    email: string;
    role: string;
    ip: string;
  };
  changeNote?: string;
  items: DocumentItem[];
  totals?: {
    subTotal: number;
    packingForwarding?: number;
    gstAmount: number;
    roundOff: number;
    totalAmount: number;
    totalInWords?: string;
  };
}

export interface Quotation {
  id: string;
  date: string;
  customer: string;
  sourceEnquiryId: string;
  assignedPerson?: string;
  city?: string;
  state?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  status: string;
  remarks?: string;
  packingForwarding?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  freightTerms?: string;
  reference?: string;
  items: DocumentItem[];
  allSummary?: string;
  storageKey?: string;
  pdfUrl?: string;
  company?: CompanyEntity;
  version?: number;
  versionHistory?: DocumentVersionSnapshot[];
  lastModifiedAt?: string;
  lastModifiedByName?: string;
  lastModifiedByEmail?: string;
  lastModifiedByRole?: string;
  lastModifiedByIp?: string;
  lastChangeNote?: string;
}

export interface ProformaInvoice {
  id: string;
  date: string;
  customer: string;
  sourceOrderId: string;
  assignedPerson?: string;
  city?: string;
  state?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  status: string;
  transportVia?: string;
  purchaseOrder?: string;
  orderDate?: string;
  remarks?: string;
  packingForwarding?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  freightTerms?: string;
  reference?: string;
  items: DocumentItem[];
  allSummary?: string;
  storageKey?: string;
  pdfUrl?: string;
  company?: CompanyEntity;
  version?: number;
  versionHistory?: DocumentVersionSnapshot[];
  lastModifiedAt?: string;
  lastModifiedByName?: string;
  lastModifiedByEmail?: string;
  lastModifiedByRole?: string;
  lastModifiedByIp?: string;
  lastChangeNote?: string;
}

export interface DocLogEntry {
  timestamp: string;
  type: 'QUOTATION' | 'PI' | 'ORDER';
  documentNo: string;
  sourceDocument: string;
  customer: string;
  storageKey?: string;
  pdfUrl: string;
  company?: CompanyEntity;
}

export interface DashboardStats {
  historicalEnquiries: number;
  historicalQuotations: number;
  historicalOrders: number;
  historicalPIs: number;
  customerCount: number;
  productCount: number;
  nextEnquiryNo: string;
  nextQuotationNo: string;
  nextOrderNo: string;
  nextPINo: string;
}

export interface ExportLogEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  userName: string;
  userRole: UserRole;
  ipAddress: string;
  exportType: string;
  format: 'XLSX' | 'JSON' | 'CSV';
  recordsCount: number;
  fileSize: string;
  userAgent: string;
  company?: CompanyEntity;
}

export interface LoginLogEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  userName: string;
  userRole: UserRole;
  ipAddress: string;
  previousIp?: string;
  ipChanged: boolean;
  userAgent: string;
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED';
  company?: CompanyEntity;
}

export interface EditLogEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  userName: string;
  userRole: UserRole;
  ipAddress: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'GENERATE' | 'STATUS_CHANGE';
  entityType: 'ENQUIRY' | 'CUSTOMER' | 'PRODUCT' | 'QUOTATION' | 'PI' | 'ORDER' | 'USER';
  entityId: string;
  details: string;
  userAgent: string;
  company?: CompanyEntity;
}

export interface AuditStats {
  totalExports: number;
  totalLogins: number;
  ipChangesCount: number;
  totalEdits: number;
  uniqueIps: number;
}

export interface IpApprovalRequest {
  id: string;
  email: string;
  userName: string;
  userRole: UserRole;
  requestedIp: string;
  knownIps: string[];
  userAgent: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface TrustedIpRecord {
  id: string;
  email: string;
  userName: string;
  userRole: UserRole;
  ips: string[];
  updatedAt: string;
  updatedBy?: string;
}

export interface ManagedUserAccess {
  email: string;
  name: string;
  role: UserRole;
  allowedCompanies: CompanyEntity[];
  isPrimaryAdmin?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LoginSecurityRecord {
  id: string;
  scope: 'IP' | 'PAIR' | 'ACCOUNT' | 'RESET_IP' | 'RESET_ACCOUNT';
  target: string;
  ip?: string;
  email?: string;
  failCount: number;
  strikeCount: number;
  windowStartAt: number;
  lastAttemptAt: number;
  lockedUntil: number;
  reason?: string;
  distinctEmails?: string[];
  updatedAt: string;
}
