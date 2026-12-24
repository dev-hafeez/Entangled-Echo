import crypto from 'crypto';

export const ADMIN_COOKIE = 'admin_session';

// Tests sign their own admin sessions with a fixed secret (read lazily by the API at request time).
process.env.ADMIN_SESSION_SECRET = 'test-admin-session-secret';

/** Same token format as apps/web/src/lib/admin-session.ts. */
export function signAdminSession(ttlMs = 60_000): string {
  const exp = String(Date.now() + ttlMs);
  const sig = crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET!).update(`admin:${exp}`).digest('hex');
  return `${exp}.${sig}`;
}
