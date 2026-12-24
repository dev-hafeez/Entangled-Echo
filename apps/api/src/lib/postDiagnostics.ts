/**
 * Post Performance Diagnostics & Actionable Recommendations (FR-16)
 * Calculates percentile-calibrated performance scores, explains exact scoring factors,
 * and provides concrete improvement advice tailored to each individual post.
 */

export interface PostDiagnostic {
  score: number;
  tier: 'Top Performing' | 'Above Average' | 'Average' | 'Needs Improvement';
  why: string;
  improvements: string[];
}

export function computePostDiagnostics(
  posts: any[],
  followersCount: number = 1000
): Map<string, PostDiagnostic> {
  const diagnosticsMap = new Map<string, PostDiagnostic>();
  if (!posts || posts.length === 0) return diagnosticsMap;

  const validFollowers = Math.max(followersCount, 50);

  // 1. Normalize this post's available metrics
  const evaluatedPosts = posts.map((p, originalIndex) => {
    const likes = p.likes_count ?? p.likesCount ?? null;
    const comments = p.comments_count ?? p.commentsCount ?? null;
    const views = p.views_count ?? p.viewsCount ?? null;
    const knownLikes = Number.isFinite(likes) ? Number(likes) : null;
    const knownComments = Number.isFinite(comments) ? Number(comments) : null;
    const knownViews = Number.isFinite(views) ? Number(views) : null;
    const effectiveReach = knownViews && knownViews > 0 ? knownViews : validFollowers;

    const rawEngagement =
      (knownLikes ?? 0) + (knownComments ?? 0) * 3;
    const erRate = effectiveReach > 0
      ? rawEngagement / effectiveReach
      : 0;
    const key = p.id || p.shortcode || `post-${originalIndex}`;

    return {
      key,
      likes: knownLikes,
      comments: knownComments,
      views: knownViews,
      rawEngagement,
      erRate,
      mediaType: (p.media_type || p.mediaType || 'image').toLowerCase(),
      caption: typeof p.caption === 'string' ? p.caption.trim() : '',
      hashtags: Array.isArray(p.hashtags) ? p.hashtags : [],
      postedAt: p.posted_at || p.postedAt || null,
      originalIndex,
    };
  });

  const knownLikes = evaluatedPosts
    .map((p) => p.likes)
    .filter((value): value is number => value !== null);
  const knownComments = evaluatedPosts
    .map((p) => p.comments)
    .filter((value): value is number => value !== null);
  const knownViews = evaluatedPosts
    .map((p) => p.views)
    .filter((value): value is number => value !== null);

  const count = evaluatedPosts.length;
  const avgLikes = knownLikes.length > 0
    ? Math.round(knownLikes.reduce((sum, value) => sum + value, 0) / knownLikes.length)
    : null;
  const avgComments = knownComments.length > 0
    ? Math.round(knownComments.reduce((sum, value) => sum + value, 0) / knownComments.length)
    : null;
  const avgER = evaluatedPosts.reduce((sum, p) => sum + p.erRate, 0) / count;

  const sorted = [...evaluatedPosts].sort((a, b) => a.rawEngagement - b.rawEngagement);
  const rankMap = new Map<string, number>();
  sorted.forEach((p, rank) => rankMap.set(p.key, rank));

  evaluatedPosts.forEach((post) => {
    const rank = rankMap.get(post.key) ?? 0;
    const percentile = count > 1 ? rank / (count - 1) : 0.5;
    const ratioVsAvg = avgER > 0 ? post.erRate / avgER : 1;

    let score = Math.round(30 + percentile * 45 + Math.min(ratioVsAvg, 2.5) * 10);
    score = Math.max(25, Math.min(98, score));

    let tier: PostDiagnostic['tier'] = 'Average';
    if (score >= 85) tier = 'Top Performing';
    else if (score >= 70) tier = 'Above Average';
    else if (score < 50) tier = 'Needs Improvement';

    const whyParts: string[] = [];

    if (post.likes !== null && avgLikes !== null) {
      const diff = avgLikes > 0
        ? Math.round(((post.likes - avgLikes) / avgLikes) * 100)
        : 0;
      if (diff >= 15) {
        whyParts.push(`${post.likes.toLocaleString()} likes are ${diff}% above this account's average of ${avgLikes.toLocaleString()}.`);
      } else if (diff <= -15) {
        whyParts.push(`${post.likes.toLocaleString()} likes are ${Math.abs(diff)}% below this account's average of ${avgLikes.toLocaleString()}.`);
      } else {
        whyParts.push(`${post.likes.toLocaleString()} likes are close to this account's average of ${avgLikes.toLocaleString()}.`);
      }
    } else {
      whyParts.push('Like volume is not available from the connected data source.');
    }

    if (post.comments !== null) {
      const commentRatio = post.likes && post.likes > 0
        ? post.comments / post.likes
        : null;
      if (commentRatio !== null && commentRatio >= 0.15) {
        whyParts.push(`${post.comments.toLocaleString()} comments indicate unusually strong conversation depth (${(commentRatio * 100).toFixed(1)}% of likes).`);
      } else if (commentRatio !== null && commentRatio >= 0.05) {
        whyParts.push(`${post.comments.toLocaleString()} comments show a balanced level of follower discussion.`);
      } else {
        whyParts.push(`${post.comments.toLocaleString()} comments indicate primarily passive interaction for this post.`);
      }
    } else {
      whyParts.push('Comment count is not available from the connected data source.');
    }

    if (post.views !== null) {
      whyParts.push(`${post.views.toLocaleString()} views provide a direct reach baseline for this post.`);
    }

    if (post.mediaType.includes('carousel')) {
      whyParts.push('Carousel format may improve dwell time because each slide adds an additional viewing opportunity.');
    } else if (post.mediaType.includes('video') || post.mediaType.includes('reel')) {
      whyParts.push('Video/reel format can contribute more weighted engagement, so compare this post with other motion posts first.');
    } else if (post.mediaType.includes('image') || post.mediaType.includes('photo')) {
      whyParts.push('The static image format may produce quick viewing rather than extended watch-time.');
    }

    if (post.postedAt) {
      const date = new Date(post.postedAt);
      if (!Number.isNaN(date.getTime())) {
        whyParts.push(`This post was published at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} on ${date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}.`);
      }
    }

    const why = whyParts.join(' ');
    const improvements: string[] = [];

    if (post.hashtags.length === 0) {
      improvements.push('Discovery: Add 3–5 specific niche hashtags that describe the topic, audience, and content format.');
    } else if (post.hashtags.length > 12) {
      improvements.push(`Tag Hygiene: This post uses ${post.hashtags.length} hashtags; reduce it to 5–8 highly relevant tags.`);
    }

    const commentRatio = post.likes && post.likes > 0 && post.comments !== null
      ? post.comments / post.likes
      : null;
    if (commentRatio !== null && commentRatio < 0.05) {
      improvements.push('Conversation: End the caption with one specific question related to this post rather than a broad “thoughts?” prompt.');
    } else if (commentRatio === null) {
      improvements.push('Measurement: Connect comment metrics for a clearer conversation-depth diagnosis.');
    }

    if (!post.caption) {
      improvements.push('Storytelling: Add a 2–3 sentence description that explains the context, key idea, and next step for the viewer.');
    } else if (post.caption.length < 40) {
      improvements.push(`Caption: This caption is ${post.caption.length} characters; add a clear context sentence and one specific call to action.`);
    } else if (post.caption.length > 400 && !post.caption.includes('\\n')) {
      improvements.push('Readability: Split this long caption into short mobile-friendly paragraphs and keep the opening line focused.');
    }

    if (post.mediaType === 'image' || post.mediaType === 'photo') {
      improvements.push('Format: Test the same idea as a 3–5 slide carousel or short motion clip, then compare saves and views.');
    }

    if (post.postedAt) {
      const date = new Date(post.postedAt);
      if (!Number.isNaN(date.getTime())) {
        const hour = date.getHours();
        if (hour < 8) {
          improvements.push(`Timing: This post went live around ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}; compare it with a repeat posted during a known active window.`);
        }
      }
    }

    if (post.likes !== null && avgLikes !== null && post.likes >= avgLikes * 1.15) {
      improvements.push('Retention: Preserve this post’s strongest hook and visual style, then reuse the concept with a fresh angle.');
    } else if (post.comments !== null && avgComments !== null && post.comments >= avgComments * 1.2) {
      improvements.push('Community: Continue the best-performing discussion thread by replying to key comments and saving common questions for a follow-up post.');
    } else if (score >= 85) {
      improvements.push('Replication: Reuse this post’s strongest content element in the next test while changing only one variable.');
    }

    if (post.views === null && knownViews.length === 0) {
      improvements.push('Measurement: Reconnect view metrics to compare reach and interaction rather than judging likes alone.');
    }

    if (improvements.length === 0) {
      improvements.push('Maintain: Keep this format and test one controlled change to caption, timing, or opening hook.');
    }

    diagnosticsMap.set(post.key, {
      score,
      tier,
      why,
      improvements: improvements.slice(0, 4),
    });
  });

  return diagnosticsMap;
}
