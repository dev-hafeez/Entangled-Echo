import fs from 'fs';
import path from 'path';
import { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { readJsonSafe, writeJsonAtomic } from './atomic-file.js';
import { sanitizeAndValidateHandle } from './security.js';

/**
 * Which Instagram handles a signed-in user may work with.
 *
 * Stored in storage/user_sessions/{userId}.json:
 *   handle            the active handle (what the pages show)
 *   handles           every handle the user has linked (scraped, onboarded or connected)
 *   verified_handles  handles proven via Meta Graph API login (allowed to publish)
 *
 * Public Instagram data can be scraped by anyone, so linking is not proof of ownership.
 * It does stop one user from browsing, steering (feedback), or scheduling for every
 * other user's account, and the per-user cap stops bulk enumeration. Publishing to a
 * real account additionally needs a verified link (see scheduler.publishPost).
 */

export const MAX_LINKED_HANDLES = Number(process.env.MAX_LINKED_HANDLES) || 5;

export interface UserLinks {
  userId: string;
  handle?: string;
  handles?: string[];
  verified_handles?: string[];
  [key: string]: unknown;
}

const SAFE_USER_ID = /^[a-zA-Z0-9_-]{1,128}$/;

function userFile(userId: string): string | null {
  if (!SAFE_USER_ID.test(userId)) return null;
  return path.join(config.localStorageDir, 'user_sessions', `${userId}.json`);
}

export function readUserLinks(userId: string): UserLinks {
  const file = userFile(userId);
  const data = file ? readJsonSafe<UserLinks | null>(file, null) : null;
  return data && typeof data === 'object' ? { ...data, userId } : { userId };
}

/** Every handle the user may access (the active handle counts as linked). */
export function linkedHandles(userId: string): string[] {
  const u = readUserLinks(userId);
  const all = [...(Array.isArray(u.handles) ? u.handles : []), ...(u.handle ? [u.handle] : [])];
  return [...new Set(all.map((h) => String(h).toLowerCase()))];
}

export function isVerifiedHandle(userId: string, handle: string): boolean {
  const u = readUserLinks(userId);
  return Array.isArray(u.verified_handles) && u.verified_handles.includes(handle.toLowerCase());
}

export class LinkLimitError extends Error {
  status = 403;
}

/**
 * Link a handle to a user (idempotent). Throws LinkLimitError past the cap.
 * Writes are synchronous so concurrent requests in this process cannot interleave.
 */
export function linkHandle(
  userId: string,
  rawHandle: string,
  opts: { makeActive?: boolean; verified?: boolean; extra?: Record<string, unknown> } = {},
): UserLinks {
  const file = userFile(userId);
  if (!file) throw new Error('Invalid user id');
  const handle = sanitizeAndValidateHandle(rawHandle);
  const current = readUserLinks(userId);
  const handles = linkedHandles(userId);
  if (!handles.includes(handle)) {
    if (handles.length >= MAX_LINKED_HANDLES) {
      throw new LinkLimitError(
        `You can link at most ${MAX_LINKED_HANDLES} Instagram accounts. Remove one in Settings or ask an admin.`,
      );
    }
    handles.push(handle);
  }
  const verified = new Set(current.verified_handles || []);
  if (opts.verified) verified.add(handle);
  const next: UserLinks = {
    languagePreference: 'English',
    nicheData: null,
    ...current,
    ...(opts.extra || {}),
    userId,
    handle: opts.makeActive || !current.handle ? handle : current.handle,
    handles,
    verified_handles: [...verified],
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeJsonAtomic(file, next);
  return next;
}

export function unlinkHandle(userId: string, rawHandle: string): UserLinks {
  const file = userFile(userId);
  if (!file) throw new Error('Invalid user id');
  const handle = sanitizeAndValidateHandle(rawHandle);
  const current = readUserLinks(userId);
  const handles = linkedHandles(userId).filter((h) => h !== handle);
  const next: UserLinks = {
    ...current,
    handles,
    handle: current.handle === handle ? handles[0] || '' : current.handle,
    verified_handles: (current.verified_handles || []).filter((h) => h !== handle),
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(file, next);
  return next;
}

/** Admins see everything; users only their linked handles. */
export function canAccessHandle(res: Response, handle: string): boolean {
  if (res.locals.isAdmin) return true;
  const userId = res.locals.authenticatedUserId;
  return typeof userId === 'string' && linkedHandles(userId).includes(handle.toLowerCase());
}

/** Handles visible to this request, or null for "all" (admin). */
export function visibleHandles(res: Response): string[] | null {
  if (res.locals.isAdmin) return null;
  const userId = res.locals.authenticatedUserId;
  return typeof userId === 'string' ? linkedHandles(userId) : [];
}

/**
 * Route guard: validates the handle taken from the request and checks the user has linked it.
 * The clean handle is left in res.locals.handle.
 */
export function requireHandleAccess(pick: (req: Request) => unknown) {
  return (req: Request, res: Response, next: NextFunction) => {
    const raw = pick(req);
    if (raw === undefined || raw === null || raw === '') {
      return res.status(400).json({ error: 'handle is required' });
    }
    let handle: string;
    try {
      handle = sanitizeAndValidateHandle(raw);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
    if (!canAccessHandle(res, handle)) {
      return res.status(403).json({
        error: `@${handle} is not linked to your account. Add it from the dashboard first.`,
        code: 'HANDLE_NOT_LINKED',
      });
    }
    res.locals.handle = handle;
    next();
  };
}
