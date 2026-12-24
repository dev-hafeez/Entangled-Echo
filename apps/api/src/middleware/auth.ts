import crypto from 'crypto';
import { verifyToken } from '@clerk/backend';
import { NextFunction, Request, RequestHandler, Response } from 'express';

// ---------------------------------------------------------------------------
// Admin session: an HMAC-signed, expiring token in an HttpOnly cookie set by the
// web app's /api/auth/login route. Same format is verified in apps/web/src/lib/admin-session.ts.
//   token = "<expiresAtMs>.<hex HMAC-SHA256(secret, 'admin:' + expiresAtMs)>"
// ---------------------------------------------------------------------------

export const ADMIN_COOKIE = 'admin_session';

/** ADMIN_SESSION_SECRET if set, else derived from ADMIN_PASSWORD. Null = admin disabled. */
export function adminSessionSecret(): string | null {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  return crypto.createHash('sha256').update(`entangled-echo-admin-session:${password}`).digest('hex');
}

export function verifyAdminSession(token: string | undefined): boolean {
  const secret = adminSessionSecret();
  if (!secret || !token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  const expected = crypto.createHmac('sha256', secret).update(`admin:${exp}`).digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Request identity, resolved once per request (app-level, never rejects).
// res.locals.authenticatedUserId: Clerk user id, or 'admin' for the admin session
// res.locals.isAdmin: true only for a valid admin session
// ---------------------------------------------------------------------------

export const authenticate: RequestHandler = async (req, res, next) => {
  res.locals.isAdmin = verifyAdminSession(readCookie(req, ADMIN_COOKIE));
  // Bearer header from fetch calls; Clerk's __session cookie covers plain links (CSV export).
  const bearer = (req.header('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  const token = bearer || readCookie(req, '__session');
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (token && secretKey) {
    try {
      const verified = await verifyToken(token, { secretKey });
      if (verified.sub) res.locals.authenticatedUserId = verified.sub;
    } catch {
      // invalid or expired token: treated as anonymous
    }
  }
  if (!res.locals.authenticatedUserId && res.locals.isAdmin) {
    res.locals.authenticatedUserId = 'admin';
  }
  next();
};

/** Signed-in Clerk user or admin session. */
export const requireUser: RequestHandler = (req, res, next) => {
  if (res.locals.authenticatedUserId) return next();
  return res.status(401).json({ error: 'Authentication required' });
};

/** Admin session only. */
export const requireAdmin: RequestHandler = (req, res, next) => {
  if (res.locals.isAdmin) return next();
  return res.status(403).json({ error: 'Forbidden: Administrator privileges required (FR-06)', status: 403 });
};

/** Reads (GET/HEAD) need a user; anything that changes state needs the admin session. */
export const adminUnlessRead: RequestHandler = (req, res, next) =>
  req.method === 'GET' || req.method === 'HEAD' ? requireUser(req, res, next) : requireAdmin(req, res, next);

/** Admin session or a request from this machine (for a local cron hitting /internal/tick). */
export function requireAdminOrLocal(req: Request, res: Response, next: NextFunction) {
  const ip = req.socket.remoteAddress || '';
  const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  if (res.locals.isAdmin || (local && !req.headers['x-forwarded-for'])) return next();
  return res.status(403).json({ error: 'Forbidden' });
}
