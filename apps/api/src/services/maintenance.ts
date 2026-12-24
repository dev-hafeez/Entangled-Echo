import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { readJsonSafe, withFileLock, writeJsonAtomic } from '../lib/atomic-file.js';
import { localJobQueue } from '../lib/local-queue.js';
import { logger as rootLogger } from '../lib/logger.js';

/**
 * Background upkeep so the models don't go stale:
 *  - weekly re-scrape of the handles listed in AUTO_RESCRAPE_HANDLES (opt-in; off when empty)
 *  - daily snapshot backup of storage/ and models when BACKUP_DIR is set
 *  - weekly global retrain when there is post data newer than the latest global model
 *    (on by default; AUTO_RETRAIN=false turns it off)
 * Checked once an hour; state lives in storage/maintenance.json.
 */

const logger = rootLogger.child({ name: 'maintenance' });

const DAY_MS = 24 * 60 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 60 * 1000;

interface MaintenanceState {
  last_backup_at?: string;
  last_backup_result?: string;
  last_rescrape_at?: string;
  last_retrain_attempt_at?: string;
  last_retrain_result?: string;
}

const statePath = () => path.join(config.localStorageDir, 'maintenance.json');
const intervalDays = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

function latestGlobalTrainedAt(): number {
  const models = readJsonSafe<any[]>(path.join(config.localStorageDir, 'models.json'), []);
  return models
    .filter((m) => m?.model_type === 'global')
    .reduce((max, m) => Math.max(max, Date.parse(m.trained_at || '') || 0), 0);
}

/** Newest modification time among post files (one stat per creator file). */
function newestPostDataAt(): number {
  const dir = path.join(config.localStorageDir, 'posts');
  if (!fs.existsSync(dir)) return 0;
  let newest = 0;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    try {
      newest = Math.max(newest, fs.statSync(path.join(dir, name)).mtimeMs);
    } catch {
      // file removed while scanning
    }
  }
  return newest;
}

async function updateState(patch: MaintenanceState) {
  await withFileLock(statePath(), async () => {
    writeJsonAtomic(statePath(), { ...readJsonSafe<MaintenanceState>(statePath(), {}), ...patch });
  });
}

export function rescrapeHandles(): string[] {
  return (process.env.AUTO_RESCRAPE_HANDLES || '')
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^@/, ''))
    .filter((h) => /^[a-z0-9._]{1,30}$/.test(h));
}

async function maybeRescrape(state: MaintenanceState, now: number) {
  const handles = rescrapeHandles();
  if (!handles.length) return;
  const due = now - (Date.parse(state.last_rescrape_at || '') || 0) >= intervalDays('AUTO_RESCRAPE_DAYS', 7) * DAY_MS;
  if (!due) return;
  const jobs = localJobQueue.enqueue(
    handles.map((h) => ({ target_type: 'handle' as const, target_input: h, normalized_handle: h, max_posts: 36 }))
  );
  await updateState({ last_rescrape_at: new Date(now).toISOString() });
  logger.info({ count: jobs.length }, 'Scheduled weekly re-scrape enqueued');
}

async function maybeRetrain(state: MaintenanceState, now: number) {
  if (process.env.AUTO_RETRAIN === 'false') return;
  const trainedAt = latestGlobalTrainedAt();
  const stale = now - trainedAt >= intervalDays('AUTO_RETRAIN_DAYS', 7) * DAY_MS;
  const hasNewData = newestPostDataAt() > trainedAt;
  // Don't hammer a failing ML service: at most one attempt per day.
  const recentlyTried = now - (Date.parse(state.last_retrain_attempt_at || '') || 0) < DAY_MS;
  if (!stale || !hasNewData || recentlyTried) return;

  await updateState({ last_retrain_attempt_at: new Date(now).toISOString() });
  try {
    const res = await fetch(`${config.mlServiceUrl}/train/global`, { method: 'POST' });
    const data: any = await res.json().catch(() => ({}));
    const result = res.ok ? `trained ${data.version || ''}`.trim() : `failed: HTTP ${res.status}`;
    await updateState({ last_retrain_result: result });
    logger.info({ result }, 'Scheduled global retrain finished');
  } catch (err: any) {
    await updateState({ last_retrain_result: `failed: ${err.message}` });
    logger.warn({ err: err.message }, 'Scheduled global retrain could not reach the ML service');
  }
}

/** Daily snapshot via scripts/backup.sh when BACKUP_DIR is set (see README "Backups"). */
async function maybeBackup(state: MaintenanceState, now: number) {
  if (!process.env.BACKUP_DIR) return;
  if (now - (Date.parse(state.last_backup_at || '') || 0) < intervalDays('BACKUP_EVERY_DAYS', 1) * DAY_MS) return;
  await updateState({ last_backup_at: new Date(now).toISOString() });
  const script = path.join(config.projectRoot, 'scripts', 'backup.sh');
  const result = await new Promise<string>((resolve) => {
    execFile('bash', [script], { timeout: 60 * 60 * 1000, env: process.env }, (err, stdout, stderr) =>
      resolve(err ? `failed: ${(stderr || err.message).trim().slice(-300)}` : stdout.trim().split('\n').pop() || 'ok'),
    );
  });
  await updateState({ last_backup_result: result });
  logger.info({ result }, 'Scheduled backup finished');
}

export async function runMaintenance(now = Date.now()) {
  const state = readJsonSafe<MaintenanceState>(statePath(), {});
  await maybeBackup(state, now);
  await maybeRescrape(state, now);
  await maybeRetrain(state, now);
}

export function startMaintenance(): () => void {
  const run = () => runMaintenance().catch((err) => logger.warn({ err }, 'Maintenance check failed'));
  // First check a few minutes after boot so startup stays fast.
  const first = setTimeout(run, 5 * 60 * 1000);
  const timer = setInterval(run, CHECK_EVERY_MS);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
