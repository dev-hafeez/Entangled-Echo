import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../apps/api/node_modules/playwright');
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.resolve(
  projectRoot,
  process.env.PLAYWRIGHT_PROFILE_DIR || '.instagram-session'
);
const prompt = createInterface({ input: stdin, output: stdout });

let context;

try {
  context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--password-store=basic'],
  });

  const page = context.pages()[0] || await context.newPage();
  await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded' });

  console.log('Log in manually in the browser window. Do not share your password or cookies.');
  while (true) {
    await prompt.question('Finish login or any security prompts, then press Enter here to check again. ');
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const cookies = await context.cookies('https://www.instagram.com');
    const hasSession = cookies.some((cookie) => cookie.name === 'sessionid' && cookie.value);
    const hasUserId = cookies.some((cookie) => cookie.name === 'ds_user_id' && cookie.value);

    console.log(`Session cookie present: ${hasSession}`);
    console.log(`User ID cookie present: ${hasUserId}`);

    if (hasSession && hasUserId) {
      console.log(`Session saved in ${profileDir}`);
      break;
    }

    console.log('Cookies are not available yet. Keep the browser open, finish login, then press Enter to check again.');
  }
} finally {
  prompt.close();
  await context?.close();
}