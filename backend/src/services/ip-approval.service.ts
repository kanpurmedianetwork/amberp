import { FirestoreService } from './firestore.service';
import { AuditService } from './audit.service';
import { IpApprovalRequest, TrustedIpRecord, UserProfile } from '../types';

const TRUSTED_CACHE_TTL_MS = 5 * 60 * 1000;
const TRUSTED_MISS_CACHE_TTL_MS = 60 * 1000;

export class IpApprovalService {
  private static trustedCache = new Map<string, { record: TrustedIpRecord | null; expiresAt: number }>();

  public static normalizeIp(rawIp?: string): string {
    const cleaned = String(rawIp || '').split(',')[0].trim();
    if (!cleaned || cleaned === '::1' || cleaned === '::ffff:127.0.0.1') {
      return '127.0.0.1';
    }
    if (cleaned.startsWith('::ffff:')) {
      return cleaned.slice(7);
    }
    return cleaned;
  }

  private static toEmailKey(email: string): string {
    return email.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
  }

  private static toIpKey(ip: string): string {
    return this.normalizeIp(ip).replace(/[^a-zA-Z0-9]/g, '_');
  }

  private static getTrustedDocId(email: string): string {
    return `TRUSTEDIP-${this.toEmailKey(email)}`;
  }

  private static getRequestDocId(email: string, ip: string): string {
    return `IPREQ-${this.toEmailKey(email)}-${this.toIpKey(ip)}`;
  }

  private static async getOrSeedTrustedRecord(user: UserProfile): Promise<TrustedIpRecord | null> {
    const email = user.email.toLowerCase().trim();
    const cached = this.trustedCache.get(email);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.record;
    }

    const docId = this.getTrustedDocId(email);
    const existing = await FirestoreService.getRecord('AMBICA_ENGINEERS', 'docLogs', docId);
    if (existing && Array.isArray(existing.ips)) {
      const normalizedIps: string[] = Array.from(
        new Set<string>(existing.ips.map((i: unknown) => this.normalizeIp(String(i))))
      );
      const record: TrustedIpRecord = {
        id: docId,
        email,
        userName: existing.userName || user.name,
        userRole: existing.userRole || user.role,
        ips: normalizedIps,
        updatedAt: existing.updatedAt || new Date().toISOString(),
        updatedBy: existing.updatedBy,
      };
      this.trustedCache.set(email, { record, expiresAt: Date.now() + TRUSTED_CACHE_TTL_MS });
      return record;
    }

    // Seed baseline trusted IP from the user's latest successful login history (if any)
    await AuditService.init();
    const logs = await AuditService.getLoginLogs();
    const lastSuccess = logs.find(
      (l) => l.userEmail.toLowerCase().trim() === email && l.status === 'SUCCESS' && Boolean(l.ipAddress)
    );

    if (lastSuccess) {
      const seededIp = this.normalizeIp(lastSuccess.ipAddress);
      const seeded: TrustedIpRecord = {
        id: docId,
        email,
        userName: user.name,
        userRole: user.role,
        ips: [seededIp],
        updatedAt: new Date().toISOString(),
        updatedBy: 'SYSTEM_HISTORICAL_BASELINE',
      };
      await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', docId, {
        ...seeded,
        auditType: 'TRUSTED_IPS',
      }).catch(() => {});
      this.trustedCache.set(email, { record: seeded, expiresAt: Date.now() + TRUSTED_CACHE_TTL_MS });
      return seeded;
    }

    this.trustedCache.set(email, { record: null, expiresAt: Date.now() + TRUSTED_MISS_CACHE_TTL_MS });
    return null;
  }

  private static async saveTrustedIps(
    user: { email: string; name: string; role: any },
    ips: string[],
    updatedBy: string
  ): Promise<TrustedIpRecord> {
    const email = user.email.toLowerCase().trim();
    const docId = this.getTrustedDocId(email);
    const record: TrustedIpRecord = {
      id: docId,
      email,
      userName: user.name,
      userRole: user.role,
      ips: Array.from(new Set(ips.map((i) => this.normalizeIp(i)))),
      updatedAt: new Date().toISOString(),
      updatedBy,
    };
    await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', docId, {
      ...record,
      auditType: 'TRUSTED_IPS',
    });
    this.trustedCache.set(email, { record, expiresAt: Date.now() + TRUSTED_CACHE_TTL_MS });
    return record;
  }

  /**
   * Evaluates whether a login attempt from `rawIp` is allowed immediately
   * or requires Admin (Mohit) approval.
   */
  public static async evaluateLoginIp(
    user: UserProfile,
    rawIp: string,
    userAgent: string
  ): Promise<{ allowed: true; normalizedIp: string } | { allowed: false; approval: IpApprovalRequest }> {
    const normalizedIp = this.normalizeIp(rawIp);
    const email = user.email.toLowerCase().trim();

    // ADMIN (Mohit) cannot be locked out by IP changes so he can always approve team requests
    if (user.role === 'ADMIN') {
      const existing = await this.getOrSeedTrustedRecord(user);
      const nextIps = existing ? [...existing.ips, normalizedIp] : [normalizedIp];
      if (!existing || !existing.ips.includes(normalizedIp)) {
        await this.saveTrustedIps(user, nextIps, 'ADMIN_AUTO_TRUST').catch(() => {});
      }
      return { allowed: true, normalizedIp };
    }

    const trustedRecord = await this.getOrSeedTrustedRecord(user);

    // First-ever recorded login for this account (no record yet): register initial baseline IP
    if (!trustedRecord) {
      await this.saveTrustedIps(user, [normalizedIp], 'FIRST_LOGIN_BASELINE').catch(() => {});
      return { allowed: true, normalizedIp };
    }

    if (trustedRecord.ips.includes(normalizedIp)) {
      return { allowed: true, normalizedIp };
    }

    // Different IP detected -> check existing approval request
    const reqId = this.getRequestDocId(email, normalizedIp);
    const existingReq = (await FirestoreService.getRecord(
      'AMBICA_ENGINEERS',
      'docLogs',
      reqId
    )) as IpApprovalRequest | null;

    if (existingReq && existingReq.status === 'APPROVED') {
      await this.saveTrustedIps(user, [...trustedRecord.ips, normalizedIp], existingReq.resolvedBy || 'ADMIN');
      return { allowed: true, normalizedIp };
    }

    if (existingReq && existingReq.status === 'REJECTED') {
      return {
        allowed: false,
        approval: {
          ...existingReq,
          knownIps: trustedRecord.ips,
        },
      };
    }

    const pendingRequest: IpApprovalRequest = {
      id: reqId,
      email,
      userName: user.name,
      userRole: user.role,
      requestedIp: normalizedIp,
      knownIps: trustedRecord.ips,
      userAgent: userAgent || existingReq?.userAgent || 'Unknown Device',
      status: 'PENDING',
      requestedAt: existingReq?.requestedAt || new Date().toISOString(),
    };

    await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', reqId, {
      ...pendingRequest,
      auditType: 'IP_APPROVAL',
    });

    return { allowed: false, approval: pendingRequest };
  }

  /**
   * Used by authMiddleware on subsequent API requests to verify the caller IP
   * is still trusted (enforces live IP revocation and prevents stolen-token reuse across IPs).
   */
  public static async isIpTrustedForRequest(user: UserProfile, rawIp: string): Promise<boolean> {
    if (user.role === 'ADMIN') return true;
    const normalizedIp = this.normalizeIp(rawIp);
    const trusted = await this.getOrSeedTrustedRecord(user);
    if (!trusted || trusted.ips.length === 0) {
      return false;
    }
    return trusted.ips.includes(normalizedIp);
  }

  /**
   * Checks whether `rawIp` is an already-verified trusted IP on record for `email`
   * (without ADMIN auto-bypass, used for anti-Lockout-DoS protection).
   */
  public static async isIpTrustedForEmail(email: string, rawIp: string): Promise<boolean> {
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail) return false;
    const normalizedIp = this.normalizeIp(rawIp);
    const cached = this.trustedCache.get(cleanEmail);
    if (cached && cached.expiresAt > Date.now()) {
      return Boolean(cached.record?.ips?.includes(normalizedIp));
    }
    const docId = this.getTrustedDocId(cleanEmail);
    const existing = await FirestoreService.getRecord('AMBICA_ENGINEERS', 'docLogs', docId);
    if (existing && Array.isArray(existing.ips)) {
      const ips = existing.ips.map((i: unknown) => this.normalizeIp(String(i)));
      return ips.includes(normalizedIp);
    }
    return false;
  }

  public static async listApprovals(): Promise<{
    approvals: IpApprovalRequest[];
    trustedIps: TrustedIpRecord[];
    pendingCount: number;
  }> {
    const records = await FirestoreService.getRecords('AMBICA_ENGINEERS', 'docLogs');
    const approvals: IpApprovalRequest[] = [];
    const trustedIps: TrustedIpRecord[] = [];

    for (const [docId, data] of Object.entries(records)) {
      if (!data) continue;
      if (data.auditType === 'IP_APPROVAL' || docId.startsWith('IPREQ-')) {
        approvals.push(data as IpApprovalRequest);
      } else if (data.auditType === 'TRUSTED_IPS' || docId.startsWith('TRUSTEDIP-')) {
        trustedIps.push(data as TrustedIpRecord);
      }
    }

    approvals.sort((a, b) => {
      if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
      if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
      return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
    });

    trustedIps.sort((a, b) => a.email.localeCompare(b.email));

    return {
      approvals,
      trustedIps,
      pendingCount: approvals.filter((a) => a.status === 'PENDING').length,
    };
  }

  public static async resolveApproval(
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    adminEmail: string
  ): Promise<IpApprovalRequest> {
    const existing = (await FirestoreService.getRecord(
      'AMBICA_ENGINEERS',
      'docLogs',
      id
    )) as IpApprovalRequest | null;

    if (!existing) {
      throw new Error(`IP approval request ${id} not found.`);
    }

    const updated: IpApprovalRequest = {
      ...existing,
      status: decision,
      resolvedAt: new Date().toISOString(),
      resolvedBy: adminEmail,
    };

    await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', id, {
      ...updated,
      auditType: 'IP_APPROVAL',
    });

    const email = existing.email.toLowerCase().trim();
    this.trustedCache.delete(email);

    const trusted = await this.getOrSeedTrustedRecord({
      email,
      name: existing.userName,
      role: existing.userRole,
      allowedCompanies: ['AMBICA_ENGINEERS'],
    });

    const currentIps = trusted?.ips || [];
    if (decision === 'APPROVED') {
      await this.saveTrustedIps(
        { email, name: existing.userName, role: existing.userRole },
        [...currentIps, existing.requestedIp],
        adminEmail
      );
    } else if (currentIps.includes(existing.requestedIp)) {
      const remaining = currentIps.filter((i) => i !== this.normalizeIp(existing.requestedIp));
      await this.saveTrustedIps(
        { email, name: existing.userName, role: existing.userRole },
        remaining,
        adminEmail
      );
    }

    return updated;
  }

  public static async revokeTrustedIp(email: string, ipToRemove: string, adminEmail: string): Promise<TrustedIpRecord> {
    const normEmail = email.toLowerCase().trim();
    const normIp = this.normalizeIp(ipToRemove);
    const docId = this.getTrustedDocId(normEmail);
    this.trustedCache.delete(normEmail);

    const existing = (await FirestoreService.getRecord(
      'AMBICA_ENGINEERS',
      'docLogs',
      docId
    )) as TrustedIpRecord | null;

    if (!existing) {
      throw new Error(`No trusted IP record found for ${normEmail}.`);
    }

    const updatedIps = (existing.ips || []).filter((i) => this.normalizeIp(i) !== normIp);
    const updated = await this.saveTrustedIps(
      { email: normEmail, name: existing.userName, role: existing.userRole },
      updatedIps,
      adminEmail
    );

    // Also mark any prior approval record for this IP as REJECTED so it won't auto-reapprove silently
    const reqId = this.getRequestDocId(normEmail, normIp);
    const reqDoc = (await FirestoreService.getRecord(
      'AMBICA_ENGINEERS',
      'docLogs',
      reqId
    )) as IpApprovalRequest | null;
    if (reqDoc) {
      await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', reqId, {
        ...reqDoc,
        status: 'REJECTED',
        resolvedAt: new Date().toISOString(),
        resolvedBy: adminEmail,
        auditType: 'IP_APPROVAL',
      });
    }

    return updated;
  }
}
