// Signed admin session (Web Crypto, so it runs in both the Edge middleware and Node routes).
// Must match apps/api/src/middleware/auth.ts:
//   token = "<expiresAtMs>.<hex HMAC-SHA256(secret, 'admin:' + expiresAtMs)>"

export const ADMIN_COOKIE = 'admin_session';
export const ADMIN_SESSION_MAX_AGE_S = 60 * 60 * 12; // 12 hours

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

/** ADMIN_SESSION_SECRET if set, else derived from ADMIN_PASSWORD. Null = admin disabled. */
async function sessionSecret(): Promise<string | null> {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(`entangled-echo-admin-session:${password}`)));
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function adminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

export async function checkAdminPassword(candidate: unknown): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD?.trim();
  if (!expected || typeof candidate !== 'string') return false;
  // Compare digests so the comparison length doesn't depend on the input.
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(candidate)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  return safeEqual(toHex(a), toHex(b));
}

export async function createAdminSession(): Promise<string | null> {
  const secret = await sessionSecret();
  if (!secret) return null;
  const exp = String(Date.now() + ADMIN_SESSION_MAX_AGE_S * 1000);
  return `${exp}.${await hmac(secret, `admin:${exp}`)}`;
}

export async function verifyAdminSession(token: string | undefined): Promise<boolean> {
  const secret = await sessionSecret();
  if (!secret || !token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(secret, `admin:${exp}`));
}
