import { config } from '../config';
import { FirestoreService } from './firestore.service';
import { CompanyEntity, UserRole } from '../types';

export interface ManagedUserAccess {
  email: string;
  name: string;
  role: UserRole;
  allowedCompanies: CompanyEntity[];
  isPrimaryAdmin?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const VALID_ROLES: UserRole[] = ['ADMIN', 'SALES', 'OPERATIONS', 'VIEWER'];
const PRIMARY_ADMIN_EMAIL = 'mohit@ambicaengineers.in';

export class UserAccessService {
  private static toEmailKey(email: string): string {
    return email.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
  }

  private static getDocId(email: string): string {
    return `USERACCESS-${this.toEmailKey(email)}`;
  }

  private static normalizeCompanies(raw: unknown): CompanyEntity[] {
    if (!Array.isArray(raw)) return ['AMBICA_ENGINEERS'];
    const filtered = raw.filter(
      (c): c is CompanyEntity => c === 'AMBICA_ENGINEERS' || c === 'AMBICA_PANELS'
    );
    return filtered.length > 0 ? Array.from(new Set(filtered)) : ['AMBICA_ENGINEERS'];
  }

  /**
   * Lists all authorized employees merged with live Cloud Firestore access-level overrides.
   */
  public static async listUsers(): Promise<ManagedUserAccess[]> {
    let records: Record<string, any> = {};
    try {
      records = await FirestoreService.getRecords('AMBICA_ENGINEERS', 'docLogs');
    } catch {
      records = {};
    }

    const overrides = new Map<string, any>();
    for (const [docId, data] of Object.entries(records)) {
      if (!data) continue;
      if (data.auditType === 'USER_ACCESS' || docId.startsWith('USERACCESS-')) {
        if (data.email) {
          overrides.set(String(data.email).toLowerCase().trim(), data);
        }
      }
    }

    return config.authorizedUsers.map((base) => {
      const email = base.email.toLowerCase().trim();
      const ov = overrides.get(email);
      const isPrimaryAdmin = email === PRIMARY_ADMIN_EMAIL;

      const effectiveRole: UserRole =
        !isPrimaryAdmin && ov && VALID_ROLES.includes(ov.role) ? ov.role : base.role;
      const effectiveCompanies: CompanyEntity[] = isPrimaryAdmin
        ? ['AMBICA_ENGINEERS', 'AMBICA_PANELS']
        : ov && Array.isArray(ov.allowedCompanies)
        ? this.normalizeCompanies(ov.allowedCompanies)
        : [...base.allowedCompanies];

      return {
        email: base.email,
        name: ov?.name && typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim() : base.name,
        role: effectiveRole,
        allowedCompanies: effectiveCompanies,
        isPrimaryAdmin,
        updatedAt: ov?.updatedAt,
        updatedBy: ov?.updatedBy,
      };
    });
  }

  public static async getEffectiveUser(email: string): Promise<ManagedUserAccess | null> {
    const normalized = String(email || '').toLowerCase().trim();
    if (!normalized) return null;

    const base = config.authorizedUsers.find((u) => u.email.toLowerCase().trim() === normalized);
    if (!base) {
      return null;
    }

    const isPrimaryAdmin = normalized === PRIMARY_ADMIN_EMAIL;
    let ov: any = null;
    if (!isPrimaryAdmin) {
      try {
        ov = await FirestoreService.getRecord('AMBICA_ENGINEERS', 'docLogs', this.getDocId(base.email));
      } catch {
        ov = null;
      }
    }

    return {
      email: base.email,
      name: ov?.name && typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim() : base.name,
      role: !isPrimaryAdmin && ov && VALID_ROLES.includes(ov.role) ? ov.role : base.role,
      allowedCompanies: isPrimaryAdmin
        ? ['AMBICA_ENGINEERS', 'AMBICA_PANELS']
        : ov && Array.isArray(ov.allowedCompanies)
        ? this.normalizeCompanies(ov.allowedCompanies)
        : [...base.allowedCompanies],
      isPrimaryAdmin,
      updatedAt: ov?.updatedAt,
      updatedBy: ov?.updatedBy,
    };
  }

  public static async updateUserAccess(
    targetEmail: string,
    updates: {
      role?: UserRole;
      allowedCompanies?: CompanyEntity[];
      name?: string;
    },
    adminEmail: string
  ): Promise<ManagedUserAccess> {
    const normalizedTarget = String(targetEmail || '').toLowerCase().trim();
    const baseUser = config.authorizedUsers.find(
      (u) => u.email.toLowerCase().trim() === normalizedTarget
    );
    if (!baseUser) {
      throw new Error(`Account "${targetEmail}" is not in the authorized employee directory.`);
    }

    const normalizedAdmin = String(adminEmail || '').toLowerCase().trim();
    if (normalizedTarget === PRIMARY_ADMIN_EMAIL) {
      throw new Error('Primary executive admin access (mohit@ambicaengineers.in) cannot be downgraded.');
    }

    const current = (await this.getEffectiveUser(normalizedTarget)) || {
      email: baseUser.email,
      name: baseUser.name,
      role: baseUser.role,
      allowedCompanies: [...baseUser.allowedCompanies],
    };

    const nextRole = updates.role ? (String(updates.role).toUpperCase().trim() as UserRole) : current.role;
    if (!VALID_ROLES.includes(nextRole)) {
      throw new Error(`Invalid role "${updates.role}". Allowed: ${VALID_ROLES.join(', ')}`);
    }

    if (normalizedTarget === normalizedAdmin && nextRole !== 'ADMIN') {
      throw new Error('You cannot remove your own ADMIN role.');
    }

    const nextCompanies = updates.allowedCompanies
      ? this.normalizeCompanies(updates.allowedCompanies)
      : [...current.allowedCompanies];

    const nextName =
      updates.name !== undefined && updates.name.trim() ? updates.name.trim() : current.name;

    const saved: ManagedUserAccess = {
      email: baseUser.email,
      name: nextName,
      role: nextRole,
      allowedCompanies: nextCompanies,
      isPrimaryAdmin: false,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };

    await FirestoreService.syncRecord('AMBICA_ENGINEERS', 'docLogs', this.getDocId(baseUser.email), {
      ...saved,
      auditType: 'USER_ACCESS',
    });

    return saved;
  }
}
