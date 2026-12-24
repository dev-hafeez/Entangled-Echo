import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, describe, it } from 'node:test';

// Isolated storage: must be set before the config module loads.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ee-ownership-'));
process.env.LOCAL_STORAGE_DIR = dir;
process.env.MAX_LINKED_HANDLES = '2';

let links: typeof import('../src/lib/user-links.js');
before(async () => {
  links = await import('../src/lib/user-links.js');
});

/** Minimal Express stand-ins for the guard. */
function run(guard: any, req: any, locals: Record<string, unknown>) {
  const out: { status?: number; body?: any; next: boolean; locals: Record<string, unknown> } = { next: false, locals };
  const res: any = {
    locals,
    status(code: number) {
      out.status = code;
      return { json: (b: any) => (out.body = b) };
    },
  };
  guard(req, res, () => (out.next = true));
  return out;
}

describe('user-links', () => {
  it('links, caps and unlinks handles per user', () => {
    links.linkHandle('user_a', '@Alice.Cooks');
    links.linkHandle('user_a', 'alice.cooks'); // idempotent
    links.linkHandle('user_a', 'second_acct');
    assert.deepEqual(links.linkedHandles('user_a'), ['alice.cooks', 'second_acct']);
    assert.throws(() => links.linkHandle('user_a', 'third'), links.LinkLimitError);
    links.unlinkHandle('user_a', 'alice.cooks');
    assert.deepEqual(links.linkedHandles('user_a'), ['second_acct']);
    assert.equal(links.readUserLinks('user_a').handle, 'second_acct');
  });

  it('treats the legacy single `handle` field as linked', () => {
    fs.mkdirSync(path.join(dir, 'user_sessions'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'user_sessions', 'user_old.json'), JSON.stringify({ userId: 'user_old', handle: 'legacy' }));
    assert.deepEqual(links.linkedHandles('user_old'), ['legacy']);
  });

  it('only marks Graph-verified handles as verified', () => {
    links.linkHandle('user_v', 'brand', { verified: true });
    links.linkHandle('user_v', 'other');
    assert.ok(links.isVerifiedHandle('user_v', 'brand'));
    assert.ok(!links.isVerifiedHandle('user_v', 'other'));
  });

  it('rejects unsafe user ids and handles', () => {
    assert.throws(() => links.linkHandle('../etc', 'x'));
    assert.throws(() => links.linkHandle('user_b', '..'));
  });
});

describe('requireHandleAccess', () => {
  const guard = () => links.requireHandleAccess((req: any) => req.query.handle);

  it('lets a user through for a linked handle', () => {
    links.linkHandle('user_c', 'mine');
    const r = run(guard(), { query: { handle: '@Mine' } }, { authenticatedUserId: 'user_c' });
    assert.ok(r.next);
    assert.equal(r.locals.handle, 'mine');
  });

  it("blocks another user's handle with 403", () => {
    const r = run(guard(), { query: { handle: 'mine' } }, { authenticatedUserId: 'user_d' });
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'HANDLE_NOT_LINKED');
  });

  it('lets admins access any handle', () => {
    const r = run(guard(), { query: { handle: 'anyone' } }, { authenticatedUserId: 'admin', isAdmin: true });
    assert.ok(r.next);
  });

  it('rejects missing or malformed handles with 400', () => {
    assert.equal(run(guard(), { query: {} }, { authenticatedUserId: 'user_c' }).status, 400);
    assert.equal(run(guard(), { query: { handle: '../x' } }, { authenticatedUserId: 'user_c' }).status, 400);
  });
});
