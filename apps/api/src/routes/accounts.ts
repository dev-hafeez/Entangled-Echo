import { requireHandleAccess, visibleHandles } from '../lib/user-links.js';
import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { readJsonSafe, withFileLock, writeJsonAtomic } from '../lib/atomic-file.js';
import { sanitizeAndValidateHandle } from '../lib/security.js';
import { computePostDiagnostics } from '../lib/postDiagnostics.js';
import { generatePostAIAnalysis } from '../lib/post-ai-analysis.js';

export const accountsRouter = Router();

// Users may only read accounts they have linked (admins: any).
const handleParam = requireHandleAccess((req) => req.params.handle);

const demoAudience = {
  handle: 'biilalsphotography',
  source: 'demo',
  label: 'Illustrative demo data',
  ageGender: [
    { ageRange: '13-17', male: 4, female: 5, other: 1 },
    { ageRange: '18-24', male: 18, female: 22, other: 1 },
    { ageRange: '25-34', male: 20, female: 18, other: 1 },
    { ageRange: '35-44', male: 7, female: 6, other: 0 },
    { ageRange: '45-54', male: 2, female: 2, other: 0 },
    { ageRange: '55-64', male: 1, female: 1, other: 0 },
    { ageRange: '65+', male: 0, female: 1, other: 0 },
  ],
  countries: [
    { country: 'Pakistan', percentage: 62 },
    { country: 'United Arab Emirates', percentage: 9 },
    { country: 'Saudi Arabia', percentage: 7 },
    { country: 'United Kingdom', percentage: 5 },
    { country: 'United States', percentage: 4 },
  ],
  cities: [
    { city: 'Islamabad, Pakistan', percentage: 21 },
    { city: 'Rawalpindi, Pakistan', percentage: 15 },
    { city: 'Lahore, Pakistan', percentage: 9 },
    { city: 'Karachi, Pakistan', percentage: 7 },
    { city: 'Dubai, UAE', percentage: 4 },
  ],
};

// Helper to load accounts and completeness metrics directly from local disk
function getLocalAccounts() {
  const profilesDir = path.join(config.localStorageDir, 'profiles');
  const postsDir = path.join(config.localStorageDir, 'posts');

  if (!fs.existsSync(profilesDir)) return [];

  const files = fs.readdirSync(profilesDir).filter((f) => f.endsWith('.json'));
  const accounts: any[] = [];

  for (const f of files) {
    try {
      const fullPath = path.join(profilesDir, f);
      const acc = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const handle = acc.handle || f.replace('.json', '');

      // Check posts file
      let totalPosts = 0;
      let realLikes = 0;
      let realTimestamps = 0;
      let realCaptions = 0;

      const postFile = path.join(postsDir, `${handle}.json`);
      if (fs.existsSync(postFile)) {
        try {
          const posts = JSON.parse(fs.readFileSync(postFile, 'utf-8'));
          if (Array.isArray(posts)) {
            totalPosts = posts.length;
            for (const p of posts) {
              const likes = p.likesCount ?? p.likes_count;
              if (likes !== null && likes !== undefined) realLikes++;
              const ts = p.postedAt ?? p.posted_at;
              if (ts !== null && ts !== undefined) realTimestamps++;
              const cap = p.caption;
              if (cap && typeof cap === 'string' && cap.trim().length > 0) realCaptions++;
            }
          }
        } catch {}
      }

      const likesRate = totalPosts > 0 ? Math.round((realLikes / totalPosts) * 100) : 0;
      const timestampRate = totalPosts > 0 ? Math.round((realTimestamps / totalPosts) * 100) : 0;
      const captionRate = totalPosts > 0 ? Math.round((realCaptions / totalPosts) * 100) : 0;
      const overallRate = totalPosts > 0 ? Math.round((likesRate + timestampRate + captionRate) / 3) : 0;

      accounts.push({
        ...acc,
        handle,
        total_posts_collected: totalPosts,
        completeness: {
          likes_rate: likesRate,
          timestamp_rate: timestampRate,
          caption_rate: captionRate,
          overall_rate: overallRate,
        },
      });
    } catch {}
  }

  // Sort by last_scraped_at descending or created_at
  accounts.sort((a, b) => {
    const timeA = new Date(a.last_scraped_at || a.created_at || 0).getTime();
    const timeB = new Date(b.last_scraped_at || b.created_at || 0).getTime();
    return timeB - timeA;
  });

  return accounts;
}

// GET /api/accounts - List all accounts with completeness metrics
accountsRouter.get('/', async (req: Request, res: Response) => {
  // Admins see every tracked account; users only the handles they have linked.
  const visible = visibleHandles(res);
  const accounts = getLocalAccounts();
  return res.json({
    accounts: visible ? accounts.filter((a: any) => visible.includes(String(a.handle || '').toLowerCase())) : accounts,
  });
});

// GET /api/accounts/:handle - Profile and snapshots
accountsRouter.get('/:handle', handleParam, async (req: Request, res: Response) => {
  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(req.params.handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  const profileFile = path.join(config.localStorageDir, 'profiles', `${cleanHandle}.json`);
  try {
    const account = JSON.parse(fs.readFileSync(profileFile, 'utf-8'));
    return res.json({ account, snapshots: [] });
  } catch {
    return res.status(404).json({ error: 'Account not found' });
  }
});

// GET /api/accounts/:handle/posts - Grid of posts with metric details & sources
accountsRouter.get('/:handle/posts', handleParam, async (req: Request, res: Response) => {
  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(req.params.handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  // 1. Try local storage posts first
  const postsFile = path.join(config.localStorageDir, 'posts', `${cleanHandle}.json`);
  const profileFile = path.join(config.localStorageDir, 'profiles', `${cleanHandle}.json`);

  if (fs.existsSync(postsFile)) {
    try {
      const postsRaw = JSON.parse(fs.readFileSync(postsFile, 'utf-8'));
      let account: any = { handle: cleanHandle };
      if (fs.existsSync(profileFile)) {
        try {
          account = JSON.parse(fs.readFileSync(profileFile, 'utf-8'));
        } catch {}
      }

      const followersCount =
        account?.followers_count ??
        account?.followersCount ??
        1000;
      const diagnosticsMap = computePostDiagnostics(postsRaw || [], followersCount);

      let nicheData: any = null;
      const nicheFile = path.join(config.localStorageDir, 'niches', `${cleanHandle}.json`);
      if (fs.existsSync(nicheFile)) {
        try { nicheData = JSON.parse(fs.readFileSync(nicheFile, 'utf-8')); } catch {}
      }

      const aiMap = await generatePostAIAnalysis({
        handle: cleanHandle,
        account,
        niche: nicheData,
        posts: postsRaw || [],
      });

      const formattedPosts = (postsRaw || []).map((p: any, idx: number) => {
        const shortcode = p.shortcode || '';
        const storagePaths = p.storagePaths || p.storage_paths || [
          `${cleanHandle}/${shortcode}/0.jpg`,
        ];

        const likes_count = p.likesCount ?? p.likes_count ?? null;
        const likes_source = p.likesSource ?? p.likes_source ?? (likes_count != null ? 'network_json' : null);
        const likes_raw_str = p.likesRawStr ?? p.likes_raw_str ?? (likes_count != null ? String(likes_count) : null);
        const comments_count = p.commentsCount ?? p.comments_count ?? null;
        const comments_source = p.commentsSource ?? p.comments_source ?? (comments_count != null ? 'network_json' : null);
        const comments_raw_str = p.commentsRawStr ?? p.comments_raw_str ?? (comments_count != null ? String(comments_count) : null);
        const views_count = p.viewsCount ?? p.views_count ?? null;
        const views_source = p.viewsSource ?? p.views_source ?? null;
        const views_raw_str = p.viewsRawStr ?? p.views_raw_str ?? null;
        const postId = p.id || `local-${cleanHandle}-${shortcode}`;

        const aiAnalysis = aiMap.get(postId) || aiMap.get(shortcode) || aiMap.get(p.id) || aiMap.get(`post-${idx}`);
        const diagnostic =
          diagnosticsMap.get(p.id) ||
          diagnosticsMap.get(shortcode) ||
          diagnosticsMap.get(postId) ||
          diagnosticsMap.get(`post-${idx}`) || {
            score: 75,
            tier: 'Average' as const,
            why: 'Post metrics are being prepared; available likes, comments, format, caption, and timing signals will be included in this explanation.',
            improvements: [
              'Measurement: Connect all available post metrics to calculate a complete performance comparison.',
              'Review: Use this post as a baseline and change only one variable in the next test.',
            ],
          };

        return {
          id: postId,
          shortcode,
          url: p.url || `https://www.instagram.com/p/${shortcode}/`,
          media_type: p.mediaType || p.media_type || 'image',
          media_type_source: p.mediaTypeSource || p.media_type_source || 'network_json',
          caption: p.caption || '',
          caption_source: p.captionSource || p.caption_source || 'network_json',
          hashtags: p.hashtags || [],
          mentions: p.mentions || [],
          posted_at: p.postedAt || p.posted_at || null,
          posted_at_source: p.postedAtSource || p.posted_at_source || 'network_json',
          likes_count,
          likes_source,
          likes_raw_str,
          likesCount: likes_count,
          likesSource: likes_source,
          comments_count,
          comments_source,
          comments_raw_str,
          commentsCount: comments_count,
          commentsSource: comments_source,
          views_count,
          views_source,
          views_raw_str,
          viewsCount: views_count,
          viewsSource: views_source,
          location_tag: p.locationTag || p.location_tag || null,
          location_tag_source: p.locationTagSource || p.location_tag_source || null,
          audio_name: p.audioName || p.audio_name || null,
          audio_name_source: p.audioNameSource || p.audio_name_source || null,
          carousel_size: p.carouselSize || p.carousel_size || 0,
          media_urls: p.mediaUrls || p.media_urls || [],
          storage_paths: storagePaths,
          perf_score: diagnostic.score,
          perf_tier: diagnostic.tier,
          score_why: aiAnalysis?.scoreWhy || diagnostic.why,
          improvements: aiAnalysis?.improvements?.length ? aiAnalysis.improvements : diagnostic.improvements,
          post_snapshots: [
            {
              likes_count,
              likes_source,
              likes_raw_str,
              comments_count,
              comments_source,
              comments_raw_str,
              views_count,
              views_source,
              views_raw_str,
            },
          ],
          comments: p.topComments || p.comments || [],
        };
      });

      return res.json({ account, posts: formattedPosts });
    } catch (e: any) {
      console.warn(`[local-storage] Error reading posts for ${cleanHandle}:`, e.message);
    }
  }

  return res.status(404).json({ error: 'Account not found' });
});

// DELETE /api/accounts/:idOrHandle - Delete an account and its posts, snapshots, and media
accountsRouter.delete('/:idOrHandle', async (req: Request, res: Response) => {
  let clean: string;
  try {
    // A profile UUID or a handle; anything else is rejected before it touches the filesystem.
    const raw = String(req.params.idOrHandle).trim().toLowerCase();
    clean = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(raw)
      ? raw
      : sanitizeAndValidateHandle(raw);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  let handle = clean;
  const profilesDir = path.join(config.localStorageDir, 'profiles');
  const postsDir = path.join(config.localStorageDir, 'posts');
  const mediaDir = path.join(config.localStorageDir, 'post-media');

  // Check if target is UUID or handle
  const directProfileJson = path.join(profilesDir, `${clean}.json`);
  if (!fs.existsSync(directProfileJson)) {
    // Search profiles for matching id
    if (fs.existsSync(profilesDir)) {
      const files = fs.readdirSync(profilesDir).filter((f) => f.endsWith('.json'));
      for (const f of files) {
        try {
          const prof = JSON.parse(fs.readFileSync(path.join(profilesDir, f), 'utf-8'));
          if (prof.id === clean || prof.handle?.toLowerCase() === clean) {
            handle = sanitizeAndValidateHandle(prof.handle);
            break;
          }
        } catch {}
      }
    }
  }

  const profileJsonPath = path.join(profilesDir, `${handle}.json`);
  const postsJsonPath = path.join(postsDir, `${handle}.json`);
  const accountMediaDir = path.join(mediaDir, handle);

  const exists =
    fs.existsSync(profileJsonPath) ||
    fs.existsSync(postsJsonPath) ||
    fs.existsSync(accountMediaDir);

  if (!exists) {
    return res.status(404).json({ error: `Account @${handle} not found in local storage.` });
  }

  // 1. Delete local JSON files and media directory
  try {
    if (fs.existsSync(profileJsonPath)) fs.unlinkSync(profileJsonPath);
    if (fs.existsSync(postsJsonPath)) fs.unlinkSync(postsJsonPath);
    if (fs.existsSync(accountMediaDir)) fs.rmSync(accountMediaDir, { recursive: true, force: true });

    // 2. Remove the account's personal models: registry rows and their artifact files
    const modelsJsonPath = path.join(config.localStorageDir, 'models.json');
    const artifactsDir = path.join(config.projectRoot, 'services', 'ml', 'artifacts');
    await withFileLock(modelsJsonPath, async () => {
      const models = readJsonSafe<any[]>(modelsJsonPath, []);
      const isThisAccount = (m: any) =>
        m?.model_type === 'personal' && String(m.account_handle || m.accounts?.handle || '').toLowerCase() === handle;
      for (const m of models.filter(isThisAccount)) {
        const file = path.basename(String(m.artifact_path || ''));
        if (file) fs.rmSync(path.join(artifactsDir, file), { force: true });
      }
      writeJsonAtomic(modelsJsonPath, models.filter((m) => !isThisAccount(m)));
    });

    // Derived per-account caches
    for (const dir of ['niches', 'recommendations']) {
      fs.rmSync(path.join(config.localStorageDir, dir, `${handle}.json`), { force: true });
    }
  } catch (err: any) {
    return res.status(500).json({ error: `Failed to delete local account files: ${err.message}` });
  }

  return res.json({
    success: true,
    message: `Account @${handle} and all associated data deleted successfully from local storage.`,
  });
});

// GET /api/accounts/:handle/audience - FR-30 Audience Breakdown
accountsRouter.get('/:handle/audience', handleParam, async (req: Request, res: Response) => {
  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(req.params.handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
  const audienceDir = path.join(config.localStorageDir, 'audiences');
  const audiencePath = path.join(audienceDir, `${cleanHandle}.json`);

  // Prefer official insights when available.
  if (fs.existsSync(audiencePath)) {
    try {
      const data = JSON.parse(fs.readFileSync(audiencePath, 'utf-8'));
      if (data && data.source === 'graph_api') {
        return res.json({ success: true, audience: data });
      }
    } catch {}
  }

  if (config.dataMode !== 'live' && cleanHandle === demoAudience.handle) {
    return res.json({ success: true, audience: demoAudience });
  }

  return res.json({
    success: true,
    audience: null,
    message: 'Audience demographics require an authenticated Meta Graph API connection with an account having >100 followers.',
  });
});

// GET /api/accounts/:handle/export/csv - FR-31 Data Export (CSV format)
accountsRouter.get('/:handle/export/csv', handleParam, async (req: Request, res: Response) => {
  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(req.params.handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
  const postsDir = path.join(config.localStorageDir, 'posts');
  const profilesDir = path.join(config.localStorageDir, 'profiles');

  const postsPath = path.join(postsDir, `${cleanHandle}.json`);
  const profilePath = path.join(profilesDir, `${cleanHandle}.json`);

  if (!fs.existsSync(postsPath)) {
    return res.status(404).json({ error: `No historical post data found for @${cleanHandle}` });
  }

  try {
    const posts = JSON.parse(fs.readFileSync(postsPath, 'utf-8'));
    let followers = 0;
    if (fs.existsSync(profilePath)) {
      const prof = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
      followers = prof.followers_count || 0;
    }

    // Generate CSV string
    const headers = [
      'shortcode',
      'permalink',
      'media_type',
      'posted_at',
      'likes_count',
      'comments_count',
      'engagement_rate_pct',
      'caption',
      'hashtags',
      'mentions',
    ];

    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return '';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = (Array.isArray(posts) ? posts : []).map((p: any) => {
      const likes = p.likesCount ?? p.likes_count ?? 0;
      const comments = p.commentsCount ?? p.comments_count ?? 0;
      const er = followers > 0 ? (((likes + comments) / followers) * 100).toFixed(4) : 'N/A';
      const caption = p.caption || '';
      const hashtags = Array.isArray(p.hashtags) ? p.hashtags.join(';') : '';
      const mentions = Array.isArray(p.mentions) ? p.mentions.join(';') : '';
      const shortcode = p.shortcode || '';
      const url = p.url || `https://www.instagram.com/p/${shortcode}/`;
      const mediaType = p.mediaType || p.media_type || 'image';
      const postedAt = p.postedAt || p.posted_at || '';

      return [
        escapeCsv(shortcode),
        escapeCsv(url),
        escapeCsv(mediaType),
        escapeCsv(postedAt),
        escapeCsv(likes),
        escapeCsv(comments),
        escapeCsv(er),
        escapeCsv(caption),
        escapeCsv(hashtags),
        escapeCsv(mentions),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${cleanHandle}_metrics_export.csv"`);
    return res.status(200).send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: `CSV export failed: ${err.message}` });
  }
});

// GET /api/accounts/competitors/compare - FR-32 Competitive Analysis
accountsRouter.get('/competitors/compare', async (req: Request, res: Response) => {
  const handlesQuery = req.query.handles as string;
  if (!handlesQuery) {
    return res.status(400).json({ error: 'Please provide query parameter "handles" separated by commas (e.g. ?handles=nike,adidas,puma)' });
  }

  const handles = handlesQuery
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean)
    .slice(0, 5); // limit to 5 competitors

  const profilesDir = path.join(config.localStorageDir, 'profiles');
  const postsDir = path.join(config.localStorageDir, 'posts');

  const competitorsData: any[] = [];

  for (const handle of handles) {
    const profFile = path.join(profilesDir, `${handle}.json`);
    const postFile = path.join(postsDir, `${handle}.json`);

    let profile: any = null;
    let posts: any[] = [];

    if (fs.existsSync(profFile)) {
      try {
        profile = JSON.parse(fs.readFileSync(profFile, 'utf-8'));
      } catch {}
    }

    if (fs.existsSync(postFile)) {
      try {
        const raw = JSON.parse(fs.readFileSync(postFile, 'utf-8'));
        if (Array.isArray(raw)) posts = raw;
      } catch {}
    }

    // Compute stats
    const followers = profile?.followers_count || 0;
    const postsCount = profile?.posts_count || posts.length;

    let totalLikes = 0;
    let totalComments = 0;
    const formatCounts: Record<string, number> = { image: 0, video: 0, carousel: 0, reel: 0 };

    for (const p of posts) {
      const likes = p.likesCount ?? p.likes_count ?? 0;
      const comments = p.commentsCount ?? p.comments_count ?? 0;
      totalLikes += likes;
      totalComments += comments;

      const fmt = (p.mediaType || p.media_type || 'image').toLowerCase();
      if (formatCounts[fmt] !== undefined) formatCounts[fmt]++;
      else formatCounts.image++;
    }

    const n = Math.max(posts.length, 1);
    const avgLikes = Math.round(totalLikes / n);
    const avgComments = Math.round(totalComments / n);
    const avgEngRate = followers > 0 ? Number((((avgLikes + avgComments) / followers) * 100).toFixed(2)) : 0;

    competitorsData.push({
      handle,
      fullName: profile?.full_name || handle,
      avatarUrl: profile?.avatar_url || null,
      bio: profile?.bio || '',
      followers,
      postsCount,
      analyzedPosts: posts.length,
      avgLikes,
      avgComments,
      avgEngRate,
      formatDistribution: formatCounts,
      dataSource: profile?.data_source || 'scraped_public',
    });
  }

  return res.json({
    success: true,
    count: competitorsData.length,
    competitors: competitorsData,
  });
});
