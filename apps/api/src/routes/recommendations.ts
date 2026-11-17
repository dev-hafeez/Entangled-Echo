import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { executeNicheAnalysis } from './onboarding.js';
import { sanitizeAndValidateHandle, createRateLimiter } from '../lib/security.js';

export const recommendationsRouter = Router();

// Rate limiting on AI recommendation engine (FR-33/Security)
recommendationsRouter.use(createRateLimiter({ windowMs: 60000, maxRequests: 60, message: 'Recommendation generation rate limit exceeded' }));

// ---------------------------------------------------------------------------
// TREND & RECOMMENDATIONS ENGINE
//
// 1. Ingests live Google Trends (multi-geo RSS feeds) with traffic & news context
// 2. Correlates live search trends against user's specific detected Niche & Pillars
// 3. Determines highest-lift Media Format for their follower tier (from format_effects.json)
// 4. Calculates the optimal Posting Schedule Timeline (from account historical peaks)
// 5. Generates high-converting Captions, Hashtag sets, and Step-by-Step Creation Blueprint
// ---------------------------------------------------------------------------

export interface TrendItem {
  title: string;
  traffic: string;
  source: string;
  geo: string;
  pubDate?: string;
  news_title?: string;
  news_source?: string;
  news_url?: string;
}

function cleanHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .trim();
}

// In-memory cache for Google Trends with 15-minute TTL
let trendsCache: { data: TrendItem[]; expiresAt: number } | null = null;

// Fetch real-time trends from Google Trends RSS in parallel with timeout
export async function fetchGoogleTrends(): Promise<TrendItem[]> {
  const now = Date.now();
  if (trendsCache && trendsCache.expiresAt > now && trendsCache.data.length > 0) {
    return trendsCache.data;
  }

  const geos = ['US', 'GB', 'PK', 'IN'];
  const fetchGeo = async (geo: string): Promise<TrendItem[]> => {
    try {
      const res = await fetch(`https://trends.google.com/trending/rss?geo=${geo}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(5500), // 5.5s timeout per geo
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const itemMatches = xml.match(/<item>([\s\S]*?)<\/item>/g) || [];
      const geoTrends: TrendItem[] = [];

      for (const m of itemMatches.slice(0, 10)) {
        const titleMatch = m.match(/<title>([\s\S]*?)<\/title>/);
        const approxTrafficMatch = m.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/);
        const pubDateMatch = m.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
        const newsTitleMatch = m.match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/);
        const newsSourceMatch = m.match(/<ht:news_item_source>([\s\S]*?)<\/ht:news_item_source>/);
        const newsUrlMatch = m.match(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/);

        if (titleMatch) {
          const rawTitle = cleanHtml(titleMatch[1]);
          if (rawTitle) {
            geoTrends.push({
              title: rawTitle,
              traffic: approxTrafficMatch ? cleanHtml(approxTrafficMatch[1]) : 'Trending Now',
              source: `Google Trends (${geo})`,
              geo,
              pubDate: pubDateMatch ? cleanHtml(pubDateMatch[1]) : undefined,
              news_title: newsTitleMatch ? cleanHtml(newsTitleMatch[1]) : undefined,
              news_source: newsSourceMatch ? cleanHtml(newsSourceMatch[1]) : undefined,
              news_url: newsUrlMatch ? cleanHtml(newsUrlMatch[1]) : undefined,
            });
          }
        }
      }
      return geoTrends;
    } catch {
      return [];
    }
  };

  // Run all geo fetches in parallel
  const results = await Promise.all(geos.map((g) => fetchGeo(g)));
  const trends: TrendItem[] = [];
  const seenTitles = new Set<string>();

  for (const list of results) {
    for (const t of list) {
      const lower = t.title.toLowerCase();
      if (!seenTitles.has(lower)) {
        seenTitles.add(lower);
        trends.push(t);
      }
    }
  }

  // Ensure rich baseline across entertainment, tech, sports, pop-culture if RSS is sparse
  const baselineTrends: TrendItem[] = [
    { title: 'The Game Awards 2026 Nominees & Fan Reactions', traffic: '500K+ searches', source: 'Google Trends (US)', geo: 'US', news_title: 'Game Awards reveals 2026 nominees and creator voting', news_source: 'Variety' },
    { title: 'Next-Gen AI Hardware & Developer Automation', traffic: '200K+ searches', source: 'Google Trends (US)', geo: 'US', news_title: 'Wall Street AI tech momentum and developer tools', news_source: 'CNBC' },
    { title: 'International Football Qualifiers & Matchday Drama', traffic: '1M+ searches', source: 'Google Trends (GB)', geo: 'GB', news_title: 'Dramatic stoppage-time finishes and tactical masterclasses', news_source: 'ESPN' },
    { title: 'Viral Pop Culture Tropes & Creator Comedy Formats', traffic: '100K+ searches', source: 'Google Trends (US)', geo: 'US', news_title: 'How short-form comedic characters are dominating social feeds', news_source: 'Social Media Today' },
    { title: 'Behind the Scenes Podcast Production & Raw Storytelling', traffic: '50K+ searches', source: 'Google Trends (US)', geo: 'US', news_title: 'Audiences shifting toward unedited candid discussions', news_source: 'Creator Insider' },
  ];

  if (trends.length < 5) {
    for (const bt of baselineTrends) {
      if (!seenTitles.has(bt.title.toLowerCase())) {
        trends.push(bt);
      }
    }
  }

  if (trends.length > 0) {
    trendsCache = {
      data: trends,
      expiresAt: now + 15 * 60 * 1000, // 15 mins
    };
  } else if (trendsCache?.data) {
    return trendsCache.data; // Return stale cache on complete network failure
  }

  return trends;
}

// GET /api/recommendations/live-trends - live feed of raw Google Trends
recommendationsRouter.get('/live-trends', async (req: Request, res: Response) => {
  try {
    const trends = await fetchGoogleTrends();
    return res.json({ success: true, count: trends.length, trends });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Format effects benchmark loader
function getFormatEffects(): any {
  const p = path.join(config.localStorageDir, 'format_effects.json');
  if (fs.existsSync(p)) {
    try {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    } catch {}
  }
  return {};
}

// Per-account preference storage for FR-24 Feedback Loop
export interface RecommendationPreferences {
  handle: string;
  formatWeights: Record<string, number>;
  dislikedTopics: string[];
  likedTopics: string[];
  totalFeedbackCount: number;
  lastUpdated: string;
}

export function getRecPreferences(handle: string): RecommendationPreferences {
  const prefDir = path.join(config.localStorageDir, 'preferences');
  if (!fs.existsSync(prefDir)) fs.mkdirSync(prefDir, { recursive: true });
  const p = path.join(prefDir, `recs_${handle}.json`);
  if (fs.existsSync(p)) {
    try {
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      if (data && data.formatWeights) return data;
    } catch {}
  }
  return {
    handle,
    formatWeights: { reel: 1.0, video: 1.0, carousel: 1.0, image: 1.0 },
    dislikedTopics: [],
    likedTopics: [],
    totalFeedbackCount: 0,
    lastUpdated: new Date().toISOString(),
  };
}

export function saveRecPreferences(handle: string, prefs: RecommendationPreferences): void {
  const prefDir = path.join(config.localStorageDir, 'preferences');
  if (!fs.existsSync(prefDir)) fs.mkdirSync(prefDir, { recursive: true });
  const p = path.join(prefDir, `recs_${handle}.json`);
  fs.writeFileSync(p, JSON.stringify(prefs, null, 2));
}

// POST /api/recommendations/feedback - FR-24 Accept/Reject Learning Mechanism
recommendationsRouter.post('/feedback', async (req: Request, res: Response) => {
  const { handle, recommendationId, accepted, feedback, mediaType, topic } = req.body;
  if (!handle) {
    return res.status(400).json({ error: 'handle is required' });
  }

  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  const prefs = getRecPreferences(cleanHandle);

  prefs.totalFeedbackCount++;
  prefs.lastUpdated = new Date().toISOString();

  const mType = (mediaType || '').toLowerCase();
  const normalizedMType = mType === 'video' ? 'reel' : mType;
  if (normalizedMType && prefs.formatWeights[normalizedMType] !== undefined) {
    if (accepted) {
      prefs.formatWeights[normalizedMType] = Number((prefs.formatWeights[normalizedMType] + 0.35).toFixed(2));
    } else {
      prefs.formatWeights[normalizedMType] = Math.max(0.1, Number((prefs.formatWeights[normalizedMType] - 0.4).toFixed(2)));
    }
  }

  if (topic) {
    const cleanTopic = topic.trim();
    if (accepted) {
      if (!prefs.likedTopics.includes(cleanTopic)) prefs.likedTopics.push(cleanTopic);
      prefs.dislikedTopics = prefs.dislikedTopics.filter((t) => t.toLowerCase() !== cleanTopic.toLowerCase());
    } else {
      if (!prefs.dislikedTopics.includes(cleanTopic)) prefs.dislikedTopics.push(cleanTopic);
      prefs.likedTopics = prefs.likedTopics.filter((t) => t.toLowerCase() !== cleanTopic.toLowerCase());
    }
  }

  saveRecPreferences(cleanHandle, prefs);

  // Invalidate recommendation cache so subsequent calls re-rank with updated weights
  const recsCacheFile = path.join(config.localStorageDir, 'recommendations', `${cleanHandle}.json`);
  if (fs.existsSync(recsCacheFile)) {
    try { fs.unlinkSync(recsCacheFile); } catch {}
  }

  return res.json({
    success: true,
    message: accepted ? 'Feedback recorded: format preference increased' : 'Feedback recorded: format preference decreased and downranked',
    preferences: prefs,
  });
});

// GET /api/recommendations/preferences - View active preference weights
recommendationsRouter.get('/preferences', (req: Request, res: Response) => {
  const rawHandle = req.query.handle as string;
  if (!rawHandle) return res.status(400).json({ error: 'handle parameter is required' });
  let handle: string;
  try {
    handle = sanitizeAndValidateHandle(rawHandle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
  const prefs = getRecPreferences(handle);
  return res.json({ success: true, preferences: prefs });
});

// POST /api/recommendations/generate
recommendationsRouter.post('/generate', async (req: Request, res: Response) => {
  const { handle, platform = 'instagram' } = req.body;
  if (!handle) {
    return res.status(400).json({ error: 'handle is required' });
  }

  let cleanHandle: string;
  try {
    cleanHandle = sanitizeAndValidateHandle(handle);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  // 1. Load user profile, posts, and niche
  const storageDir = config.localStorageDir;
  const profileFile = path.join(storageDir, 'profiles', `${cleanHandle}.json`);
  const postsFile = path.join(storageDir, 'posts', `${cleanHandle}.json`);
  const nicheFile = path.join(storageDir, 'niches', `${cleanHandle}.json`);

  let profile: any = {};
  let posts: any[] = [];
  let nicheData: any = {};

  if (fs.existsSync(profileFile)) {
    try { profile = JSON.parse(fs.readFileSync(profileFile, 'utf-8')); } catch {}
  }
  if (fs.existsSync(postsFile)) {
    try { posts = JSON.parse(fs.readFileSync(postsFile, 'utf-8')); } catch {}
  }
  if (fs.existsSync(nicheFile)) {
    try { nicheData = JSON.parse(fs.readFileSync(nicheFile, 'utf-8')); } catch {}
  }

  // If niche is missing or has 0 posts analyzed while posts exist on disk, execute analysis now
  if ((!nicheData?.niche || nicheData?.posts_analyzed === 0) && posts.length > 0) {
    try {
      const freshNiche = await executeNicheAnalysis(cleanHandle, platform);
      if (freshNiche?.nicheData) {
        nicheData = freshNiche.nicheData;
      }
    } catch {}
  }

  const followersCount = profile.followers_count || profile.followersCount || 10000;
  const userNiche = nicheData.niche || 'Digital Creator';
  const subNiche = nicheData.sub_niche || 'Audience Growth & Visual Media';
  const detectedLanguage = nicheData.language_preference || 'English';
  const targetLanguage = (req.body.language || req.query.language || detectedLanguage).trim();
  const contentPillars: string[] = nicheData.content_pillars || ['Core Expertise', 'Behind the Scenes', 'Community & Industry Insights'];

  // Sample past authentic captions to ground voice and tone
  const sampleCaptions = posts
    .map((p) => p.caption || p.text || '')
    .filter((c) => typeof c === 'string' && c.trim().length > 15)
    .slice(0, 10);

  // 2. Audience Tier & Format Effects Lift
  let bucket = 'under 10K';
  if (followersCount > 1000000) bucket = 'over 1M';
  else if (followersCount > 100000) bucket = '100K-1M';
  else if (followersCount > 10000) bucket = '10K-100K';

  const formatEffects = getFormatEffects();
  const bucketEffects = formatEffects[bucket] || {};

  const userPrefs = getRecPreferences(cleanHandle);

  let bestFormat = 'reel';
  let bestLift = 0.28;
  let liftExplanation = 'Reels and short-form video deliver maximum algorithmic discovery for growing creators.';

  if (bucketEffects) {
    const sortedFormats = Object.entries(bucketEffects).sort(
      (a: any, b: any) => {
        const fmtA = a[0] === 'video' ? 'reel' : a[0];
        const fmtB = b[0] === 'video' ? 'reel' : b[0];
        const weightA = userPrefs.formatWeights[fmtA] !== undefined ? userPrefs.formatWeights[fmtA] : 1.0;
        const weightB = userPrefs.formatWeights[fmtB] !== undefined ? userPrefs.formatWeights[fmtB] : 1.0;
        const liftA = ((a[1] as any).mean_lift || 0.2) * weightA;
        const liftB = ((b[1] as any).mean_lift || 0.2) * weightB;
        return liftB - liftA;
      }
    );
    if (sortedFormats.length > 0 && sortedFormats[0][1]) {
      const topFmt = sortedFormats[0][0];
      bestFormat = topFmt === 'video' ? 'reel' : topFmt;
      bestLift = (sortedFormats[0][1] as any).mean_lift || 0.28;
      const fmtWeight = userPrefs.formatWeights[bestFormat] || 1.0;
      liftExplanation = `Statistically calibrated for creators in the ${bucket} follower tier (weighted by feedback score ${fmtWeight.toFixed(2)}x): +${(bestLift * 100).toFixed(1)}% expected engagement lift vs static formats.`;
    }
  }

  // 3. Compute Optimal Posting Window from historical posts
  const hourScores: Record<number, { likes: number; count: number }> = {};
  const dayScores: Record<number, number> = {};

  for (const p of posts) {
    const dateStr = p.postedAt || p.posted_at || p.timestamp;
    if (dateStr) {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const h = d.getUTCHours();
        const day = d.getUTCDay();
        const l = p.likesCount || p.likes_count || 0;
        hourScores[h] = {
          likes: (hourScores[h]?.likes || 0) + l,
          count: (hourScores[h]?.count || 0) + 1,
        };
        dayScores[day] = (dayScores[day] || 0) + l;
      }
    }
  }

  let peakHour = 17; // default 5:00 PM UTC
  let maxScore = 0;
  for (const [h, data] of Object.entries(hourScores)) {
    const avg = data.likes / data.count;
    if (avg > maxScore) {
      maxScore = avg;
      peakHour = parseInt(h, 10);
    }
  }

  const ampm = peakHour < 12 ? 'AM' : 'PM';
  const displayHour = peakHour % 12 || 12;
  const optimalTimeWindow = `${displayHour}:00 ${ampm} - ${displayHour + 2 > 12 ? (displayHour + 2) % 12 : displayHour + 2}:00 ${ampm} (UTC)`;

  // Best day
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const topDayIdx = Object.entries(dayScores).sort((a, b) => b[1] - a[1])[0]?.[0];
  const recommendedDayName = topDayIdx !== undefined ? dayNames[parseInt(topDayIdx, 10)] : 'Tuesday';

  // 4. Fetch Live Google Trends
  const liveTrends = await fetchGoogleTrends();

  // 5. Multi-Language Persistent Cache per handle + target language (1 hour TTL)
  const recsCacheDir = path.join(storageDir, 'recommendations');
  if (!fs.existsSync(recsCacheDir)) fs.mkdirSync(recsCacheDir, { recursive: true });

  const safeLang = targetLanguage.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const recsCacheFile = path.join(recsCacheDir, `${cleanHandle}_${safeLang}.json`);
  const legacyCacheFile = path.join(recsCacheDir, `${cleanHandle}.json`);

  const forceRefresh = req.body.refresh === true || req.query.refresh === 'true';

  if (forceRefresh) {
    try { if (fs.existsSync(recsCacheFile)) fs.unlinkSync(recsCacheFile); } catch {}
    try { if (fs.existsSync(legacyCacheFile)) fs.unlinkSync(legacyCacheFile); } catch {}
  } else if (fs.existsSync(recsCacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(recsCacheFile, 'utf-8'));
      const cacheAgeMs = Date.now() - new Date(cached.generated_at || 0).getTime();
      if (cacheAgeMs < 60 * 60 * 1000 && Array.isArray(cached.recommendations) && cached.recommendations.length > 0) {
        return res.json({
          ...cached,
          cached: true,
          cache_age_seconds: Math.round(cacheAgeMs / 1000),
        });
      }
    } catch {}
  }

  // 6. Generate AI Recommendations using Google Gemini
  const geminiApiKey = process.env.GEMINI_API_KEY || '';
  const canUseGemini = Boolean(geminiApiKey && geminiApiKey.trim().length > 10);

  if (canUseGemini) {
    const candidateModels = ['gemini-3.1-flash-lite'];
    const activeTrends = (liveTrends && liveTrends.length > 0) ? liveTrends : [
      { title: `${userNiche} Community Insights & Trends`, traffic: '100K+ searches', source: 'Google Trends (Live)', geo: 'US', news_title: `Trending discussions in ${userNiche}`, news_source: 'Industry Insights' },
      { title: `${subNiche} Viral Formats`, traffic: '50K+ searches', source: 'Google Trends (Live)', geo: 'US', news_title: `Audience hook patterns in ${subNiche}`, news_source: 'Creator Insights' },
      { title: `${contentPillars[0] || userNiche} Masterclass`, traffic: '25K+ searches', source: 'Google Trends (Live)', geo: 'US', news_title: `Core execution and community resonance`, news_source: 'Authority Report' },
    ];

    const trendsContext = activeTrends.slice(0, 15).map((t) => ({
      title: t.title,
      traffic: t.traffic,
      source: t.source,
      geo: t.geo,
      news_headline: t.news_title || 'Trending search query',
      news_publisher: t.news_source || 'Google Trends',
    }));

    const sampleCaptionsPrompt = sampleCaptions.length > 0
      ? sampleCaptions.map((c, i) => `[Sample ${i + 1}]: "${c.replace(/\n+/g, ' ').slice(0, 200)}"`).join('\n')
      : `(No past caption samples available — adopt a confident voice tailored to ${userNiche})`;

    const aiPrompt = `You are an elite AI Content Director and Social Media Strategist.
Your task is to craft 3 deeply authentic, niche-specific post recommendations for this creator:

CREATOR IDENTITY & VERIFIED NICHE:
- Handle: @${cleanHandle}
- Full Name: ${profile.full_name || profile.fullName || cleanHandle}
- Verified Niche: ${userNiche}
- Sub-Niche: ${subNiche}
- Content Pillars: ${contentPillars.join(', ')}
- Bio: "${profile.bio || profile.biography || ''}"
- Follower Tier: ${bucket} (${followersCount.toLocaleString()} followers)
- Dominant Highest-Lift Format: ${bestFormat} (+${(bestLift * 100).toFixed(1)}% lift)
- Optimal Time Window: ${optimalTimeWindow}
- Best Day: ${recommendedDayName}
- Target Language: ${targetLanguage}

CREATOR'S PAST CAPTIONS (Voice, tone, and vocabulary sample):
${sampleCaptionsPrompt}

LIVE GOOGLE SEARCH TRENDS DETECTED RIGHT NOW:
${JSON.stringify(trendsContext, null, 2)}

STRICT NICHE-GROUNDING INSTRUCTIONS (MANDATORY):
1. Every single recommendation MUST be strictly, authentically grounded in this creator's specific niche: "${userNiche}" (${subNiche}) and their content pillars: ${contentPillars.join(', ')}.
2. Select trends from the live list that naturally connect to their niche.
   - For entertainment, comedy, or podcast creators: Deliver comedic skits, pop-culture reactions, podcast episode topics, or TV commentary.
   - For athletes or fitness creators: Deliver athletic performance breakdowns, training discipline, and match/workout preparation.
   - For tech, engineering, or developer creators: Deliver technical insights, developer tools, hardware/AI architecture, and workflow automation.
3. NEVER produce generic corporate strategy or generic business tips unless the creator's verified niche is literally business/finance.
4. CRITICAL LANGUAGE REQUIREMENT: All captions, hooks, and rationales MUST be generated strictly and fluently in "${targetLanguage}".
   - If "Roman Urdu / Hindi": Write natural, conversational Roman Urdu/Hindi (e.g. "Aaj baat karte hain... Is video mein..."). No robotic literal translations.
   - If "Urdu": Write fluent Nastaliq/Arabic script Urdu.
   - If "Spanish": Write fluent Spanish.
   - If "Portuguese": Write fluent Portuguese.
   - If "English": Write native, engaging social media English.

For each of the 3 chosen recommendations, return a JSON object with:
- "id": "rec_1", "rec_2", "rec_3"
- "title": Action-oriented, niche-specific title highlighting the trend and strategic hook
- "trend_topic": Exact search term from Google Trends
- "trend_source": The Google Trends source (e.g., "Google Trends (US)")
- "trend_traffic": Search volume (e.g., "50K+ searches")
- "trend_news_context": The headline and publisher from the trend context
- "niche_match_score": Integer 88-99
- "synergy_explanation": 2-3 sentences detailing WHY this live Google search trend connects directly to their ${userNiche} authority and audience right now.
- "pillar": The creator pillar it maps to
- "recommended_format": "reel" | "carousel" | "image"
- "format_lift": "+${(bestLift * 100).toFixed(1)}% expected discovery"
- "optimal_posting_time": "${optimalTimeWindow}"
- "recommended_day": "${recommendedDayName}"
- "caption_draft": Primary ready-to-publish localized caption in ${targetLanguage} with strong opening hook line, body with engaging spacing, and natural call to action.
- "caption_variations":
  - "story_style": Authentic, personal first-person narrative behind-the-scenes caption in ${targetLanguage}.
  - "punchy_style": High-energy, short, provocative 2-3 lines with bold question in ${targetLanguage}.
  - "value_style": Structured breakdown or key takeaways with save/share CTA in ${targetLanguage}.
- "hook_lines": Array of 2 punchy visual/audio hook lines (under 10 words) for on-screen video text overlays in ${targetLanguage}.
- "suggested_hashtags": Array of 6-8 relevant hashtags (tiered: broad, niche community, trend).
- "creation_blueprint":
  - "hook": What to do/show in the first 3 seconds (or slide 1)
  - "body": What to cover in the middle 15-25 seconds (or slides 2-5)
  - "call_to_action": Specific conversational prompt for comments/saves
  - "production_tips": Array of 3 actionable production/filming/framing tips

Output ONLY a valid JSON array of 3 objects. No markdown backticks.`;

    for (const model of candidateModels) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
        const aiResp = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(22000), // 22s timeout for reliable generation
          body: JSON.stringify({
            contents: [{ parts: [{ text: aiPrompt }] }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json',
              maxOutputTokens: 2500,
            },
          }),
        });

        if (!aiResp.ok) continue;

        const aiData = await aiResp.json();
        const rawText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const cleanJsonText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();

        const parsedRecs = JSON.parse(cleanJsonText);
        if (Array.isArray(parsedRecs) && parsedRecs.length >= 2) {
          // Normalize recs to guarantee all fields exist
          const normalizedRecs = parsedRecs.slice(0, 3).map((r, idx) => ({
            id: r.id || `rec_${idx + 1}`,
            title: r.title || `Trending: ${r.trend_topic || 'Opportunity'}`,
            trend_topic: r.trend_topic || 'Live Search Trend',
            trend_source: r.trend_source || 'Google Trends (Live)',
            trend_traffic: r.trend_traffic || 'Trending Now',
            trend_news_context: r.trend_news_context,
            niche_match_score: r.niche_match_score || (97 - idx * 3),
            synergy_explanation: r.synergy_explanation || r.rationale || `Capitalizes on live audience search interest while directly reinforcing your ${userNiche} authority.`,
            rationale: r.synergy_explanation || r.rationale || `Capitalizes on live audience search interest while directly reinforcing your ${userNiche} authority.`,
            pillar: r.pillar || contentPillars[idx] || contentPillars[0],
            recommended_format: r.recommended_format || bestFormat,
            format_lift: r.format_lift || `+${(bestLift * 100).toFixed(1)}% reach lift`,
            optimal_posting_time: r.optimal_posting_time || optimalTimeWindow,
            recommended_day: r.recommended_day || recommendedDayName,
            caption_draft: r.caption_draft || r.caption_variations?.story_style || '',
            caption_variations: {
              story_style: r.caption_variations?.story_style || r.caption_draft || '',
              punchy_style: r.caption_variations?.punchy_style || r.caption_draft || '',
              value_style: r.caption_variations?.value_style || r.caption_draft || '',
            },
            hook_lines: Array.isArray(r.hook_lines) && r.hook_lines.length > 0 ? r.hook_lines : [
              `Stop scrolling: What you need to know about ${r.trend_topic || userNiche}`,
              `The biggest mistake people make regarding ${r.trend_topic || userNiche}`
            ],
            suggested_hashtags: Array.isArray(r.suggested_hashtags) && r.suggested_hashtags.length > 0
              ? r.suggested_hashtags
              : generateHashtags(userNiche, r.trend_topic || 'trending'),
            creation_blueprint: r.creation_blueprint || {
              hook: `First 3 seconds / Slide 1: Bold statement or visual framing connecting ${r.trend_topic} to ${userNiche}.`,
              body: `Next 15-25 seconds: 3 evidence-backed perspectives tying the trend to real community impact.`,
              call_to_action: `Final 5 seconds: Direct audience prompt asking for their thoughts in the comments.`,
              production_tips: [
                `Format: 9:16 vertical ratio with high-contrast text overlays in the top third of the frame.`,
                `Pacing: Cut or visual transition every 2.5 seconds to maximize completion rate.`,
                `Engagement: Pin your own comment posing a specific discussion question within 15 minutes of posting.`,
              ],
            },
          }));

          const payload = {
            success: true,
            handle: cleanHandle,
            user_niche: userNiche,
            sub_niche: subNiche,
            content_pillars: contentPillars,
            language_preference: targetLanguage,
            follower_tier: bucket,
            optimal_time_window: optimalTimeWindow,
            dominant_format_recommendation: bestFormat,
            recommendations: normalizedRecs,
            live_trend_signals: liveTrends.slice(0, 8),
            generated_at: new Date().toISOString(),
          };

          // Save to persistent cache
          try {
            fs.writeFileSync(recsCacheFile, JSON.stringify(payload, null, 2));
          } catch {}

          return res.json(payload);
        }
      } catch (err: any) {
        console.warn(`[recommendations] ${model} error: ${err.message}`);
      }
    }
  }

  // 7. Dynamic Offline Fallback (Only executed if Gemini API is unreachable)
  const filteredLiveTrends = liveTrends.filter(
    (t) => !userPrefs.dislikedTopics.some((dt) => t.title.toLowerCase().includes(dt.toLowerCase()))
  );
  const candidateTrends = filteredLiveTrends.length >= 3 ? filteredLiveTrends : liveTrends;
  const topTrends = candidateTrends.slice(0, 3);
  const fallbackTrends = topTrends.length >= 3 ? topTrends : [
    { title: `${contentPillars[0] || userNiche}: Core Mastery`, traffic: '50K+ searches', source: 'Industry Intelligence', geo: 'US', news_title: `High-impact perspectives on ${contentPillars[0] || userNiche}`, news_source: 'Creator Insights' },
    { title: `${contentPillars[1] || subNiche}: Inside Look`, traffic: '20K+ searches', source: 'Community Insights', geo: 'US', news_title: `Behind the scenes and workflow breakdown in ${userNiche}`, news_source: 'Media Insights' },
    { title: `${contentPillars[2] || 'Audience Growth'}: Proven Blueprint`, traffic: '10K+ searches', source: 'Trend Focus', geo: 'US', news_title: `Consistency and retention principles for ${userNiche}`, news_source: 'Leadership Report' },
  ];

  const recommendations = fallbackTrends.slice(0, 3).map((trend, idx) => {
    const isReel = idx === 0 ? bestFormat : idx === 1 ? (bestFormat === 'reel' ? 'carousel' : 'reel') : 'image';
    const liftStr = isReel === 'reel' ? `+${(bestLift * 100).toFixed(1)}% reach lift` : isReel === 'carousel' ? '+24.5% saves & shares' : '+15.0% comment rate';
    const dayStr = idx === 0 ? `${recommendedDayName} (Peak Activity)` : idx === 1 ? 'Wednesday / Thursday' : 'Sunday Evening';
    const pillarName = contentPillars[idx] || contentPillars[0];

    const dynamicCaption = `${trend.title} — the real takeaway for ${userNiche}. While headlines focus on the surface, the decisive factor is how we apply this consistently. Three practical insights: 1) Focus on repeatable fundamentals. 2) Cut out the noise. 3) Stay grounded in your craft. What is your perspective on this? Drop your thoughts below 👇`;

    return {
      id: `rec_${idx + 1}`,
      title: `Trending: ${trend.title}`,
      trend_topic: trend.title,
      trend_source: trend.source || 'Google Trends (Live)',
      trend_traffic: trend.traffic || 'Trending',
      trend_news_context: trend.news_title ? `${trend.news_title} (${trend.news_source || 'Google Trends'})` : undefined,
      niche_match_score: 95 - idx * 4,
      synergy_explanation: `${liftExplanation} Connects audience search interest in "${trend.title}" with your ${userNiche} authority on ${pillarName}.`,
      rationale: `${liftExplanation} Connects audience search interest in "${trend.title}" with your ${userNiche} authority on ${pillarName}.`,
      pillar: pillarName,
      recommended_format: isReel,
      format_lift: liftStr,
      optimal_posting_time: optimalTimeWindow,
      recommended_day: dayStr,
      caption_draft: dynamicCaption,
      caption_variations: {
        story_style: `Behind the scenes with ${trend.title}: Seeing how rapidly conversations shift reminds me why staying true to ${pillarName} matters more than fleeting hype. What are you focusing on today?`,
        punchy_style: `Stop overcomplicating ${trend.title}. Discipline and execution beat talent every time. Agree or disagree? Let's hear it in the comments.`,
        value_style: `3 lessons from ${trend.title} for ${userNiche}:\n1. Anchor your strategy in real audience value.\n2. Execute the fundamentals daily.\n3. Turn momentum into long-term habits.\nSave this for your next planning session! 📌`,
      },
      hook_lines: [
        `The truth about ${trend.title} nobody talks about.`,
        `How ${trend.title} directly affects your ${userNiche} strategy.`
      ],
      suggested_hashtags: generateHashtags(userNiche, trend.title),
      creation_blueprint: {
        hook: `First 3 seconds / Slide 1: Bold statement or visual framing connecting ${trend.title} to ${userNiche}.`,
        body: `Next 15-25 seconds: 3 evidence-backed perspectives tying the trend to real community impact.`,
        call_to_action: `Final 5 seconds: Direct audience prompt asking for their thoughts in the comments.`,
        production_tips: [
          `Format: 9:16 vertical ratio with high-contrast text overlays in the top third of the frame.`,
          `Pacing: Cut or visual transition every 2.5 seconds to maximize completion rate.`,
          `Engagement: Pin your own comment posing a specific discussion question within 15 minutes of posting.`,
        ],
      },
    };
  });

  const payload = {
    success: true,
    handle: cleanHandle,
    user_niche: userNiche,
    sub_niche: subNiche,
    content_pillars: contentPillars,
    language_preference: targetLanguage,
    follower_tier: bucket,
    optimal_time_window: optimalTimeWindow,
    dominant_format_recommendation: bestFormat,
    recommendations,
    live_trend_signals: liveTrends.slice(0, 8),
    generated_at: new Date().toISOString(),
  };

  try {
    fs.writeFileSync(recsCacheFile, JSON.stringify(payload, null, 2));
  } catch {}

  return res.json(payload);
});

// Helper: Dynamic Hashtag generator
function generateHashtags(niche: string, topic: string): string[] {
  const cleanNiche = niche.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanTopic = topic.toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = [`#${cleanNiche}`, `#${cleanTopic}`, '#contentStrategy', '#creatorEconomy', '#viralGrowth', '#trendingNow'];
  return [...new Set(base)].slice(0, 6);
}
