import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MAX_AGE_S,
  adminConfigured,
  checkAdminPassword,
  createAdminSession,
  verifyAdminSession,
} from '@/lib/admin-session';

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: await verifyAdminSession(req.cookies.get(ADMIN_COOKIE)?.value),
    configured: adminConfigured(),
  });
}

export async function POST(req: NextRequest) {
  if (!adminConfigured()) {
    return NextResponse.json({ error: 'Admin access is disabled: set ADMIN_PASSWORD in .env' }, { status: 503 });
  }
  const { password } = await req.json().catch(() => ({}));
  if (!(await checkAdminPassword(password))) {
    // Slow down guessing a little.
    await new Promise((r) => setTimeout(r, 500));
    return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
  }

  const token = await createAdminSession();
  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_COOKIE, token!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE_S,
  });
  return res;
}
