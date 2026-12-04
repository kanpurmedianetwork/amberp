import { Router, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';

export const authRouter = Router();

authRouter.post('/verify', async (req: Request, res: Response) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'Missing idToken in request body.' });
    }
    const result = await AuthService.verifyGoogleToken(idToken);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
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
authRouter.post('/login-as', async (req: Request, res: Response) => {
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

authRouter.get('/users', authMiddleware, requireRole(['ADMIN']), (_req: AuthenticatedRequest, res: Response) => {
  res.json({ users: AuthService.listAuthorizedUsers() });
});
