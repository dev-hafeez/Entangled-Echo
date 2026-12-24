import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

/**
 * Saves a scraped image to local storage: storage/post-media/{handle}/{shortcode}/{index}.jpg
 * Returns the path relative to post-media (what /api/media/image?path= expects), or null.
 * Never throws: a failed image must not fail the scrape.
 */
export async function uploadPostMedia(
  handle: string,
  shortcode: string,
  index: number,
  buffer: Buffer,
): Promise<string | null> {
  const safe = (part: string) => /^[A-Za-z0-9._-]+$/.test(part) && part !== '.' && part !== '..';
  if (!safe(handle) || !safe(shortcode) || !Number.isInteger(index) || index < 0) return null;
  const relPath = `${handle}/${shortcode}/${index}.jpg`;
  try {
    const target = path.join(config.localStorageDir, 'post-media', relPath);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, buffer);
    await fs.promises.rename(tmp, target);
    return relPath;
  } catch (err: any) {
    console.warn(`[storage] Failed to save ${relPath}: ${err.message}`);
    return null;
  }
}
