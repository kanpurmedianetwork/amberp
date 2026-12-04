import https from 'https';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { UserProfile } from '../types';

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
  /**
   * Resolves an email against the server allowlist and returns the canonical UserProfile.
   */
  public static resolveAuthorizedProfile(
    email: string,
    fallbackName?: string,
    picture?: string
  ): UserProfile {
    const normalized = String(email || '').toLowerCase().trim();
    const authorized = config.authorizedUsers.find(
      (u) => u.email.toLowerCase().trim() === normalized
    );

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
   * Issues a short-lived signed ERP session JWT for a cryptographically verified profile.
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
      { algorithm: 'HS256', expiresIn: '7d' }
    );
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

    const profile = this.resolveAuthorizedProfile(claims.email, claims.name, claims.picture);
    const token = this.signSessionToken(profile);
    return { token, user: profile };
  }

  /**
   * Cryptographically validates an application session JWT or Firebase ID token
   * and re-hydrates role and company permissions from the live allowlist.
   */
  public static async verifySessionToken(token: string): Promise<UserProfile> {
    if (!token || typeof token !== 'string') {
      throw new Error('Missing authentication token.');
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;
      if (decoded && decoded.email) {
        return this.resolveAuthorizedProfile(String(decoded.email));
      }
    } catch {
      // Not an app-signed HS256 JWT; verify cryptographically as Firebase ID token below
    }

    try {
      const claims = await verifyFirebaseIdToken(token);
      return this.resolveAuthorizedProfile(claims.email, claims.name, claims.picture);
    } catch {
      throw new Error('Invalid or expired authentication session.');
    }
  }

  public static listAuthorizedUsers() {
    return config.authorizedUsers.map((u) => ({
      email: u.email,
      name: u.name,
      role: u.role,
      allowedCompanies: [...u.allowedCompanies],
    }));
  }
}
