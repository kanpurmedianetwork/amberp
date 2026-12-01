import fs from 'fs';
import path from 'path';
import os from 'os';
import { Request } from 'express';
import { ExportLogEntry, LoginLogEntry, EditLogEntry, AuditStats, UserProfile, CompanyEntity } from '../types';
import { FirestoreService } from './firestore.service';

export class AuditService {
  private static exportLogs: ExportLogEntry[] = [];
  private static loginLogs: LoginLogEntry[] = [];
  private static editLogs: EditLogEntry[] = [];
  private static isInitialized = false;

  private static getStoragePath(): string {
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      return path.join(os.tmpdir(), 'ambica_audit_logs.json');
    }
    const localDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(localDir)) {
      try {
        fs.mkdirSync(localDir, { recursive: true });
      } catch {}
    }
    return path.join(localDir, 'audit_logs.json');
  }

  public static async init(): Promise<void> {
    if (this.isInitialized) return;

    // 1. Load from local cache if exists
    try {
      const filePath = this.getStoragePath();
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        this.exportLogs = parsed.exportLogs || [];
        this.loginLogs = parsed.loginLogs || [];
        this.editLogs = parsed.editLogs || [];
      }
    } catch (e: any) {
      console.warn('[AuditService] Storage load error (using memory cache):', e.message);
    }

    // 2. Load and merge persistent audit logs from configured Cloud Firestore DBs
    try {
      const companies: CompanyEntity[] = ['AMBICA_ENGINEERS'];
      if (FirestoreService.isConfigured('AMBICA_PANELS')) {
        companies.push('AMBICA_PANELS');
      }
      for (const comp of companies) {
        const firestoreLogs = await FirestoreService.getAuditLogsFromDocLogs(comp);
        if (firestoreLogs.logins.length > 0 || firestoreLogs.exports.length > 0 || firestoreLogs.edits.length > 0) {
          const loginMap = new Map<string, LoginLogEntry>();
          this.loginLogs.forEach((l) => loginMap.set(l.id, l));
          firestoreLogs.logins.forEach((l) => loginMap.set(l.id, l as LoginLogEntry));
          this.loginLogs = Array.from(loginMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          const exportMap = new Map<string, ExportLogEntry>();
          this.exportLogs.forEach((l) => exportMap.set(l.id, l));
          firestoreLogs.exports.forEach((l) => exportMap.set(l.id, l as ExportLogEntry));
          this.exportLogs = Array.from(exportMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          const editMap = new Map<string, EditLogEntry>();
          this.editLogs.forEach((l) => editMap.set(l.id, l));
          firestoreLogs.edits.forEach((l) => editMap.set(l.id, l as EditLogEntry));
          this.editLogs = Array.from(editMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          this.saveToDisk();
        }
      }
    } catch (err: any) {
      console.warn('[AuditService] Cloud Firestore audit load notice:', err.message);
    }

    this.isInitialized = true;
  }

  private static saveToDisk(): void {
    try {
      const filePath = this.getStoragePath();
      const payload = {
        exportLogs: this.exportLogs.slice(0, 500),
        loginLogs: this.loginLogs.slice(0, 500),
        editLogs: this.editLogs.slice(0, 500),
      };
      fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
    } catch (e: any) {
      console.warn('[AuditService] Non-fatal: local disk save skipped:', e.message);
    }
  }

  public static getClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    if (Array.isArray(forwarded) && forwarded.length > 0) {
      return forwarded[0].trim();
    }
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) {
      return realIp.trim();
    }
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return cfIp.trim();
    }
    return req.socket.remoteAddress || req.ip || '127.0.0.1';
  }

  public static async recordLogin(data: {
    user: UserProfile;
    ip: string;
    userAgent: string;
    status?: 'SUCCESS' | 'FAILED' | 'BLOCKED';
    company?: CompanyEntity;
  }): Promise<LoginLogEntry> {
    await this.init();

    // Check last recorded IP for this user
    const previous = this.loginLogs.find((l) => l.userEmail.toLowerCase() === data.user.email.toLowerCase());
    const previousIp = previous ? previous.ipAddress : '';
    const ipChanged = Boolean(previousIp && previousIp !== data.ip);

    // If identical IP within last 10 minutes and no IP change, avoid duplicate row spam
    if (!ipChanged && previous && previous.ipAddress === data.ip) {
      const diffMs = Date.now() - new Date(previous.timestamp).getTime();
      if (diffMs < 10 * 60 * 1000) {
        return previous;
      }
    }

    const entry: LoginLogEntry = {
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      userEmail: data.user.email,
      userName: data.user.name,
      userRole: data.user.role,
      ipAddress: data.ip || '127.0.0.1',
      previousIp,
      ipChanged,
      userAgent: data.userAgent || 'Unknown Device',
      status: data.status || 'SUCCESS',
      company: data.company,
    };

    this.loginLogs.unshift(entry);
    this.saveToDisk();

    // Persist securely to Cloud Firestore under the target company's docLogs collection
    const targetComp: CompanyEntity =
      data.company === 'AMBICA_PANELS' && FirestoreService.isConfigured('AMBICA_PANELS')
        ? 'AMBICA_PANELS'
        : 'AMBICA_ENGINEERS';
    FirestoreService.syncRecord(targetComp, 'docLogs', entry.id, { ...entry, auditType: 'LOGIN' }).catch(() => {});
    return entry;
  }

  public static async recordExport(data: {
    user: UserProfile;
    ip: string;
    exportType: string;
    format: 'XLSX' | 'JSON' | 'CSV';
    recordsCount: number;
    fileSize: string;
    userAgent: string;
    company?: CompanyEntity;
  }): Promise<ExportLogEntry> {
    await this.init();

    const entry: ExportLogEntry = {
      id: `EXP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      userEmail: data.user.email,
      userName: data.user.name,
      userRole: data.user.role,
      ipAddress: data.ip || '127.0.0.1',
      exportType: data.exportType,
      format: data.format,
      recordsCount: data.recordsCount,
      fileSize: data.fileSize,
      userAgent: data.userAgent || 'Unknown Device',
      company: data.company,
    };

    this.exportLogs.unshift(entry);
    this.saveToDisk();

    // Persist securely to Cloud Firestore under the target company's docLogs collection
    const targetComp: CompanyEntity =
      data.company === 'AMBICA_PANELS' && FirestoreService.isConfigured('AMBICA_PANELS')
        ? 'AMBICA_PANELS'
        : 'AMBICA_ENGINEERS';
    FirestoreService.syncRecord(targetComp, 'docLogs', entry.id, { ...entry, auditType: 'EXPORT' }).catch(() => {});
    return entry;
  }

  public static async recordEdit(data: {
    user: UserProfile;
    ip: string;
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'GENERATE' | 'STATUS_CHANGE';
    entityType: 'ENQUIRY' | 'CUSTOMER' | 'PRODUCT' | 'QUOTATION' | 'PI' | 'ORDER';
    entityId: string;
    details: string;
    userAgent: string;
    company?: CompanyEntity;
  }): Promise<EditLogEntry> {
    await this.init();

    const entry: EditLogEntry = {
      id: `EDT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      userEmail: data.user.email,
      userName: data.user.name,
      userRole: data.user.role,
      ipAddress: data.ip || '127.0.0.1',
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      details: data.details,
      userAgent: data.userAgent || 'Unknown Device',
      company: data.company,
    };

    this.editLogs.unshift(entry);
    this.saveToDisk();

    // Persist securely to Cloud Firestore under the target company's docLogs collection
    const targetComp: CompanyEntity =
      data.company === 'AMBICA_PANELS' && FirestoreService.isConfigured('AMBICA_PANELS')
        ? 'AMBICA_PANELS'
        : 'AMBICA_ENGINEERS';
    FirestoreService.syncRecord(targetComp, 'docLogs', entry.id, { ...entry, auditType: 'EDIT' }).catch(() => {});
    return entry;
  }

  public static async refreshFromCloud(): Promise<void> {
    try {
      const companies: CompanyEntity[] = ['AMBICA_ENGINEERS'];
      if (FirestoreService.isConfigured('AMBICA_PANELS')) {
        companies.push('AMBICA_PANELS');
      }
      for (const comp of companies) {
        const firestoreLogs = await FirestoreService.getAuditLogsFromDocLogs(comp);
        if (firestoreLogs.logins.length > 0 || firestoreLogs.exports.length > 0 || firestoreLogs.edits.length > 0) {
          const loginMap = new Map<string, LoginLogEntry>();
          this.loginLogs.forEach((l) => loginMap.set(l.id, l));
          firestoreLogs.logins.forEach((l) => loginMap.set(l.id, l as LoginLogEntry));
          this.loginLogs = Array.from(loginMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          const exportMap = new Map<string, ExportLogEntry>();
          this.exportLogs.forEach((l) => exportMap.set(l.id, l));
          firestoreLogs.exports.forEach((l) => exportMap.set(l.id, l as ExportLogEntry));
          this.exportLogs = Array.from(exportMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          const editMap = new Map<string, EditLogEntry>();
          this.editLogs.forEach((l) => editMap.set(l.id, l));
          firestoreLogs.edits.forEach((l) => editMap.set(l.id, l as EditLogEntry));
          this.editLogs = Array.from(editMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );

          this.saveToDisk();
        }
      }
    } catch {}
  }

  public static async getExportLogs(company?: CompanyEntity | 'ALL'): Promise<ExportLogEntry[]> {
    await this.init();
    await this.refreshFromCloud();
    if (company && company !== 'ALL') {
      return this.exportLogs.filter((l) => {
        if (l.company) return l.company === company;
        if (company === 'AMBICA_PANELS') return l.exportType.includes('PANEL') || l.exportType.includes('AP');
        return !l.exportType.includes('PANEL') && !l.exportType.includes('AP');
      });
    }
    return this.exportLogs;
  }

  public static async getLoginLogs(company?: CompanyEntity | 'ALL'): Promise<LoginLogEntry[]> {
    await this.init();
    await this.refreshFromCloud();
    if (company && company !== 'ALL') {
      return this.loginLogs.filter((l) => !l.company || l.company === company);
    }
    return this.loginLogs;
  }

  public static async getEditLogs(search?: string, entityType?: string, company?: CompanyEntity | 'ALL'): Promise<EditLogEntry[]> {
    await this.init();
    await this.refreshFromCloud();
    let logs = this.editLogs;
    if (entityType && entityType !== 'ALL') {
      logs = logs.filter((l) => l.entityType.toUpperCase() === entityType.toUpperCase());
    }
    if (company && company !== 'ALL') {
      logs = logs.filter((l) => {
        if (l.company) return l.company === company;
        if (company === 'AMBICA_PANELS') return l.entityId.includes('AP') || l.details.toLowerCase().includes('panel');
        return !l.entityId.includes('AP') && !l.details.toLowerCase().includes('panel');
      });
    }
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      logs = logs.filter(
        (l) =>
          l.entityId.toLowerCase().includes(q) ||
          l.userEmail.toLowerCase().includes(q) ||
          l.userName.toLowerCase().includes(q) ||
          l.ipAddress.includes(q) ||
          l.details.toLowerCase().includes(q)
      );
    }
    return logs;
  }

  public static async getAuditStats(company?: CompanyEntity | 'ALL'): Promise<AuditStats> {
    await this.init();
    await this.refreshFromCloud();

    const exports = await this.getExportLogs(company);
    const logins = await this.getLoginLogs(company);
    const edits = await this.getEditLogs(undefined, undefined, company);

    const uniqueIps = new Set<string>();
    logins.forEach((l) => uniqueIps.add(l.ipAddress));
    edits.forEach((e) => uniqueIps.add(e.ipAddress));
    exports.forEach((x) => uniqueIps.add(x.ipAddress));

    const ipChangesCount = logins.filter((l) => l.ipChanged).length;

    return {
      totalExports: exports.length,
      totalLogins: logins.length,
      ipChangesCount,
      totalEdits: edits.length,
      uniqueIps: uniqueIps.size,
    };
  }
}
