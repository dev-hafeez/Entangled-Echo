'use client';

import { useState, useEffect, useRef } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import {
  TrendingUp,
  FileText,
  Clock,
  Video,
  Layers,
  Image as ImageIcon,
  Copy,
  Check,
  BookmarkPlus,
  BookmarkCheck,
  ChevronRight,
  Flame,
  Globe,
  RefreshCw,
  Compass,
  Lightbulb,
  Circle,
  Calendar,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';

export default function RecommendationsPage() {
  const { user, isLoaded } = useUser();
  const sessionVersion = useRef(0);
  const [handle, setHandle] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [recsData, setRecsData] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedRec, setExpandedRec] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'all' | 'reels' | 'carousels' | 'posts'>('all');
  const [scheduleRec, setScheduleRec] = useState<any>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleCaption, setScheduleCaption] = useState('');
  const [scheduleHashtags, setScheduleHashtags] = useState('');
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleSuccess, setScheduleSuccess] = useState('');
  const [savedDraftTitles, setSavedDraftTitles] = useState<Set<string>>(new Set());
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [saveDraftError, setSaveDraftError] = useState('');

  // Load user handle and generate recommendations
  useEffect(() => {
    const version = ++sessionVersion.current;
    setHandle('');
    setRecsData(null);
    setSavedDraftTitles(new Set());
    if (!isLoaded) return () => { sessionVersion.current += 1; };
    if (!user) {
      setLoading(false);
      return () => { sessionVersion.current += 1; };
    }

    const resolveHandle = async () => {
      const userProfile = await api.getUserProfile(user.id).catch(() => null);
      if (version !== sessionVersion.current) return;
      const resolved = userProfile?.profile?.handle || '';
      setHandle(resolved);
      if (!resolved) {
        setLoading(false);
        return;
      }
      loadSavedDrafts(resolved, version);
      fetchRecommendations(resolved, false, version);
    };

    resolveHandle();
    return () => { sessionVersion.current += 1; };
  }, [isLoaded, user]);

  const recommendationKey = (rec: any) => String(rec.title || rec.id || '').trim().toLowerCase();

  const loadSavedDrafts = async (targetHandle: string, version = sessionVersion.current) => {
    if (!user?.id) return;
    try {
      const result = await api.getScheduledPosts(user.id, targetHandle);
      if (version !== sessionVersion.current) return;
      const titles = (result?.posts || [])
        .filter((post: any) => post.status === 'DRAFT' && post.recommendation?.title)
        .map((post: any) => String(post.recommendation.title).trim().toLowerCase());
      setSavedDraftTitles(new Set(titles));
    } catch (error) {
      console.error('Failed to load saved recommendation drafts:', error);
    }
  };

  const saveRecommendationDraft = async (rec: any) => {
    if (!user?.id || !handle) return;
    const key = recommendationKey(rec);
    if (savedDraftTitles.has(key)) return;

    setSavingDraftId(String(rec.id));
    setSaveDraftError('');
    const hashtags = (rec.suggested_hashtags || [])
      .map((tag: string) => String(tag).trim().replace(/^#/, ''))
      .filter(Boolean);

    try {
      await api.createScheduledPost({
        userId: user.id,
        accountHandle: handle,
        caption: rec.caption_draft || '',
        hashtags,
        mediaType: rec.recommended_format === 'video' || rec.recommended_format === 'reel'
          ? 'video'
          : rec.recommended_format === 'carousel'
            ? 'carousel'
            : 'image',
        platform: 'instagram',
        scheduledTime: new Date().toISOString(),
        status: 'DRAFT',
        aiSuggestedSlot: true,
        confidenceScore: rec.niche_match_score || 85,
        recommendation: {
          title: rec.title || 'Saved recommendation',
          rationale: rec.rationale || '',
          recommended_format: rec.recommended_format || 'image',
          recommended_day: rec.recommended_day || '',
          optimal_posting_time: rec.optimal_posting_time || '',
          niche_match_score: rec.niche_match_score,
          creation_blueprint: rec.creation_blueprint || null,
        },
      });
      setSavedDraftTitles((previous) => new Set(previous).add(key));
    } catch (error) {
      setSaveDraftError(error instanceof Error ? error.message : 'Could not save this recommendation.');
    } finally {
      setSavingDraftId(null);
    }
  };

  const fetchRecommendations = async (
    targetHandle: string,
    refresh: boolean = false,
    version = sessionVersion.current
  ) => {
    if (!targetHandle) {
      setRecsData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.generateRecommendations(targetHandle, 'instagram', refresh);
      if (version === sessionVersion.current) setRecsData(data);
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      if (version === sessionVersion.current) setLoading(false);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openScheduleEditor = (rec: any) => {
    setScheduleRec(rec);
    setScheduleCaption(rec.caption_draft || '');
    setScheduleHashtags((rec.suggested_hashtags || []).join(' '));
    setScheduleError('');
    setScheduleSuccess('');

    const now = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const suggestedDay = String(rec.recommended_day || 'Wednesday').split(/[ (]/)[0];
    const desiredDay = dayNames.indexOf(suggestedDay);

    const timeMatch = String(rec.optimal_posting_time || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    let hour = 18;
    if (timeMatch) {
      hour = parseInt(timeMatch[1], 10) % 12;
      if (timeMatch[3].toUpperCase() === 'PM') hour += 12;
    }

    const target = new Date(now);
    if (desiredDay >= 0) {
      let delta = (desiredDay - target.getDay() + 7) % 7;
      if (delta === 0) delta = 7;
      target.setDate(target.getDate() + delta);
    } else {
      target.setDate(target.getDate() + 1);
    }
    target.setHours(hour, 0, 0, 0);

    const localValue = new Date(target.getTime() - target.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setScheduleDateTime(localValue);
  };

  const submitSchedule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!scheduleRec || !scheduleDateTime || !scheduleCaption.trim()) {
      setScheduleError('Choose a date and add a caption before scheduling.');
      return;
    }

    const scheduledTime = new Date(scheduleDateTime);
    if (Number.isNaN(scheduledTime.getTime()) || scheduledTime <= new Date()) {
      setScheduleError('Choose a future date and time.');
      return;
    }

    setScheduleSubmitting(true);
    setScheduleError('');
    setScheduleSuccess('');

    const hashtags = scheduleHashtags
      .split(/\s+/)
      .map((tag) => tag.trim().replace(/^#/, ''))
      .filter(Boolean);

    try {
      await api.createScheduledPost({
        userId: user!.id,
        accountHandle: handle,
        caption: scheduleCaption.trim(),
        hashtags,
        mediaType: scheduleRec.recommended_format === 'video' || scheduleRec.recommended_format === 'reel'
          ? 'video'
          : scheduleRec.recommended_format === 'carousel'
            ? 'carousel'
            : 'image',
        platform: 'instagram',
        scheduledTime: scheduledTime.toISOString(),
        status: 'SCHEDULED',
        aiSuggestedSlot: true,
        confidenceScore: scheduleRec.niche_match_score || 85,
      });

      setScheduleSuccess('Post added to your calendar.');

      if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => undefined);
      } else if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Post scheduled', {
          body: `Your ${scheduleRec.recommended_format} post for @${handle} was added to the calendar.`,
        });
      }

      setTimeout(() => setScheduleRec(null), 900);
    } catch (error: any) {
      setScheduleError(error.message || 'Could not add this post to the calendar.');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const formatIcon = (fmt: string) => {
    switch (fmt?.toLowerCase()) {
      case 'reel':
      case 'video':
        return <Video className="w-4 h-4 text-[#285a49]" />;
      case 'carousel':
        return <Layers className="w-4 h-4 text-[#347761]" />;
      default:
        return <ImageIcon className="w-4 h-4 text-[#20372d]" />;
    }
  };

  const filteredRecs =
    recsData?.recommendations?.filter((r: any) => {
      if (activeTab === 'reels') return r.recommended_format === 'reel' || r.recommended_format === 'video';
      if (activeTab === 'carousels') return r.recommended_format === 'carousel';
      if (activeTab === 'posts') return r.recommended_format === 'image';
      return true;
    }) || [];

  return (
    <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-16">
      {/* Top Header & Context Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e3e8e1] pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1b3026] tracking-tight">
            AI Content Recommendations
          </h1>
          <p className="text-sm text-[#55635a] mt-1 max-w-2xl leading-relaxed">
            Simple ideas tailored to your account, with a suggested format and time to post.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {handle && (
            <div className="flex items-center gap-1.5 bg-[#f0f4ee] border border-[#d8e0d5] px-3 py-1.5 rounded-full text-xs font-semibold text-[#20372d]">
              <span>@{handle}</span>
            </div>
          )}
          <button
            onClick={() => handle && fetchRecommendations(handle, true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#20372d] border border-[#20372d] hover:bg-white hover:text-[#20372d] hover:border-[#20372d] rounded-lg transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh ideas</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 border-4 border-[#e3e8e1] border-t-[#20372d] rounded-full animate-spin" />
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold text-[#1b3026]">
              Finding ideas for your account...
            </p>
            <p className="text-xs text-[#748379]">
              This usually takes a few seconds.
            </p>
          </div>
        </div>
      ) : !handle ? (
        <div className="rounded-xl border border-dashed border-[#d8e0d5] bg-white px-6 py-14 text-center">
          <h2 className="text-lg font-bold text-[#1b3026]">Connect your Instagram account</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#55635a]">
            Recommendations will appear here after you link an account to your profile.
          </p>
          <Link
            href="/dashboard?change_account=1"
            className="mt-5 inline-flex rounded-lg bg-[#20372d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#285a49]"
          >
            Connect Instagram
          </Link>
        </div>
      ) : (
        <>
          {saveDraftError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
              {saveDraftError}
            </p>
          )}
          {/* Creator Intel Highlights Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border-2 border-[#151515] bg-green-300 shadow-[4px_4px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-white border-2 border-[#151515] text-[#151515] shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#151515]">Classified Niche</span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {recsData?.user_niche || 'Digital Creator'}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-[#151515] bg-[#79d7ff] shadow-[4px_4px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-white border-2 border-[#151515] text-[#151515] shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#151515]">Recommended Format</span>
                <div className="text-sm font-bold text-[#1b3026] capitalize leading-tight flex items-center gap-1.5">
                  {formatIcon(recsData?.dominant_format_recommendation)}
                  <span>{recsData?.dominant_format_recommendation || 'Reels'}</span>
                </div>
                {recsData?.insights?.format?.summary && (
                  <p className="text-[11px] leading-snug text-[#151515]/80">
                    {recsData.insights.format.summary}
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-[#151515] bg-[#f58ac7] shadow-[4px_4px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-white border-2 border-[#151515] text-[#151515] shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#151515]">
                  {recsData?.insights?.timing?.source === 'own_posts'
                    ? 'Peak Engagement Window'
                    : 'Suggested Posting Window'}
                </span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {recsData?.optimal_time_window || '6:00 PM - 8:00 PM UTC'}
                </div>
                {recsData?.insights?.timing?.summary && (
                  <p className="text-[11px] leading-snug text-[#151515]/80">
                    {recsData.insights.timing.summary}
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-[#151515] bg-[#8e75f9] shadow-[4px_4px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-white border-2 border-[#151515] text-[#151515] shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#151515]">Target Language</span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {recsData?.language_preference || 'English'}
                </div>
              </div>
            </div>
          </div>

          {recsData?.insights?.confidence === 'low' && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              Only {recsData.insights.posts_analyzed} post(s) analysed so far, so these ideas are
              starting points rather than proven patterns. Sync more posts for sharper recommendations.
            </p>
          )}
          {recsData?.generator === 'offline' && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              The AI writer is unavailable, so these ideas come straight from your top posts and
              pillars without drafted captions. Refresh in a moment to try again.
            </p>
          )}

          {/* Live Google Trends Real-Time Ticker */}
          {recsData?.live_trend_signals && recsData.live_trend_signals.length > 0 && (
            <div className="p-3.5 bg-[#f0f4ee] border border-[#d8e0d5] rounded-xl flex flex-col md:flex-row md:items-center gap-3 text-xs shadow-xs">
              <div className="flex items-center gap-2 font-bold text-[#1b3026] shrink-0">
                <Flame className="w-4 h-4 text-[#285a49]" />
                <span>Live trends related to your niche:</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto py-0.5">
                {recsData.live_trend_signals.map((trend: any, idx: number) => {
                  const title = typeof trend === 'string' ? trend : trend.title;
                  const traffic = typeof trend === 'object' ? trend.traffic : null;
                  return (
                    <span
                      key={idx}
                      className="bg-white border border-[#d8e0d5] text-[#1b3026] font-medium px-2.5 py-1 rounded-md shrink-0 flex items-center gap-1.5 shadow-xs"
                    >
                      <span className="font-bold text-[#285a49]">#{idx + 1}</span>
                      <span>{title}</span>
                      {traffic && (
                        <span className="text-[10px] font-semibold text-[#20372d] bg-[#f0f4ee] border border-[#d8e0d5] px-1.5 py-0.5 rounded">
                          {traffic}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Format Filter Tabs */}
          <div className="flex items-center justify-between gap-4 border-b border-[#e3e8e1] pb-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'all'
                    ? 'bg-green-300 text-[#151515] border-2 border-[#151515] shadow-[3px_3px_0_#151515]'
                    : 'bg-white text-[#55635a] border-2 border-[#151515] hover:bg-green-300 hover:text-[#151515]'
                }`}
              >
                All Opportunities ({recsData?.recommendations?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('reels')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'reels'
                    ? 'bg-[#79d7ff] text-[#151515] border-2 border-[#151515] shadow-[3px_3px_0_#151515]'
                    : 'bg-white text-[#55635a] border-2 border-[#151515] hover:bg-[#79d7ff] hover:text-[#151515]'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Reels</span>
              </button>
              <button
                onClick={() => setActiveTab('carousels')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'carousels'
                    ? 'bg-[#f58ac7] text-[#151515] border-2 border-[#151515] shadow-[3px_3px_0_#151515]'
                    : 'bg-white text-[#55635a] border-2 border-[#151515] hover:bg-[#f58ac7] hover:text-[#151515]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Carousels</span>
              </button>
              <button
                onClick={() => setActiveTab('posts')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'posts'
                    ? 'bg-[#8e75f9] text-white border-2 border-[#151515] shadow-[3px_3px_0_#151515]'
                    : 'bg-white text-[#55635a] border-2 border-[#151515] hover:bg-[#8e75f9] hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Posts</span>
              </button>
            </div>

          </div>

          {/* Recommendations Content Cards */}
          <div className="space-y-6">
            {filteredRecs.map((rec: any, idx: number) => {
              const isExpanded = expandedRec === rec.id;
              return (
                <div
                  key={rec.id || idx}
                  className="rounded-2xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden"
                >
                  {/* Top Opportunity Bar */}
                  <div className="p-5 sm:p-6 flex flex-col gap-4 bg-white">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#285a49] bg-[#eef6eb] px-2.5 py-1 rounded-full border border-[#cbe2c5]">
                            {rec.basis === 'trend' && rec.trend_topic
                              ? `Live trend: ${rec.trend_topic}`
                              : rec.basis === 'top_post'
                                ? 'Builds on one of your top posts'
                                : rec.pillar
                                  ? `${rec.pillar} pillar`
                                  : 'Recommended for your audience'}
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-[#1b3026] tracking-tight">
                          {rec.title}
                        </h3>
                        <p className="text-sm text-[#55635a] leading-relaxed max-w-3xl">
                          {rec.rationale}
                        </p>
                        {Array.isArray(rec.evidence) && rec.evidence.length > 0 && (
                          <ul className="max-w-3xl list-disc space-y-0.5 pl-4 text-xs text-[#748379]">
                            {rec.evidence.map((line: string, eIdx: number) => (
                              <li key={eIdx}>{line}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                        <button
                          type="button"
                          onClick={() => saveRecommendationDraft(rec)}
                          disabled={savingDraftId === String(rec.id) || savedDraftTitles.has(recommendationKey(rec))}
                          className="px-3.5 py-2 text-xs font-semibold text-[#20372d] bg-white border border-[#d8e0d5] hover:bg-[#f0f4ee] rounded-lg transition-colors shadow-sm flex items-center gap-1.5 disabled:cursor-default disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                        >
                          {savedDraftTitles.has(recommendationKey(rec)) ? (
                            <><BookmarkCheck className="w-3.5 h-3.5" /><span>Saved</span></>
                          ) : savingDraftId === String(rec.id) ? (
                            <><RefreshCw className="w-3.5 h-3.5 animate-spin" /><span>Saving...</span></>
                          ) : (
                            <><BookmarkPlus className="w-3.5 h-3.5" /><span>Save Draft</span></>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openScheduleEditor(rec)}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#285a49] border border-[#285a49] hover:bg-[#20372d] rounded-lg transition-colors shadow-sm flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Schedule Post</span>
                        </button>
                        <button
                          onClick={() => setExpandedRec(isExpanded ? '' : rec.id)}
                          aria-expanded={isExpanded}
                          className="px-3.5 py-2 text-xs font-semibold text-[#20372d] bg-white border border-[#d8e0d5] hover:bg-[#f0f4ee] rounded-lg transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                        >
                          <span>{isExpanded ? 'Hide details' : 'More details'}</span>
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f4ee] px-3 py-1.5 font-medium capitalize text-[#20372d]">
                        {formatIcon(rec.recommended_format)}
                        {rec.recommended_format || 'Post'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f4ee] px-3 py-1.5 font-medium text-[#20372d]">
                        <Calendar className="h-3.5 w-3.5 text-[#285a49]" />
                        {rec.recommended_day || 'Any day'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f4ee] px-3 py-1.5 font-medium text-[#20372d]">
                        <Clock className="h-3.5 w-3.5 text-[#285a49]" />
                        {rec.optimal_posting_time || 'Time not specified'}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <>
                      {/* Caption & Hashtag Draft Box */}
                      <div className="border-t border-[#e3e8e1] p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#1b3026] uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#285a49]" />
                            Generated Caption Draft ({recsData?.language_preference || 'English'})
                          </span>
                          <button
                            onClick={() => handleCopy(rec.caption_draft, `cap_${rec.id}`)}
                            className="text-xs font-semibold text-[#285a49] hover:text-[#1b3026] flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded px-1.5 py-0.5"
                          >
                            {copiedId === `cap_${rec.id}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#285a49]" />
                                <span className="text-[#285a49]">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Caption</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="p-4 rounded-xl bg-[#f0f4ee] border border-[#e3e8e1] text-sm text-[#1b3026] leading-relaxed font-normal">
                          {rec.caption_draft}
                        </div>

                        {/* Hashtags */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-xs font-medium text-[#748379]">Suggested Tags:</span>
                          {rec.suggested_hashtags?.map((tag: string, tIdx: number) => (
                            <span
                              key={tIdx}
                              className="text-xs font-mono font-medium px-2.5 py-0.5 rounded-md bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Expanded Creation Blueprint (How to Create It) */}
                  {isExpanded && rec.creation_blueprint && (
                    <div className="space-y-5 border-t-2 border-[#151515] bg-[#fffdf5] p-5 sm:p-6 animate-in fade-in duration-200">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center border-2 border-[#151515] bg-[#c9ff4a] text-[#151515] shadow-[3px_3px_0_#151515]">
                          <Lightbulb className="h-5 w-5" />
                        </span>
                        <h4 className="text-base font-extrabold tracking-tight text-[#151515]">
                          Production Blueprint: How to Create This Content
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2 border-2 border-[#151515] bg-[#79d7ff] p-4 shadow-[3px_3px_0_#151515]">
                          <span className="inline-flex border-2 border-[#151515] bg-white px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-[#151515]">
                            1. Hook (First 3s)
                          </span>
                          <p className="text-sm font-medium leading-relaxed text-[#151515]">
                            {rec.creation_blueprint.hook}
                          </p>
                        </div>

                        <div className="space-y-2 border-2 border-[#151515] bg-[#f58ac7] p-4 shadow-[3px_3px_0_#151515]">
                          <span className="inline-flex border-2 border-[#151515] bg-white px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-[#151515]">
                            2. Value Delivery (15-25s)
                          </span>
                          <p className="text-sm font-medium leading-relaxed text-[#151515]">
                            {rec.creation_blueprint.body}
                          </p>
                        </div>

                        <div className="space-y-2 border-2 border-[#151515] bg-[#8e75f9] p-4 shadow-[3px_3px_0_#151515]">
                          <span className="inline-flex border-2 border-[#151515] bg-white px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-[#151515]">
                            3. Call to Action (Final 5s)
                          </span>
                          <p className="text-sm font-medium leading-relaxed text-[#151515]">
                            {rec.creation_blueprint.call_to_action}
                          </p>
                        </div>
                      </div>

                      {rec.creation_blueprint.production_tips && (
                        <div className="space-y-3 border-2 border-[#151515] bg-white p-4 shadow-[3px_3px_0_#151515]">
                          <span className="inline-flex border-2 border-[#151515] bg-[#c9ff4a] px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-[#151515]">
                            Production Notes
                          </span>
                          <ul className="grid grid-cols-1 gap-2 text-sm font-medium text-[#1b3026] sm:grid-cols-2">
                            {rec.creation_blueprint.production_tips.map((tip: string, tipIdx: number) => (
                              <li key={tipIdx} className="flex items-start gap-2">
                                <Circle className="mt-1 h-2 w-2 shrink-0 fill-current text-[#285a49]" />
                                <span>{tip}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {scheduleRec && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b3026]/40 p-4 backdrop-blur-sm">
              <div className="w-full max-w-xl rounded-2xl border border-[#e3e8e1] bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#e3e8e1] px-5 py-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#748379]">Schedule recommendation</p>
                    <h2 className="mt-1 text-lg font-bold text-[#1b3026]">Review before adding</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScheduleRec(null)}
                    className="rounded-lg p-2 text-[#748379] hover:bg-[#f0f4ee] hover:text-[#1b3026]"
                    aria-label="Close schedule editor"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={submitSchedule} className="space-y-4 p-5">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#1b3026]">Post caption</span>
                    <textarea
                      value={scheduleCaption}
                      onChange={(event) => setScheduleCaption(event.target.value)}
                      rows={5}
                      className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm leading-relaxed text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#1b3026]">Hashtags</span>
                    <input
                      value={scheduleHashtags}
                      onChange={(event) => setScheduleHashtags(event.target.value)}
                      placeholder="#yourtopic #creator"
                      className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-[#1b3026]">Date and time</span>
                      <input
                        type="datetime-local"
                        value={scheduleDateTime}
                        onChange={(event) => setScheduleDateTime(event.target.value)}
                        className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                      />
                    </label>
                    <div className="rounded-lg border border-[#e3e8e1] bg-[#f8faf7] px-3 py-2">
                      <span className="block text-xs text-[#748379]">Format</span>
                      <span className="mt-1 block text-sm font-semibold capitalize text-[#1b3026]">
                        {scheduleRec.recommended_format}
                      </span>
                    </div>
                  </div>

                  {scheduleError && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{scheduleError}</p>
                  )}
                  {scheduleSuccess && (
                    <p className="rounded-lg border border-[#cbe2c5] bg-[#eef6eb] px-3 py-2 text-xs font-semibold text-[#285a49]">{scheduleSuccess}</p>
                  )}

                  <div className="flex justify-end gap-2 border-t border-[#e3e8e1] pt-4">
                    <button
                      type="button"
                      onClick={() => setScheduleRec(null)}
                      className="rounded-lg border border-[#d8e0d5] px-4 py-2 text-xs font-semibold text-[#55635a] hover:bg-[#f0f4ee]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={scheduleSubmitting}
                      className="flex items-center gap-1.5 rounded-lg border border-[#20372d] bg-[#20372d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#285a49] disabled:opacity-60"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {scheduleSubmitting ? 'Adding...' : 'Add to Calendar'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
