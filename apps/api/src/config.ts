import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from root, then app-specific development env files.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../apps/web/.env.local') });
dotenv.config(); // fallback to local directory

const projectRoot = path.resolve(__dirname, '../../..');

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  apiUrl: process.env.API_URL || 'http://localhost:4000',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://localhost:8001',
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
  ollamaVisionModel: process.env.OLLAMA_VISION_MODEL || 'qwen2.5vl:3b',
  projectRoot,
  localStorageDir: process.env.LOCAL_STORAGE_DIR
    ? path.resolve(projectRoot, process.env.LOCAL_STORAGE_DIR)
    : path.resolve(projectRoot, 'storage'),
  playwrightHeadless: process.env.PLAYWRIGHT_HEADLESS !== 'false',
  playwrightProfileDir: path.resolve(
    projectRoot,
    process.env.PLAYWRIGHT_PROFILE_DIR || '.chromium-profile'
  ),
  dataMode: process.env.DATA_MODE || 'seed',
};
