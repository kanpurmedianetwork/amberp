import { Router, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { IpApprovalService } from '../services/ip-approval.service';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import { authRateLimiter } from '../middleware/rate-limit.middleware';

export const authRouter = Router();

authRouter.post('/verify', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'Missing idToken in request body.' });
    }
    const result = await AuthService.verifyGoogleToken(idToken);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';

    const ipCheck = await IpApprovalService.evaluateLoginIp(result.user, ip, userAgent);
    if (!ipCheck.allowed) {
      AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'BLOCKED' }).catch(() => {});
      return res.status(403).json({
        approvalRequired: true,
        approvalId: ipCheck.approval.id,
        status: ipCheck.approval.status,
        email: result.user.email,
        name: result.user.name,
        requestedIp: ipCheck.approval.requestedIp,
        knownIps: ipCheck.approval.knownIps,
        error:
          ipCheck.approval.status === 'REJECTED'
            ? `Login from IP ${ipCheck.approval.requestedIp} was rejected by Admin (Mohit).`
            : `New IP detected (${ipCheck.approval.requestedIp}). Waiting for Mohit (Admin) approval.`,
      });
    }

    await AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'SUCCESS' });
    res.json(result);
  } catch (err: any) {
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordLogin({
      user: { email: 'unknown@login', name: 'Unknown', role: 'VIEWER', allowedCompanies: [] },
      ip,
      userAgent,
      status: 'FAILED',
    }).catch(() => {});
    res.status(401).json({ error: err.message || 'Authentication failed.' });
  }
});

// Passwordless login is permanently disabled in hardened mode.
authRouter.post('/login-as', authRateLimiter, async (req: Request, res: Response) => {
  const ip = AuditService.getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'Unknown Device';
  AuditService.recordLogin({
    user: { email: String(req.body?.email || 'unknown'), name: 'Blocked Passwordless Attempt', role: 'VIEWER', allowedCompanies: [] },
    ip,
    userAgent,
    status: 'FAILED',
  }).catch(() => {});
  res.status(403).json({
    error: 'Passwordless quick login is disabled. Please sign in with your work email and password.',
  });
});

authRouter.post('/session', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    const loginEntry = await AuditService.recordLogin({ user, ip, userAgent, status: 'SUCCESS' });
    res.json({
      ok: true,
      user,
      ip: loginEntry.ipAddress,
      ipChanged: loginEntry.ipChanged,
      previousIp: loginEntry.previousIp,
      timestamp: loginEntry.timestamp,
    });
  } catch (err: any) {
    res.status(401).json({ error: err.message || 'Session verification failed.' });
  }
});

authRouter.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  if (req.user) {
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordLogin({ user: req.user, ip, userAgent, status: 'SUCCESS' }).catch(() => {});
  }
  res.json({ user: req.user });
});

authRouter.get('/users', authMiddleware, requireRole(['ADMIN']), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const users = await AuthService.listAuthorizedUsers();
    res.json({ users });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load employee directory.' });
  }
});
