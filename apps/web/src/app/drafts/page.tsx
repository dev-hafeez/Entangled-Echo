'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  Bookmark,
  Calendar,
  CalendarClock,
  Image as ImageIcon,
  Layers,
  Loader2,
  Trash2,
  Video,
} from 'lucide-react';

interface SavedDraft {
  id: string;
  accountHandle: string;
  caption: string;
  hashtags: string[];
  mediaType: 'image' | 'video' | 'carousel';
  scheduledTime: string;
  status: string;
  recommendation?: {
    title?: string;
    rationale?: string;
    recommended_format?: string;
    recommended_day?: string;
    optimal_posting_time?: string;
    niche_match_score?: number;
    creation_blueprint?: {
      hook?: string;
      scene_breakdown?: string[];
      production_tips?: string[];
      [key: string]: unknown;
    } | null;
  };
}

function toLocalDateTimeValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export default function SavedDraftsPage() {
  const { user, isLoaded } = useUser();
  const userId = user?.id || '';
  const [handle, setHandle] = useState('');
  const sessionVersion = useRef(0);
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  const [scheduleTimes, setScheduleTimes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadDrafts = useCallback(async (targetHandle: string, version: number) => {
    if (!userId || !targetHandle) {
      setDrafts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.getScheduledPosts(userId, targetHandle);
      if (version !== sessionVersion.current) return;
      const savedDrafts = (result?.posts || []).filter((post: SavedDraft) => post.status === 'DRAFT');
      setDrafts(savedDrafts);
      setScheduleTimes((current) => {
        const next = { ...current };
        for (const draft of savedDrafts) {
          if (!next[draft.id]) {
            const suggestedDate = new Date();
            suggestedDate.setDate(suggestedDate.getDate() + 1);
            suggestedDate.setHours(18, 0, 0, 0);
            next[draft.id] = toLocalDateTimeValue(suggestedDate);
          }
        }
        return next;
      });
    } catch (loadError) {
      if (version === sessionVersion.current) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load saved drafts.');
      }
    } finally {
      if (version === sessionVersion.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    const version = ++sessionVersion.current;
    setHandle('');
    setDrafts([]);
    if (!isLoaded) return () => { sessionVersion.current += 1; };
    if (!userId) {
      setLoading(false);
      return () => { sessionVersion.current += 1; };
    }

    const resolveLinkedAccount = async () => {
      const result = await api.getUserProfile(userId).catch(() => null);
      if (version !== sessionVersion.current) return;
      const activeHandle = result?.profile?.handle || '';
      setHandle(activeHandle);
      await loadDrafts(activeHandle, version);
    };
    resolveLinkedAccount();
    return () => { sessionVersion.current += 1; };
  }, [isLoaded, user, loadDrafts]);

  const updateDraft = (id: string, updates: Partial<SavedDraft>) => {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...updates } : draft));
  };

  const saveChanges = async (draft: SavedDraft) => {
    setSavingId(draft.id);
    setError('');
    setMessage('');
    try {
      const result = await api.updateScheduledPost(draft.id, {
        userId,
        caption: draft.caption,
        hashtags: draft.hashtags,
      });
      if (result?.post) updateDraft(draft.id, result.post);
      setMessage('Draft changes saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save draft changes.');
    } finally {
      setSavingId(null);
    }
  };

  const scheduleDraft = async (draft: SavedDraft) => {
    const scheduledTime = new Date(scheduleTimes[draft.id] || '');
    if (Number.isNaN(scheduledTime.getTime()) || scheduledTime <= new Date()) {
      setError('Choose a future date and time to schedule this draft.');
      return;
    }

    setSavingId(draft.id);
    setError('');
    setMessage('');
    try {
      await api.updateScheduledPost(draft.id, {
        userId,
        caption: draft.caption,
        hashtags: draft.hashtags,
        scheduledTime: scheduledTime.toISOString(),
        status: 'SCHEDULED',
      });
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
      setMessage('Draft scheduled and added to your calendar.');
    } catch (scheduleError) {
      setError(scheduleError instanceof Error ? scheduleError.message : 'Could not schedule this draft.');
    } finally {
      setSavingId(null);
    }
  };

  const deleteDraft = async (draft: SavedDraft) => {
    setSavingId(draft.id);
    setError('');
    setMessage('');
    try {
      await api.deleteScheduledPost(draft.id, userId);
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
      setMessage('Draft deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this draft.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="saved-drafts-page mx-auto max-w-[1536px] space-y-6 px-4 py-8 pb-16 sm:px-6 lg:px-8">
      <header className="saved-drafts-header flex flex-col justify-between gap-4 pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-[#1b3026]">
            <Bookmark className="h-6 w-6 text-[#285a49]" />
            Saved Drafts
          </h1>
          <p className="mt-1 text-sm text-[#55635a]">
            Recommendations saved for @{handle}. Edit them now or schedule them when you are ready.
          </p>
        </div>
        <Link
          href="/recommendations"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#20372d] bg-[#20372d] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#285a49]"
        >
          Find recommendations
        </Link>
      </header>

      {error && <p role="alert" className="saved-drafts-alert rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="saved-drafts-message rounded-lg border border-[#cbe2c5] bg-[#eef6eb] px-4 py-3 text-sm font-medium text-[#285a49]">{message}</p>}

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-[#285a49]" /></div>
      ) : drafts.length === 0 ? (
        <div className="saved-drafts-empty rounded-2xl border border-dashed border-[#d8e0d5] bg-white px-6 py-16 text-center">
          <Bookmark className="mx-auto h-10 w-10 text-[#748379]" />
          <h2 className="mt-4 text-lg font-bold text-[#1b3026]">No saved drafts yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#55635a]">
            Save a recommendation to keep its caption, hashtags, and creative guidance here for later.
          </p>
          <Link href="/recommendations" className="mt-5 inline-flex rounded-lg bg-[#20372d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#285a49]">
            Browse recommendations
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {drafts.map((draft) => {
            const recommendation = draft.recommendation;
            const hashtags = draft.hashtags.join(' ');
            const FormatIcon = draft.mediaType === 'video' ? Video : draft.mediaType === 'carousel' ? Layers : ImageIcon;
            return (
              <article key={draft.id} className="saved-draft-card overflow-hidden rounded-2xl border border-[#e3e8e1] bg-white shadow-sm">
                <div className="saved-draft-card-head flex flex-wrap items-start justify-between gap-4 border-b border-[#e3e8e1] p-5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cbe2c5] bg-[#eef6eb] px-2.5 py-1 text-xs font-semibold text-[#285a49]">
                      <FormatIcon className="h-3.5 w-3.5" />
                      Saved recommendation · {recommendation?.recommended_format || draft.mediaType}
                    </span>
                    <h2 className="mt-3 text-lg font-bold text-[#1b3026]">
                      {recommendation?.title || 'Saved post draft'}
                    </h2>
                    {recommendation?.rationale && (
                      <p className="mt-1 text-sm leading-relaxed text-[#55635a]">{recommendation.rationale}</p>
                    )}
                    {(recommendation?.recommended_day || recommendation?.optimal_posting_time) && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#285a49]">
                        <Calendar className="h-3.5 w-3.5" />
                        Suggested slot: {[recommendation.recommended_day, recommendation.optimal_posting_time].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  {recommendation?.niche_match_score != null && (
                    <span className="rounded-lg border border-[#d8e0d5] bg-white px-3 py-2 text-sm font-bold text-[#20372d]">
                      {recommendation.niche_match_score}% fit
                    </span>
                  )}
                </div>

                {recommendation?.creation_blueprint && (
                  <div className="space-y-2 border-b border-[#e3e8e1] px-5 py-4 text-sm text-[#55635a]">
                    {recommendation.creation_blueprint.hook && (
                      <p><strong className="text-[#1b3026]">Hook:</strong> {recommendation.creation_blueprint.hook}</p>
                    )}
                    {recommendation.creation_blueprint.scene_breakdown?.length ? (
                      <ol className="list-inside list-decimal space-y-1">
                        {recommendation.creation_blueprint.scene_breakdown.map((scene, index) => <li key={index}>{scene}</li>)}
                      </ol>
                    ) : null}
                    {recommendation.creation_blueprint.production_tips?.length ? (
                      <ul className="list-inside list-disc space-y-1">
                        {recommendation.creation_blueprint.production_tips.map((tip, index) => <li key={index}>{tip}</li>)}
                      </ul>
                    ) : null}
                  </div>
                )}

                <div className="space-y-4 p-5">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#1b3026]">Caption</span>
                    <textarea
                      rows={5}
                      value={draft.caption}
                      onChange={(event) => updateDraft(draft.id, { caption: event.target.value })}
                      className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm leading-relaxed text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#1b3026]">Hashtags</span>
                    <input
                      value={hashtags}
                      onChange={(event) => updateDraft(draft.id, {
                        hashtags: event.target.value.split(/\s+/).map((tag) => tag.replace(/^#/, '')).filter(Boolean),
                      })}
                      className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                    />
                  </label>
                  <div className="saved-draft-actions flex flex-col gap-3 border-t border-[#e3e8e1] pt-4 sm:flex-row sm:items-end">
                    <label className="block flex-1">
                      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#1b3026]">
                        <CalendarClock className="h-3.5 w-3.5" /> Schedule for
                      </span>
                      <input
                        type="datetime-local"
                        value={scheduleTimes[draft.id] || ''}
                        onChange={(event) => setScheduleTimes((current) => ({ ...current, [draft.id]: event.target.value }))}
                        className="w-full rounded-lg border border-[#d8e0d5] px-3 py-2 text-sm text-[#1b3026] outline-none focus:border-[#285a49] focus:ring-2 focus:ring-[#285a49]/20"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingId === draft.id}
                        onClick={() => saveChanges(draft)}
                        className="rounded-lg border border-[#d8e0d5] px-3 py-2 text-xs font-semibold text-[#20372d] hover:bg-[#f0f4ee] disabled:opacity-60"
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        disabled={savingId === draft.id}
                        onClick={() => scheduleDraft(draft)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#20372d] bg-[#20372d] px-3 py-2 text-xs font-semibold text-white hover:bg-[#285a49] disabled:opacity-60"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Schedule
                      </button>
                      <button
                        type="button"
                        disabled={savingId === draft.id}
                        onClick={() => deleteDraft(draft)}
                        aria-label={`Delete ${recommendation?.title || 'saved draft'}`}
                        className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
