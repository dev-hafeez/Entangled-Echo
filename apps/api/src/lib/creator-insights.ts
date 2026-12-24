// Deterministic, evidence-based insights computed from a creator's own posts.
// The recommendation engine uses these as facts; the LLM only writes ideas on top.

export type PostFormat = 'reel' | 'carousel' | 'image';

export type PostStat = {
  format: PostFormat;
  engagement: number; // (likes + comments) / followers, or raw interactions if followers unknown
  likes: number;
  comments: number;
  postedAt: Date | null;
  caption: string;
  hashtags: string[];
};

export type FormatInsight = {
  source: 'own_posts' | 'benchmark' | 'default';
  best: PostFormat;
  ranking: { format: PostFormat; posts: number; medianEngagement: number }[];
  summary: string;
  /** Short per-format evidence line, e.g. "Your reels: 3.1x your carousels (4 vs 2 posts)". */
  liftByFormat: Partial<Record<PostFormat, string>>;
};

export type TimingInsight = {
  source: 'own_posts' | 'posting_habit' | 'default';
  startHourUtc: number;
  window: string;
  day: string | null;
  summary: string;
};

const MIN_POSTS_PER_FORMAT = 2;
const MIN_POSTS_FOR_FORMAT_COMPARISON = 5;
const SOLID_POSTS_PER_FORMAT = 5;
const MIN_POSTS_PER_WINDOW = 3;
const MIN_TIMED_POSTS = 8;
const MIN_POSTS_PER_DAY = 3;
const MIN_TIMED_POSTS_FOR_DAY = 14;
const WINDOW_HOURS = 3;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FORMAT_LABEL: Record<PostFormat, string> = {
  reel: 'reels',
  carousel: 'carousels',
  image: 'single images',
};

export function normalizeFormat(mediaType: unknown): PostFormat {
  const t = String(mediaType || '').toLowerCase();
  if (['video', 'reel', 'reels', 'clips', 'igtv'].includes(t)) return 'reel';
  if (['carousel', 'sidecar', 'carousel_album', 'album'].includes(t)) return 'carousel';
  return 'image';
}

function toNumber(...values: unknown[]): number {
  for (const value of values) {
    const n = Number(value);
    if (value !== null && value !== undefined && Number.isFinite(n)) return n;
  }
  return 0;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function toPostStats(posts: any[], followers: number | null): PostStat[] {
  const divisor = followers && followers > 0 ? followers : 1;
  return posts.map((post) => {
    const likes = toNumber(post.likesCount, post.likes_count, post.likes);
    const comments = toNumber(post.commentsCount, post.comments_count, post.comments);
    const rawDate = post.postedAt || post.posted_at || post.timestamp;
    const date = rawDate ? new Date(rawDate) : null;
    const caption = String(post.caption || post.text || '');
    const hashtags = Array.isArray(post.hashtags)
      ? post.hashtags.map((h: unknown) => String(h).replace(/^#/, '').toLowerCase()).filter(Boolean)
      : (caption.match(/#[\p{L}\p{N}_]+/gu) || []).map((h) => h.slice(1).toLowerCase());
    return {
      format: normalizeFormat(post.mediaType || post.media_type || post.type),
      engagement: (likes + comments) / divisor,
      likes,
      comments,
      postedAt: date && !isNaN(date.getTime()) ? date : null,
      caption,
      hashtags,
    };
  });
}

function ratioText(a: number, b: number): string {
  if (b <= 0) return 'far more than';
  const r = a / b;
  return r >= 1.95 ? `${r.toFixed(1)}x` : `${Math.round((r - 1) * 100)}% more than`;
}

/**
 * Best format from the creator's own medians when there is enough data, else the
 * follower-tier benchmark (labelled as such). Feedback weights (FR-24) scale the ranking.
 */
export function analyzeFormats(
  stats: PostStat[],
  feedbackWeights: Record<string, number>,
  tierBenchmark: Record<string, { mean_lift?: number }> | undefined,
  tierLabel: string,
): FormatInsight {
  const weight = (f: PostFormat) => feedbackWeights[f] ?? 1;
  const groups = new Map<PostFormat, number[]>();
  for (const s of stats) groups.set(s.format, [...(groups.get(s.format) || []), s.engagement]);

  const ranking = [...groups.entries()]
    .map(([format, values]) => ({ format, posts: values.length, medianEngagement: median(values) }))
    .sort((a, b) => b.medianEngagement * weight(b.format) - a.medianEngagement * weight(a.format));
  const qualified = ranking.filter((r) => r.posts >= MIN_POSTS_PER_FORMAT);

  if (qualified.length >= 2 && stats.length >= MIN_POSTS_FOR_FORMAT_COMPARISON) {
    const [best, ...rest] = qualified;
    const early = qualified.slice(0, 2).some((r) => r.posts < SOLID_POSTS_PER_FORMAT);
    const liftByFormat: FormatInsight['liftByFormat'] = {};
    for (const r of qualified) {
      const other = r.format === best.format ? rest[0] : best;
      liftByFormat[r.format] =
        r.format === best.format
          ? `Your ${FORMAT_LABEL[r.format]} get ${ratioText(r.medianEngagement, other.medianEngagement)} your ${FORMAT_LABEL[other.format]} (median of ${r.posts} vs ${other.posts} posts)`
          : `Your ${FORMAT_LABEL[r.format]} get less engagement than your ${FORMAT_LABEL[best.format]} (median of ${r.posts} vs ${best.posts} posts)`;
    }
    return {
      source: 'own_posts',
      best: best.format,
      ranking,
      liftByFormat,
      summary: early
        ? `${liftByFormat[best.format]}. Early signal: post more to confirm`
        : liftByFormat[best.format]!,
    };
  }

  const benchmark = Object.entries(tierBenchmark || {})
    .map(([fmt, v]) => ({ format: normalizeFormat(fmt), lift: Number(v?.mean_lift) || 0 }))
    .sort((a, b) => b.lift * weight(b.format) - a.lift * weight(a.format));
  if (benchmark.length) {
    const best = benchmark[0];
    const note = `Not enough of your own posts per format yet (${stats.length} analysed), so this uses the ${tierLabel} creator benchmark, which is not validated for your account`;
    const liftByFormat: FormatInsight['liftByFormat'] = {};
    for (const b of benchmark) {
      liftByFormat[b.format] =
        `Benchmark for ${tierLabel} creators: ${b.lift >= 0 ? '+' : ''}${(b.lift * 100).toFixed(0)}% vs average (not validated for you)`;
    }
    return { source: 'benchmark', best: best.format, ranking, liftByFormat, summary: note };
  }

  return {
    source: 'default',
    best: 'reel',
    ranking,
    liftByFormat: {},
    summary: 'No format data available yet; reels are a common default for discovery',
  };
}

function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
}

/** A valid IANA zone name (e.g. "Asia/Karachi"), else UTC. */
export function resolveTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** Hour (0-23) and weekday (0=Sunday) of a moment in the given zone. */
export function localHourAndDay(date: Date, timeZone: string): { hour: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Sun';
  return { hour, day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday) };
}

export function formatWindow(startHour: number, hours = WINDOW_HOURS, timeZone = 'UTC'): string {
  return `${hourLabel(startHour)} - ${hourLabel(startHour + hours)} (${timeZone})`;
}

/**
 * Best 3-hour window and weekday by median engagement, with minimum sample sizes.
 * Hours and weekdays are bucketed in `timeZone` (the creator's), so the answer reads as local time.
 * `startHourUtc` is kept as the field name for compatibility; it is the start hour in `timeZone`.
 */
export function analyzeTiming(stats: PostStat[], timeZone = 'UTC'): TimingInsight {
  const tz = resolveTimeZone(timeZone);
  const timed = stats.filter((s) => s.postedAt);
  const windows = new Map<number, number[]>();
  const days = new Map<number, number[]>();
  for (const s of timed) {
    const local = localHourAndDay(s.postedAt!, tz);
    const start = Math.floor(local.hour / WINDOW_HOURS) * WINDOW_HOURS;
    windows.set(start, [...(windows.get(start) || []), s.engagement]);
    const day = local.day;
    days.set(day, [...(days.get(day) || []), s.engagement]);
  }

  let day: string | null = null;
  if (timed.length >= MIN_TIMED_POSTS_FOR_DAY) {
    const bestDay = [...days.entries()]
      .filter(([, v]) => v.length >= MIN_POSTS_PER_DAY)
      .sort((a, b) => median(b[1]) - median(a[1]))[0];
    if (bestDay) day = DAY_NAMES[bestDay[0]];
  }

  const qualified = [...windows.entries()].filter(([, v]) => v.length >= MIN_POSTS_PER_WINDOW);
  if (timed.length >= MIN_TIMED_POSTS && qualified.length >= 2) {
    const [start, values] = qualified.sort((a, b) => median(b[1]) - median(a[1]))[0];
    return {
      source: 'own_posts',
      startHourUtc: start,
      window: formatWindow(start, WINDOW_HOURS, tz),
      day,
      summary: `Your posts in this window have the highest median engagement (${values.length} of ${timed.length} timed posts)`,
    };
  }

  const habit = [...windows.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  if (habit && habit[1].length >= MIN_POSTS_PER_WINDOW) {
    return {
      source: 'posting_habit',
      startHourUtc: habit[0],
      window: formatWindow(habit[0], WINDOW_HOURS, tz),
      day,
      summary: `Not enough posts to compare times reliably; this is when you post most often (${habit[1].length} of ${timed.length} posts)`,
    };
  }

  return {
    source: 'default',
    startHourUtc: 18,
    window: formatWindow(18, WINDOW_HOURS, tz),
    day,
    summary: `Only ${timed.length} timed post(s), too few to find your best time; this is a general evening default`,
  };
}

export function topPosts(stats: PostStat[], limit = 5): PostStat[] {
  return [...stats].sort((a, b) => b.engagement - a.engagement).slice(0, limit);
}

/** Reach-bait tags (#fyp, #viral, #explore...) that carry no topic signal. */
export function isLowValueHashtag(tag: string): boolean {
  const t = tag.toLowerCase().replace(/^#/, '');
  return (
    t.length > 30 ||
    /^f+y+p+/u.test(t) ||
    /^(viral|viralpost|viralvideo|explore|explorepage|explorer|trending|trend|foryou|foryoupage|reels|reel|reelsinstagram|instagood|instagram|like4like|follow4follow|followforfollow)$/.test(
      t,
    )
  );
}

/** Hashtags the creator actually uses, most frequent first. */
export function topHashtags(stats: PostStat[], limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const s of stats)
    for (const h of new Set(s.hashtags)) counts.set(h, (counts.get(h) || 0) + 1);
  return [...counts.entries()]
    .filter(([tag]) => !isLowValueHashtag(tag))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag]) => tag);
}

export function dataConfidence(postCount: number): 'low' | 'medium' | 'high' {
  if (postCount >= 30) return 'high';
  if (postCount >= 10) return 'medium';
  return 'low';
}

// ---------------------------------------------------------------------------
// Trend relevance
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  `the and for with this that from your you are was were have has had not but all any can her his its our out who what when where why how will just more most some such than then them they there these those into over also only very about after again been being both each few other same so too until while which whom would could should does doing done here like make made many much must need now off once own per say see seen set she him use used way well yet new day days time year years life best good great love today live news video videos post posts page official world people one two get got via amp content creator creators update updates event events announcement announcements insights tips personal brand core public office general daily community`.split(
    ' ',
  ),
);

function keywords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  return new Set(words.filter((w) => !STOPWORDS.has(w) && !/^\d+$/.test(w)));
}

/**
 * Whole-word overlap between a trend and the creator's niche vocabulary.
 * A trend is related only if a niche word is in its title, or at least two distinct
 * niche words are in its news headline; a single generic headline hit is noise.
 */
export function scoreTrendRelevance(
  title: string,
  headline: string,
  nicheVocabulary: Set<string>,
): { score: number; relevant: boolean; matched: string[] } {
  const inTitle = [...keywords(title)].filter((w) => nicheVocabulary.has(w));
  const inHeadline = [...keywords(headline)].filter(
    (w) => nicheVocabulary.has(w) && !inTitle.includes(w),
  );
  return {
    score: inTitle.length * 2 + inHeadline.length,
    relevant: inTitle.length >= 1 || inHeadline.length >= 2,
    matched: [...inTitle, ...inHeadline],
  };
}

export function buildNicheVocabulary(parts: {
  niche: string;
  subNiche: string;
  pillars: string[];
  bio: string;
  hashtags: string[];
}): Set<string> {
  return keywords(
    [parts.niche, parts.subNiche, ...parts.pillars, parts.bio, ...parts.hashtags].join(' '),
  );
}
