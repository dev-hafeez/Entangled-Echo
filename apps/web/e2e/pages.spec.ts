import { expect, test, type Page } from '@playwright/test';
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright';
import { hasTestUser, testUser } from './env';

/** Fails the test on uncaught page errors and on API responses with a 5xx status. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500) problems.push(`${r.status()} ${r.url()}`);
  });
  return problems;
}

test.describe('public pages', () => {
  for (const route of ['/', '/sign-in', '/sign-up', '/admin']) {
    test(`${route} renders without errors`, async ({ page }) => {
      const problems = watch(page);
      const res = await page.goto(route);
      expect(res?.status()).toBeLessThan(400);
      await page.waitForLoadState('load');
      await page.waitForTimeout(2500); // let client-side data calls finish (Clerk keeps a connection open, so no networkidle)
      expect(problems).toEqual([]);
    });
  }

  test('signed-in pages redirect anonymous visitors to sign-in', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/sign-in/);
  });
});

test.describe('signed-in pages', () => {
  test.skip(!hasTestUser, 'Set E2E_CLERK_USER_EMAIL and E2E_CLERK_USER_PASSWORD to run');

  test.beforeEach(async ({ page }) => {
    await setupClerkTestingToken({ page });
    await page.goto('/');
    await clerk.signIn({
      page,
      signInParams: { strategy: 'password', identifier: testUser.email, password: testUser.password },
    });
  });

  for (const route of ['/dashboard', '/recommendations', '/chat', '/calendar', '/drafts', '/notifications', '/settings']) {
    test(`${route} loads without errors`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(route);
      await page.waitForLoadState('load');
      await page.waitForTimeout(2500); // let client-side data calls finish (Clerk keeps a connection open, so no networkidle)
      await expect(page).not.toHaveURL(/sign-in/);
      await expect(page.locator('body')).not.toContainText(/Application error|Unhandled Runtime Error/i);
      expect(problems).toEqual([]);
    });
  }

  test("another user's account is refused by the API", async ({ page }) => {
    // 'cristiano' is in the seed data but not linked to the test user.
    await page.goto('/dashboard');
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    const status = await page.evaluate(async (api) => {
      const token = await (window as any).Clerk?.session?.getToken();
      const r = await fetch(`${api}/api/accounts/cristiano/posts`, { headers: { Authorization: `Bearer ${token}` } });
      return r.status;
    }, apiBase);
    expect(status).toBe(403);
  });
});
