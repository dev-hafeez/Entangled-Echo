import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

export const mediaRouter = Router();

// GET /api/media/signed-url?path=...
// Media is served from local storage, so the "signed" URL is just the local image route.
mediaRouter.get('/signed-url', (req: Request, res: Response) => {
  const filePath = req.query.path as string;
  if (!filePath) {
    return res.status(400).json({ error: 'Query parameter "path" is required' });
  }
  if (!resolveMediaPath(filePath)) {
    return res.status(404).json({ error: 'Media file not found' });
  }
  return res.json({ signedUrl: `${config.apiUrl}/api/media/image?path=${encodeURIComponent(filePath)}` });
});

/** Absolute path inside storage/post-media, or null for traversal attempts / missing files. */
function resolveMediaPath(filePath: string): string | null {
  const baseDir = path.resolve(config.localStorageDir, 'post-media');
  const localFile = path.resolve(baseDir, filePath);
  if (!localFile.startsWith(baseDir + path.sep)) return null;
  return fs.existsSync(localFile) && fs.statSync(localFile).isFile() ? localFile : null;
}

// GET /api/media/image?path=...
// Streams a media file from local storage (storage/post-media)
mediaRouter.get('/image', async (req: Request, res: Response) => {
  const filePath = req.query.path as string;
  if (!filePath) {
    return res.status(400).send('Query parameter "path" is required');
  }

  const localFile = resolveMediaPath(filePath);
  if (!localFile) {
    return res.status(404).send('Image not found in post-media storage');
  }
  const ext = path.extname(localFile).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', fs.statSync(localFile).size);
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  return fs.createReadStream(localFile).pipe(res);
});

// GET /api/media/avatar?handle=...
// Streams creator's stored avatar image; downloads and stores locally if only external URL exists
mediaRouter.get('/avatar', async (req: Request, res: Response) => {
  const handle = req.query.handle as string;
  if (!handle) {
    return res.status(400).send('Query parameter "handle" is required');
  }

  const cleanHandle = handle
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9._-]/g, '');
  const baseDir = path.resolve(config.localStorageDir, 'post-media');
  const avatarDir = path.join(baseDir, cleanHandle);
  const localAvatarFile = path.join(avatarDir, 'avatar.jpg');

  // 1. Return existing stored avatar if present
  if (fs.existsSync(localAvatarFile)) {
    const stat = fs.statSync(localAvatarFile);
    if (stat.isFile() && stat.size > 0) {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Length', stat.size);
      res.setHeader(
        'Cache-Control',
        'public, max-age=86400, stale-while-revalidate=604800'
      );
      return fs.createReadStream(localAvatarFile).pipe(res);
    }
  }

  // 2. Check profile file for external avatar_url and download it to local storage
  const profilePath = path.join(config.localStorageDir, 'profiles', `${cleanHandle}.json`);
  if (fs.existsSync(profilePath)) {
    try {
      const profile = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
      if (
        profile.avatar_url &&
        typeof profile.avatar_url === 'string' &&
        profile.avatar_url.startsWith('http')
      ) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const downloadRes = await fetch(profile.avatar_url, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept:
              'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          },
        }).finally(() => clearTimeout(timeoutId));

        if (downloadRes.ok) {
          const arrayBuf = await downloadRes.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          if (buf.length > 0) {
            fs.mkdirSync(avatarDir, { recursive: true });
            fs.writeFileSync(localAvatarFile, buf);
            res.setHeader(
              'Content-Type',
              downloadRes.headers.get('content-type') || 'image/jpeg'
            );
            res.setHeader('Content-Length', buf.length);
            res.setHeader(
              'Cache-Control',
              'public, max-age=86400, stale-while-revalidate=604800'
            );
            return res.send(buf);
          }
        }
      }
    } catch (e: any) {
      console.warn(`[media] Failed to download external avatar for ${cleanHandle}:`, e.message);
    }
  }

  // 3. Fallback: check if any stored post media exists for this creator and cache as avatar
  if (fs.existsSync(avatarDir)) {
    try {
      const subEntries = fs.readdirSync(avatarDir, { withFileTypes: true });
      for (const entry of subEntries) {
        if (entry.isDirectory()) {
          const candidatePath = path.join(avatarDir, entry.name, '0.jpg');
          if (fs.existsSync(candidatePath)) {
            const stat = fs.statSync(candidatePath);
            if (stat.isFile() && stat.size > 0) {
              fs.copyFileSync(candidatePath, localAvatarFile);
              res.setHeader('Content-Type', 'image/jpeg');
              res.setHeader('Content-Length', stat.size);
              res.setHeader(
                'Cache-Control',
                'public, max-age=86400, stale-while-revalidate=604800'
              );
              return fs.createReadStream(localAvatarFile).pipe(res);
            }
          }
        }
      }
    } catch (e: any) {
      console.warn(`[media] Fallback post avatar failed for ${cleanHandle}:`, e.message);
    }
  }

  // 4. Fallback: avatar not available
  return res.status(404).send('Avatar not available');
});
