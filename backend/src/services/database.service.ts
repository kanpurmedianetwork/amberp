import { resolveCompanyEntity, getCompanyProfile } from '../config';
import {
  Customer,
  Product,
  Enquiry,
  Order,
  Quotation,
  ProformaInvoice,
  DocLogEntry,
  DashboardStats,
  DocumentItem,
  DocumentVersionSnapshot,
  CompanyEntity,
  UserProfile,
  DispatchStage,
} from '../types';
import { SequenceService } from './sequence.service';
import { FirestoreService } from './firestore.service';
import { AuditService } from './audit.service';

function extractTrailingNumber(id: string): number {
  const m = String(id || '').match(/(\d+)(?!.*\d)/);
  return m ? parseInt(m[1], 10) : 0;
}

function buildItemsSummary(items: DocumentItem[]): string {
  return (items || [])
    .map(
      (it) =>
        `${String(it.description || '').trim()} | Qty: ${it.qty}${
          it.unitPrice ? ` | Rate: ${it.unitPrice}` : ''
        }${it.hsn ? ` | HSN: ${it.hsn}` : ''}`
    )
    .join(' ; ');
}

export class DatabaseService {
  private static getTargetCompanies(company?: CompanyEntity | 'ALL'): CompanyEntity[] {
    if (company === 'AMBICA_ENGINEERS' || company === 'AMBICA_PANELS') {
      return [company];
    }
    const list: CompanyEntity[] = ['AMBICA_ENGINEERS'];
    if (FirestoreService.isConfigured('AMBICA_PANELS')) {
      list.push('AMBICA_PANELS');
    }
    return list;
  }

  public static async init(company?: CompanyEntity | 'ALL'): Promise<void> {
    if (company === 'AMBICA_PANELS') {
      if (FirestoreService.isConfigured('AMBICA_PANELS')) {
        await FirestoreService.init('AMBICA_PANELS');
      }
      return;
    }

    await FirestoreService.init('AMBICA_ENGINEERS');
    if (company === 'ALL' && FirestoreService.isConfigured('AMBICA_PANELS')) {
      await FirestoreService.init('AMBICA_PANELS');
    }
  }

  // ==========================================
  // DASHBOARD STATS
  // ==========================================
  public static async getDashboardStats(company?: CompanyEntity | 'ALL'): Promise<DashboardStats> {
    await this.init(company);
    const [customers, products, enquiries, orders, quotations, pis] = await Promise.all([
      this.getCustomers(undefined, company),
      this.getProducts(undefined, false, company),
      this.getEnquiries(undefined, undefined, company),
      this.getOrders(undefined, company),
      this.getQuotations(undefined, company),
      this.getPIs(undefined, company),
    ]);

    const targetCompany: CompanyEntity = company && company !== 'ALL' ? company : 'AMBICA_ENGINEERS';
    const profile = getCompanyProfile(targetCompany);

    const belongsToTarget = <T extends { id: string; company?: CompanyEntity }>(item: T) =>
      (item.company || resolveCompanyEntity(item.id)) === targetCompany;

    const tEnq = company === targetCompany ? enquiries : enquiries.filter(belongsToTarget);
    const tOrd = company === targetCompany ? orders : orders.filter(belongsToTarget);
    const tQuo = company === targetCompany ? quotations : quotations.filter(belongsToTarget);
    const tPI = company === targetCompany ? pis : pis.filter(belongsToTarget);

    let maxEnq = 0;
    tEnq.forEach((e) => {
      maxEnq = Math.max(maxEnq, extractTrailingNumber(e.id));
    });

    let maxQuo = 0;
    tQuo.forEach((q) => {
      maxQuo = Math.max(maxQuo, extractTrailingNumber(q.id));
    });

    let maxOrd = 0;
    tOrd.forEach((o) => {
      maxOrd = Math.max(maxOrd, extractTrailingNumber(o.id));
    });

    let maxPI = 0;
    tPI.forEach((p) => {
      maxPI = Math.max(maxPI, extractTrailingNumber(p.id));
    });

    const minQuoBase = targetCompany === 'AMBICA_PANELS' ? 1 : 6;
    const nextEnquiryNo = `${profile.prefixes.enquiry}${String(maxEnq + 1).padStart(6, '0')}`;
    const nextQuotationNo = `${profile.prefixes.quotation}${String(Math.max(maxQuo + 1, minQuoBase)).padStart(3, '0')}`;
    const nextOrderNo = `${profile.prefixes.order}${maxOrd + 1}`;
    const nextPINo = `${profile.prefixes.pi}${String(Math.max(maxPI + 1, minQuoBase)).padStart(3, '0')}`;

    return {
      historicalEnquiries: enquiries.length,
      historicalQuotations: quotations.length,
      historicalOrders: orders.length,
      historicalPIs: pis.length,
      customerCount: customers.length,
      productCount: products.length,
      nextEnquiryNo,
      nextQuotationNo,
      nextOrderNo,
      nextPINo,
    };
  }

  // ==========================================
  // CUSTOMERS
  // ==========================================
  public static async getCustomers(query?: string, company?: CompanyEntity | 'ALL'): Promise<Customer[]> {
    const companies = this.getTargetCompanies(company);
    const q = (query || '').toLowerCase().trim();
    const customers: Customer[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'customers');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.name) continue;
        const customer: Customer = {
          ...raw,
          id: raw.id || '',
          name: raw.name,
          company: comp,
        };
        if (
          !q ||
          customer.name.toLowerCase().includes(q) ||
          (customer.contactPerson && customer.contactPerson.toLowerCase().includes(q)) ||
          (customer.city && customer.city.toLowerCase().includes(q)) ||
          (customer.phone && customer.phone.includes(q)) ||
          (customer.gstin && customer.gstin.toLowerCase().includes(q)) ||
          customer.id.toLowerCase().includes(q)
        ) {
          customers.push(customer);
        }
      }
    }

    return customers.sort((a, b) => extractTrailingNumber(a.id) - extractTrailingNumber(b.id));
  }

  public static async getCustomerById(id: string, company?: CompanyEntity): Promise<Customer | null> {
    const companies = company ? [company] : this.getTargetCompanies('ALL');
    for (const comp of companies) {
      const list = await this.getCustomers(undefined, comp);
      const found = list.find(
        (c) => c.id.toLowerCase() === id.toLowerCase() || c.name.toLowerCase() === id.toLowerCase()
      );
      if (found) return found;
    }
    return null;
  }

  public static async saveCustomer(data: Partial<Customer>): Promise<Customer> {
    const targetComp: CompanyEntity = data.company || 'AMBICA_ENGINEERS';
    const existing = await this.getCustomers(undefined, targetComp);
    const duplicate = existing.find((c) => c.name.toLowerCase() === (data.name || '').toLowerCase().trim());
    if (duplicate) {
      throw new Error(`Customer with name '${data.name}' already exists (${duplicate.id}).`);
    }

    let maxNum = 0;
    existing.forEach((c) => {
      const m = c.id.match(/CUST-(\d+)/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });

    const newId = `CUST-${String(maxNum + 1).padStart(4, '0')}`;
    const today = new Date().toISOString().split('T')[0];
    const newCustomer: Customer = {
      id: newId,
      name: (data.name || '').trim(),
      contactPerson: data.contactPerson?.trim() || '',
      designation: data.designation?.trim() || '',
      phone: data.phone?.trim() || '',
      email: data.email?.trim() || '',
      city: data.city?.trim() || '',
      state: data.state?.trim() || '',
      gstin: data.gstin?.trim().toUpperCase() || '',
      firstActivity: today,
      latestActivity: today,
      notes: data.notes?.trim() || '',
      company: targetComp,
    };

    await FirestoreService.syncRecord(targetComp, 'customers', newCustomer.id, newCustomer);
    return newCustomer;
  }

  public static async updateCustomer(
    id: string,
    data: Partial<Customer>,
    company?: CompanyEntity
  ): Promise<Customer> {
    const existing = await this.getCustomerById(id, company || data.company);
    if (!existing) {
      throw new Error(`Customer with ID ${id} not found.`);
    }
    const targetComp: CompanyEntity = existing.company || company || 'AMBICA_ENGINEERS';

    const updatedCustomer: Customer = {
      ...existing,
      name: data.name ? data.name.trim() : existing.name,
      contactPerson: data.contactPerson !== undefined ? data.contactPerson.trim() : existing.contactPerson,
      designation: data.designation !== undefined ? data.designation.trim() : existing.designation,
      phone: data.phone !== undefined ? data.phone.trim() : existing.phone,
      email: data.email !== undefined ? data.email.trim() : existing.email,
      city: data.city !== undefined ? data.city.trim() : existing.city,
      state: data.state !== undefined ? data.state.trim() : existing.state,
      gstin: data.gstin !== undefined ? data.gstin.trim().toUpperCase() : existing.gstin,
      notes: data.notes !== undefined ? data.notes.trim() : existing.notes,
      latestActivity: new Date().toISOString().split('T')[0],
      company: targetComp,
    };

    await FirestoreService.syncRecord(targetComp, 'customers', existing.id, updatedCustomer);
    return updatedCustomer;
  }

  // ==========================================
  // PRODUCTS
  // ==========================================
  public static async getProducts(
    query?: string,
    activeOnly = false,
    company?: CompanyEntity | 'ALL'
  ): Promise<Product[]> {
    const companies = this.getTargetCompanies(company);
    const q = (query || '').toLowerCase().trim();
    const products: Product[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'products');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.description) continue;
        const isActive = raw.active !== false;
        if (activeOnly && !isActive) continue;

        const product: Product = {
          ...raw,
          id: raw.id || '',
          description: raw.description,
          active: isActive,
          company: comp,
        };

        if (!q || product.description.toLowerCase().includes(q) || product.id.toLowerCase().includes(q)) {
          products.push(product);
        }
      }
    }

    return products.sort((a, b) => extractTrailingNumber(a.id) - extractTrailingNumber(b.id));
  }

  public static async saveProduct(data: Partial<Product>): Promise<Product> {
    const targetComp: CompanyEntity = data.company || 'AMBICA_ENGINEERS';
    const existing = await this.getProducts(undefined, false, targetComp);

    let maxNum = 0;
    existing.forEach((p) => {
      const m = p.id.match(/PROD-(\d+)/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });

    const newId = `PROD-${String(maxNum + 1).padStart(4, '0')}`;
    const newProduct: Product = {
      id: newId,
      description: (data.description || '').trim(),
      normalizedKey: (data.description || '').toLowerCase().trim(),
      defaultPrice: data.defaultPrice ? Number(data.defaultPrice) : 0,
      oldPrice: data.oldPrice ? Number(data.oldPrice) : 0,
      notes: data.notes?.trim() || '',
      active: data.active !== false,
      company: targetComp,
    };

    await FirestoreService.syncRecord(targetComp, 'products', newProduct.id, newProduct);
    return newProduct;
  }

  public static async updateProduct(id: string, data: Partial<Product>, company?: CompanyEntity): Promise<Product> {
    const companies = company || data.company ? [company || data.company!] : this.getTargetCompanies('ALL');
    let existing: Product | undefined;
    let targetComp: CompanyEntity = 'AMBICA_ENGINEERS';

    for (const comp of companies) {
      const list = await this.getProducts(undefined, false, comp);
      const found = list.find((p) => p.id.toLowerCase() === id.toLowerCase());
      if (found) {
        existing = found;
        targetComp = comp;
        break;
      }
    }

    if (!existing) {
      throw new Error(`Product with ID ${id} not found.`);
    }

    const nextDefaultPrice =
      data.defaultPrice !== undefined && data.defaultPrice !== null && String(data.defaultPrice) !== ''
        ? Number(data.defaultPrice)
        : existing.defaultPrice;
    const prevDefaultPrice = existing.defaultPrice || 0;
    const nextOldPrice =
      data.oldPrice !== undefined && data.oldPrice !== null && String(data.oldPrice) !== ''
        ? Number(data.oldPrice)
        : nextDefaultPrice !== undefined &&
          nextDefaultPrice !== prevDefaultPrice &&
          prevDefaultPrice > 0
        ? prevDefaultPrice
        : existing.oldPrice;

    const updatedProduct: Product = {
      ...existing,
      description: data.description ? data.description.trim() : existing.description,
      normalizedKey: data.description ? data.description.toLowerCase().trim() : existing.normalizedKey,
      defaultPrice: nextDefaultPrice,
      oldPrice: nextOldPrice,
      notes: data.notes !== undefined ? data.notes.trim() : existing.notes,
      active: data.active !== undefined ? data.active : existing.active,
      company: targetComp,
    };

    await FirestoreService.syncRecord(targetComp, 'products', existing.id, updatedProduct);
    return updatedProduct;
  }

  // ==========================================
  // ENQUIRIES
  // ==========================================
  public static async getEnquiries(
    search?: string,
    status?: string,
    company?: CompanyEntity | 'ALL'
  ): Promise<Enquiry[]> {
    const companies = this.getTargetCompanies(company);
    const s = (search || '').toLowerCase().trim();
    const st = (status || '').toLowerCase().trim();
    const enquiries: Enquiry[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'enquiries');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.id || !raw.customer) continue;
        const currentStatus = raw.status || 'Open';
        if (st && currentStatus.toLowerCase() !== st) continue;

        const items: DocumentItem[] = Array.isArray(raw.items) ? raw.items : [];
        const enquiry: Enquiry = {
          ...raw,
          id: raw.id,
          date: raw.date || new Date().toISOString().split('T')[0],
          customer: raw.customer,
          status: currentStatus,
          items,
          allSummary: raw.allSummary || buildItemsSummary(items),
          company: comp,
          createdByName: raw.createdByName || raw.assignedPerson || 'Sales Executive',
          createdByEmail: raw.createdByEmail || '',
          createdByRole: raw.createdByRole || 'SALES',
          createdByIp: raw.createdByIp || 'Recorded',
          createdAt: raw.createdAt || raw.date,
          version: raw.version || 1,
          versionHistory: Array.isArray(raw.versionHistory) ? raw.versionHistory : [],
        };

        if (
          !s ||
          enquiry.id.toLowerCase().includes(s) ||
          enquiry.customer.toLowerCase().includes(s) ||
          (enquiry.contactPerson && enquiry.contactPerson.toLowerCase().includes(s)) ||
          (enquiry.city && enquiry.city.toLowerCase().includes(s))
        ) {
          enquiries.push(enquiry);
        }
      }
    }

    return enquiries.sort((a, b) => extractTrailingNumber(b.id) - extractTrailingNumber(a.id));
  }

  public static async getEnquiryById(id: string, company?: CompanyEntity): Promise<Enquiry | null> {
    const inferred = company || (String(id).toUpperCase().includes('ENR-AP') ? 'AMBICA_PANELS' : undefined);
    const companies = inferred ? [inferred] : this.getTargetCompanies('ALL');
    for (const comp of companies) {
      const direct = await FirestoreService.getRecord(comp, 'enquiries', id);
      if (direct && direct.id) {
        return { ...direct, company: comp };
      }
      const list = await this.getEnquiries(undefined, undefined, comp);
      const found = list.find((e) => e.id.toLowerCase() === id.toLowerCase());
      if (found) return found;
    }
    return null;
  }

  public static async saveEnquiry(data: {
    id?: string;
    date?: string;
    customer: string;
    contactPerson?: string;
    assignedPerson?: string;
    city?: string;
    state?: string;
    phone?: string;
    email?: string;
    reference?: string;
    status?: string;
    remarks?: string;
    packingForwarding?: number;
    paymentTerms?: string;
    deliveryTerms?: string;
    freightTerms?: string;
    items: DocumentItem[];
    company?: CompanyEntity;
    user?: { name: string; email: string; role: string };
    ip?: string;
  }): Promise<Enquiry> {
    if (!data.customer) throw new Error('Customer is required.');
    if (!data.items || data.items.length === 0) {
      throw new Error('At least one item (Description + Qty) is required.');
    }
    for (const it of data.items) {
      if (!it.description.trim()) throw new Error('Item description cannot be empty.');
      if (!it.qty || it.qty <= 0) throw new Error(`Invalid quantity for item "${it.description}". Must be > 0.`);
    }

    const targetCompany: CompanyEntity = data.company || resolveCompanyEntity(data.id || '');
    let enqId = data.id?.trim();

    if (!enqId) {
      const [existing, logs] = await Promise.all([
        this.getEnquiries(undefined, undefined, targetCompany),
        this.getDocLog(undefined, undefined, targetCompany),
      ]);
      let maxNum = 0;
      existing.forEach((e) => {
        maxNum = Math.max(maxNum, extractTrailingNumber(e.id));
      });
      logs.forEach((l) => {
        if (/^ENR-/i.test(String(l.sourceDocument || ''))) {
          maxNum = Math.max(maxNum, extractTrailingNumber(l.sourceDocument));
        }
      });
      enqId = await SequenceService.getNextEnquiryNumber(maxNum, targetCompany);
    }

    const summaryStr = buildItemsSummary(data.items);
    const enqDate = data.date || new Date().toISOString().split('T')[0];
    const status = data.status || 'Open';

    const parsedPF = Number(data.packingForwarding);
    const packingForwarding = Number.isFinite(parsedPF) && parsedPF > 0 ? Math.round(parsedPF * 100) / 100 : 0;

    const resultEnquiry: Enquiry = {
      id: enqId,
      date: enqDate,
      customer: data.customer.trim(),
      assignedPerson: data.assignedPerson || data.user?.name || '',
      city: data.city?.trim() || '',
      state: data.state?.trim() || '',
      contactPerson: data.contactPerson?.trim() || '',
      phone: data.phone?.trim() || '',
      email: data.email?.trim() || '',
      reference: data.reference?.trim() || '',
      status,
      remarks: data.remarks?.trim() || '',
      packingForwarding,
      paymentTerms: data.paymentTerms?.trim() || '100% Advance along with Purchase Order',
      deliveryTerms: data.deliveryTerms?.trim() || 'Ready Stock - Subject to prior sale',
      freightTerms: data.freightTerms?.trim() || '',
      items: data.items,
      allSummary: summaryStr,
      company: targetCompany,
      createdByName: data.user?.name || data.assignedPerson || 'Sales Executive',
      createdByEmail: data.user?.email || '',
      createdByRole: data.user?.role || 'SALES',
      createdByIp: data.ip || 'Recorded',
      createdAt: new Date().toISOString(),
      version: 1,
      versionHistory: [],
    };

    await FirestoreService.syncRecord(targetCompany, 'enquiries', resultEnquiry.id, resultEnquiry);
    return resultEnquiry;
  }

  public static async updateEnquiry(
    id: string,
    data: {
      customer?: string;
      contactPerson?: string;
      assignedPerson?: string;
      city?: string;
      state?: string;
      phone?: string;
      email?: string;
      status?: string;
      remarks?: string;
      packingForwarding?: number;
      paymentTerms?: string;
      deliveryTerms?: string;
      freightTerms?: string;
      items: DocumentItem[];
      changeNote?: string;
      company?: CompanyEntity;
    },
    user: UserProfile,
    ip: string,
    userAgent: string
  ): Promise<Enquiry> {
    const existing = await this.getEnquiryById(id, data.company);
    if (!existing) throw new Error(`Enquiry ${id} not found.`);
    const targetCompany: CompanyEntity = existing.company || resolveCompanyEntity(existing.id);

    if (!data.items || data.items.length === 0) {
      throw new Error('At least one item is required.');
    }
    for (const it of data.items) {
      if (!it.description.trim()) throw new Error('Item description cannot be empty.');
      if (!it.qty || it.qty <= 0) throw new Error(`Invalid quantity for item "${it.description}". Must be > 0.`);
    }

    const currentVersion = existing.version || 1;
    const prevSubTotal = existing.items.reduce(
      (sum, it) => sum + (it.amount || (it.unitPrice || 0) * (it.qty || 1)),
      0
    );
    const prevPF = typeof existing.packingForwarding === 'number' && existing.packingForwarding > 0 ? existing.packingForwarding : 0;
    const prevGst = Math.round((prevSubTotal + prevPF) * 0.18 * 100) / 100;
    const prevSnapshot: DocumentVersionSnapshot = {
      version: currentVersion,
      timestamp: existing.lastModifiedAt || existing.createdAt || existing.date,
      modifiedBy: {
        name: existing.lastModifiedByName || existing.createdByName || existing.assignedPerson || 'Initial Author',
        email: existing.lastModifiedByEmail || existing.createdByEmail || '',
        role: existing.lastModifiedByRole || existing.createdByRole || 'SALES',
        ip: existing.lastModifiedByIp || existing.createdByIp || '127.0.0.1',
      },
      changeNote: existing.lastChangeNote || (currentVersion === 1 ? 'Initial Generated Record' : `Revision ${currentVersion}`),
      items: existing.items,
      totals: {
        subTotal: prevSubTotal,
        packingForwarding: prevPF,
        gstAmount: prevGst,
        roundOff: 0,
        totalAmount: Math.round(prevSubTotal + prevPF + prevGst),
      },
    };

    const existingHistory = existing.versionHistory || [];
    const newHistory = [...existingHistory, prevSnapshot].slice(-2);
    const newVersion = currentVersion + 1;
    const nowIso = new Date().toISOString();
    const summaryStr = buildItemsSummary(data.items);
    const nextPF =
      data.packingForwarding !== undefined
        ? Number.isFinite(Number(data.packingForwarding)) && Number(data.packingForwarding) > 0
          ? Math.round(Number(data.packingForwarding) * 100) / 100
          : 0
        : existing.packingForwarding || 0;

    const updatedEnquiry: Enquiry = {
      ...existing,
      customer: data.customer ? data.customer.trim() : existing.customer,
      status: data.status || existing.status,
      contactPerson: data.contactPerson !== undefined ? data.contactPerson.trim() : existing.contactPerson,
      assignedPerson: data.assignedPerson !== undefined ? data.assignedPerson.trim() : existing.assignedPerson,
      city: data.city !== undefined ? data.city.trim() : existing.city,
      state: data.state !== undefined ? data.state.trim() : existing.state,
      phone: data.phone !== undefined ? data.phone.trim() : existing.phone,
      email: data.email !== undefined ? data.email.trim() : existing.email,
      remarks: data.remarks !== undefined ? data.remarks.trim() : existing.remarks,
      packingForwarding: nextPF,
      paymentTerms: data.paymentTerms !== undefined ? data.paymentTerms.trim() : existing.paymentTerms,
      deliveryTerms: data.deliveryTerms !== undefined ? data.deliveryTerms.trim() : existing.deliveryTerms,
      freightTerms: data.freightTerms !== undefined ? data.freightTerms.trim() : existing.freightTerms,
      items: data.items,
      allSummary: summaryStr,
      company: targetCompany,
      version: newVersion,
      versionHistory: newHistory,
      lastModifiedAt: nowIso,
      lastModifiedByName: user.name,
      lastModifiedByEmail: user.email,
      lastModifiedByRole: user.role,
      lastModifiedByIp: ip,
      lastChangeNote: data.changeNote || `Updated enquiry configuration (v${newVersion})`,
    };

    await FirestoreService.syncRecord(targetCompany, 'enquiries', updatedEnquiry.id, updatedEnquiry);

    AuditService.recordEdit({
      user,
      ip,
      action: 'UPDATE',
      entityType: 'ENQUIRY',
      entityId: updatedEnquiry.id,
      details: `Updated Enquiry configuration (v${newVersion}) - Note: ${updatedEnquiry.lastChangeNote}`,
      userAgent,
      company: targetCompany,
    }).catch(() => {});

    return updatedEnquiry;
  }

  public static async updateEnquiryStatus(enquiryId: string, status: string, company?: CompanyEntity): Promise<void> {
    const existing = await this.getEnquiryById(enquiryId, company);
    if (!existing) return;
    const targetCompany = existing.company || resolveCompanyEntity(enquiryId);
    await FirestoreService.syncRecord(targetCompany, 'enquiries', existing.id, { ...existing, status });
  }

  // ==========================================
  // ORDERS & DISPATCH TRACKING
  // ==========================================
  private static readonly VALID_DISPATCH_STAGES: DispatchStage[] = [
    'PENDING',
    'READY_TO_DISPATCH',
    'DISPATCHED',
    'IN_TRANSIT',
    'DELIVERED',
  ];

  private static deriveDispatchStatus(raw: any): DispatchStage {
    const explicit = String(raw?.dispatchStatus || '').toUpperCase().trim() as DispatchStage;
    if (this.VALID_DISPATCH_STAGES.includes(explicit)) {
      return explicit;
    }
    const statusText = String(raw?.status || '').toLowerCase();
    if (/deliv|closed|complete/.test(statusText)) return 'DELIVERED';
    if (/transit/.test(statusText)) return 'IN_TRANSIT';
    if (/dispatch/.test(statusText) || Boolean(String(raw?.docketNumber || '').trim())) return 'DISPATCHED';
    if (/ready/.test(statusText)) return 'READY_TO_DISPATCH';
    return 'PENDING';
  }

  private static mapDispatchStageToOrderStatus(stage: DispatchStage): string {
    switch (stage) {
      case 'READY_TO_DISPATCH':
        return 'Ready to Dispatch';
      case 'DISPATCHED':
        return 'Dispatched';
      case 'IN_TRANSIT':
        return 'In Transit';
      case 'DELIVERED':
        return 'Delivered';
      case 'PENDING':
      default:
        return 'Open';
    }
  }

  public static async getOrders(search?: string, company?: CompanyEntity | 'ALL'): Promise<Order[]> {
    const companies = this.getTargetCompanies(company);
    const s = (search || '').toLowerCase().trim();
    const orders: Order[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'orders');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.id || !raw.customer) continue;
        const items: DocumentItem[] = Array.isArray(raw.items) ? raw.items : [];
        const order: Order = {
          ...raw,
          id: raw.id,
          orderId: raw.orderId || raw.id,
          sourceEnquiryId: raw.sourceEnquiryId || '',
          date: raw.date || new Date().toISOString().split('T')[0],
          customer: raw.customer,
          status: raw.status || 'Open',
          dispatchStatus: this.deriveDispatchStatus(raw),
          items,
          allSummary: raw.allSummary || buildItemsSummary(items),
          company: comp,
        };

        if (
          !s ||
          order.id.toLowerCase().includes(s) ||
          order.customer.toLowerCase().includes(s) ||
          order.sourceEnquiryId.toLowerCase().includes(s) ||
          String(order.docketNumber || '').toLowerCase().includes(s) ||
          String(order.transporterName || '').toLowerCase().includes(s) ||
          String(order.modeOfDispatch || '').toLowerCase().includes(s)
        ) {
          orders.push(order);
        }
      }
    }

    return orders.sort((a, b) => extractTrailingNumber(b.id) - extractTrailingNumber(a.id));
  }

  public static async updateOrderDispatch(
    orderId: string,
    payload: {
      dispatchStatus: DispatchStage;
      modeOfDispatch?: string;
      transporterName?: string;
      docketNumber?: string;
      vehicleNumber?: string;
      trackingUrl?: string;
      dispatchDate?: string;
      expectedDeliveryDate?: string;
      deliveredDate?: string;
      dispatchRemarks?: string;
    },
    company?: CompanyEntity,
    updatedBy?: string
  ): Promise<Order> {
    const cleanOrderId = String(orderId || '').trim();
    if (!cleanOrderId) {
      throw new Error('Order ID is required.');
    }

    const targetCompany: CompanyEntity = company || resolveCompanyEntity(cleanOrderId);
    const stage = String(payload.dispatchStatus || '').toUpperCase().trim() as DispatchStage;
    if (!this.VALID_DISPATCH_STAGES.includes(stage)) {
      throw new Error(`Invalid dispatch status "${payload.dispatchStatus}".`);
    }

    const cleanKey = cleanOrderId.replace(/[\/\\]/g, '_').trim();
    let matchedKey = '';
    let existingRaw: any = null;

    const direct = await FirestoreService.getRecord(targetCompany, 'orders', cleanKey);
    if (direct && direct.id) {
      matchedKey = cleanKey;
      existingRaw = direct;
    } else {
      const records = await FirestoreService.getRecords(targetCompany, 'orders');
      for (const [docKey, raw] of Object.entries(records)) {
        if (!raw) continue;
        const idStr = String(raw.id || docKey).trim();
        if (idStr.toLowerCase() === cleanOrderId.toLowerCase() || docKey.toLowerCase() === cleanKey.toLowerCase()) {
          matchedKey = docKey;
          existingRaw = raw;
          break;
        }
      }
    }

    if (!matchedKey || !existingRaw) {
      throw new Error(`Order "${cleanOrderId}" not found in ${targetCompany}.`);
    }

    const today = new Date().toISOString().split('T')[0];
    const cleanUrl = String(payload.trackingUrl || '').trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      throw new Error('Tracking URL must start with http:// or https://');
    }

    const nextDispatchDate =
      payload.dispatchDate !== undefined
        ? String(payload.dispatchDate || '').trim()
        : existingRaw.dispatchDate ||
          (stage === 'DISPATCHED' || stage === 'IN_TRANSIT' || stage === 'DELIVERED' ? today : '');

    const nextDeliveredDate =
      payload.deliveredDate !== undefined
        ? String(payload.deliveredDate || '').trim()
        : existingRaw.deliveredDate || (stage === 'DELIVERED' ? today : '');

    const updatedOrder: Order = {
      ...existingRaw,
      id: existingRaw.id,
      orderId: existingRaw.orderId || existingRaw.id,
      sourceEnquiryId: existingRaw.sourceEnquiryId || '',
      date: existingRaw.date || today,
      customer: existingRaw.customer,
      items: Array.isArray(existingRaw.items) ? existingRaw.items : [],
      dispatchStatus: stage,
      status: this.mapDispatchStageToOrderStatus(stage),
      modeOfDispatch:
        payload.modeOfDispatch !== undefined
          ? String(payload.modeOfDispatch || '').trim()
          : existingRaw.modeOfDispatch || '',
      transporterName:
        payload.transporterName !== undefined
          ? String(payload.transporterName || '').trim()
          : existingRaw.transporterName || '',
      docketNumber:
        payload.docketNumber !== undefined
          ? String(payload.docketNumber || '').trim()
          : existingRaw.docketNumber || '',
      vehicleNumber:
        payload.vehicleNumber !== undefined
          ? String(payload.vehicleNumber || '').trim()
          : existingRaw.vehicleNumber || '',
      trackingUrl: payload.trackingUrl !== undefined ? cleanUrl : existingRaw.trackingUrl || '',
      dispatchDate: nextDispatchDate,
      expectedDeliveryDate:
        payload.expectedDeliveryDate !== undefined
          ? String(payload.expectedDeliveryDate || '').trim()
          : existingRaw.expectedDeliveryDate || '',
      deliveredDate: nextDeliveredDate,
      dispatchRemarks:
        payload.dispatchRemarks !== undefined
          ? String(payload.dispatchRemarks || '').trim()
          : existingRaw.dispatchRemarks || '',
      dispatchUpdatedBy: updatedBy || existingRaw.dispatchUpdatedBy || '',
      dispatchUpdatedAt: new Date().toISOString(),
      company: targetCompany,
    };

    await FirestoreService.syncRecord(targetCompany, 'orders', matchedKey, updatedOrder);
    return updatedOrder;
  }

  public static async convertEnquiryToOrder(enquiryId: string, orderData?: any): Promise<Order> {
    const enquiry = await this.getEnquiryById(enquiryId, orderData?.company);
    if (!enquiry) throw new Error(`Enquiry ${enquiryId} not found.`);

    const targetCompany: CompanyEntity = enquiry.company || resolveCompanyEntity(enquiryId);
    const existingOrders = await this.getOrders(undefined, targetCompany);
    const duplicate = existingOrders.find(
      (o) => o.sourceEnquiryId.toLowerCase() === enquiryId.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Enquiry ${enquiryId} has already been converted to Order ${duplicate.id}.`);
    }

    let maxOrd = 0;
    existingOrders.forEach((o) => {
      maxOrd = Math.max(maxOrd, extractTrailingNumber(o.id));
    });

    const orderId = await SequenceService.getNextOrderNumber(maxOrd, targetCompany);
    const orderDate = new Date().toISOString().split('T')[0];
    const summaryStr = buildItemsSummary(enquiry.items);

    const resultOrder: Order = {
      id: orderId,
      orderId,
      sourceEnquiryId: enquiryId,
      date: orderDate,
      customer: enquiry.customer,
      contactPerson: enquiry.contactPerson || '',
      assignedPerson: enquiry.assignedPerson || '',
      city: enquiry.city || '',
      state: enquiry.state || '',
      phone: enquiry.phone || '',
      email: enquiry.email || '',
      status: String(orderData?.docketNumber || '').trim() ? 'Dispatched' : 'Open',
      dispatchStatus: String(orderData?.docketNumber || '').trim() ? 'DISPATCHED' : 'PENDING',
      modeOfDispatch: orderData?.modeOfDispatch || '',
      docketNumber: orderData?.docketNumber || '',
      dispatchDate: String(orderData?.docketNumber || '').trim() ? orderDate : '',
      reference: enquiry.reference || '',
      remarks: enquiry.remarks || '',
      packingForwarding: enquiry.packingForwarding || 0,
      paymentTerms: enquiry.paymentTerms || '100% Advance along with Purchase Order',
      deliveryTerms: enquiry.deliveryTerms || 'Ready Stock - Subject to prior sale',
      freightTerms: enquiry.freightTerms || '',
      items: enquiry.items,
      allSummary: summaryStr,
      company: targetCompany,
    };

    await FirestoreService.syncRecord(targetCompany, 'orders', resultOrder.id, resultOrder);
    await this.updateEnquiryStatus(enquiryId, 'Order Created', targetCompany);
    await this.appendDocLog({
      timestamp: new Date().toISOString(),
      type: 'ORDER',
      documentNo: orderId,
      sourceDocument: enquiryId,
      customer: enquiry.customer,
      pdfUrl: '',
      company: targetCompany,
    });

    return resultOrder;
  }

  // ==========================================
  // QUOTATIONS
  // ==========================================
  public static async getQuotations(search?: string, company?: CompanyEntity | 'ALL'): Promise<Quotation[]> {
    const companies = this.getTargetCompanies(company);
    const s = (search || '').toLowerCase().trim();
    const quotations: Quotation[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'quotations');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.id || !raw.customer) continue;
        const items: DocumentItem[] = Array.isArray(raw.items) ? raw.items : [];
        const qtn: Quotation = {
          ...raw,
          id: raw.id,
          date: raw.date || new Date().toISOString().split('T')[0],
          customer: raw.customer,
          sourceEnquiryId: raw.sourceEnquiryId || '',
          status: raw.status || 'GENERATED',
          items,
          allSummary: raw.allSummary || buildItemsSummary(items),
          company: comp,
          version: raw.version || 1,
          versionHistory: Array.isArray(raw.versionHistory) ? raw.versionHistory : [],
        };

        if (
          !s ||
          qtn.id.toLowerCase().includes(s) ||
          qtn.customer.toLowerCase().includes(s) ||
          (qtn.sourceEnquiryId && qtn.sourceEnquiryId.toLowerCase().includes(s))
        ) {
          quotations.push(qtn);
        }
      }
    }

    return quotations.sort((a, b) => extractTrailingNumber(b.id) - extractTrailingNumber(a.id));
  }

  public static async saveQuotationRecord(qtn: Quotation): Promise<void> {
    const targetCompany: CompanyEntity = qtn.company || resolveCompanyEntity(qtn.id);
    const record: Quotation = {
      ...qtn,
      allSummary: qtn.allSummary || buildItemsSummary(qtn.items),
      company: targetCompany,
      version: qtn.version || 1,
      versionHistory: qtn.versionHistory || [],
    };
    await FirestoreService.syncRecord(targetCompany, 'quotations', record.id, record);
  }

  public static async updateQuotation(
    id: string,
    data: {
      items: DocumentItem[];
      remarks?: string;
      changeNote?: string;
      packingForwarding?: number;
      paymentTerms?: string;
      deliveryTerms?: string;
      freightTerms?: string;
    },
    user: UserProfile,
    ip: string,
    userAgent: string
  ): Promise<Quotation> {
    const targetCompany = resolveCompanyEntity(id);
    const quotations = await this.getQuotations(undefined, targetCompany);
    const existing = quotations.find((q) => q.id.toLowerCase() === id.toLowerCase());
    if (!existing) throw new Error(`Quotation ${id} not found.`);

    if (!data.items || data.items.length === 0) {
      throw new Error('At least one item is required.');
    }

    const nextPF =
      data.packingForwarding !== undefined
        ? Number.isFinite(Number(data.packingForwarding)) && Number(data.packingForwarding) > 0
          ? Math.round(Number(data.packingForwarding) * 100) / 100
          : 0
        : existing.packingForwarding || 0;

    const { DocumentService } = await import('./document.service');
    const calc = await DocumentService.enrichItemsWithCalculations(data.items, targetCompany, nextPF);
    const updatedItems = calc.items;
    const currentVersion = existing.version || 1;
    const prevSubTotal = existing.items.reduce(
      (sum, it) => sum + (it.amount || (it.unitPrice || 0) * (it.qty || 1)),
      0
    );
    const prevPF = typeof existing.packingForwarding === 'number' && existing.packingForwarding > 0 ? existing.packingForwarding : 0;
    const prevGst = Math.round((prevSubTotal + prevPF) * 0.18 * 100) / 100;

    const prevSnapshot: DocumentVersionSnapshot = {
      version: currentVersion,
      timestamp: existing.lastModifiedAt || existing.date,
      modifiedBy: {
        name: existing.lastModifiedByName || existing.assignedPerson || 'Initial Author',
        email: existing.lastModifiedByEmail || '',
        role: existing.lastModifiedByRole || 'SALES',
        ip: existing.lastModifiedByIp || '127.0.0.1',
      },
      changeNote:
        existing.lastChangeNote || (currentVersion === 1 ? 'Initial Generated Version' : `Revision ${currentVersion}`),
      items: existing.items,
      totals: {
        subTotal: prevSubTotal,
        packingForwarding: prevPF,
        gstAmount: prevGst,
        roundOff: 0,
        totalAmount: Math.round(prevSubTotal + prevPF + prevGst),
      },
    };

    const existingHistory = existing.versionHistory || [];
    const newHistory = [...existingHistory, prevSnapshot].slice(-2);
    const newVersion = currentVersion + 1;
    const nowIso = new Date().toISOString();
    const summaryStr = buildItemsSummary(updatedItems);

    const updatedQuotation: Quotation = {
      ...existing,
      version: newVersion,
      versionHistory: newHistory,
      items: updatedItems,
      allSummary: summaryStr,
      remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
      packingForwarding: calc.totals.packingForwarding,
      paymentTerms: data.paymentTerms !== undefined ? data.paymentTerms.trim() : existing.paymentTerms,
      deliveryTerms: data.deliveryTerms !== undefined ? data.deliveryTerms.trim() : existing.deliveryTerms,
      freightTerms: data.freightTerms !== undefined ? data.freightTerms.trim() : existing.freightTerms,
      company: targetCompany,
      lastModifiedAt: nowIso,
      lastModifiedByName: user.name,
      lastModifiedByEmail: user.email,
      lastModifiedByRole: user.role,
      lastModifiedByIp: ip,
      lastChangeNote: data.changeNote || `Updated pricing & item configuration (v${newVersion})`,
    };

    await FirestoreService.syncRecord(targetCompany, 'quotations', updatedQuotation.id, updatedQuotation);
    DocumentService.refreshDocumentArtifact('QUOTATION', updatedQuotation.id).catch(() => {});
    return updatedQuotation;
  }

  // ==========================================
  // PROFORMA INVOICES (PI)
  // ==========================================
  public static async getPIs(search?: string, company?: CompanyEntity | 'ALL'): Promise<ProformaInvoice[]> {
    const companies = this.getTargetCompanies(company);
    const s = (search || '').toLowerCase().trim();
    const pis: ProformaInvoice[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'proformaInvoices');
      for (const raw of Object.values(records)) {
        if (!raw || !raw.id || !raw.customer) continue;
        const items: DocumentItem[] = Array.isArray(raw.items) ? raw.items : [];
        const pi: ProformaInvoice = {
          ...raw,
          id: raw.id,
          date: raw.date || new Date().toISOString().split('T')[0],
          customer: raw.customer,
          sourceOrderId: raw.sourceOrderId || '',
          status: raw.status || 'GENERATED',
          items,
          allSummary: raw.allSummary || buildItemsSummary(items),
          company: comp,
          version: raw.version || 1,
          versionHistory: Array.isArray(raw.versionHistory) ? raw.versionHistory : [],
        };

        if (
          !s ||
          pi.id.toLowerCase().includes(s) ||
          pi.customer.toLowerCase().includes(s) ||
          (pi.sourceOrderId && pi.sourceOrderId.toLowerCase().includes(s))
        ) {
          pis.push(pi);
        }
      }
    }

    return pis.sort((a, b) => extractTrailingNumber(b.id) - extractTrailingNumber(a.id));
  }

  public static async savePIRecord(pi: ProformaInvoice): Promise<void> {
    const targetCompany: CompanyEntity = pi.company || resolveCompanyEntity(pi.id);
    const record: ProformaInvoice = {
      ...pi,
      allSummary: pi.allSummary || buildItemsSummary(pi.items),
      company: targetCompany,
      version: pi.version || 1,
      versionHistory: pi.versionHistory || [],
    };
    await FirestoreService.syncRecord(targetCompany, 'proformaInvoices', record.id, record);
  }

  public static async updatePI(
    id: string,
    data: {
      items: DocumentItem[];
      remarks?: string;
      changeNote?: string;
      packingForwarding?: number;
      paymentTerms?: string;
      deliveryTerms?: string;
      freightTerms?: string;
    },
    user: UserProfile,
    ip: string,
    userAgent: string
  ): Promise<ProformaInvoice> {
    const targetCompany = resolveCompanyEntity(id);
    const pis = await this.getPIs(undefined, targetCompany);
    const existing = pis.find((p) => p.id.toLowerCase() === id.toLowerCase());
    if (!existing) throw new Error(`Proforma Invoice ${id} not found.`);

    if (!data.items || data.items.length === 0) {
      throw new Error('At least one item is required.');
    }

    const nextPF =
      data.packingForwarding !== undefined
        ? Number.isFinite(Number(data.packingForwarding)) && Number(data.packingForwarding) > 0
          ? Math.round(Number(data.packingForwarding) * 100) / 100
          : 0
        : existing.packingForwarding || 0;

    const { DocumentService } = await import('./document.service');
    const calc = await DocumentService.enrichItemsWithCalculations(data.items, targetCompany, nextPF);
    const updatedItems = calc.items;
    const currentVersion = existing.version || 1;
    const prevSubTotal = existing.items.reduce(
      (sum, it) => sum + (it.amount || (it.unitPrice || 0) * (it.qty || 1)),
      0
    );
    const prevPF = typeof existing.packingForwarding === 'number' && existing.packingForwarding > 0 ? existing.packingForwarding : 0;
    const prevGst = Math.round((prevSubTotal + prevPF) * 0.18 * 100) / 100;

    const prevSnapshot: DocumentVersionSnapshot = {
      version: currentVersion,
      timestamp: existing.lastModifiedAt || existing.date,
      modifiedBy: {
        name: existing.lastModifiedByName || existing.assignedPerson || 'Initial Author',
        email: existing.lastModifiedByEmail || '',
        role: existing.lastModifiedByRole || 'OPERATIONS',
        ip: existing.lastModifiedByIp || '127.0.0.1',
      },
      changeNote:
        existing.lastChangeNote || (currentVersion === 1 ? 'Initial Generated Version' : `Revision ${currentVersion}`),
      items: existing.items,
      totals: {
        subTotal: prevSubTotal,
        packingForwarding: prevPF,
        gstAmount: prevGst,
        roundOff: 0,
        totalAmount: Math.round(prevSubTotal + prevPF + prevGst),
      },
    };

    const existingHistory = existing.versionHistory || [];
    const newHistory = [...existingHistory, prevSnapshot].slice(-2);
    const newVersion = currentVersion + 1;
    const nowIso = new Date().toISOString();
    const summaryStr = buildItemsSummary(updatedItems);

    const updatedPI: ProformaInvoice = {
      ...existing,
      version: newVersion,
      versionHistory: newHistory,
      items: updatedItems,
      allSummary: summaryStr,
      remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
      packingForwarding: calc.totals.packingForwarding,
      paymentTerms: data.paymentTerms !== undefined ? data.paymentTerms.trim() : existing.paymentTerms,
      deliveryTerms: data.deliveryTerms !== undefined ? data.deliveryTerms.trim() : existing.deliveryTerms,
      freightTerms: data.freightTerms !== undefined ? data.freightTerms.trim() : existing.freightTerms,
      company: targetCompany,
      lastModifiedAt: nowIso,
      lastModifiedByName: user.name,
      lastModifiedByEmail: user.email,
      lastModifiedByRole: user.role,
      lastModifiedByIp: ip,
      lastChangeNote: data.changeNote || `Updated pricing & item configuration (v${newVersion})`,
    };

    await FirestoreService.syncRecord(targetCompany, 'proformaInvoices', updatedPI.id, updatedPI);
    DocumentService.refreshDocumentArtifact('PI', updatedPI.id).catch(() => {});
    return updatedPI;
  }

  // ==========================================
  // DOCUMENT HISTORY (docLogs)
  // ==========================================
  public static async getDocLog(
    search?: string,
    type?: string,
    company?: CompanyEntity | 'ALL'
  ): Promise<DocLogEntry[]> {
    const companies = this.getTargetCompanies(company);
    const s = (search || '').toLowerCase().trim();
    const t = (type || '').toUpperCase().trim();
    const entries: DocLogEntry[] = [];

    for (const comp of companies) {
      const records = await FirestoreService.getRecords(comp, 'docLogs');
      for (const [docId, raw] of Object.entries(records)) {
        if (
          !raw ||
          raw.auditType ||
          docId.startsWith('LOG-') ||
          docId.startsWith('EXP-') ||
          docId.startsWith('EDT-') ||
          docId.startsWith('IPREQ-') ||
          docId.startsWith('TRUSTEDIP-') ||
          docId.startsWith('USERACCESS-')
        ) {
          continue;
        }
        const docNo = raw.documentNo || '';
        if (!docNo) continue;

        const docType = (raw.type || 'QUOTATION').toUpperCase() as any;
        if (t && docType !== t) continue;

        const entry: DocLogEntry = {
          timestamp: raw.timestamp || '',
          type: docType,
          documentNo: docNo,
          sourceDocument: raw.sourceDocument || '',
          customer: raw.customer || '',
          storageKey: raw.storageKey || raw.sheetFileId || '',
          pdfUrl: raw.pdfUrl || '',
          company: comp,
        };

        if (
          !s ||
          entry.documentNo.toLowerCase().includes(s) ||
          entry.customer.toLowerCase().includes(s) ||
          entry.sourceDocument.toLowerCase().includes(s)
        ) {
          entries.push(entry);
        }
      }
    }

    return entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  public static async appendDocLog(entry: DocLogEntry): Promise<void> {
    const targetCompany = entry.company || resolveCompanyEntity(entry.documentNo);
    const record: DocLogEntry = {
      ...entry,
      company: targetCompany,
    };
    await FirestoreService.syncRecord(targetCompany, 'docLogs', `${record.type}_${record.documentNo}`, record);
  }

  public static async deleteEntityRecord(
    collectionName: 'customers' | 'products' | 'enquiries' | 'orders' | 'quotations' | 'proformaInvoices',
    id: string,
    company?: CompanyEntity
  ): Promise<{ id: string; company: CompanyEntity; deletedSummary: string }> {
    await this.init();
    const cleanTargetId = String(id || '').trim();
    if (!cleanTargetId) {
      throw new Error('Record ID is required.');
    }

    const targetCompany: CompanyEntity = company || resolveCompanyEntity(cleanTargetId);
    let matchedKey: string | null = null;
    let matchedData: any = null;

    const direct = await FirestoreService.getRecord(targetCompany, collectionName, cleanTargetId);
    if (direct) {
      matchedKey = cleanTargetId;
      matchedData = direct;
    } else {
      const records = await FirestoreService.getRecords(targetCompany, collectionName);
      for (const [docKey, raw] of Object.entries(records)) {
        if (!raw) continue;
        const rawId = String(raw.id || docKey).trim();
        if (rawId.toLowerCase() === cleanTargetId.toLowerCase() || docKey.toLowerCase() === cleanTargetId.toLowerCase()) {
          matchedKey = docKey;
          matchedData = raw;
          break;
        }
      }
    }

    if (!matchedKey || !matchedData) {
      throw new Error(`Record "${cleanTargetId}" not found in ${targetCompany}.`);
    }

    await FirestoreService.deleteRecord(targetCompany, collectionName, matchedKey);

    const recordId = String(matchedData.id || cleanTargetId);
    if (collectionName === 'quotations') {
      await FirestoreService.deleteRecord(targetCompany, 'docLogs', `QUOTATION_${recordId}`).catch(() => {});
    } else if (collectionName === 'proformaInvoices') {
      await FirestoreService.deleteRecord(targetCompany, 'docLogs', `PI_${recordId}`).catch(() => {});
    } else if (collectionName === 'orders') {
      await FirestoreService.deleteRecord(targetCompany, 'docLogs', `ORDER_${recordId}`).catch(() => {});
    }

    const summary =
      matchedData.name ||
      matchedData.description ||
      matchedData.customer ||
      matchedData.documentNo ||
      recordId;

    return {
      id: recordId,
      company: targetCompany,
      deletedSummary: String(summary),
    };
  }

  public static async deleteDocLogEntry(
    type: string,
    documentNo: string,
    company?: CompanyEntity
  ): Promise<{ documentNo: string; company: CompanyEntity }> {
    await this.init();
    const cleanType = String(type || '').toUpperCase().trim();
    const cleanNo = String(documentNo || '').trim();
    if (!cleanType || !cleanNo) {
      throw new Error('Document type and documentNo are required.');
    }

    const targetCompany: CompanyEntity = company || resolveCompanyEntity(cleanNo);
    const keyCandidate = `${cleanType}_${cleanNo}`;
    const direct = await FirestoreService.getRecord(targetCompany, 'docLogs', keyCandidate);
    if (direct && !direct.auditType) {
      await FirestoreService.deleteRecord(targetCompany, 'docLogs', keyCandidate);
      return { documentNo: cleanNo, company: targetCompany };
    }

    const records = await FirestoreService.getRecords(targetCompany, 'docLogs');
    for (const [docKey, raw] of Object.entries(records)) {
      if (!raw || raw.auditType) continue;
      if (
        String(raw.type || '').toUpperCase() === cleanType &&
        String(raw.documentNo || '').toLowerCase() === cleanNo.toLowerCase()
      ) {
        await FirestoreService.deleteRecord(targetCompany, 'docLogs', docKey);
        return { documentNo: cleanNo, company: targetCompany };
      }
    }

    throw new Error(`Document log "${cleanType} ${cleanNo}" not found in ${targetCompany}.`);
  }
}
