import { Router, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { IpApprovalService } from '../services/ip-approval.service';
import { LoginSecurityService } from '../services/login-security.service';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  authBurstLimiter,
  authRateLimiter,
  forgotPasswordRateLimiter,
  recheckApprovalLimiter,
} from '../middleware/rate-limit.middleware';

export const authRouter = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function enforceFailureFloor(startTimeMs: number): Promise<void> {
  const minDurationMs = 260 + Math.floor(Math.random() * 140);
  const elapsed = Date.now() - startTimeMs;
  if (elapsed < minDurationMs) {
    await new Promise((r) => setTimeout(r, minDurationMs - elapsed));
  }
}

/**
 * Primary hardened Email + Password login endpoint.
 * Enforces L1 burst limits, persistent distributed IP/pair/account lockouts,
 * password spraying defense, constant timing floor, and IP approval gate.
 */
authRouter.post('/login', authBurstLimiter, authRateLimiter, async (req: Request, res: Response) => {
  const startedAt = Date.now();
  const ip = AuditService.getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 300);

  const rawEmail = req.body?.email;
  const rawPassword = req.body?.password;

  if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
    await enforceFailureFloor(startedAt);
    return res.status(400).json({ error: 'Valid work email and password are required.' });
  }

  const email = rawEmail.toLowerCase().trim();
  const password = rawPassword;

  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email) || !password || password.length > 128) {
    await LoginSecurityService.recordFailure(ip, email, 'INVALID_CREDENTIALS').catch(() => {});
    await enforceFailureFloor(startedAt);
    return res.status(400).json({ error: 'Valid work email and password are required.' });
  }

  try {
    // 1. Check distributed locks BEFORE invoking Firebase Auth
    const preCheck = await LoginSecurityService.checkPreLogin(ip, email);
    if (!preCheck.allowed) {
      if (preCheck.retryAfterSec) {
        res.setHeader('Retry-After', String(preCheck.retryAfterSec));
      }
      AuditService.recordLogin({
        user: { email, name: 'Locked Login Attempt', role: 'VIEWER', allowedCompanies: [] },
        ip,
        userAgent,
        status: 'BLOCKED',
      }).catch(() => {});
      await enforceFailureFloor(startedAt);
      return res.status(429).json({
        error: preCheck.message || 'Too many login attempts. Please wait before trying again.',
        retryAfterSec: preCheck.retryAfterSec || 900,
        lockReason: preCheck.reason,
      });
    }

    // 2. Authenticate credentials & allowlist
    const result = await AuthService.verifyEmailPassword(email, password);

    // 3. Credentials valid -> reset failure counters for this (IP, email)
    await LoginSecurityService.recordSuccess(ip, result.user.email).catch(() => {});

    // 4. Evaluate IP approval policy
    const ipCheck = await IpApprovalService.evaluateLoginIp(result.user, ip, userAgent);
    if (!ipCheck.allowed) {
      AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'BLOCKED' }).catch(() => {});
      const pendingApprovalToken = AuthService.signPendingApprovalToken(result.user.email, ip);
      return res.status(403).json({
        approvalRequired: true,
        approvalId: ipCheck.approval.id,
        status: ipCheck.approval.status,
        requestedIp: ipCheck.approval.requestedIp,
        knownIps: ipCheck.approval.knownIps,
        email: result.user.email,
        name: result.user.name,
        pendingApprovalToken,
        error:
          ipCheck.approval.status === 'REJECTED'
            ? 'Access from this session was declined by the administrator.'
            : 'Workspace verification required. Waiting for administrator approval.',
      });
    }

    await AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'SUCCESS' });
    return res.json({
      ...result,
      expiresInSec: AuthService.SESSION_INACTIVITY_SECONDS,
    });
  } catch (err: any) {
    const failureKind = err?.failureKind === 'UNAUTHORIZED_USER' ? 'UNAUTHORIZED_USER' : 'INVALID_CREDENTIALS';
    const lockDecision = await LoginSecurityService.recordFailure(ip, email, failureKind).catch(() => ({
      allowed: true as const,
      retryAfterSec: undefined as number | undefined,
      message: undefined as string | undefined,
      reason: undefined as string | undefined,
    }));

    AuditService.recordLogin({
      user: { email: email || 'unknown@login', name: 'Failed Login', role: 'VIEWER', allowedCompanies: [] },
      ip,
      userAgent,
      status: 'FAILED',
    }).catch(() => {});

    await enforceFailureFloor(startedAt);

    if (!lockDecision.allowed) {
      if (lockDecision.retryAfterSec) {
        res.setHeader('Retry-After', String(lockDecision.retryAfterSec));
      }
      return res.status(429).json({
        error: lockDecision.message || 'Too many failed login attempts. Access is temporarily locked.',
        retryAfterSec: lockDecision.retryAfterSec || 900,
        lockReason: lockDecision.reason,
      });
    }

    const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 401;
    return res.status(statusCode).json({
      error:
        statusCode === 401
          ? 'Invalid email or password. Please verify your credentials.'
          : err?.message || 'Unable to sign in. Please try again.',
    });
  }
});

/**
 * Re-checks whether an admin-pending IP approval request has been approved using a scoped token.
 */
authRouter.post('/recheck-approval', recheckApprovalLimiter, async (req: Request, res: Response) => {
  const ip = AuditService.getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 300);

  try {
    const { pendingApprovalToken } = req.body || {};
    if (!pendingApprovalToken || typeof pendingApprovalToken !== 'string') {
      return res.status(400).json({ error: 'Missing pendingApprovalToken.' });
    }

    const claims = AuthService.verifyPendingApprovalToken(pendingApprovalToken);
    const preCheck = await LoginSecurityService.checkPreLogin(ip, claims.email);
    if (!preCheck.allowed) {
      if (preCheck.retryAfterSec) res.setHeader('Retry-After', String(preCheck.retryAfterSec));
      return res.status(429).json({
        error: preCheck.message || 'Too many verification attempts.',
        retryAfterSec: preCheck.retryAfterSec || 900,
      });
    }

    const user = await AuthService.resolveAuthorizedProfile(claims.email);
    const ipCheck = await IpApprovalService.evaluateLoginIp(user, ip, userAgent);
    if (!ipCheck.allowed) {
      return res.status(403).json({
        approvalRequired: true,
        approvalId: ipCheck.approval.id,
        status: ipCheck.approval.status,
        requestedIp: ipCheck.approval.requestedIp,
        knownIps: ipCheck.approval.knownIps,
        email: user.email,
        name: user.name,
        pendingApprovalToken,
        error:
          ipCheck.approval.status === 'REJECTED'
            ? 'Access from this session was declined by the administrator.'
            : 'Workspace verification required. Waiting for administrator approval.',
      });
    }

    await AuditService.recordLogin({ user, ip, userAgent, status: 'SUCCESS' });
    const token = AuthService.signSessionToken(user);
    return res.json({
      token,
      user,
      expiresInSec: AuthService.SESSION_INACTIVITY_SECONDS,
    });
  } catch (err: any) {
    return res.status(401).json({ error: err?.message || 'Verification expired. Please sign in again.' });
  }
});

/**
 * Rate-limited Forgot Password endpoint (prevents email enumeration & reset flooding).
 */
authRouter.post('/forgot-password', authBurstLimiter, forgotPasswordRateLimiter, async (req: Request, res: Response) => {
  const startedAt = Date.now();
  const ip = AuditService.getClientIp(req);
  const rawEmail = req.body?.email;

  if (typeof rawEmail !== 'string' || !EMAIL_PATTERN.test(rawEmail.trim()) || rawEmail.trim().length > 254) {
    await enforceFailureFloor(startedAt);
    return res.status(400).json({ error: 'Please enter a valid work email address.' });
  }

  const email = rawEmail.toLowerCase().trim();
  try {
    const quota = await LoginSecurityService.checkAndRecordForgotPassword(ip, email);
    if (!quota.allowed) {
      if (quota.retryAfterSec) res.setHeader('Retry-After', String(quota.retryAfterSec));
      await enforceFailureFloor(startedAt);
      return res.status(429).json({
        error: quota.message || 'Too many password reset requests. Please try again later.',
        retryAfterSec: quota.retryAfterSec || 900,
      });
    }

    await AuthService.sendPasswordReset(email);
    await enforceFailureFloor(startedAt);
    return res.json({
      ok: true,
      message: 'If an authorized workspace account matches this email, a password reset link has been sent.',
    });
  } catch (err: any) {
    await enforceFailureFloor(startedAt);
    return res.status(429).json({
      error: err?.message || 'Unable to process password reset request right now.',
    });
  }
});

/**
 * Hardened ID-token verification endpoint (for Google OAuth / existing Firebase sessions).
 */
authRouter.post('/verify', authBurstLimiter, authRateLimiter, async (req: Request, res: Response) => {
  const startedAt = Date.now();
  const ip = AuditService.getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 300);

  try {
    const preCheck = await LoginSecurityService.checkPreLogin(ip);
    if (!preCheck.allowed) {
      if (preCheck.retryAfterSec) res.setHeader('Retry-After', String(preCheck.retryAfterSec));
      await enforceFailureFloor(startedAt);
      return res.status(429).json({
        error: preCheck.message || 'Too many authentication attempts. Please try again later.',
        retryAfterSec: preCheck.retryAfterSec || 900,
      });
    }

    const { idToken } = req.body || {};
    if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
      await LoginSecurityService.recordFailure(ip, undefined, 'TOKEN_REJECTED').catch(() => {});
      await enforceFailureFloor(startedAt);
      return res.status(400).json({ error: 'Missing or invalid idToken in request body.' });
    }

    const result = await AuthService.verifyGoogleToken(idToken);
    await LoginSecurityService.recordSuccess(ip, result.user.email).catch(() => {});

    const ipCheck = await IpApprovalService.evaluateLoginIp(result.user, ip, userAgent);
    if (!ipCheck.allowed) {
      AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'BLOCKED' }).catch(() => {});
      const pendingApprovalToken = AuthService.signPendingApprovalToken(result.user.email, ip);
      return res.status(403).json({
        approvalRequired: true,
        approvalId: ipCheck.approval.id,
        status: ipCheck.approval.status,
        requestedIp: ipCheck.approval.requestedIp,
        knownIps: ipCheck.approval.knownIps,
        email: result.user.email,
        name: result.user.name,
        pendingApprovalToken,
        error:
          ipCheck.approval.status === 'REJECTED'
            ? 'Access from this session was declined by the administrator.'
            : 'Workspace verification required. Waiting for administrator approval.',
      });
    }

    await AuditService.recordLogin({ user: result.user, ip, userAgent, status: 'SUCCESS' });
    return res.json({
      ...result,
      expiresInSec: AuthService.SESSION_INACTIVITY_SECONDS,
    });
  } catch (err: any) {
    const lockDecision = await LoginSecurityService.recordFailure(ip, undefined, 'TOKEN_REJECTED').catch(() => ({
      allowed: true as const,
      retryAfterSec: undefined as number | undefined,
      message: undefined as string | undefined,
    }));
    AuditService.recordLogin({
      user: { email: 'unknown@login', name: 'Unknown', role: 'VIEWER', allowedCompanies: [] },
      ip,
      userAgent,
      status: 'FAILED',
    }).catch(() => {});

    await enforceFailureFloor(startedAt);
    if (!lockDecision.allowed) {
      if (lockDecision.retryAfterSec) res.setHeader('Retry-After', String(lockDecision.retryAfterSec));
      return res.status(429).json({
        error: lockDecision.message || 'Too many failed verification attempts.',
        retryAfterSec: lockDecision.retryAfterSec || 900,
      });
    }
    return res.status(401).json({ error: err.message || 'Authentication failed.' });
  }
});

// Passwordless login is permanently disabled in hardened mode.
authRouter.post('/login-as', authBurstLimiter, authRateLimiter, async (req: Request, res: Response) => {
  const ip = AuditService.getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 300);
  await LoginSecurityService.recordFailure(ip, String(req.body?.email || ''), 'UNAUTHORIZED_USER').catch(() => {});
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
    const userAgent = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 300);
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

authRouter.post('/keepalive', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const freshToken = AuthService.signSessionToken(user);
    res.json({
      token: freshToken,
      user,
      expiresInSec: AuthService.SESSION_INACTIVITY_SECONDS,
    });
  } catch (err: any) {
    res.status(401).json({ error: err?.message || 'Unable to renew session.' });
  }
});

authRouter.post('/logout', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      await AuthService.revokeSessionToken(token);
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

authRouter.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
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
