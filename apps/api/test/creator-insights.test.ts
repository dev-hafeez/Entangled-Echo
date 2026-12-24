import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeFormats,
  analyzeTiming,
  buildNicheVocabulary,
  isLowValueHashtag,
  localHourAndDay,
  resolveTimeZone,
  scoreTrendRelevance,
  toPostStats,
  topHashtags,
} from '../src/lib/creator-insights.js';

const post = (mediaType: string, likes: number, postedAt: string, caption = '') => ({
  mediaType,
  likesCount: likes,
  commentsCount: 0,
  postedAt,
  caption,
});

describe('toPostStats', () => {
  it('normalises engagement by followers and extracts hashtags', () => {
    const [s] = toPostStats([post('GraphVideo', 50, '2026-01-01T10:00:00Z', 'hi #Cricket #fyp')], 1000);
    assert.equal(s.engagement, 0.05);
    assert.deepEqual(s.hashtags, ['cricket', 'fyp']);
  });

  it('treats an invalid date as untimed', () => {
    const [s] = toPostStats([post('image', 1, 'not a date')], 100);
    assert.equal(s.postedAt, null);
  });
});

describe('analyzeFormats', () => {
  it('falls back to the benchmark when there are too few posts', () => {
    const stats = toPostStats([post('reel', 10, '2026-01-01T00:00:00Z')], 100);
    const r = analyzeFormats(stats, {}, { carousel: { mean_lift: 0.2 }, reel: { mean_lift: 0.1 } }, 'micro');
    assert.equal(r.source, 'benchmark');
    assert.equal(r.best, 'carousel');
  });

  it("uses the creator's own medians when there is enough data", () => {
    const posts = [];
    for (let i = 0; i < 6; i++) posts.push(post('reel', 100, '2026-01-01T00:00:00Z'));
    for (let i = 0; i < 6; i++) posts.push(post('GraphImage', 10, '2026-01-01T00:00:00Z'));
    const r = analyzeFormats(toPostStats(posts, 1000), {}, undefined, 'micro');
    assert.equal(r.best, 'reel');
    assert.notEqual(r.source, 'benchmark');
  });
});

describe('timezones', () => {
  it('rejects unknown zones', () => {
    assert.equal(resolveTimeZone('Mars/Base'), 'UTC');
    assert.equal(resolveTimeZone(undefined), 'UTC');
    assert.equal(resolveTimeZone('Asia/Karachi'), 'Asia/Karachi');
  });

  it('converts hour and weekday into the zone', () => {
    // 2026-01-04 is a Sunday; 22:00 UTC is 03:00 Monday in Karachi (UTC+5)
    assert.deepEqual(localHourAndDay(new Date('2026-01-04T22:00:00Z'), 'Asia/Karachi'), { hour: 3, day: 1 });
    assert.deepEqual(localHourAndDay(new Date('2026-01-04T22:00:00Z'), 'UTC'), { hour: 22, day: 0 });
  });

  it('reports the best window in local time', () => {
    const posts = [];
    // strong posts at 14:00 UTC (19:00 Karachi), weak posts at 02:00 UTC (07:00 Karachi)
    for (let d = 1; d <= 5; d++) posts.push(post('reel', 100, `2026-02-0${d}T14:00:00Z`));
    for (let d = 1; d <= 5; d++) posts.push(post('reel', 5, `2026-02-0${d}T02:00:00Z`));
    const stats = toPostStats(posts, 1000);
    const utc = analyzeTiming(stats, 'UTC');
    const pk = analyzeTiming(stats, 'Asia/Karachi');
    assert.equal(utc.source, 'own_posts');
    assert.equal(utc.startHourUtc, 12);
    assert.equal(pk.startHourUtc, 18);
    assert.match(pk.window, /6:00 PM - 9:00 PM \(Asia\/Karachi\)/);
  });

  it('does not claim a measured window with too few posts', () => {
    const r = analyzeTiming(toPostStats([post('reel', 1, '2026-01-01T10:00:00Z')], 100));
    assert.equal(r.source, 'default');
  });
});

describe('hashtags', () => {
  it('filters reach-bait tags', () => {
    for (const t of ['fyp', 'fypシ', 'fyppp', 'viral', '#explorepage']) assert.ok(isLowValueHashtag(t), t);
    for (const t of ['cricket', 'streetfood']) assert.ok(!isLowValueHashtag(t), t);
  });

  it('ranks the creator tags by frequency', () => {
    const stats = toPostStats(
      [post('reel', 1, '', '#food #fyp'), post('reel', 1, '', '#food #travel'), post('reel', 1, '', '#food')],
      10,
    );
    assert.deepEqual(topHashtags(stats), ['food', 'travel']);
  });
});

describe('scoreTrendRelevance', () => {
  const vocab = buildNicheVocabulary({
    niche: 'Cricket',
    subNiche: 'Pakistan cricket team',
    pillars: ['match analysis'],
    bio: '',
    hashtags: ['babarazam'],
  });

  it('accepts a niche word in the trend title', () => {
    assert.ok(scoreTrendRelevance('Pakistan vs India cricket', '', vocab).relevant);
  });

  it('rejects unrelated trends and single generic headline hits', () => {
    assert.ok(!scoreTrendRelevance('Taylor Swift tour', 'tickets sold out', vocab).relevant);
    assert.ok(!scoreTrendRelevance('Stock market', 'team earnings beat estimates', vocab).relevant);
  });
});
