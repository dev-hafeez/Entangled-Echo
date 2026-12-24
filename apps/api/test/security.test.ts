import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { sanitizeAndValidateHandle } from '../src/lib/security.js';
import { verifyAdminSession } from '../src/middleware/auth.js';
import { recentTurns } from '../src/routes/vision.js';

describe('sanitizeAndValidateHandle', () => {
  it('accepts real handles', () => {
    assert.equal(sanitizeAndValidateHandle('@Virat.Kohli'), 'virat.kohli');
    assert.equal(sanitizeAndValidateHandle('anjalisharma06_'), 'anjalisharma06_');
  });

  it('rejects anything that could escape a storage directory', () => {
    for (const bad of ['.', '..', '../etc', 'a/b', 'a\\b', '%2e%2e', '.hidden', '', 'x'.repeat(31), 42]) {
      assert.throws(() => sanitizeAndValidateHandle(bad), String(bad));
    }
  });
});

describe('verifyAdminSession', () => {
  process.env.ADMIN_SESSION_SECRET = 'unit-test-secret';
  const sign = (exp: number, secret = 'unit-test-secret') =>
    `${exp}.${crypto.createHmac('sha256', secret).update(`admin:${exp}`).digest('hex')}`;

  it('accepts a valid, unexpired token', () => {
    assert.ok(verifyAdminSession(sign(Date.now() + 60_000)));
  });

  it('rejects expired, forged, malformed and legacy tokens', () => {
    assert.ok(!verifyAdminSession(sign(Date.now() - 1)));
    assert.ok(!verifyAdminSession(sign(Date.now() + 60_000, 'other-secret')));
    assert.ok(!verifyAdminSession(`${Date.now() + 60_000}.abc`));
    assert.ok(!verifyAdminSession('true'));
    assert.ok(!verifyAdminSession(undefined));
  });
});

describe('recentTurns', () => {
  it('keeps the last turns and never starts on an assistant turn', () => {
    const msgs = Array.from({ length: 13 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', i }));
    const r = recentTurns(msgs);
    assert.ok(r.length <= 10);
    assert.equal(r[0].role, 'user');
    assert.equal(r.at(-1)!.i, 12);
  });
});
