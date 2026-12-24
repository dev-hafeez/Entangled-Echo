import fs from 'fs';
import path from 'path';
import pino from 'pino';
import { config } from '../config.js';

/**
 * Pretty logs on the console plus JSON lines in logs/api.log (kept for later debugging).
 * The file is rotated once at startup when it passes 20 MB (api.log -> api.log.1).
 */
const logDir = process.env.LOG_DIR || path.join(config.projectRoot, 'logs');
const logFile = path.join(logDir, 'api.log');
const MAX_BYTES = 20 * 1024 * 1024;

fs.mkdirSync(logDir, { recursive: true });
try {
  if (fs.statSync(logFile).size > MAX_BYTES) fs.renameSync(logFile, `${logFile}.1`);
} catch {
  // no log file yet
}

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: {
    targets: [
      { target: 'pino-pretty', options: { colorize: true }, level: process.env.LOG_LEVEL || 'info' },
      { target: 'pino/file', options: { destination: logFile, mkdir: true }, level: process.env.LOG_LEVEL || 'info' },
    ],
  },
});
