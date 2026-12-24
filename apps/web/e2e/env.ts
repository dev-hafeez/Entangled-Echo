import fs from 'fs';
import path from 'path';

// Playwright doesn't load Next's env files; read apps/web/.env.local for the Clerk keys and test user.
const envFile = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

export const testUser = {
  email: process.env.E2E_CLERK_USER_EMAIL || '',
  password: process.env.E2E_CLERK_USER_PASSWORD || '',
};
export const hasTestUser = Boolean(testUser.email && testUser.password);
