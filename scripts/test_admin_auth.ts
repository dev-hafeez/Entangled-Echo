import http from 'http';
import app from '../apps/api/src/index.js';
import { ADMIN_COOKIE, signAdminSession } from './lib/admin-session.js';

async function run() {
  console.log('================================================================');
  console.log('   FR-06: Role-Based Access Control (403 on Admin Routes) Test  ');
  console.log('================================================================\n');

  // Start express app on ephemeral port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Test 1: GET /api/admin/status without credentials -> 403 Forbidden
    console.log('Test 1: Requesting /api/admin/status without credentials...');
    const res1 = await fetch(`${baseUrl}/api/admin/status`);
    console.log(`  HTTP Status: ${res1.status} (expected 403)`);
    const body1 = await res1.json();
    console.log('  Response body:', body1);
    if (res1.status !== 403) {
      throw new Error(`Expected HTTP 403, got ${res1.status}`);
    }
    console.log('  [PASS] Unauthenticated request correctly rejected with 403 Forbidden.\n');

    // Test 2: legacy forgeable cookie and password headers are no longer accepted
    console.log('Test 2: Requesting /api/admin/queue with forged cookie / password header...');
    for (const headers of [
      { cookie: 'admin_auth=true' },
      { 'x-admin-password': process.env.ADMIN_PASSWORD || 'admin123' },
      { cookie: `admin_session=${Date.now() + 60_000}.deadbeef` },
    ]) {
      const r = await fetch(`${baseUrl}/api/admin/queue`, { headers });
      if (r.status !== 403) throw new Error(`Expected 403 for ${JSON.stringify(headers)}, got ${r.status}`);
    }
    console.log('  [PASS] Forged cookies and raw password headers rejected with 403.\n');

    // Test 3: expired signed session -> 403
    console.log('Test 3: Requesting /api/admin/status with an expired signed session...');
    const res3 = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { cookie: `${ADMIN_COOKIE}=${signAdminSession(-1000)}` },
    });
    if (res3.status !== 403) throw new Error(`Expected 403 for expired session, got ${res3.status}`);
    console.log('  [PASS] Expired session rejected with 403.\n');

    // Test 4: valid signed session -> 200
    console.log('Test 4: Requesting /api/admin/status and /queue with a valid signed session...');
    const cookie = `${ADMIN_COOKIE}=${signAdminSession()}`;
    const res4 = await fetch(`${baseUrl}/api/admin/status`, { headers: { cookie } });
    const body4 = await res4.json();
    if (res4.status !== 200 || !body4.admin) throw new Error(`Expected HTTP 200 with admin=true, got ${res4.status}`);
    const res5 = await fetch(`${baseUrl}/api/admin/queue`, { headers: { cookie } });
    const body5 = await res5.json();
    if (res5.status !== 200 || !body5.summary) throw new Error(`Expected HTTP 200 with queue summary, got ${res5.status}`);
    console.log('  [PASS] Valid signed admin session accepted with 200 OK.\n');

    // Test 5: user routes need a signed-in user, destructive account/job routes need admin
    console.log('Test 5: Non-admin access to user and destructive routes...');
    const anon = await fetch(`${baseUrl}/api/accounts`);
    if (anon.status !== 401) throw new Error(`Expected 401 for anonymous /api/accounts, got ${anon.status}`);
    const del = await fetch(`${baseUrl}/api/jobs/some-job/cancel`, { method: 'POST' });
    if (del.status !== 403) throw new Error(`Expected 403 for anonymous job cancel, got ${del.status}`);
    console.log('  [PASS] Anonymous user routes 401, destructive routes 403.\n');

    console.log('================================================================');
    console.log('   FR-06 VERIFICATION COMPLETE: ALL 5 ROLE-ACCESS TESTS PASSED   ');
    console.log('================================================================');
    process.exit(0);
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('FR-06 test failed:', err);
  process.exit(1);
});
