import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { IpApprovalService } from '../services/ip-approval.service';
import { resolveCompanyEntity } from '../config';
import { CompanyEntity, UserProfile, UserRole } from '../types';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (req.query.token && typeof req.query.token === 'string') {
    token = req.query.token.trim();
  }

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token or token query parameter.' });
  }

  try {
    const user = await AuthService.verifySessionToken(token);
    const clientIp = AuditService.getClientIp(req);
    const ipTrusted = await IpApprovalService.isIpTrustedForRequest(user, clientIp);
    if (!ipTrusted) {
      return res.status(403).json({
        approvalRequired: true,
        requestedIp: IpApprovalService.normalizeIp(clientIp),
        error: 'Session IP address is not approved. Please sign in and wait for Admin IP approval.',
      });
    }
    req.user = user;
    next();
  } catch (err: any) {
    return res.status(401).json({ error: err.message || 'Invalid authentication token.' });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access Denied: Your role '${req.user.role}' cannot perform this action. Required: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
}

export function canUserAccessCompany(user: UserProfile | undefined, company: CompanyEntity): boolean {
  if (!user || !Array.isArray(user.allowedCompanies)) return false;
  return user.allowedCompanies.includes(company);
}

/**
 * Resolves the company filter for READ endpoints.
 * Rejects unauthorized requests for AMBICA_PANELS or ALL with 403.
 */
export function getReadCompanyScope(
  req: AuthenticatedRequest,
  res: Response,
  requested?: unknown
): CompanyEntity | 'ALL' | null {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }

  const canPanels = canUserAccessCompany(req.user, 'AMBICA_PANELS');
  const raw = requested ? String(requested).trim().toUpperCase() : '';

  if (canPanels) {
    if (!raw || raw === 'ALL') return 'ALL';
    if (raw === 'AMBICA_PANELS' || raw === 'PANELS') return 'AMBICA_PANELS';
    return 'AMBICA_ENGINEERS';
  }

  if (raw === 'AMBICA_PANELS' || raw === 'PANELS' || raw === 'ALL') {
    res.status(403).json({
      error: 'Access Denied: Your account only has access to Ambica Engineers data.',
    });
    return null;
  }

  return req.user.allowedCompanies[0] || 'AMBICA_ENGINEERS';
}

/**
 * Resolves the target company for WRITE or company-specific operations.
 * Rejects unauthorized company targets or Panels-prefixed IDs with 403.
 */
export function getWriteCompanyEntity(
  req: AuthenticatedRequest,
  res: Response,
  requestedOrId?: unknown
): CompanyEntity | null {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }

  const raw = requestedOrId ? String(requestedOrId).trim() : '';
  const target = raw ? resolveCompanyEntity(raw) : req.user.allowedCompanies[0] || 'AMBICA_ENGINEERS';

  if (!canUserAccessCompany(req.user, target)) {
    res.status(403).json({
      error: `Access Denied: Your account does not have permission for ${target}.`,
    });
    return null;
  }

  return target;
}

/**
 * Verifies that the user may access a specific entity or document identifier.
 */
export function assertCompanyAccess(
  req: AuthenticatedRequest,
  res: Response,
  entityOrIdentifier?: unknown
): boolean {
  return getWriteCompanyEntity(req, res, entityOrIdentifier) !== null;
}
