import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, verifyAdminSession } from '@/lib/admin-session';

const isAdminApiRoute = createRouteMatcher([
  '/api/admin(.*)',
]);

// Public routes accessible without signing in
const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/login(.*)',
  '/signup(.*)',
  '/admin(.*)',
  '/api(.*)',
]);

export default clerkMiddleware(async (auth, req) => {
  // Enforce FR-06: administrative routes need a valid signed admin session (see lib/admin-session.ts).
  if (isAdminApiRoute(req) && !(await verifyAdminSession(req.cookies.get(ADMIN_COOKIE)?.value))) {
    return NextResponse.json(
      { error: 'Forbidden: Administrator privileges required (FR-06)', status: 403 },
      { status: 403 }
    );
  }

  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
