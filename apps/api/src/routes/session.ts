import { requireAdmin } from '../middleware/auth.js';
import { Router, Request, Response } from 'express';
import fs from 'fs';
import { chromium } from 'playwright';
import { config } from '../config.js';
import { runCanaryCheck } from '../scraper/canary.js';

export const sessionRouter = Router();

// GET /api/session/status - Check whether Instagram session is authenticated & active
sessionRouter.get('/status', async (req: Request, res: Response) => {
  try {
    const profileDir = config.playwrightProfileDir;
    if (!fs.existsSync(profileDir)) {
      return res.json({
        authenticated: false,
        reason: 'Chromium profile directory does not exist yet',
        cookieNames: [],
      });
    }

    const browser = await chromium.launchPersistentContext(profileDir, {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--password-store=basic'],
    });

    try {
      const cookies = await browser.cookies('https://www.instagram.com');
      const cookieNames = cookies.map((c) => c.name);
      const hasSession = cookieNames.includes('sessionid');
      const hasDsUserId = cookieNames.includes('ds_user_id');

      if (!hasSession || !hasDsUserId) {
        await browser.close();
        return res.json({
          authenticated: false,
          hasSession,
          hasDsUserId,
          reason: 'Missing sessionid or ds_user_id cookies',
          cookieNames,
        });
      }

      await browser.close();
      return res.json({
        authenticated: true,
        hasSession: true,
        hasDsUserId: true,
        cookieNames: cookieNames.sort(),
        timestamp: new Date().toISOString(),
      });
    } catch (innerErr: any) {
      await browser.close().catch(() => {});
      return res.json({
        authenticated: false,
        reason: innerErr.message,
        cookieNames: [],
      });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/session/canary - Run pre-flight extraction canary on 3 known posts
// The canary launches a real browser scrape: admin only.
sessionRouter.get('/canary', requireAdmin, async (req: Request, res: Response) => {
  try {
    const canaryResult = await runCanaryCheck();
    return res.json(canaryResult);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
