import crypto from 'crypto';
import https from 'https';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserProfile } from '../types';
import { UserAccessService } from './user-access.service';
import { FirestoreService } from './firestore.service';

const oauthClient = new OAuth2Client(config.googleClientId);
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function fetchFirebaseCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return Promise.resolve(cachedCerts);
  }

  return new Promise((resolve, reject) => {
    https
      .get(FIREBASE_CERTS_URL, (res) => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`Failed to fetch Firebase public keys (HTTP ${res.statusCode}).`));
          res.resume();
          return;
        }

        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body) as Record<string, string>;
            const cacheControl = String(res.headers['cache-control'] || '');
            const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
            const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
            cachedCerts = parsed;
            certsExpiresAt = Date.now() + maxAgeSec * 1000;
            resolve(parsed);
          } catch (err) {
            reject(err);
          }
        });
      })
      .on('error', reject);
  });
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ email: string; name?: string; picture?: string }> {
  const projectId = config.firebaseProjects.AMBICA_ENGINEERS.projectId || 'erp0120';
  const unverified = jwt.decode(idToken, { complete: true }) as {
    header?: { kid?: string; alg?: string };
    payload?: any;
  } | null;

  const kid = unverified?.header?.kid;
  if (!kid || unverified?.header?.alg !== 'RS256') {
    throw new Error('Invalid Firebase ID token format or algorithm.');
  }

  let certs = await fetchFirebaseCerts();
  if (!certs[kid]) {
    certsExpiresAt = 0;
    certs = await fetchFirebaseCerts();
  }

  const cert = certs[kid];
  if (!cert) {
    throw new Error('Firebase signing key not recognized.');
  }

  const verified = jwt.verify(idToken, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  }) as jwt.JwtPayload;

  if (!verified.sub || !verified.email) {
    throw new Error('Firebase token is missing required user claims.');
  }

  return {
    email: String(verified.email).toLowerCase().trim(),
    name: verified.name ? String(verified.name) : undefined,
    picture: verified.picture ? String(verified.picture) : undefined,
  };
}

export class AuthService {
  public static readonly SESSION_INACTIVITY_SECONDS = 180;
  private static readonly REVOKED_DOC_ID = 'SECREVOKE-INDEX';
  private static localRevokedJtis = new Map<string, number>();
  private static revokedCacheLoadedAt = 0;

  /**
   * Resolves an email against the live employee directory + Firestore overrides and returns canonical UserProfile.
   */
  public static async resolveAuthorizedProfile(
    email: string,
    fallbackName?: string,
    picture?: string
  ): Promise<UserProfile> {
    const normalized = String(email || '').toLowerCase().trim();
    const authorized = await UserAccessService.getEffectiveUser(normalized);

    if (!authorized) {
      throw new Error(`Unauthorized: Account ${normalized || '(unknown)'} is not permitted to access Ambica ERP.`);
    }

    return {
      email: authorized.email,
      name: authorized.name || fallbackName || normalized.split('@')[0],
      role: authorized.role,
      allowedCompanies: [...authorized.allowedCompanies],
      ...(picture ? { picture } : {}),
    };
  }

  /**
   * Issues a short-lived signed ERP session JWT (180s sliding inactivity window).
   */
  public static signSessionToken(profile: UserProfile): string {
    return jwt.sign(
      {
        email: profile.email,
        name: profile.name,
        role: profile.role,
        allowedCompanies: profile.allowedCompanies,
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: this.SESSION_INACTIVITY_SECONDS,
        jwtid: crypto.randomUUID(),
      }
    );
  }

  private static async isTokenRevoked(jti?: string): Promise<boolean> {
    if (!jti) return false;
    const now = Date.now();
    const localExp = this.localRevokedJtis.get(jti);
    if (localExp && localExp > now) return true;
    if (localExp && localExp <= now) this.localRevokedJtis.delete(jti);

    // Refresh shared revocation index at most once every 5s across active traffic
    if (FirestoreService.isConfigured('AMBICA_ENGINEERS') && now - this.revokedCacheLoadedAt > 5000) {
      this.revokedCacheLoadedAt = now;
      try {
        const rec = await FirestoreService.getRecord('AMBICA_ENGINEERS', 'docLogs', this.REVOKED_DOC_ID, true);
        if (rec && rec.jtis && typeof rec.jtis === 'object') {
          for (const [id, expMs] of Object.entries(rec.jtis)) {
            const expNum = Number(expMs);
            if (expNum > now) {
              this.localRevokedJtis.set(id, expNum);
            }
          }
        }
      } catch {}
    }

    const refreshedExp = this.localRevokedJtis.get(jti);
    return Boolean(refreshedExp && refreshedExp > now);
  }

  /**
   * Immediately revokes an active session JWT on logout / inactivity termination.
   */
  public static async revokeSessionToken(token: string): Promise<void> {
    if (!token || typeof token !== 'string') return;
    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;
      const jti = decoded?.jti;
      const expMs = decoded?.exp ? decoded.exp * 1000 : Date.now() + this.SESSION_INACTIVITY_SECONDS * 1000;
      if (!jti || expMs <= Date.now()) return;

      const now = Date.now();
      this.localRevokedJtis.set(jti, expMs);
      for (const [id, exp] of this.localRevokedJtis.entries()) {
        if (exp <= now) this.localRevokedJtis.delete(id);
      }

      if (FirestoreService.isConfigured('AMBICA_ENGINEERS')) {
        const jtisObj: Record<string, number> = {};
        for (const [id, exp] of this.localRevokedJtis.entries()) {
          if (exp > now) jtisObj[id] = exp;
        }
        await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', this.REVOKED_DOC_ID, {
          id: this.REVOKED_DOC_ID,
          auditType: 'SESSION_REVOCATION',
          jtis: jtisObj,
          updatedAt: new Date(now).toISOString(),
        }).catch(() => {});
      }
    } catch {
      // Already expired or invalid
    }
  }

  /**
   * Cryptographically verifies a Google OAuth ID token or Firebase ID token from login,
   * checks the employee allowlist, and issues an application session JWT.
   */
  public static async verifyGoogleToken(idToken: string): Promise<{ token: string; user: UserProfile }> {
    if (!idToken || typeof idToken !== 'string' || !idToken.includes('.')) {
      throw new Error('A valid signed authentication token is required.');
    }

    let claims: { email: string; name?: string; picture?: string } | null = null;

    if (config.googleClientId) {
      try {
        const ticket = await oauthClient.verifyIdToken({
          idToken,
          audience: config.googleClientId,
        });
        const payload = ticket.getPayload();
        if (payload && payload.email) {
          claims = {
            email: payload.email.toLowerCase().trim(),
            name: payload.name || payload.email,
            picture: payload.picture || '',
          };
        }
      } catch {
        // Fall through to Firebase RS256 verification
      }
    }

    if (!claims) {
      claims = await verifyFirebaseIdToken(idToken);
    }

    const profile = await this.resolveAuthorizedProfile(claims.email, claims.name, claims.picture);
    const token = this.signSessionToken(profile);
    return { token, user: profile };
  }

  /**
   * Cryptographically validates an ERP 180s inactivity-scoped session JWT,
   * checks server-side revocation, and re-hydrates role/company permissions.
   */
  public static async verifySessionToken(token: string): Promise<UserProfile> {
    if (!token || typeof token !== 'string') {
      throw new Error('Missing authentication token.');
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;
      if (!decoded || !decoded.email || decoded.purpose === 'ip_approval_recheck') {
        throw new Error('Invalid authentication session.');
      }
      if (await this.isTokenRevoked(decoded.jti)) {
        throw new Error('Session has been terminated. Please sign in again.');
      }
      return await this.resolveAuthorizedProfile(String(decoded.email));
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        throw new Error('Session terminated after 180 seconds of inactivity. Please sign in again.');
      }
      throw new Error(err?.message || 'Invalid or expired authentication session.');
    }
  }

  private static getFirebaseWebApiKey(): string {
    return (
      config.firebaseProjects.AMBICA_ENGINEERS.apiKey ||
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
      ''
    ).trim();
  }

  private static postIdentityToolkit(endpoint: string, payload: Record<string, any>): Promise<any> {
    const apiKey = this.getFirebaseWebApiKey();
    if (!apiKey) {
      return Promise.reject(new Error('Authentication provider API key is not configured on server.'));
    }

    const bodyStr = JSON.stringify(payload);
    return new Promise((resolve, reject) => {
      const req = https.request(
        `https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyStr),
          },
          timeout: 10000,
        },
        (res) => {
          let raw = '';
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            try {
              const parsed = JSON.parse(raw || '{}');
              if (res.statusCode && res.statusCode >= 400) {
                const fbCode = String(parsed?.error?.message || 'AUTH_FAILED');
                const err: any = new Error(fbCode);
                err.firebaseCode = fbCode;
                return reject(err);
              }
              resolve(parsed);
            } catch (parseErr) {
              reject(parseErr);
            }
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error('Authentication request timed out.'));
      });
      req.on('error', reject);
      req.write(bodyStr);
      req.end();
    });
  }

  /**
   * Server-side Email + Password verification against Firebase Auth + ERP employee allowlist.
   * Never leaks whether an account exists (returns uniform credential errors).
   */
  public static async verifyEmailPassword(
    email: string,
    password: string
  ): Promise<{ token: string; user: UserProfile }> {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    const authorized = await UserAccessService.getEffectiveUser(normalizedEmail);
    if (!authorized) {
      const err: any = new Error('Invalid email or password. Please verify your credentials.');
      err.failureKind = 'UNAUTHORIZED_USER';
      err.statusCode = 401;
      throw err;
    }

    try {
      await this.postIdentityToolkit('accounts:signInWithPassword', {
        email: normalizedEmail,
        password,
        returnSecureToken: true,
      });
    } catch (fbErr: any) {
      const code = String(fbErr?.firebaseCode || fbErr?.message || '');
      if (code.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        const rateErr: any = new Error('Too many failed sign-in attempts. Please wait a few minutes before trying again.');
        rateErr.failureKind = 'INVALID_CREDENTIALS';
        rateErr.statusCode = 429;
        throw rateErr;
      }
      if (code.includes('USER_DISABLED')) {
        const disabledErr: any = new Error('This workspace account is currently disabled. Contact administrator.');
        disabledErr.failureKind = 'INVALID_CREDENTIALS';
        disabledErr.statusCode = 403;
        throw disabledErr;
      }
      const credErr: any = new Error('Invalid email or password. Please verify your credentials.');
      credErr.failureKind = 'INVALID_CREDENTIALS';
      credErr.statusCode = 401;
      throw credErr;
    }

    const profile: UserProfile = {
      email: authorized.email,
      name: authorized.name || normalizedEmail.split('@')[0],
      role: authorized.role,
      allowedCompanies: [...authorized.allowedCompanies],
    };
    const token = this.signSessionToken(profile);
    return { token, user: profile };
  }

  /**
   * Sends a Firebase password reset email ONLY if the email belongs to an authorized employee.
   * Silently no-ops for non-allowlisted emails to prevent enumeration & reset spam.
   */
  public static async sendPasswordReset(email: string): Promise<void> {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    const authorized = await UserAccessService.getEffectiveUser(normalizedEmail);
    if (!authorized) {
      return;
    }

    try {
      await this.postIdentityToolkit('accounts:sendOobCode', {
        requestType: 'PASSWORD_RESET',
        email: normalizedEmail,
      });
    } catch (fbErr: any) {
      const code = String(fbErr?.firebaseCode || '');
      // Suppress EMAIL_NOT_FOUND / USER_NOT_FOUND so non-registered addresses are never leaked
      if (code.includes('EMAIL_NOT_FOUND') || code.includes('USER_NOT_FOUND')) {
        return;
      }
      if (code.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        throw new Error('Too many password reset attempts. Please try again later.');
      }
      throw new Error('Unable to process password reset request right now.');
    }
  }

  /**
   * Short-lived scoped token solely for polling /auth/recheck-approval after valid credential check.
   */
  public static signPendingApprovalToken(email: string, requestedIp: string): string {
    return jwt.sign(
      {
        purpose: 'ip_approval_recheck',
        email: email.toLowerCase().trim(),
        requestedIp,
      },
      config.jwtSecret,
      { algorithm: 'HS256', expiresIn: '30m' }
    );
  }

  public static verifyPendingApprovalToken(token: string): { email: string; requestedIp: string } {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    if (!decoded || decoded.purpose !== 'ip_approval_recheck' || !decoded.email) {
      throw new Error('Invalid or expired approval verification token. Please sign in again.');
    }
    return {
      email: String(decoded.email).toLowerCase().trim(),
      requestedIp: String(decoded.requestedIp || ''),
    };
  }

  public static async listAuthorizedUsers() {
    return UserAccessService.listUsers();
  }
}
