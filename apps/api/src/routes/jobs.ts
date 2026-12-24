import { visibleHandles } from '../lib/user-links.js';
import { Router, Request, Response } from 'express';
import { localJobQueue } from '../lib/local-queue.js';

export const jobsRouter = Router();

// GET /api/jobs - List jobs with filtering, pagination, and status summaries
jobsRouter.get('/', (req: Request, res: Response) => {
  const status = (req.query.status as string) || 'all';
  const search = ((req.query.search as string) || '').trim();
  const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limit = Math.min(500, Math.max(1, parseInt((req.query.limit as string) || '100', 10)));
  // Users only see jobs for their linked handles; admins see the whole queue.
  return res.json(localJobQueue.queryJobs({ status, search, page, limit, handles: visibleHandles(res) }));
});

// POST /api/jobs/:id/retry - Retry a failed or cancelled job
jobsRouter.post('/:id/retry', (req: Request, res: Response) => {
  const { id } = req.params;
  const job = localJobQueue.retryJob(id) ? localJobQueue.getJob(id) : undefined;
  return job
    ? res.json({ success: true, job })
    : res.status(404).json({ error: `Job ${id} not found` });
});

// POST /api/jobs/:id/cancel - Cancel a queued or running job
jobsRouter.post('/:id/cancel', (req: Request, res: Response) => {
  const { id } = req.params;
  const job = localJobQueue.cancelJob(id) ? localJobQueue.getJob(id) : undefined;
  return job
    ? res.json({ success: true, job })
    : res.status(404).json({ error: `Job ${id} not found` });
});

// DELETE /api/jobs/:id - Delete a single job from the queue
jobsRouter.delete('/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  if (!localJobQueue.deleteJob(id)) return res.status(404).json({ error: `Job ${id} not found` });
  return res.json({ success: true, message: `Job ${id} deleted.` });
});

// DELETE /api/jobs - Clear jobs (supports type=completed | queued | all)
jobsRouter.delete('/', (req: Request, res: Response) => {
  const raw = ((req.query.type as string) || 'completed').toLowerCase();
  const type = (['completed', 'queued', 'all'].includes(raw) ? raw : 'completed') as
    | 'completed'
    | 'queued'
    | 'all';
  const deletedCount = localJobQueue.clearJobs(type);
  return res.json({ success: true, message: `Cleared ${deletedCount} job(s) (${type}).`, deletedCount });
});
