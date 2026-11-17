'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import {
  TrendingUp,
  Sparkles,
  Clock,
  Video,
  Layers,
  Image as ImageIcon,
  Copy,
  Check,
  ChevronRight,
  Flame,
  Globe,
  RefreshCw,
  Compass,
  Lightbulb,
  Calendar,
  ThumbsUp,
  ThumbsDown,
  Hash,
  Share2,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';

const AVAILABLE_LANGUAGES = [
  { id: 'English', label: 'English' },
  { id: 'Roman Urdu / Hindi', label: 'Roman Urdu / Hindi' },
  { id: 'Urdu', label: 'Urdu (اردو)' },
  { id: 'Hindi', label: 'Hindi (हिंदी)' },
  { id: 'Spanish', label: 'Spanish (Español)' },
  { id: 'Portuguese', label: 'Portuguese (Português)' },
];

export default function RecommendationsPage() {
  const { user, isLoaded } = useUser();
  const [handle, setHandle] = useState<string>('');
  const [availableAccounts, setAvailableAccounts] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [recsData, setRecsData] = useState<any>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('English');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedRec, setExpandedRec] = useState<string>('rec_1');
  const [activeTab, setActiveTab] = useState<'all' | 'reels' | 'carousels' | 'posts'>('all');
  const [cardStyles, setCardStyles] = useState<Record<string, 'primary' | 'story' | 'punchy' | 'value'>>({});
  const [feedbackState, setFeedbackState] = useState<Record<string, 'liked' | 'disliked'>>({});

  // Load accounts and resolve handle on mount
  useEffect(() => {
    // 1. Fetch available accounts for switcher
    api.getAccounts()
      .then((res) => {
        const raw = res?.accounts || res || [];
        const handles: string[] = raw
          .map((a: any) => (typeof a === 'string' ? a : a.handle || a.username || ''))
          .filter(Boolean);
        const unique = Array.from(new Set(handles));
        setAvailableAccounts(unique);
      })
      .catch(() => {});

    // 2. Resolve handle with priority: URL ?handle= -> active localStorage -> user profile -> default
    let resolved = '';
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const qHandle = urlParams?.get('handle');

    if (qHandle) {
      resolved = qHandle.toLowerCase().replace(/^@/, '').trim();
    } else {
      const activeStored = typeof window !== 'undefined' ? localStorage.getItem('ee_active_handle') : null;
      if (activeStored) {
        resolved = activeStored;
      } else if (user?.id) {
        resolved = localStorage.getItem(`ee_handle_${user.id}`) || '';
      }
    }

    if (!resolved) {
      resolved = 'bryanbaker_';
    }

    setHandle(resolved);
    fetchRecommendations(resolved, selectedLanguage, false);
  }, [isLoaded, user]);

  const handleAccountSwitch = (newHandle: string) => {
    const clean = newHandle.toLowerCase().replace(/^@/, '').trim();
    if (!clean || clean === handle) return;
    setHandle(clean);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `?handle=${encodeURIComponent(clean)}`);
      localStorage.setItem('ee_active_handle', clean);
      if (user?.id) localStorage.setItem(`ee_handle_${user.id}`, clean);
    }
    fetchRecommendations(clean, selectedLanguage, false);
  };

  const fetchRecommendations = async (targetHandle: string, lang?: string, forceRefresh: boolean = false) => {
    setLoading(true);
    const useLang = lang || selectedLanguage || 'English';
    try {
      const data = await api.generateRecommendations(targetHandle, 'instagram', useLang, forceRefresh);
      setRecsData(data);
      if (data?.language_preference) {
        setSelectedLanguage(data.language_preference);
      }
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLanguageChange = (newLang: string) => {
    setSelectedLanguage(newLang);
    if (handle) {
      fetchRecommendations(handle, newLang, true);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleFeedback = async (rec: any, accepted: boolean) => {
    const recId = rec.id;
    setFeedbackState((prev) => ({
      ...prev,
      [recId]: accepted ? 'liked' : 'disliked',
    }));

    try {
      await fetch('/api/recommendations/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle,
          recommendationId: recId,
          accepted,
          mediaType: rec.recommended_format,
          topic: rec.trend_topic,
        }),
      });
    } catch (e) {
      console.warn('Feedback submission error:', e);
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
    <div className="max-w-[1150px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-16">
      {/* Top Header & Context Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e3e8e1] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#285a49] bg-[#eef6eb] px-2.5 py-1 rounded-full border border-[#cbe2c5] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#285a49]" />
              Live Trends &amp; Niche Blueprint
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1b3026] mt-2 tracking-tight">
            AI Content Recommendations
          </h1>
          <p className="text-sm text-[#55635a] mt-1 max-w-2xl leading-relaxed">
            Correlated against live search trends, platform viral topics, your calibrated statistical format lift, and optimal posting timelines.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Creator Account Switcher */}
          <div className="flex items-center gap-1.5 bg-[#f0f4ee] border border-[#d8e0d5] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#20372d]">
            <Users className="w-3.5 h-3.5 text-[#285a49]" />
            <select
              value={handle}
              onChange={(e) => handleAccountSwitch(e.target.value)}
              disabled={loading}
              className="bg-transparent text-xs font-semibold text-[#1b3026] focus:outline-none cursor-pointer pr-1"
            >
              {availableAccounts.length > 0 ? (
                availableAccounts.map((acc) => (
                  <option key={acc} value={acc}>
                    @{acc}
                  </option>
                ))
              ) : (
                <option value={handle}>@{handle}</option>
              )}
            </select>
          </div>

          {/* Language Selector Dropdown */}
          <div className="flex items-center gap-1.5 bg-[#f0f4ee] border border-[#d8e0d5] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#20372d]">
            <Globe className="w-3.5 h-3.5 text-[#285a49]" />
            <select
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              disabled={loading}
              className="bg-transparent text-xs font-semibold text-[#1b3026] focus:outline-none cursor-pointer pr-1"
            >
              {AVAILABLE_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => handle && fetchRecommendations(handle, selectedLanguage, true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#20372d] border border-[#20372d] hover:bg-white hover:text-[#20372d] hover:border-[#20372d] rounded-lg transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Regenerate</span>
          </button>
          <Link
            href="/dashboard"
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#20372d] border border-[#20372d] hover:bg-white hover:text-[#20372d] hover:border-[#20372d] rounded-lg transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 border-4 border-[#e3e8e1] border-t-[#20372d] rounded-full animate-spin" />
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold text-[#1b3026]">
              Synthesizing live Google search trends with your {recsData?.user_niche || 'niche'} voice...
            </p>
            <p className="text-xs text-[#748379]">
              Drafting personalized captions, hook lines, and production blueprints in {selectedLanguage}
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Creator Intel Highlights Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#d8e0d5] text-[#285a49] shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-[#748379] font-medium">Classified Niche</span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {recsData?.user_niche || 'Digital Creator'}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#eef6eb] border border-[#cbe2c5] text-[#285a49] shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-[#748379] font-medium">Recommended Format</span>
                <div className="text-sm font-bold text-[#1b3026] capitalize leading-tight flex items-center gap-1.5">
                  {formatIcon(recsData?.dominant_format_recommendation)}
                  <span>{recsData?.dominant_format_recommendation || 'Reels'}</span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#d8e0d5] text-[#285a49] shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-[#748379] font-medium">Peak Engagement Window</span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {recsData?.optimal_time_window || '6:00 PM - 8:00 PM UTC'}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#eef6eb] border border-[#cbe2c5] text-[#285a49] shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-[#748379] font-medium">Target Language</span>
                <div className="text-sm font-bold text-[#1b3026] leading-tight">
                  {selectedLanguage}
                </div>
              </div>
            </div>
          </div>

          {/* Niche & Content Pillars Banner */}
          {recsData?.content_pillars && recsData.content_pillars.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap text-xs text-[#55635a] bg-white p-3.5 rounded-xl border border-[#e3e8e1] shadow-xs">
              <span className="font-bold text-[#1b3026] flex items-center gap-1.5 shrink-0">
                <Compass className="w-3.5 h-3.5 text-[#285a49]" />
                Analyzed Content Pillars for @{handle}:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {recsData.content_pillars.map((pillar: string, pIdx: number) => (
                  <span
                    key={pIdx}
                    className="bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] px-2.5 py-0.5 rounded-full font-medium"
                  >
                    {pillar}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Live Google Trends Real-Time Ticker */}
          {recsData?.live_trend_signals && recsData.live_trend_signals.length > 0 && (
            <div className="p-3.5 bg-[#f0f4ee] border border-[#d8e0d5] rounded-xl flex flex-col md:flex-row md:items-center gap-3 text-xs shadow-xs">
              <div className="flex items-center gap-2 font-bold text-[#1b3026] shrink-0">
                <Flame className="w-4 h-4 text-[#285a49]" />
                <span>Live Google Search Trends:</span>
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
                    ? 'bg-[#20372d] text-white border border-[#20372d] shadow-sm'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-transparent hover:border-[#d8e0d5] hover:text-[#1b3026]'
                }`}
              >
                All Opportunities ({recsData?.recommendations?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('reels')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'reels'
                    ? 'bg-[#20372d] text-white border border-[#20372d] shadow-sm'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-transparent hover:border-[#d8e0d5] hover:text-[#1b3026]'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Reels</span>
              </button>
              <button
                onClick={() => setActiveTab('carousels')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'carousels'
                    ? 'bg-[#20372d] text-white border border-[#20372d] shadow-sm'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-transparent hover:border-[#d8e0d5] hover:text-[#1b3026]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Carousels</span>
              </button>
              <button
                onClick={() => setActiveTab('posts')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  activeTab === 'posts'
                    ? 'bg-[#20372d] text-white border border-[#20372d] shadow-sm'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-transparent hover:border-[#d8e0d5] hover:text-[#1b3026]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Posts</span>
              </button>
            </div>

            <div className="text-xs text-[#748379] font-medium hidden sm:block">
              Matched against Live Search Trends in {selectedLanguage}
            </div>
          </div>

          {/* Recommendations Content Cards */}
          <div className="space-y-6">
            {filteredRecs.map((rec: any, idx: number) => {
              const isExpanded = expandedRec === rec.id;
              const currentStyle = cardStyles[rec.id] || 'primary';

              // Determine current caption based on active variation tab
              let displayCaption = rec.caption_draft || '';
              if (currentStyle === 'story' && rec.caption_variations?.story_style) {
                displayCaption = rec.caption_variations.story_style;
              } else if (currentStyle === 'punchy' && rec.caption_variations?.punchy_style) {
                displayCaption = rec.caption_variations.punchy_style;
              } else if (currentStyle === 'value' && rec.caption_variations?.value_style) {
                displayCaption = rec.caption_variations.value_style;
              }

              const allTags = Array.isArray(rec.suggested_hashtags) ? rec.suggested_hashtags.join(' ') : '';

              return (
                <div
                  key={rec.id || idx}
                  className="rounded-2xl border border-[#e3e8e1] bg-white shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden"
                >
                  {/* Top Opportunity Bar */}
                  <div className="p-6 border-b border-[#e3e8e1] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#fbfaf8]">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#20372d] bg-[#f0f4ee] border border-[#d8e0d5] px-2.5 py-0.5 rounded-full">
                          Opportunity #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-[#285a49] bg-[#eef6eb] px-2.5 py-0.5 rounded-full border border-[#cbe2c5]">
                          {rec.niche_match_score}% Niche Match
                        </span>
                        <span className="text-xs font-semibold text-[#20372d] bg-[#f0f4ee] px-2.5 py-0.5 rounded-full border border-[#d8e0d5]">
                          {rec.format_lift}
                        </span>
                        <span className="text-xs font-bold text-[#285a49] bg-[#eef6eb] border border-[#cbe2c5] px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5 text-[#285a49]" />
                          {rec.trend_source || 'Google Trends (Live)'}
                        </span>
                        {rec.trend_traffic && (
                          <span className="text-xs font-semibold text-[#1b3026] bg-[#f0f4ee] border border-[#d8e0d5] px-2 py-0.5 rounded-full flex items-center gap-1">
                            <TrendingUp className="w-3 h-3 text-[#285a49]" />
                            {rec.trend_traffic}
                          </span>
                        )}
                      </div>

                      <h3 className="text-xl font-bold text-[#1b3026] tracking-tight">
                        {rec.title}
                      </h3>

                      {rec.trend_news_context && (
                        <div className="text-xs text-[#55635a] bg-white border border-[#e3e8e1] rounded-lg px-3 py-1.5 flex items-center gap-2 max-w-3xl shadow-xs">
                          <Globe className="w-3.5 h-3.5 text-[#285a49] shrink-0" />
                          <span className="font-semibold text-[#1b3026] shrink-0">Live Search Driver:</span>
                          <span className="truncate">{rec.trend_news_context}</span>
                        </div>
                      )}

                      {/* Synergy explanation: Why this trend connects to the creator's niche */}
                      <div className="p-3 bg-[#f7f9f6] border border-[#e3e8e1] rounded-xl text-xs text-[#374e43] leading-relaxed max-w-3xl">
                        <span className="font-bold text-[#1b3026]">Niche Synergy: </span>
                        <span>{rec.synergy_explanation || rec.rationale}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* FR-24 Accept / Reject Feedback */}
                      <div className="flex items-center gap-1 bg-[#f0f4ee] border border-[#d8e0d5] rounded-lg p-1">
                        <button
                          onClick={() => handleFeedback(rec, true)}
                          title="Like this recommendation style"
                          className={`p-1.5 rounded transition-colors ${
                            feedbackState[rec.id] === 'liked'
                              ? 'bg-[#285a49] text-white'
                              : 'text-[#55635a] hover:text-[#1b3026] hover:bg-white'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleFeedback(rec, false)}
                          title="Dislike / Downrank this style"
                          className={`p-1.5 rounded transition-colors ${
                            feedbackState[rec.id] === 'disliked'
                              ? 'bg-rose-600 text-white'
                              : 'text-[#55635a] hover:text-[#1b3026] hover:bg-white'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        onClick={() => setExpandedRec(isExpanded ? '' : rec.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#20372d] border border-[#20372d] hover:bg-white hover:text-[#20372d] hover:border-[#20372d] rounded-lg transition-colors shadow-sm flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        <span>{isExpanded ? 'Collapse Blueprint' : 'Creation Blueprint'}</span>
                        <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Strategy & Timing Overview */}
                  <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-[#e3e8e1]">
                    <div className="space-y-1">
                      <span className="text-xs text-[#748379] font-semibold uppercase tracking-wider">
                        Recommended Media Type
                      </span>
                      <div className="flex items-center gap-2 text-sm font-bold text-[#1b3026] capitalize">
                        {formatIcon(rec.recommended_format)}
                        <span>{rec.recommended_format}</span>
                      </div>
                      <p className="text-xs text-[#748379]">
                        Higher retention &amp; algorithmic discovery
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs text-[#748379] font-semibold uppercase tracking-wider">
                        Optimal Posting Time
                      </span>
                      <div className="flex items-center gap-2 text-sm font-bold text-[#1b3026]">
                        <Clock className="w-4 h-4 text-[#285a49]" />
                        <span>{rec.optimal_posting_time}</span>
                      </div>
                      <p className="text-xs text-[#748379]">
                        Calibrated from your audience peak reach
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs text-[#748379] font-semibold uppercase tracking-wider">
                        Suggested Timeline Day
                      </span>
                      <div className="flex items-center gap-2 text-sm font-bold text-[#1b3026]">
                        <Calendar className="w-4 h-4 text-[#347761]" />
                        <span>{rec.recommended_day}</span>
                      </div>
                      <p className="text-xs text-[#748379]">
                        Highest weekly engagement surge
                      </p>
                    </div>
                  </div>

                  {/* Hook Lines for Video/Reels Overlays */}
                  {Array.isArray(rec.hook_lines) && rec.hook_lines.length > 0 && (
                    <div className="px-6 py-4 bg-[#f8faf7] border-b border-[#e3e8e1] space-y-2">
                      <span className="text-[11px] font-bold text-[#285a49] uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Video On-Screen Hook Ideas (First 3 Seconds)
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {rec.hook_lines.map((hook: string, hIdx: number) => (
                          <div
                            key={hIdx}
                            onClick={() => handleCopy(hook, `hook_${rec.id}_${hIdx}`)}
                            className="p-2.5 rounded-lg bg-white border border-[#d8e0d5] text-xs font-semibold text-[#1b3026] flex items-center justify-between gap-2 cursor-pointer hover:border-[#285a49] hover:bg-[#f0f4ee] transition-colors"
                          >
                            <span className="truncate">"{hook}"</span>
                            <span className="text-[10px] font-mono text-[#285a49] shrink-0">
                              {copiedId === `hook_${rec.id}_${hIdx}` ? 'Copied!' : 'Click to copy'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Caption Variations & Interactive Draft Box */}
                  <div className="p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Caption Style Switcher Tabs */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#1b3026] mr-1">Caption Style:</span>
                        <button
                          onClick={() => setCardStyles((prev) => ({ ...prev, [rec.id]: 'primary' }))}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                            currentStyle === 'primary'
                              ? 'bg-[#20372d] text-white'
                              : 'bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026]'
                          }`}
                        >
                          Complete Post
                        </button>
                        <button
                          onClick={() => setCardStyles((prev) => ({ ...prev, [rec.id]: 'story' }))}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                            currentStyle === 'story'
                              ? 'bg-[#20372d] text-white'
                              : 'bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026]'
                          }`}
                        >
                          Story / Personal
                        </button>
                        <button
                          onClick={() => setCardStyles((prev) => ({ ...prev, [rec.id]: 'punchy' }))}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                            currentStyle === 'punchy'
                              ? 'bg-[#20372d] text-white'
                              : 'bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026]'
                          }`}
                        >
                          Short &amp; Punchy
                        </button>
                        <button
                          onClick={() => setCardStyles((prev) => ({ ...prev, [rec.id]: 'value' }))}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                            currentStyle === 'value'
                              ? 'bg-[#20372d] text-white'
                              : 'bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026]'
                          }`}
                        >
                          Value Breakdown
                        </button>
                      </div>

                      <button
                        onClick={() => handleCopy(displayCaption, `cap_${rec.id}`)}
                        className="text-xs font-semibold text-[#285a49] hover:text-[#1b3026] flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded px-2 py-1 bg-[#f0f4ee] border border-[#d8e0d5] self-start sm:self-auto"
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

                    <div className="p-4 rounded-xl bg-[#f0f4ee] border border-[#e3e8e1] text-sm text-[#1b3026] leading-relaxed font-normal whitespace-pre-line">
                      {displayCaption}
                    </div>

                    {/* Hashtags Section */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-[#f0f4ee]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#748379] flex items-center gap-1">
                          <Hash className="w-3 h-3 text-[#285a49]" />
                          Hashtags:
                        </span>
                        {rec.suggested_hashtags?.map((tag: string, tIdx: number) => (
                          <span
                            key={tIdx}
                            onClick={() => handleCopy(tag, `tag_${rec.id}_${tIdx}`)}
                            title="Click to copy hashtag"
                            className="text-xs font-mono font-medium px-2 py-0.5 rounded-md bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] cursor-pointer hover:bg-white transition-colors"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {allTags && (
                        <button
                          onClick={() => handleCopy(allTags, `tags_all_${rec.id}`)}
                          className="text-[11px] font-semibold text-[#285a49] hover:text-[#1b3026] shrink-0"
                        >
                          {copiedId === `tags_all_${rec.id}` ? 'All Tags Copied!' : 'Copy All Tags'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Creation Blueprint (How to Create It) */}
                  {isExpanded && rec.creation_blueprint && (
                    <div className="p-6 bg-[#20372d] text-white border-t border-[#1b3026] space-y-5 animate-in fade-in duration-200">
                      <div className="flex items-center gap-2">
                        <Lightbulb className="w-5 h-5 text-[#cbe2c5]" />
                        <h4 className="text-base font-bold text-white tracking-tight">
                          Production Blueprint: How to Create This Content
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-4 rounded-xl bg-[#284639] border border-[#345c4b] space-y-1.5">
                          <span className="text-xs font-bold text-[#cbe2c5] uppercase tracking-wider">
                            1. Hook (First 3s)
                          </span>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            {rec.creation_blueprint.hook}
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#284639] border border-[#345c4b] space-y-1.5">
                          <span className="text-xs font-bold text-[#cbe2c5] uppercase tracking-wider">
                            2. Value Delivery (15-25s)
                          </span>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            {rec.creation_blueprint.body}
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#284639] border border-[#345c4b] space-y-1.5">
                          <span className="text-xs font-bold text-[#cbe2c5] uppercase tracking-wider">
                            3. Call to Action (Final 5s)
                          </span>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            {rec.creation_blueprint.call_to_action}
                          </p>
                        </div>
                      </div>

                      {rec.creation_blueprint.production_tips && (
                        <div className="space-y-2 pt-2">
                          <span className="text-xs font-bold text-[#cbe2c5] uppercase tracking-wider">
                            Technical Production Rules
                          </span>
                          <ul className="space-y-1.5 text-xs text-slate-200">
                            {rec.creation_blueprint.production_tips.map((tip: string, tipIdx: number) => (
                              <li key={tipIdx} className="flex items-center gap-2">
                                <span className="text-[#cbe2c5] font-bold">•</span>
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
        </>
      )}
    </div>
  );
}
