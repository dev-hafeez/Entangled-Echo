import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config.js';
import { generateJsonWithFallback } from './llm.js';

export interface AIPostAnalysis {
  scoreWhy: string;
  improvements: string[];
}

function metric(post: any, ...names: string[]): number | null {
  for (const name of names) {
    const value = post?.[name];
    if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function postKey(post: any, index: number): string {
  return String(post.id || post.shortcode || post.postId || `post-${index}`);
}

export async function generatePostAIAnalysis(params: {
  handle: string;
  account: any;
  niche: any;
  posts: any[];
}): Promise<Map<string, AIPostAnalysis>> {
  const results = new Map<string, AIPostAnalysis>();
  if (!params.posts.length) return results;

  const postSignals = params.posts.map((post, index) => {
    const likes = metric(post, 'likes_count', 'likesCount');
    const comments = metric(post, 'comments_count', 'commentsCount');
    const views = metric(post, 'views_count', 'viewsCount');

    return {
      key: postKey(post, index),
      shortcode: post.shortcode || null,
      caption: typeof post.caption === 'string' ? post.caption.slice(0, 700) : '',
      mediaType: post.media_type || post.mediaType || 'unknown',
      postedAt: post.posted_at || post.postedAt || null,
      hashtags: Array.isArray(post.hashtags) ? post.hashtags.slice(0, 20) : [],
      likes,
      comments,
      views,
      carouselSize: metric(post, 'carousel_size', 'carouselSize'),
    };
  });

  const knownLikes = postSignals.map((post) => post.likes).filter((value): value is number => value !== null);
  const knownComments = postSignals.map((post) => post.comments).filter((value): value is number => value !== null);
  const knownViews = postSignals.map((post) => post.views).filter((value): value is number => value !== null);
  const average = (values: number[]) => values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;

  const averageLikes = average(knownLikes);
  const averageComments = average(knownComments);
  const averageViews = average(knownViews);

  const formatPerformance = postSignals.reduce<Record<string, { count: number; likes: number; comments: number }>>((summary, post) => {
    const format = String(post.mediaType).toLowerCase();
    if (!summary[format]) summary[format] = { count: 0, likes: 0, comments: 0 };
    summary[format].count += 1;
    summary[format].likes += post.likes ?? 0;
    summary[format].comments += post.comments ?? 0;
    return summary;
  }, {});

  const topFormats = Object.entries(formatPerformance)
    .map(([format, values]) => ({
      format,
      averageLikes: values.count ? Math.round(values.likes / values.count) : 0,
      averageComments: values.count ? Math.round(values.comments / values.count) : 0,
      count: values.count,
    }))
    .sort((a, b) => (b.averageLikes + b.averageComments * 3) - (a.averageLikes + a.averageComments * 3));

  const snapshot = JSON.stringify({
    handle: params.handle,
    account: {
      followers: params.account?.followers_count ?? params.account?.followersCount ?? null,
      niche: params.niche?.niche ?? null,
      subNiche: params.niche?.sub_niche ?? null,
    },
    posts: postSignals,
  });
  const snapshotHash = crypto.createHash('sha256').update(snapshot).digest('hex').slice(0, 20);
  const cacheDir = path.join(config.localStorageDir, 'post_ai_analysis');
  const safeHandle = params.handle.toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
  const cacheFile = path.join(cacheDir, `${safeHandle}_${snapshotHash}.json`);

  if (fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf-8'));
      if (Array.isArray(cached.analyses)) {
        for (const item of cached.analyses) {
          const key = String(item.key || item.id || item.shortcode || '');
          if (key && typeof item.scoreWhy === 'string' && Array.isArray(item.improvements)) {
            results.set(key, {
              scoreWhy: item.scoreWhy,
              improvements: item.improvements.slice(0, 4).filter((tip: unknown) => typeof tip === 'string'),
            });
          }
        }
        if (results.size > 0) return results;
      }
    } catch {}
  }

  const prompt = `You are a social media performance analyst.
Analyze EVERY individual post below and compare it only against the evidence supplied.

Account:
- Handle: @${params.handle}
- Followers: ${String(params.account?.followers_count ?? params.account?.followersCount ?? 'unknown')}
- Niche: ${params.niche?.niche || 'unknown'}
- Sub-niche: ${params.niche?.sub_niche || 'unknown'}
- Content pillars: ${(params.niche?.content_pillars || []).join(', ') || 'unknown'}
- Primary language: ${params.niche?.language_preference || 'unknown'}

Account benchmarks:
- Average likes: ${averageLikes ?? 'unknown'}
- Average comments: ${averageComments ?? 'unknown'}
- Average views: ${averageViews ?? 'unknown'}
- Best format patterns: ${JSON.stringify(topFormats)}

Post evidence:
${JSON.stringify(postSignals, null, 2)}

Requirements:
1. Produce a different score explanation for every post.
2. Cite exact metrics and exact differences from the account benchmarks whenever available.
3. Reference the actual caption, hook, hashtag set, media format, carousel size, and posting time when useful.
4. Compare media formats using this account's own posts, not generic platform claims.
5. Identify this post's strongest individual element and its most likely weakness.
6. Improvements must be specific, practical, and tailored to the supplied post; do not repeat the same generic advice across cards.
7. Do not invent views, likes, comments, hashtags, captions, or benchmark data.
8. If a metric is missing, explicitly say that it is unavailable and explain what can be measured next.
9. Use direct concise language. Return 2 to 4 improvements per post.
10. If the post has strong performance, explain what to replicate. If it is weak, explain a controlled next experiment.

Return ONLY valid JSON with this exact shape:
{
  "analyses": [
    {
      "key": "the same key from the post evidence",
      "scoreWhy": "specific evidence-based explanation",
      "improvements": ["specific action", "specific action"]
    }
  ]
}`;

  const parsed = await generateJsonWithFallback(
    prompt,
    {
      geminiModels: ['gemini-3.1-flash-lite', 'gemini-flash-latest'],
      temperature: 0.25,
      maxOutputTokens: 12000,
    },
    (value): value is { analyses: any[] } =>
      typeof value === 'object' &&
      value !== null &&
      'analyses' in value &&
      Array.isArray((value as { analyses?: unknown }).analyses)
  );
  if (!parsed) return results;

  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify({
    generatedAt: new Date().toISOString(),
    analyses: parsed.analyses,
  }, null, 2));

  for (const item of parsed.analyses) {
    const key = String(item.key || item.id || item.shortcode || '');
    if (!key) continue;
    results.set(key, {
      scoreWhy: typeof item.scoreWhy === 'string'
        ? item.scoreWhy
        : 'AI analysis was unavailable for this post.',
      improvements: Array.isArray(item.improvements)
        ? item.improvements.slice(0, 4).filter((tip: unknown) => typeof tip === 'string')
        : [],
    });
  }

  return results;
}
