import { NextResponse } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/admin-session';

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete(ADMIN_COOKIE);
  res.cookies.delete('admin_auth'); // legacy unsigned cookie
  return res;
}
