import { FirestoreService } from './firestore.service';
import { IpApprovalService } from './ip-approval.service';

export type SecurityScope = 'IP' | 'PAIR' | 'ACCOUNT' | 'RESET_IP' | 'RESET_ACCOUNT';

export interface LoginSecurityRecord {
  id: string;
  auditType: 'LOGIN_SECURITY';
  scope: SecurityScope;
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

export interface PreLoginDecision {
  allowed: boolean;
  retryAfterSec?: number;
  lockedUntil?: number;
  reason?: string;
  message?: string;
}

const SEC_COLLECTION = 'docLogs';
const SEC_COMPANY = 'AMBICA_ENGINEERS' as const;

// Sliding windows and progressive escalation durations
const IP_WINDOW_MS = 15 * 60 * 1000;       // 15 minutes
const PAIR_WINDOW_MS = 15 * 60 * 1000;     // 15 minutes
const ACCOUNT_WINDOW_MS = 30 * 60 * 1000;  // 30 minutes
const STRIKE_DECAY_MS = 24 * 60 * 60 * 1000;

const LOCK_15M_MS = 15 * 60 * 1000;
const LOCK_30M_MS = 30 * 60 * 1000;
const LOCK_1H_MS = 60 * 60 * 1000;
const LOCK_2H_MS = 2 * 60 * 60 * 1000;
const LOCK_24H_MS = 24 * 60 * 60 * 1000;

const RESET_IP_WINDOW_MS = 15 * 60 * 1000;
const RESET_IP_MAX = 4;
const RESET_ACCT_WINDOW_MS = 60 * 60 * 1000;
const RESET_ACCT_MAX = 2;

export class LoginSecurityService {
  // Fast local cache of active locks (max 30s) so bot floods do not burn Firestore reads
  private static localLockCache = new Map<string, { lockedUntil: number; reason: string; cacheExpiresAt: number }>();

  private static toSafeKey(val: string): string {
    return String(val || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]/g, '_')
      .slice(0, 80) || 'unknown';
  }

  private static normalizeEmail(email?: string): string {
    return String(email || '').toLowerCase().trim().slice(0, 254);
  }

  private static normalizeIp(ip?: string): string {
    return IpApprovalService.normalizeIp(ip || '127.0.0.1');
  }

  private static ipDocId(ip: string): string {
    return `SECLIMIT-IP-${this.toSafeKey(ip)}`;
  }

  private static pairDocId(ip: string, email: string): string {
    return `SECLIMIT-PAIR-${this.toSafeKey(ip)}-${this.toSafeKey(email)}`;
  }

  private static acctDocId(email: string): string {
    return `SECLIMIT-ACCT-${this.toSafeKey(email)}`;
  }

  private static resetIpDocId(ip: string): string {
    return `SECLIMIT-RESETIP-${this.toSafeKey(ip)}`;
  }

  private static resetAcctDocId(email: string): string {
    return `SECLIMIT-RESETACCT-${this.toSafeKey(email)}`;
  }

  private static cacheLock(key: string, lockedUntil: number, reason: string) {
    const now = Date.now();
    if (lockedUntil <= now) {
      this.localLockCache.delete(key);
      return;
    }
    this.localLockCache.set(key, {
      lockedUntil,
      reason,
      cacheExpiresAt: Math.min(lockedUntil, now + 30_000),
    });
  }

  private static getLocalLock(key: string): { lockedUntil: number; reason: string } | null {
    const hit = this.localLockCache.get(key);
    if (!hit) return null;
    const now = Date.now();
    if (hit.cacheExpiresAt <= now || hit.lockedUntil <= now) {
      this.localLockCache.delete(key);
      return null;
    }
    return { lockedUntil: hit.lockedUntil, reason: hit.reason };
  }

  private static formatDurationLabel(seconds: number): string {
    if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
    const mins = Math.ceil(seconds / 60);
    if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
    const hours = Math.ceil(mins / 60);
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }

  private static buildBlockedDecision(lockedUntil: number, reason: string): PreLoginDecision {
    const retryAfterSec = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 1000));
    const waitLabel = this.formatDurationLabel(retryAfterSec);
    return {
      allowed: false,
      retryAfterSec,
      lockedUntil,
      reason,
      message: `Too many unsuccessful login attempts. Access is temporarily locked for ${waitLabel}.`,
    };
  }

  private static async readFreshRecord(docId: string): Promise<LoginSecurityRecord | null> {
    if (!FirestoreService.isConfigured(SEC_COMPANY)) return null;
    try {
      const rec = await FirestoreService.getRecord(SEC_COMPANY, SEC_COLLECTION, docId, true);
      if (rec && rec.auditType === 'LOGIN_SECURITY') {
        return rec as LoginSecurityRecord;
      }
      return null;
    } catch {
      return null;
    }
  }

  private static async saveRecord(rec: LoginSecurityRecord): Promise<void> {
    if (!FirestoreService.isConfigured(SEC_COMPANY)) return;
    try {
      await FirestoreService.syncRecord(SEC_COMPANY, SEC_COLLECTION, rec.id, rec);
    } catch {
      // Non-fatal fallback to local lock cache if DB write fails transiently
    }
  }

  /**
   * Evaluates whether an incoming login attempt is permitted BEFORE hitting Firebase Auth.
   * Checks IP ban, (IP + email) lock, and distributed account lock (with Trusted-IP anti-Lockout-DoS protection).
   */
  public static async checkPreLogin(rawIp: string, rawEmail?: string): Promise<PreLoginDecision> {
    const now = Date.now();
    const ip = this.normalizeIp(rawIp);
    const email = this.normalizeEmail(rawEmail);

    const ipKey = this.ipDocId(ip);
    const pairKey = email ? this.pairDocId(ip, email) : '';
    const acctKey = email ? this.acctDocId(email) : '';

    // 1. Check L1 fast local lock cache (zero DB calls for active attackers)
    const cachedIpLock = this.getLocalLock(ipKey);
    if (cachedIpLock) {
      return this.buildBlockedDecision(cachedIpLock.lockedUntil, cachedIpLock.reason);
    }
    if (pairKey) {
      const cachedPairLock = this.getLocalLock(pairKey);
      if (cachedPairLock) {
        return this.buildBlockedDecision(cachedPairLock.lockedUntil, cachedPairLock.reason);
      }
    }

    // 2. Fetch live distributed locks from Firestore (shared across all Vercel Lambdas)
    const [ipRec, pairRec, acctRec] = await Promise.all([
      this.readFreshRecord(ipKey),
      pairKey ? this.readFreshRecord(pairKey) : Promise.resolve(null),
      acctKey ? this.readFreshRecord(acctKey) : Promise.resolve(null),
    ]);

    if (ipRec && ipRec.lockedUntil > now) {
      const reason = ipRec.reason || 'IP_BRUTE_FORCE';
      this.cacheLock(ipKey, ipRec.lockedUntil, reason);
      return this.buildBlockedDecision(ipRec.lockedUntil, reason);
    }

    if (pairRec && pairRec.lockedUntil > now) {
      const reason = pairRec.reason || 'PAIR_BRUTE_FORCE';
      this.cacheLock(pairKey, pairRec.lockedUntil, reason);
      return this.buildBlockedDecision(pairRec.lockedUntil, reason);
    }

    if (acctRec && acctRec.lockedUntil > now) {
      // Anti-Lockout-DoS: if an external botnet locks an account from random IPs,
      // allow the legitimate account owner from a previously trusted IP (as long as that IP itself hasn't failed).
      let isOwnerTrustedIp = false;
      if (email) {
        try {
          isOwnerTrustedIp = await IpApprovalService.isIpTrustedForEmail(email, ip);
        } catch {
          isOwnerTrustedIp = false;
        }
      }
      if (!isOwnerTrustedIp) {
        const reason = acctRec.reason || 'DISTRIBUTED_BRUTE_FORCE';
        return this.buildBlockedDecision(acctRec.lockedUntil, reason);
      }
    }

    return { allowed: true };
  }

  /**
   * Records a failed login/token attempt across IP, (IP + Email), and Account scopes,
   * applying escalating lockouts for brute-force, credential stuffing, and password spraying.
   */
  public static async recordFailure(
    rawIp: string,
    rawEmail?: string,
    kind: 'INVALID_CREDENTIALS' | 'UNAUTHORIZED_USER' | 'TOKEN_REJECTED' = 'INVALID_CREDENTIALS'
  ): Promise<PreLoginDecision> {
    const now = Date.now();
    const ip = this.normalizeIp(rawIp);
    const email = this.normalizeEmail(rawEmail);

    const ipKey = this.ipDocId(ip);
    const pairKey = email ? this.pairDocId(ip, email) : '';
    const acctKey = email ? this.acctDocId(email) : '';

    const [prevIp, prevPair, prevAcct] = await Promise.all([
      this.readFreshRecord(ipKey),
      pairKey ? this.readFreshRecord(pairKey) : Promise.resolve(null),
      acctKey ? this.readFreshRecord(acctKey) : Promise.resolve(null),
    ]);

    // --- A. IP-level brute force + password spraying detection ---
    const ipWindowExpired = !prevIp || now - prevIp.windowStartAt > IP_WINDOW_MS;
    const ipStrikeDecay = !prevIp || now - prevIp.lastAttemptAt > STRIKE_DECAY_MS;
    const ipFails = (ipWindowExpired ? 0 : prevIp.failCount) + 1;
    let ipStrikes = ipStrikeDecay ? 0 : prevIp?.strikeCount || 0;

    const distinctSet = new Set<string>(ipWindowExpired ? [] : prevIp?.distinctEmails || []);
    if (email) {
      distinctSet.add(email);
    }
    const distinctEmails = Array.from(distinctSet).slice(0, 20);

    let ipLockedUntil = prevIp && prevIp.lockedUntil > now ? prevIp.lockedUntil : 0;
    let ipReason = prevIp?.reason || 'IP_BRUTE_FORCE';

    const isSpraying = distinctEmails.length >= 3;
    const isUnknownProbing = kind === 'UNAUTHORIZED_USER' && ipFails >= 4;

    if (isSpraying) {
      ipStrikes = Math.max(ipStrikes + 1, distinctEmails.length >= 6 ? 3 : 2);
      const lockDur = distinctEmails.length >= 6 || ipStrikes >= 3 ? LOCK_24H_MS : LOCK_1H_MS;
      ipLockedUntil = Math.max(ipLockedUntil, now + lockDur);
      ipReason = 'PASSWORD_SPRAY';
    } else if (ipFails >= 18) {
      ipStrikes = Math.max(ipStrikes + 1, 3);
      ipLockedUntil = Math.max(ipLockedUntil, now + LOCK_24H_MS);
      ipReason = 'BOT_FLOOD';
    } else if (ipFails >= 10) {
      ipStrikes = Math.max(ipStrikes + 1, 2);
      ipLockedUntil = Math.max(ipLockedUntil, now + LOCK_1H_MS);
      ipReason = 'IP_BRUTE_FORCE';
    } else if (ipFails >= 5 || isUnknownProbing) {
      ipStrikes += 1;
      const lockDur = ipStrikes >= 3 ? LOCK_24H_MS : ipStrikes === 2 ? LOCK_1H_MS : LOCK_15M_MS;
      ipLockedUntil = Math.max(ipLockedUntil, now + lockDur);
      ipReason = isUnknownProbing ? 'ACCOUNT_ENUMERATION' : 'IP_BRUTE_FORCE';
    }

    const nextIpRec: LoginSecurityRecord = {
      id: ipKey,
      auditType: 'LOGIN_SECURITY',
      scope: 'IP',
      target: ip,
      ip,
      failCount: ipFails,
      strikeCount: ipStrikes,
      windowStartAt: ipWindowExpired ? now : prevIp!.windowStartAt,
      lastAttemptAt: now,
      lockedUntil: ipLockedUntil,
      reason: ipLockedUntil > now ? ipReason : undefined,
      distinctEmails,
      updatedAt: new Date(now).toISOString(),
    };

    const writes: Promise<void>[] = [this.saveRecord(nextIpRec)];
    if (ipLockedUntil > now) {
      this.cacheLock(ipKey, ipLockedUntil, ipReason);
    }

    // --- B. (IP + Email) pair tracking ---
    let pairLockedUntil = 0;
    let pairReason = 'PAIR_BRUTE_FORCE';
    if (email && pairKey) {
      const pairWindowExpired = !prevPair || now - prevPair.windowStartAt > PAIR_WINDOW_MS;
      const pairStrikeDecay = !prevPair || now - prevPair.lastAttemptAt > STRIKE_DECAY_MS;
      const pairFails = (pairWindowExpired ? 0 : prevPair.failCount) + 1;
      let pairStrikes = pairStrikeDecay ? 0 : prevPair?.strikeCount || 0;
      pairLockedUntil = prevPair && prevPair.lockedUntil > now ? prevPair.lockedUntil : 0;

      if (pairFails >= 5) {
        pairStrikes += 1;
        const lockDur = pairStrikes >= 3 ? LOCK_24H_MS : pairStrikes === 2 ? LOCK_1H_MS : LOCK_15M_MS;
        pairLockedUntil = Math.max(pairLockedUntil, now + lockDur);
      }

      const nextPairRec: LoginSecurityRecord = {
        id: pairKey,
        auditType: 'LOGIN_SECURITY',
        scope: 'PAIR',
        target: `${ip} | ${email}`,
        ip,
        email,
        failCount: pairFails,
        strikeCount: pairStrikes,
        windowStartAt: pairWindowExpired ? now : prevPair!.windowStartAt,
        lastAttemptAt: now,
        lockedUntil: pairLockedUntil,
        reason: pairLockedUntil > now ? pairReason : undefined,
        updatedAt: new Date(now).toISOString(),
      };
      writes.push(this.saveRecord(nextPairRec));
      if (pairLockedUntil > now) {
        this.cacheLock(pairKey, pairLockedUntil, pairReason);
      }
    }

    // --- C. Per-Account untrusted distributed brute-force shield ---
    let acctLockedUntil = 0;
    let acctReason = 'DISTRIBUTED_BRUTE_FORCE';
    if (email && acctKey) {
      const acctWindowExpired = !prevAcct || now - prevAcct.windowStartAt > ACCOUNT_WINDOW_MS;
      const acctStrikeDecay = !prevAcct || now - prevAcct.lastAttemptAt > STRIKE_DECAY_MS;
      const acctFails = (acctWindowExpired ? 0 : prevAcct.failCount) + 1;
      let acctStrikes = acctStrikeDecay ? 0 : prevAcct?.strikeCount || 0;
      acctLockedUntil = prevAcct && prevAcct.lockedUntil > now ? prevAcct.lockedUntil : 0;

      if (acctFails >= 20) {
        acctStrikes = Math.max(acctStrikes + 1, 3);
        acctLockedUntil = Math.max(acctLockedUntil, now + LOCK_24H_MS);
      } else if (acctFails >= 12) {
        acctStrikes = Math.max(acctStrikes + 1, 2);
        acctLockedUntil = Math.max(acctLockedUntil, now + LOCK_2H_MS);
      } else if (acctFails >= 6) {
        acctStrikes += 1;
        acctLockedUntil = Math.max(acctLockedUntil, now + LOCK_30M_MS);
      }

      const nextAcctRec: LoginSecurityRecord = {
        id: acctKey,
        auditType: 'LOGIN_SECURITY',
        scope: 'ACCOUNT',
        target: email,
        email,
        failCount: acctFails,
        strikeCount: acctStrikes,
        windowStartAt: acctWindowExpired ? now : prevAcct!.windowStartAt,
        lastAttemptAt: now,
        lockedUntil: acctLockedUntil,
        reason: acctLockedUntil > now ? acctReason : undefined,
        updatedAt: new Date(now).toISOString(),
      };
      writes.push(this.saveRecord(nextAcctRec));
    }

    await Promise.all(writes);

    const effectiveLock = Math.max(ipLockedUntil, pairLockedUntil);
    if (effectiveLock > now) {
      return this.buildBlockedDecision(
        effectiveLock,
        ipLockedUntil >= pairLockedUntil ? ipReason : pairReason
      );
    }
    if (acctLockedUntil > now) {
      let isOwnerTrusted = false;
      try {
        isOwnerTrusted = email ? await IpApprovalService.isIpTrustedForEmail(email, ip) : false;
      } catch {
        isOwnerTrusted = false;
      }
      if (!isOwnerTrusted) {
        return this.buildBlockedDecision(acctLockedUntil, acctReason);
      }
    }

    return { allowed: true };
  }

  /**
   * Resets failure counters cleanly after a legitimate verified login.
   */
  public static async recordSuccess(rawIp: string, rawEmail: string): Promise<void> {
    const ip = this.normalizeIp(rawIp);
    const email = this.normalizeEmail(rawEmail);
    const ipKey = this.ipDocId(ip);
    const pairKey = this.pairDocId(ip, email);

    this.localLockCache.delete(ipKey);
    this.localLockCache.delete(pairKey);

    if (!FirestoreService.isConfigured(SEC_COMPANY)) return;
    await Promise.all([
      FirestoreService.deleteRecord(SEC_COMPANY, SEC_COLLECTION, ipKey).catch(() => {}),
      FirestoreService.deleteRecord(SEC_COMPANY, SEC_COLLECTION, pairKey).catch(() => {}),
    ]);
  }

  /**
   * Enforces distributed rate limits on Forgot Password requests (prevents reset email flooding & enumeration).
   */
  public static async checkAndRecordForgotPassword(rawIp: string, rawEmail: string): Promise<PreLoginDecision> {
    const now = Date.now();
    const ip = this.normalizeIp(rawIp);
    const email = this.normalizeEmail(rawEmail);
    const ipKey = this.resetIpDocId(ip);
    const acctKey = this.resetAcctDocId(email);

    const [prevIp, prevAcct] = await Promise.all([
      this.readFreshRecord(ipKey),
      this.readFreshRecord(acctKey),
    ]);

    const ipWindowExpired = !prevIp || now - prevIp.windowStartAt > RESET_IP_WINDOW_MS;
    const ipCount = (ipWindowExpired ? 0 : prevIp.failCount) + 1;
    if (ipCount > RESET_IP_MAX) {
      const retryUntil = prevIp!.windowStartAt + RESET_IP_WINDOW_MS;
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((retryUntil - now) / 1000)),
        lockedUntil: retryUntil,
        reason: 'RESET_IP_FLOOD',
        message: 'Too many password reset requests from this network. Please wait before trying again.',
      };
    }

    const acctWindowExpired = !prevAcct || now - prevAcct.windowStartAt > RESET_ACCT_WINDOW_MS;
    const acctCount = (acctWindowExpired ? 0 : prevAcct.failCount) + 1;
    if (acctCount > RESET_ACCT_MAX) {
      const retryUntil = prevAcct!.windowStartAt + RESET_ACCT_WINDOW_MS;
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((retryUntil - now) / 1000)),
        lockedUntil: retryUntil,
        reason: 'RESET_ACCOUNT_FLOOD',
        message: 'A password reset link was recently requested for this account. Please wait before trying again.',
      };
    }

    await Promise.all([
      this.saveRecord({
        id: ipKey,
        auditType: 'LOGIN_SECURITY',
        scope: 'RESET_IP',
        target: ip,
        ip,
        failCount: ipCount,
        strikeCount: 0,
        windowStartAt: ipWindowExpired ? now : prevIp!.windowStartAt,
        lastAttemptAt: now,
        lockedUntil: 0,
        updatedAt: new Date(now).toISOString(),
      }),
      this.saveRecord({
        id: acctKey,
        auditType: 'LOGIN_SECURITY',
        scope: 'RESET_ACCOUNT',
        target: email,
        email,
        failCount: acctCount,
        strikeCount: 0,
        windowStartAt: acctWindowExpired ? now : prevAcct!.windowStartAt,
        lastAttemptAt: now,
        lockedUntil: 0,
        updatedAt: new Date(now).toISOString(),
      }),
    ]);

    return { allowed: true };
  }

  /**
   * Lists active locks and recent suspicious activity for Admin Audit panel.
   */
  public static async listSecurityLimits(): Promise<{
    limits: LoginSecurityRecord[];
    activeLockCount: number;
  }> {
    if (!FirestoreService.isConfigured(SEC_COMPANY)) {
      return { limits: [], activeLockCount: 0 };
    }
    const records = await FirestoreService.getRecords(SEC_COMPANY, SEC_COLLECTION);
    const now = Date.now();
    const cutoff = now - STRIKE_DECAY_MS;
    const limits: LoginSecurityRecord[] = [];

    for (const [docId, data] of Object.entries(records)) {
      if (!data) continue;
      if (data.auditType === 'LOGIN_SECURITY' || docId.startsWith('SECLIMIT-')) {
        const rec = data as LoginSecurityRecord;
        if ((rec.lockedUntil && rec.lockedUntil > now) || (rec.lastAttemptAt && rec.lastAttemptAt >= cutoff)) {
          limits.push(rec);
        }
      }
    }

    limits.sort((a, b) => {
      const aActive = a.lockedUntil > now ? 1 : 0;
      const bActive = b.lockedUntil > now ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0);
    });

    const activeLockCount = limits.filter((l) => l.lockedUntil > now).length;
    return { limits, activeLockCount };
  }

  /**
   * Admin manual unlock for a locked IP, account, or specific SECLIMIT document ID.
   */
  public static async unlockLimit(id: string): Promise<boolean> {
    if (!id || !id.startsWith('SECLIMIT-')) {
      throw new Error('Invalid security limit ID.');
    }
    this.localLockCache.delete(id);
    if (!FirestoreService.isConfigured(SEC_COMPANY)) return true;
    await FirestoreService.deleteRecord(SEC_COMPANY, SEC_COLLECTION, id);
    return true;
  }
}
