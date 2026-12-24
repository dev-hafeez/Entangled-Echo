// Data completeness report over local storage (storage/profiles + storage/posts).
// Usage: pnpm report:completeness [handle]
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

type Counts = { posts: number; likes: number; comments: number; timestamps: number; captions: number; media: number; reels: number; views: number };

const readJson = (file: string): any => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
};

function countPosts(posts: any[]): Counts {
  const c: Counts = { posts: posts.length, likes: 0, comments: 0, timestamps: 0, captions: 0, media: 0, reels: 0, views: 0 };
  for (const p of posts) {
    if ((p.likesCount ?? p.likes_count) != null) c.likes++;
    if ((p.commentsCount ?? p.comments_count) != null) c.comments++;
    if (p.postedAt || p.posted_at) c.timestamps++;
    if (String(p.caption || '').trim()) c.captions++;
    if ((p.storagePaths || p.storage_paths || []).length) c.media++;
    if (['video', 'reel'].includes(String(p.mediaType || p.media_type || '').toLowerCase())) {
      c.reels++;
      if ((p.viewsCount ?? p.views_count) != null) c.views++;
    }
  }
  return c;
}

const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : 'n/a');

function main() {
  const postsDir = path.join(config.localStorageDir, 'posts');
  const profilesDir = path.join(config.localStorageDir, 'profiles');
  const only = process.argv[2]?.toLowerCase().replace(/^@/, '');
  const handles = only
    ? [only]
    : fs.readdirSync(postsDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

  console.log('\nENTANGLED ECHO — DATA COMPLETENESS REPORT (local storage)\n');
  const total: Counts = { posts: 0, likes: 0, comments: 0, timestamps: 0, captions: 0, media: 0, reels: 0, views: 0 };
  let accounts = 0;
  let withFollowers = 0;

  for (const handle of handles) {
    const posts = readJson(path.join(postsDir, `${handle}.json`));
    if (!Array.isArray(posts)) continue;
    const profile = readJson(path.join(profilesDir, `${handle}.json`)) || {};
    const followers = profile.followers_count ?? profile.followersCount;
    const c = countPosts(posts);
    accounts++;
    if (followers) withFollowers++;
    (Object.keys(total) as (keyof Counts)[]).forEach((k) => (total[k] += c[k]));
    if (only) {
      console.log(`@${handle}: followers=${followers ?? 'unknown'}, last scraped ${profile.last_scraped_at || profile.lastScrapedAt || 'unknown'}`);
      console.log(`  posts ${c.posts} | likes ${pct(c.likes, c.posts)} | comments ${pct(c.comments, c.posts)} | timestamps ${pct(c.timestamps, c.posts)} | captions ${pct(c.captions, c.posts)} | media stored ${pct(c.media, c.posts)} | reel views ${pct(c.views, c.reels)}`);
    }
  }

  if (!accounts) {
    console.log(only ? `No local posts for @${only}.` : 'No accounts found. Run a scrape first!');
    return;
  }
  console.log(`Accounts: ${accounts} (${withFollowers} with follower counts)`);
  console.log(`Posts: ${total.posts}`);
  console.log(`  likes ${pct(total.likes, total.posts)} | comments ${pct(total.comments, total.posts)} | timestamps ${pct(total.timestamps, total.posts)}`);
  console.log(`  captions ${pct(total.captions, total.posts)} | media stored ${pct(total.media, total.posts)} | reel views ${pct(total.views, total.reels)}\n`);
}

main();
