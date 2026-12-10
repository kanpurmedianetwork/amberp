import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  collection,
  Firestore,
} from 'firebase/firestore';
import { initializeApp as initAdminApp, getApps as getAdminApps, cert, App as AdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore, Firestore as AdminFirestore } from 'firebase-admin/firestore';
import { config } from '../config';
import { CompanyEntity } from '../types';

export interface CompanyDbStatus {
  company: CompanyEntity;
  configured: boolean;
  connected: boolean;
  projectId: string | null;
  mode: 'admin' | 'client' | 'unconfigured';
  error?: string;
}

type DbHandle =
  | { kind: 'client'; db: Firestore }
  | { kind: 'admin'; db: AdminFirestore };

const COLLECTION_CACHE_TTL_MS = 10 * 1000;
const RECORD_CACHE_TTL_MS = 60 * 1000;

function getCacheTtlMs(_collectionName: string, isPointLookup = false): number {
  return isPointLookup ? RECORD_CACHE_TTL_MS : COLLECTION_CACHE_TTL_MS;
}

export class FirestoreService {
  private static handles: Partial<Record<CompanyEntity, DbHandle>> = {};
  private static initPromises: Partial<Record<CompanyEntity, Promise<DbHandle | null>>> = {};
  private static initErrors: Partial<Record<CompanyEntity, string>> = {};
  private static warnLogged: Partial<Record<CompanyEntity, boolean>> = {};

  private static collectionCache = new Map<string, { data: Record<string, any>; expiresAt: number }>();
  private static inFlightCollections = new Map<string, Promise<Record<string, any>>>();
  private static recordCache = new Map<string, { data: any; expiresAt: number }>();

  private static getCollectionKey(company: CompanyEntity, collectionName: string): string {
    return `${company}:${collectionName}`;
  }

  private static getRecordKey(company: CompanyEntity, collectionName: string, cleanId: string): string {
    return `${company}:${collectionName}:${cleanId}`;
  }

  public static invalidateCache(company: CompanyEntity, collectionName?: string): void {
    if (!collectionName) {
      for (const k of this.collectionCache.keys()) {
        if (k.startsWith(`${company}:`)) this.collectionCache.delete(k);
      }
      for (const k of this.recordCache.keys()) {
        if (k.startsWith(`${company}:`)) this.recordCache.delete(k);
      }
      return;
    }
    const colKey = this.getCollectionKey(company, collectionName);
    this.collectionCache.delete(colKey);
    this.inFlightCollections.delete(colKey);
    const recPrefix = `${colKey}:`;
    for (const k of this.recordCache.keys()) {
      if (k.startsWith(recPrefix)) this.recordCache.delete(k);
    }
  }

  public static isConfigured(company: CompanyEntity): boolean {
    const cfg = config.firebaseProjects[company];
    if (!cfg) return false;
    if (cfg.serviceAccountJson) return true;
    return Boolean(cfg.projectId && cfg.apiKey && cfg.authDomain);
  }

  private static getOrCreateAdminApp(company: CompanyEntity, saRaw: string): AdminApp {
    const appName = `admin-${company.toLowerCase()}`;
    const existing = getAdminApps().find((a) => a.name === appName);
    if (existing) return existing;

    const serviceAccount = JSON.parse(saRaw);
    return initAdminApp(
      {
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || config.firebaseProjects[company].projectId,
      },
      appName
    );
  }

  private static getOrCreateClientApp(company: CompanyEntity): FirebaseApp {
    const appName = `client-${company.toLowerCase()}`;
    const existing = getApps().find((a) => a.name === appName);
    if (existing) return existing;

    const cfg = config.firebaseProjects[company];
    return initializeApp(
      {
        apiKey: cfg.apiKey,
        authDomain: cfg.authDomain,
        projectId: cfg.projectId,
        storageBucket: cfg.storageBucket,
        messagingSenderId: cfg.messagingSenderId,
        appId: cfg.appId,
      },
      appName
    );
  }

  public static async init(company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<DbHandle | null> {
    if (this.handles[company]) return this.handles[company]!;
    if (this.initPromises[company]) return this.initPromises[company]!;

    const cfg = config.firebaseProjects[company];
    if (!this.isConfigured(company)) {
      if (!this.warnLogged[company]) {
        this.warnLogged[company] = true;
        console.warn(
          `[Firestore:${company}] Separate Firebase database not configured yet (set ${
            company === 'AMBICA_PANELS' ? 'PANELS_FIREBASE_*' : 'ENGINEERS_FIREBASE_*'
          } in backend/.env).`
        );
      }
      return null;
    }

    this.initPromises[company] = (async () => {
      try {
        if (cfg.serviceAccountJson) {
          const adminApp = this.getOrCreateAdminApp(company, cfg.serviceAccountJson);
          const db = getAdminFirestore(adminApp);
          const handle: DbHandle = { kind: 'admin', db };
          this.handles[company] = handle;
          delete this.initErrors[company];
          console.log(`[Firestore:${company}] Connected (Admin SDK) to Cloud Firestore in ${cfg.projectId}`);
          return handle;
        }

        const app = this.getOrCreateClientApp(company);
        const auth = getAuth(app);
        if (!auth.currentUser && cfg.authEmail && cfg.authPassword) {
          await signInWithEmailAndPassword(auth, cfg.authEmail, cfg.authPassword);
        }
        const db = getFirestore(app);
        const handle: DbHandle = { kind: 'client', db };
        this.handles[company] = handle;
        delete this.initErrors[company];
        console.log(`[Firestore:${company}] Connected to Cloud Firestore in ${cfg.projectId}`);
        return handle;
      } catch (err: any) {
        this.initPromises[company] = undefined;
        this.initErrors[company] = err.message || 'Initialization failed';
        console.warn(`[Firestore:${company}] Failed to initialize Firestore:`, err.message);
        return null;
      }
    })();

    return this.initPromises[company]!;
  }

  public static async getDatabaseStatus(): Promise<Record<CompanyEntity, CompanyDbStatus>> {
    const companies: CompanyEntity[] = ['AMBICA_ENGINEERS', 'AMBICA_PANELS'];
    const result = {} as Record<CompanyEntity, CompanyDbStatus>;

    await Promise.all(
      companies.map(async (company) => {
        const configured = this.isConfigured(company);
        const cfg = config.firebaseProjects[company];
        let handle: DbHandle | null = null;
        if (configured) {
          handle = await this.init(company);
        }

        result[company] = {
          company,
          configured,
          connected: Boolean(handle),
          projectId: cfg.projectId || null,
          mode: !configured ? 'unconfigured' : handle?.kind || 'unconfigured',
          error: this.initErrors[company],
        };
      })
    );

    return result;
  }

  private static requireConfiguredMessage(company: CompanyEntity): string {
    const label = company === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers';
    const prefix = company === 'AMBICA_PANELS' ? 'PANELS_FIREBASE_*' : 'ENGINEERS_FIREBASE_*';
    return `${label} separate Firebase database is not configured yet. Add ${prefix} credentials in backend/.env.`;
  }

  public static async syncRecord(
    company: CompanyEntity,
    collectionName: string,
    id: string,
    data: any
  ): Promise<void> {
    if (!this.isConfigured(company)) {
      throw new Error(this.requireConfiguredMessage(company));
    }
    const handle = await this.init(company);
    if (!handle) {
      throw new Error(this.initErrors[company] || `Database connection unavailable for ${company}.`);
    }

    const cleanId = String(id).replace(/[\/\\]/g, '_').trim();
    const sanitized = JSON.parse(
      JSON.stringify(data, (_key, value) => (value === undefined ? null : value))
    );

    if (handle.kind === 'admin') {
      await handle.db.collection(collectionName).doc(cleanId).set(sanitized, { merge: true });
    } else {
      const ref = doc(handle.db, collectionName, cleanId);
      await setDoc(ref, sanitized, { merge: true });
    }

    // Immediate cache invalidation + point record refresh
    const colKey = this.getCollectionKey(company, collectionName);
    this.collectionCache.delete(colKey);
    this.inFlightCollections.delete(colKey);
    this.recordCache.set(this.getRecordKey(company, collectionName, cleanId), {
      data: sanitized,
      expiresAt: Date.now() + getCacheTtlMs(collectionName, true),
    });
  }

  public static async getRecord(
    company: CompanyEntity,
    collectionName: string,
    id: string,
    bypassCache = false
  ): Promise<any | null> {
    const cleanId = String(id).replace(/[\/\\]/g, '_').trim();
    const recKey = this.getRecordKey(company, collectionName, cleanId);

    if (!bypassCache) {
      const colKey = this.getCollectionKey(company, collectionName);
      const cachedCol = this.collectionCache.get(colKey);
      if (cachedCol && cachedCol.expiresAt > Date.now()) {
        return cachedCol.data[cleanId] ?? null;
      }

      const cachedRec = this.recordCache.get(recKey);
      if (cachedRec && cachedRec.expiresAt > Date.now()) {
        return cachedRec.data;
      }
    }

    try {
      const handle = await this.init(company);
      if (!handle) return null;

      let value: any = null;
      if (handle.kind === 'admin') {
        const snap = await handle.db.collection(collectionName).doc(cleanId).get();
        value = snap.exists ? snap.data() : null;
      } else {
        const ref = doc(handle.db, collectionName, cleanId);
        const snap = await getDoc(ref);
        value = snap.exists() ? snap.data() : null;
      }

      // Cache both hits and confirmed null misses until TTL or local mutation
      this.recordCache.set(recKey, {
        data: value,
        expiresAt: Date.now() + getCacheTtlMs(collectionName, true),
      });
      return value;
    } catch (err: any) {
      console.warn(`[Firestore:${company}] Failed to get document ${collectionName}/${id}:`, err.message);
      return null;
    }
  }

  public static async getRecords(
    company: CompanyEntity,
    collectionName: string
  ): Promise<Record<string, any>> {
    const colKey = this.getCollectionKey(company, collectionName);
    const cached = this.collectionCache.get(colKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const existingFlight = this.inFlightCollections.get(colKey);
    if (existingFlight) {
      return existingFlight;
    }

    const loadPromise = (async () => {
      const map: Record<string, any> = {};
      try {
        const handle = await this.init(company);
        if (!handle) return map;

        if (handle.kind === 'admin') {
          const snap = await handle.db.collection(collectionName).get();
          snap.forEach((d) => {
            map[d.id] = d.data();
          });
        } else {
          const snap = await getDocs(collection(handle.db, collectionName));
          snap.forEach((d) => {
            map[d.id] = d.data();
          });
        }

        this.collectionCache.set(colKey, {
          data: map,
          expiresAt: Date.now() + getCacheTtlMs(collectionName),
        });
      } catch (err: any) {
        console.warn(`[Firestore:${company}] Failed to get records from ${collectionName}:`, err.message);
      } finally {
        this.inFlightCollections.delete(colKey);
      }
      return map;
    })();

    this.inFlightCollections.set(colKey, loadPromise);
    return loadPromise;
  }

  public static async deleteRecord(
    company: CompanyEntity,
    collectionName: string,
    id: string
  ): Promise<void> {
    const handle = await this.init(company);
    if (!handle) {
      throw new Error(this.requireConfiguredMessage(company));
    }
    const cleanId = String(id).replace(/[\/\\]/g, '_').trim();

    if (handle.kind === 'admin') {
      await handle.db.collection(collectionName).doc(cleanId).delete();
    } else {
      await deleteDoc(doc(handle.db, collectionName, cleanId));
    }

    const colKey = this.getCollectionKey(company, collectionName);
    this.collectionCache.delete(colKey);
    this.inFlightCollections.delete(colKey);
    this.recordCache.delete(this.getRecordKey(company, collectionName, cleanId));
  }

  public static async getAuditLogsFromDocLogs(company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<{
    logins: any[];
    exports: any[];
    edits: any[];
  }> {
    const result = { logins: [] as any[], exports: [] as any[], edits: [] as any[] };
    try {
      const records = await this.getRecords(company, 'docLogs');
      for (const [docId, data] of Object.entries(records)) {
        if (data.auditType === 'LOGIN' || docId.startsWith('LOG-') || data.actionType === 'LOGIN') {
          result.logins.push(data);
        } else if (data.auditType === 'EXPORT' || docId.startsWith('EXP-')) {
          result.exports.push(data);
        } else if (data.auditType === 'EDIT' || docId.startsWith('EDT-')) {
          result.edits.push(data);
        }
      }
    } catch (err: any) {
      console.warn(`[Firestore:${company}] Failed to read audit logs from docLogs:`, err.message);
    }
    return result;
  }
}
