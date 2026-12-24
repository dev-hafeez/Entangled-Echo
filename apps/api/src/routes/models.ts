import { requireHandleAccess, visibleHandles } from '../lib/user-links.js';
import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { readJsonSafe, withFileLock, writeJsonAtomic } from '../lib/atomic-file.js';
import { config } from '../config.js';
import { requireAdmin } from '../middleware/auth.js';
import { sanitizeAndValidateHandle } from '../lib/security.js';

export const modelsRouter = Router();

// GET /api/models - List all trained models
// Local model registry written by the ML service (storage/models.json, newest first).
const registryPath = () => path.join(config.localStorageDir, 'models.json');
const artifactsDir = () => path.join(config.projectRoot, 'services', 'ml', 'artifacts');

modelsRouter.get('/', (req: Request, res: Response) => {
  const visible = visibleHandles(res);
  const models = readJsonSafe<any[]>(registryPath(), []).filter(
    (m) => !visible || m.model_type !== 'personal' || visible.includes(String(m.account_handle || '').toLowerCase()),
  );
  models.sort((a, b) => String(b.trained_at || '').localeCompare(String(a.trained_at || '')));
  return res.json({ models });
});

// POST /api/models/train-global - Trigger training of global model
modelsRouter.post('/train-global', requireAdmin, async (req: Request, res: Response) => {
  try {
    const mlResponse = await fetch(`${config.mlServiceUrl}/train/global`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    const data = await mlResponse.json();
    if (!mlResponse.ok) {
      return res.status(mlResponse.status).json({
        error: data.detail || data.error || 'Failed to train global model',
      });
    }

    return res.json(data);
  } catch (err: any) {
    return res.status(502).json({
      error: `Could not reach ML service at ${config.mlServiceUrl}: ${err.message}`,
    });
  }
});

// POST /api/models/train-personal/:handle - Trigger training of personal model
modelsRouter.post('/train-personal/:handle', requireHandleAccess((req) => req.params.handle), async (req: Request, res: Response) => {
  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(req.params.handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  try {
    const mlResponse = await fetch(
      `${config.mlServiceUrl}/train/personal/${encodeURIComponent(cleanHandle)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
    );

    const data = await mlResponse.json();
    if (!mlResponse.ok) {
      return res.status(mlResponse.status).json({
        error: data.detail || data.error || `Failed to train personal model for @${cleanHandle}`,
      });
    }

    return res.json(data);
  } catch (err: any) {
    return res.status(502).json({
      error: `Could not reach ML service at ${config.mlServiceUrl}: ${err.message}`,
    });
  }
});

const predictSchema = z.object({
  handle: z.string().min(1),
  caption: z.string().default(''),
  mediaType: z.enum(['image', 'video', 'reel', 'carousel']).default('image'),
  plannedTime: z.string().optional().nullable(),
});

// POST /api/models/predict - Predict engagement rate
modelsRouter.post('/predict', requireHandleAccess((req) => req.body?.handle), async (req: Request, res: Response) => {
  const parseResult = predictSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: 'Invalid prediction parameters',
      details: parseResult.error.issues,
    });
  }

  const { handle, caption, mediaType, plannedTime } = parseResult.data;
  const cleanHandle = handle.toLowerCase().replace(/^@/, '');

  try {
    const mlResponse = await fetch(`${config.mlServiceUrl}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle: cleanHandle,
        caption,
        media_type: mediaType,
        planned_time: plannedTime || null,
      }),
    });

    const data = await mlResponse.json();
    if (!mlResponse.ok) {
      return res.status(mlResponse.status).json({
        error: data.detail || data.error || 'Failed to predict engagement rate',
      });
    }

    // The ML service logs every prediction itself; logging here too duplicated rows.
    return res.json(data);
  } catch (err: any) {
    return res.status(502).json({
      error: `Could not reach ML service at ${config.mlServiceUrl}: ${err.message}`,
    });
  }
});

// DELETE /api/models/:id - Delete a model record and its stored artifact
modelsRouter.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  const { id } = req.params;
  const removed = await withFileLock(registryPath(), () => {
    const models = readJsonSafe<any[]>(registryPath(), []);
    const model = models.find((m) => m.id === id);
    if (model) writeJsonAtomic(registryPath(), models.filter((m) => m.id !== id));
    return model;
  });
  if (!removed) {
    return res.status(404).json({ error: 'Model not found' });
  }

  // artifact_path is a bare file name inside services/ml/artifacts; never follow other paths.
  const artifact = path.join(artifactsDir(), path.basename(String(removed.artifact_path || '')));
  if (removed.artifact_path && fs.existsSync(artifact)) {
    try {
      fs.unlinkSync(artifact);
    } catch (err: any) {
      console.warn(`[models] Could not delete model artifact: ${err.message}`);
    }
  }

  return res.json({
    success: true,
    message: `Model ${removed.version} (${removed.model_type}) deleted successfully.`,
  });
});
