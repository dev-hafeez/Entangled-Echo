'use client';

import { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { api, API_BASE } from '@/lib/api';
import { formatCompactNumber } from '@/lib/format';
import dynamic from 'next/dynamic';

// recharts is large; load the charts only when the dashboard renders them.
const chartFallback = () => <div className="h-full w-full animate-pulse rounded-lg bg-[#f5f8f3]" />;
const PerformanceChart = dynamic(() => import('@/components/dashboard/DashboardCharts').then((m) => m.PerformanceChart), {
  ssr: false,
  loading: chartFallback,
});
const AudienceChart = dynamic(() => import('@/components/dashboard/DashboardCharts').then((m) => m.AudienceChart), {
  ssr: false,
  loading: chartFallback,
});
import {
  Lightbulb,
  CheckCircle2,
  AlertCircle,
  Loader2,
  TrendingUp,
  HelpCircle,
  Instagram,
  Facebook,
  Layers,
  ArrowUpRight,
  Heart,
  MessageCircle,
  Users,
  Bell,
  Download,
  Key,
  Swords,
  Globe,
  Plus,
  Trash2,
  Camera,
  Video,
  Target,
  RefreshCw,
  Link2,
  Activity,
  Check,
} from 'lucide-react';

function ProfileAvatar({
  url,
  name,
  handle,
  className,
}: {
  url?: string | null;
  name?: string;
  handle?: string;
  className?: string;
}) {
  const cleanHandle = handle ? handle.toLowerCase().replace(/^@/, '').trim() : '';

  // Order of sources to attempt:
  // 1. Local/stored avatar from backend via handle
  // 2. Direct avatar url provided in profile
  const sources = useMemo(() => {
    const list: string[] = [];
    if (cleanHandle) {
      list.push(`${API_BASE}/api/media/avatar?handle=${encodeURIComponent(cleanHandle)}`);
    }
    if (url && typeof url === 'string' && url.trim().length > 0) {
      if (!list.includes(url)) {
        list.push(url);
      }
    }
    return list;
  }, [cleanHandle, url]);

  const [srcIndex, setSrcIndex] = useState(0);

  // Reset srcIndex whenever sources change (e.g. switching accounts)
  useEffect(() => {
    setSrcIndex(0);
  }, [sources]);

  const activeSrc = sources[srcIndex];
  const initial = (name || handle || 'E')[0]?.toUpperCase() || 'E';
  const sizeClasses = className || 'w-16 h-16 sm:w-20 sm:h-20';

  if (activeSrc) {
    return (
      <img
        key={activeSrc}
        src={activeSrc}
        alt={name || handle || 'Creator profile picture'}
        referrerPolicy="no-referrer"
        crossOrigin="anonymous"
        onError={() => setSrcIndex((prev) => prev + 1)}
        className={`${sizeClasses} rounded-full object-cover border-2 border-[#d8e0d5] shadow-sm shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name || handle || 'Creator avatar'}
      className={`${sizeClasses} rounded-full bg-[#f0f4ee] border-2 border-[#d8e0d5] flex items-center justify-center font-bold text-xl sm:text-2xl text-[#1b3026] shrink-0`}
    >
      {initial}
    </div>
  );
}

function PostThumbnail({
  storagePath,
  url,
  handle,
  shortcode,
  caption,
}: {
  storagePath?: string | null;
  url?: string | null;
  handle?: string;
  shortcode?: string;
  caption?: string;
}) {
  const sources = useMemo(() => {
    const list: string[] = [];
    if (storagePath && typeof storagePath === 'string' && storagePath.trim().length > 0) {
      list.push(`${API_BASE}/api/media/image?path=${encodeURIComponent(storagePath.trim())}`);
    } else if (handle && shortcode) {
      const cleanH = handle.toLowerCase().replace(/^@/, '').trim();
      list.push(
        `${API_BASE}/api/media/image?path=${encodeURIComponent(`${cleanH}/${shortcode}/0.jpg`)}`
      );
    }
    if (url && typeof url === 'string' && url.trim().length > 0) {
      if (!list.includes(url)) {
        list.push(url);
      }
    }
    return list;
  }, [storagePath, url, handle, shortcode]);

  const [srcIndex, setSrcIndex] = useState(0);

  useEffect(() => {
    setSrcIndex(0);
  }, [sources]);

  const activeSrc = sources[srcIndex];

  if (activeSrc) {
    return (
      <div className="w-full aspect-square bg-[#f0f4ee] border-b border-[#e3e8e1] overflow-hidden relative">
        <img
          key={activeSrc}
          src={activeSrc}
          alt={caption ? caption.slice(0, 30) : 'Post preview'}
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          onError={() => setSrcIndex((prev) => prev + 1)}
          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div className="w-full aspect-square bg-[#f0f4ee] border-b border-[#e3e8e1] flex flex-col items-center justify-center text-[#748379] gap-1.5 p-4 text-center">
      <Instagram className="w-8 h-8 opacity-30 text-[#285a49]" />
      <span className="text-[11px] font-mono opacity-60">No image preview</span>
    </div>
  );
}

function DashboardPageContent() {
  const { user, isLoaded } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionVersion = useRef(0);

  // Onboarding modal state
  const [showModal, setShowModal] = useState(false);
  const [platform, setPlatform] = useState<'instagram' | 'facebook'>('instagram');
  const [accountInput, setAccountInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [processStep, setProcessStep] = useState<
    'idle' | 'preparing' | 'analyzing_niche' | 'training_model' | 'completed'
  >('idle');
  const [setupGoal, setSetupGoal] = useState('grow_audience');
  const [setupLanguage, setSetupLanguage] = useState('English');
  const [setupAccountType, setSetupAccountType] = useState('creator');
  const [processLogs, setProcessLogs] = useState<string[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);

  // Active creator profile & dashboard state
  const [activeHandle, setActiveHandle] = useState<string>('');
  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [nicheData, setNicheData] = useState<any>(null);
  const [personalModel, setPersonalModel] = useState<any>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [isBackgroundScraping, setIsBackgroundScraping] = useState(false);
  const [backgroundCount, setBackgroundCount] = useState<number>(0);
  const [isSyncingLatest, setIsSyncingLatest] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Tab navigation: 'overview' | 'audience' | 'competitors'
  const [activeTab, setActiveTab] = useState<'overview' | 'audience' | 'competitors'>('overview');

  // FR-30 Audience Breakdown state
  const [audience, setAudience] = useState<any>(null);

  // FR-32 Competitor Analysis state
  const [competitors, setCompetitors] = useState<any[]>([]);
  const [competitorInput, setCompetitorInput] = useState('');
  const [competitorList, setCompetitorList] = useState<string[]>(['adidas', 'nike']);
  const [loadingCompetitors, setLoadingCompetitors] = useState(false);

  // Graph API connection modal fields
  const [connectionMethod, setConnectionMethod] = useState<'handle' | 'graph_api'>('handle');
  const [graphTokenInput, setGraphTokenInput] = useState('');
  const [graphAccountIdInput, setGraphAccountIdInput] = useState('');

  // Notification unread count (FR-33)
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);

  // Background auto-refresher while account insights are syncing
  useEffect(() => {
    if (!activeHandle) return;

    const expectedSessionVersion = sessionVersion.current;
    let cancelled = false;
    let intervalId: NodeJS.Timeout;
    const pollInterval = 3000; // Check every 3 seconds for newly synced posts

    const checkBackgroundProgress = async () => {
      try {
        const jobsRes = await api.getJobs({ limit: 5 });
        if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
        const target = activeHandle.toLowerCase().replace(/^@/, '');
        const currentJob = jobsRes?.jobs?.find((j: any) => {
          const norm = (j.normalized_handle || '').toLowerCase().replace(/^@/, '');
          const targetInp = (j.target_input || '').toLowerCase().replace(/^@/, '');
          return norm === target || targetInp === target;
        });

        if (currentJob && currentJob.status === 'running') {
          setIsBackgroundScraping(true);
          setBackgroundCount(currentJob.progress_detailed || 0);

          // Silently refresh posts and profile data as new insights become available
          const freshPosts = await api.getAccountPosts(activeHandle).catch(() => null);
          if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
          if (freshPosts?.posts && freshPosts.posts.length > 0) {
            setPosts(freshPosts.posts);
          }
          const freshAcc = await api.getAccount(activeHandle).catch(() => null);
          if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
          if (freshAcc?.account) {
            setProfile(freshAcc.account);
          }
        } else {
          if (isBackgroundScraping) {
            setIsBackgroundScraping(false);
            // Final reload of posts & calibrated model
            const freshPosts = await api.getAccountPosts(activeHandle).catch(() => null);
            if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
            if (freshPosts?.posts) setPosts(freshPosts.posts);
            const modelsRes = await api.getModels().catch(() => null);
            if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
            if (modelsRes?.models) {
              const found = modelsRes.models.find(
                (m: any) =>
                  m.model_type === 'personal' &&
                  (m.account_handle === activeHandle || m.accounts?.handle === activeHandle)
              );
              if (found) setPersonalModel(found);
            }

            // Calibrate full NicheIQ now that all posts are detailed
            const nicheRes = await api.analyzeNiche(activeHandle).catch(() => null);
            if (cancelled || expectedSessionVersion !== sessionVersion.current) return;
            if (nicheRes?.nicheData) {
              setNicheData(nicheRes.nicheData);
              if (user?.id) {
                api.saveUserProfile({
                  userId: user.id,
                  handle: activeHandle,
                  nicheData: nicheRes.nicheData,
                  languagePreference: nicheRes.nicheData.language_preference || 'English',
                }).catch(() => {});
              }
            }
          }
        }
      } catch (err) {
        console.error('Silent refresh error:', err);
      }
    };

    intervalId = setInterval(checkBackgroundProgress, pollInterval);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [activeHandle, isBackgroundScraping]);

  // Check if user has an associated handle in database or localStorage
  useEffect(() => {
    const currentSessionVersion = ++sessionVersion.current;
    let cancelled = false;

    setActiveHandle('');
    setProfile(null);
    setPosts([]);
    setNicheData(null);
    setPersonalModel(null);
    setAudience(null);
    setIsBackgroundScraping(false);
    setBackgroundCount(0);
    setSyncMessage(null);
    setCompetitors([]);
    setUnreadNotifCount(0);
    setShowModal(false);

    if (!isLoaded) return () => { cancelled = true; };
    if (!user) {
      setLoadingDashboard(false);
      return () => { cancelled = true; };
    }

    const resolveUserSession = async () => {
      setLoadingDashboard(true);

      // Resolve the authenticated user's server profile, with their own browser cache as fallback.
      const serverProfile = await api.getUserProfile(user.id).catch(() => null);
      if (cancelled || currentSessionVersion !== sessionVersion.current) return;
      if (serverProfile?.profile?.handle) {
        const h = serverProfile.profile.handle;
        setActiveHandle(h);
        if (serverProfile.profile.nicheData) setNicheData(serverProfile.profile.nicheData);
        localStorage.setItem(`ee_handle_${user.id}`, h);
        loadCreatorDashboard(h, false, currentSessionVersion);
        return;
      }

      setLoadingDashboard(false);
      setShowModal(true);
    };

    resolveUserSession();
    return () => { cancelled = true; };
  }, [isLoaded, user]);

  useEffect(() => {
    if (!isLoaded || searchParams.get('change_account') !== '1') return;

    setShowModal(true);
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete('change_account');
    const remainingQuery = nextParams.toString();
    const cleanUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash}`;
    router.replace(cleanUrl, { scroll: false });
  }, [isLoaded, router, searchParams]);

  const loadCreatorDashboard = async (
    handle: string,
    isInstantTransition = false,
    expectedSessionVersion = sessionVersion.current
  ) => {
    // Only show full-screen skeleton if profile is not already in memory/data
    if (!profile && !isInstantTransition) {
      setLoadingDashboard(true);
    }
    const clean = handle.toLowerCase().replace(/^@/, '');
    try {
      // Parallelize fetches for sub-second retrieval when data exists
      const [accRes, postsRes, nicheRes, modelsRes] = await Promise.all([
        api.getAccount(clean).catch(() => null),
        api.getAccountPosts(clean).catch(() => null),
        api.getNiche(clean).catch(() => null),
        api.getModels().catch(() => null),
      ]);
      if (expectedSessionVersion !== sessionVersion.current) return;

      if (accRes?.account) setProfile(accRes.account);
      if (postsRes?.posts) setPosts(postsRes.posts);
      if (nicheRes?.nicheData) {
        if (nicheRes.nicheData.posts_analyzed === 0 && (postsRes?.posts?.length || 0) > 0) {
          api.analyzeNiche(clean).then((fresh) => {
            if (expectedSessionVersion === sessionVersion.current && fresh?.nicheData) setNicheData(fresh.nicheData);
          }).catch(() => {});
        } else {
          setNicheData(nicheRes.nicheData);
        }
      } else if ((postsRes?.posts?.length || 0) > 0) {
        api.analyzeNiche(clean).then((fresh) => {
          if (fresh?.nicheData) setNicheData(fresh.nicheData);
        }).catch(() => {});
      }
      if (modelsRes?.models) {
        const found = modelsRes.models.find(
          (m: any) =>
            m.model_type === 'personal' &&
            (m.account_handle === clean || m.accounts?.handle === clean)
        );
        if (found) setPersonalModel(found);
      }

      // Pre-load audience demographics for the active creator (FR-30)
      setAudience(null);
      api.getAudience(clean).then((res) => {
        if (expectedSessionVersion === sessionVersion.current) setAudience(res?.audience || null);
      }).catch(() => {});

      // Fetch unread notifications count (FR-33)
      if (user?.id) {
        api.getNotifications(user.id).then((nRes) => {
          if (expectedSessionVersion === sessionVersion.current && nRes?.unreadCount !== undefined) {
            setUnreadNotifCount(nRes.unreadCount);
          }
        }).catch(() => {});
      }
    } catch (e) {
      console.error('Error loading creator dashboard:', e);
    } finally {
      if (expectedSessionVersion === sessionVersion.current) setLoadingDashboard(false);
    }
  };

  const handleSyncLatestPosts = async () => {
    if (!activeHandle || isSyncingLatest) return;

    const cleanHandle = activeHandle.toLowerCase().replace(/^@/, '').trim();
    const previousPostCodes = new Set(posts.map((post) => post.shortcode).filter(Boolean));
    setIsSyncingLatest(true);
    setSyncMessage(null);

    try {
      const currentJobs = await api.getJobs({ search: cleanHandle, limit: 100 });
      const activeJob = currentJobs?.jobs?.find((job: any) => {
        const jobHandle = (job.normalized_handle || job.target_input || '').toLowerCase().replace(/^@/, '');
        return jobHandle === cleanHandle && ['queued', 'running'].includes(job.status);
      });

      let jobId = activeJob?.id;
      if (!jobId) {
        const scrapeResult = await api.startScrape([cleanHandle], 60, true);
        jobId = scrapeResult?.jobs?.[0]?.id;
      }
      if (!jobId) {
        throw new Error('The scrape was queued, but no job ID was returned to track its progress.');
      }

      let completedJob: any;
      while (!completedJob) {
        const jobsResult = await api.getJobs({ search: cleanHandle, limit: 100 });
        const job = jobsResult?.jobs?.find((item: any) => item.id === jobId);

        if (job && ['done', 'partial', 'failed', 'cancelled'].includes(job.status)) {
          completedJob = job;
          break;
        }

        const progress = job?.progress_detailed ?? 0;
        setSyncMessage({
          type: 'success',
          text: job?.status === 'running'
            ? `Fetching latest posts... ${progress} processed`
            : 'Latest-post sync is queued...',
        });
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }

      if (completedJob.status === 'failed' || completedJob.status === 'cancelled') {
        throw new Error(completedJob.error || completedJob.failure_reason || 'The latest-post sync did not complete.');
      }

      const [freshAccount, freshPosts] = await Promise.all([
        api.getAccount(cleanHandle),
        api.getAccountPosts(cleanHandle),
      ]);
      if (freshAccount?.account) setProfile(freshAccount.account);
      if (freshPosts?.posts) setPosts(freshPosts.posts);

      const addedPosts = (freshPosts?.posts || []).filter(
        (post: any) => post.shortcode && !previousPostCodes.has(post.shortcode)
      ).length;
      const [nicheResult, modelResult] = await Promise.allSettled([
        api.analyzeNiche(cleanHandle),
        api.trainPersonalModel(cleanHandle),
      ]);

      if (nicheResult.status === 'fulfilled' && nicheResult.value?.nicheData) {
        setNicheData(nicheResult.value.nicheData);
      }
      if (modelResult.status === 'fulfilled' && modelResult.value?.model) {
        setPersonalModel(modelResult.value.model);
      }

      const refreshErrors: string[] = [];
      if (modelResult.status === 'rejected') {
        refreshErrors.push(`personal model: ${modelResult.reason?.message || 'Unknown error'}`);
      }
      if (nicheResult.status === 'rejected') {
        refreshErrors.push(`niche insights: ${nicheResult.reason?.message || 'Unknown error'}`);
      }

      if (refreshErrors.length > 0) {
        setSyncMessage({
          type: 'error',
          text: `Fetched ${addedPosts} new post${addedPosts === 1 ? '' : 's'}, but could not refresh ${refreshErrors.join(' and ')}.`,
        });
      } else {
        setSyncMessage({
          type: 'success',
          text: addedPosts > 0
            ? `Synced ${addedPosts} new post${addedPosts === 1 ? '' : 's'} and refreshed your personal model.`
            : 'No new posts found. Your saved posts and personal model are up to date.',
        });
      }
    } catch (error: any) {
      setSyncMessage({
        type: 'error',
        text: error.message || 'Could not sync the latest posts.',
      });
    } finally {
      setIsSyncingLatest(false);
    }
  };

  // Load competitor comparisons (FR-32)
  const fetchCompetitorData = async (handlesToCompare?: string[]) => {
    const list = handlesToCompare || competitorList;
    if (list.length === 0) return;
    setLoadingCompetitors(true);
    try {
      const allHandles = activeHandle ? [activeHandle, ...list.filter((h) => h !== activeHandle)] : list;
      const res = await api.compareCompetitors(allHandles);
      if (res?.competitors) setCompetitors(res.competitors);
    } catch (err) {
      console.error('Error fetching competitors:', err);
    } finally {
      setLoadingCompetitors(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'competitors') {
      fetchCompetitorData();
    }
  }, [activeTab, activeHandle]);

  const addCompetitor = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = competitorInput.trim().toLowerCase().replace(/^@/, '');
    if (!clean || competitorList.includes(clean)) return;
    const updated = [...competitorList, clean];
    setCompetitorList(updated);
    setCompetitorInput('');
    fetchCompetitorData(updated);
  };

  const removeCompetitor = (handleToRemove: string) => {
    const updated = competitorList.filter((h) => h !== handleToRemove);
    setCompetitorList(updated);
    fetchCompetitorData(updated);
  };

  const handleConnectGraphApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!graphTokenInput.trim()) {
      setModalError('Please enter a valid Meta Graph API Access Token');
      return;
    }

    setModalError(null);
    setIsProcessing(true);
    setProcessStep('preparing');
    setProcessLogs(['Checking your Meta account connection...', 'Preparing your Instagram workspace...']);

    try {
      const res = await api.connectGraphApi({
        accessToken: graphTokenInput.trim(),
        instagramAccountId: graphAccountIdInput.trim() || undefined,
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to connect via Graph API');
      }

      setProcessLogs((prev) => [...prev, `Connected ${res.postsCount} posts for @${res.handle}`, 'Profile successfully verified!']);
      setActiveHandle(res.handle);
      setProfile(res.profile);
      if (user?.id) {
        localStorage.setItem(`ee_handle_${user.id}`, res.handle);
        api.saveUserProfile({
          userId: user.id,
          handle: res.handle,
          languagePreference: setupLanguage,
          accountType: setupAccountType,
          growthGoal: setupGoal,
        }).catch(() => {});
      }

      const freshPosts = await api.getAccountPosts(res.handle).catch(() => null);
      if (freshPosts?.posts) setPosts(freshPosts.posts);

      // Trigger NicheIQ & model calibration
      api.analyzeNiche(res.handle).then((nRes) => {
        if (nRes?.nicheData) setNicheData(nRes.nicheData);
      }).catch(() => {});

      setIsProcessing(false);
      setShowModal(false);
      setLoadingDashboard(false);
    } catch (err: any) {
      setModalError(err.message || 'Meta Graph API connection failed');
      setIsProcessing(false);
      setProcessStep('idle');
    }
  };

  const handleStartOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountInput.trim()) {
      setModalError('Please enter a username or profile URL');
      return;
    }

    setModalError(null);
    setIsProcessing(true);
    setProcessLogs([]);

    // Normalize handle from URL or username
    let cleanHandle = accountInput.trim();
    if (cleanHandle.includes('instagram.com/')) {
      const match = cleanHandle.match(/instagram\.com\/([a-zA-Z0-9_.-]+)/);
      if (match) cleanHandle = match[1];
    } else if (cleanHandle.includes('facebook.com/')) {
      const match = cleanHandle.match(/facebook\.com\/([a-zA-Z0-9_.-]+)/);
      if (match) cleanHandle = match[1];
    }
    cleanHandle = cleanHandle.replace(/^@/, '').replace(/\/$/, '');

    // Step 0: Link the handle to this user; the API only serves linked handles.
    try {
      await api.linkHandle(cleanHandle);
    } catch (err: any) {
      setModalError(err.message || 'Could not link this account');
      setIsProcessing(false);
      return;
    }

    // Step 1: Check if account already exists in data
    try {
      const existingAccount = await api.getAccount(cleanHandle).catch(() => null);
      const existingPosts = await api.getAccountPosts(cleanHandle).catch(() => null);

      if (existingAccount?.account && existingPosts?.posts && existingPosts.posts.length > 0) {
        // Instant unlock: profile and posts already exist in data!
        setProfile(existingAccount.account);
        setPosts(existingPosts.posts);
        setActiveHandle(cleanHandle);
        if (user?.id) localStorage.setItem(`ee_handle_${user.id}`, cleanHandle);

        // Fetch niche and model in background without blocking or showing modal loading
        api.getNiche(cleanHandle).then((res) => {
          if (res?.nicheData) setNicheData(res.nicheData);
        }).catch(() => {});

        api.getModels().then((res) => {
          if (res?.models) {
            const found = res.models.find(
              (m: any) =>
                m.model_type === 'personal' &&
                (m.account_handle === cleanHandle || m.accounts?.handle === cleanHandle)
            );
            if (found) setPersonalModel(found);
          }
        }).catch(() => {});

        if (user?.id) {
          api.saveUserProfile({
            userId: user.id,
            handle: cleanHandle,
            languagePreference: setupLanguage,
            accountType: setupAccountType,
            growthGoal: setupGoal,
          }).catch(() => {});
        }

        setIsProcessing(false);
        setShowModal(false);
        setLoadingDashboard(false);
        return;
      }

      // Profile is not yet in the workspace: begin preparing the account
      setProcessStep('preparing');
      setProcessLogs((prev) => [...prev, `Connecting to @${cleanHandle}...`]);

      // Count posts if available, otherwise request scrape
      const scrapeResult = await api.startScrape([cleanHandle], 60, true);
      const scrapeJobId = scrapeResult?.jobs?.[0]?.id;
      if (!scrapeJobId) {
        throw new Error('The scrape was queued, but no job ID was returned to track its progress.');
      }

      // Active progressive polling: unlock as soon as 3 posts are ready
      let scrapeUnlocked = false;
      let attempts = 0;
      const maxAttempts = 40;
      let latestJob: any = null;

      while (!scrapeUnlocked && attempts < maxAttempts) {
        attempts++;
        await new Promise((r) => setTimeout(r, 800));

        let freshAcc: any;
        let freshPosts: any;
        try {
          const [jobsRes, accountRes, postsRes] = await Promise.all([
            api.getJobs({ search: cleanHandle, limit: 100 }),
            api.getAccount(cleanHandle).catch(() => null),
            api.getAccountPosts(cleanHandle).catch(() => null),
          ]);
          latestJob = jobsRes?.jobs?.find((job: any) => job.id === scrapeJobId) || latestJob;
          freshAcc = accountRes;
          freshPosts = postsRes;
        } catch (pollErr: any) {
          console.warn('Progressive poll error:', pollErr);
          continue;
        }

        if (latestJob?.status === 'failed' || latestJob?.status === 'cancelled') {
          throw new Error(latestJob.error || latestJob.failure_reason || 'Account preparation could not complete');
        }

        const detailedCount = latestJob?.progress_detailed || freshPosts?.posts?.length || 0;
        if (detailedCount > 0) {
          setProcessLogs((prev) => {
            const msg = `Preparing insights for ${detailedCount} post${detailedCount === 1 ? '' : 's'}...`;
            return prev[prev.length - 1] === msg ? prev : [...prev, msg];
          });
        }

        if (detailedCount >= 3 || (['done', 'partial'].includes(latestJob?.status) && detailedCount > 0)) {
          scrapeUnlocked = true;
          if (freshAcc?.account) setProfile(freshAcc.account);
          if (freshPosts?.posts) setPosts(freshPosts.posts);
          setActiveHandle(cleanHandle);
          if (user?.id) {
            localStorage.setItem(`ee_handle_${user.id}`, cleanHandle);
            api.saveUserProfile({
              userId: user.id,
              handle: cleanHandle,
              languagePreference: setupLanguage,
              accountType: setupAccountType,
              growthGoal: setupGoal,
            }).catch(() => {});
          }

          setIsProcessing(false);
          setShowModal(false);
          setLoadingDashboard(false);
          setIsBackgroundScraping(true);

          api.trainPersonalModel(cleanHandle).then((trainRes) => {
            if (trainRes?.model) setPersonalModel(trainRes.model);
          }).catch(() => {});

          return;
        }

        if (['done', 'partial'].includes(latestJob?.status)) {
          throw new Error('The scrape finished but returned no posts. Check that the Instagram profile is public and accessible.');
        }
      }

      if (!scrapeUnlocked) {
        throw new Error(
          latestJob?.status === 'running'
            ? 'The scrape is still running. Please check the job queue and try again shortly.'
            : 'Timed out waiting for the scrape job to start. Please check the job queue and try again.'
        );
      }
    } catch (err: any) {
      console.error(err);
      setModalError(err.message || 'Error occurred during connection');
      setIsProcessing(false);
      setProcessStep('idle');
    }
  };

  // Calculations for graph and metrics
  const totalPosts = posts.length;
  const totalLikes = posts.reduce((acc, p) => acc + (p.likes_count || 0), 0);
  const totalComments = posts.reduce((acc, p) => acc + (p.comments_count || 0), 0);
  const followersCount = profile?.followers_count ?? profile?.followersCount ?? 0;
  const avgLikes = totalPosts > 0 ? Math.round(totalLikes / totalPosts) : 0;
  const avgComments = totalPosts > 0 ? Math.round(totalComments / totalPosts) : 0;
  const avgER =
    followersCount > 0 && totalPosts > 0
      ? (((totalLikes + totalComments) / (followersCount * totalPosts)) * 100).toFixed(2)
      : '0.00';
  const scoredPosts = posts
    .map((post) => post.perf_score)
    .filter((score) => score !== null && score !== undefined && score !== '')
    .map(Number)
    .filter((score) => Number.isFinite(score));
  const avgPostScore = scoredPosts.length > 0
    ? Math.round(scoredPosts.reduce((sum, score) => sum + score, 0) / scoredPosts.length)
    : null;

  // Analytics Graph View Modes: 'absolute' (raw numbers) vs 'rate' (ER % of audience) vs 'reach'
  const [metricMode, setMetricMode] = useState<'engagement_rate' | 'absolute' | 'reach'>('engagement_rate');

  // Format chart data dynamically tailored for any profile size
  const chartData = [...posts]
    .filter((p) => p.posted_at || p.shortcode)
    .sort((a, b) => new Date(a.posted_at || 0).getTime() - new Date(b.posted_at || 0).getTime())
    .map((p, idx) => {
      const d = p.posted_at ? new Date(p.posted_at) : null;
      const dateLabel = d ? `${d.getMonth() + 1}/${d.getDate()}` : `#${idx + 1}`;
      const likes = p.likes_count || 0;
      const comments = p.comments_count || 0;
      const views = p.views_count || 0;
      // Estimated Reach: views if available, otherwise likes * multiplier or followers-normalized
      const reach = views > 0 ? views : Math.round(likes * 1.35 + comments * 3);
      // Normalized Engagement Rate (%) for this individual post relative to followers
      const erRate = followersCount > 0 ? Number((((likes + comments) / followersCount) * 100).toFixed(2)) : 0;

      return {
        date: dateLabel,
        rawDate: p.posted_at,
        likes,
        comments,
        reach,
        erRate,
        index: idx + 1,
        caption: p.caption?.slice(0, 40) || 'Post',
        mediaType: p.media_type || 'image',
      };
    });


  return (
    <div className="min-h-screen bg-[#fbfaf8] text-[#1b3026] pb-16">
      <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* Loading Skeleton */}
        {loadingDashboard ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-8 h-8 animate-spin text-[#285a49]" />
            <p className="text-sm text-[#55635a]">Loading creator analytics & models...</p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#748379]">Account overview</p>
                <div className="mt-1 flex items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-tight text-[#1b3026]">Dashboard</h1>
                  {activeHandle && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e0d5] bg-[#f0f4ee] px-2.5 py-1 text-xs font-medium text-[#20372d]">
                      <Instagram className="h-3.5 w-3.5 text-[#285a49]" />
                      @{activeHandle}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeHandle && (
                  <button
                    type="button"
                    onClick={handleSyncLatestPosts}
                    disabled={isSyncingLatest}
                    title="Fetches up to 60 latest posts, merges them with your saved history, and refreshes your personal model."
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8e0d5] bg-white px-3 py-2 text-xs font-semibold text-[#20372d] transition-colors hover:border-[#20372d] hover:bg-[#f5f8f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLatest ? 'animate-spin' : ''}`} />
                    {isSyncingLatest ? 'Syncing posts...' : 'Sync latest posts'}
                  </button>
                )}
                {activeHandle && (
                  <button
                    type="button"
                    onClick={() => api.downloadCsvExport(activeHandle).catch((e) => alert(e.message))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8e0d5] bg-white px-3 py-2 text-xs font-semibold text-[#20372d] transition-colors hover:border-[#20372d] hover:bg-[#f5f8f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                )}
                <Link
                  href="/recommendations"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#20372d] bg-[#20372d] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#285a49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Recommendations
                </Link>
                <Link
                  href="/notifications"
                  className="relative rounded-lg border border-[#e3e8e1] p-2 text-[#55635a] transition-colors hover:bg-[#f0f4ee] hover:text-[#1b3026]"
                  title="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#20372d] text-[10px] font-bold text-white">
                      {unreadNotifCount}
                    </span>
                  )}
                </Link>
              </div>
            </div>
            {syncMessage && (
              <p
                role={syncMessage.type === 'error' ? 'alert' : 'status'}
                className={`-mt-3 text-right text-xs ${syncMessage.type === 'error' ? 'text-red-700' : 'text-[#285a49]'}`}
              >
                {syncMessage.text}
              </p>
            )}
            <div className="overflow-hidden rounded-2xl border border-[#dde5dc] bg-white shadow-[0_8px_28px_rgba(27,48,38,0.06)]">
              <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <ProfileAvatar
                    url={profile?.avatar_url || profile?.avatarUrl || profile?.profile_pic_url}
                    name={profile?.full_name || profile?.fullName}
                    handle={activeHandle}
                    className="h-20 w-20 sm:h-20 sm:w-20"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold tracking-tight text-[#1b3026]">
                        {profile?.full_name || profile?.fullName || (activeHandle ? `@${activeHandle}` : 'Creator')}
                      </h2>
                      {profile?.is_verified && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#285a49]">
                          <CheckCircle2 className="h-4 w-4" /> Verified
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#647269]">
                      {activeHandle && (
                        <span className="inline-flex items-center gap-1.5">
                          <Instagram className="h-3.5 w-3.5 text-[#285a49]" />
                          <span className="font-medium text-[#1b3026]">@{activeHandle}</span>
                        </span>
                      )}
                      {profile?.category && (
                        <span className="border-l border-[#d8e0d5] pl-3">{profile.category}</span>
                      )}
                      {nicheData?.language_preference && (
                        <span className="inline-flex items-center gap-1 border-l border-[#d8e0d5] pl-3">
                          <Globe className="h-3.5 w-3.5" /> {nicheData.language_preference}
                        </span>
                      )}
                      {user?.primaryEmailAddress?.emailAddress && (
                        <span className="border-l border-[#d8e0d5] pl-3">{user.primaryEmailAddress.emailAddress}</span>
                      )}
                    </div>

                    <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-[#748379]">
                      {profile?.biography || profile?.bio || nicheData?.summary || 'Social account connected'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[#e3e8e1] rounded-xl border border-[#e8ede6] bg-[#fbfcfa] px-2 py-3 lg:min-w-[350px]">
                  <div className="px-4 first:pl-3">
                    <p className="text-[11px] font-medium text-[#748379]">Followers</p>
                    <p className="mt-1 text-xl font-bold tracking-tight text-[#1b3026]">{formatCompactNumber(followersCount)}</p>
                  </div>
                  <div className="px-4">
                    <p className="text-[11px] font-medium text-[#748379]">Following</p>
                    <p className="mt-1 text-xl font-bold tracking-tight text-[#1b3026]">{formatCompactNumber(profile?.following_count ?? profile?.followingCount ?? 0)}</p>
                  </div>
                  <div className="px-4">
                    <p className="text-[11px] font-medium text-[#748379]">Posts</p>
                    <p className="mt-1 text-xl font-bold tracking-tight text-[#1b3026]">{formatCompactNumber(totalPosts)}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-[#edf1eb] bg-[#fcfdfa] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#55635a]">
                  {nicheData?.niche && nicheData.niche !== 'Insufficient data' && (
                    <span><span className="mr-1.5 text-[#748379]">Focus</span><strong className="font-semibold text-[#20372d]">{nicheData.niche}</strong></span>
                  )}
                  {nicheData?.dominant_format && nicheData.dominant_format !== 'Insufficient data' && (
                    <span className="inline-flex items-center gap-1.5"><Video className="h-3.5 w-3.5 text-[#748379]" />{nicheData.dominant_format}</span>
                  )}
                  {nicheData?.engagement_level && nicheData.engagement_level !== 'Insufficient data' && (
                    <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-[#748379]" />{nicheData.engagement_level} engagement</span>
                  )}
                </div>

                {profile?.external_link && (
                  <a href={profile.external_link} target="_blank" rel="noreferrer" className="truncate text-xs font-semibold text-[#285a49] hover:text-[#1b3026] hover:underline">
                    {profile.external_link.replace(/^https?:\/\//, '')}
                  </a>
                )}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b-2 border-[#151515] pb-2 text-sm font-semibold overflow-x-auto">
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-2 flex items-center gap-2 transition-all whitespace-nowrap border-2 border-[#151515] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e75f9] ${
                  activeTab === 'overview'
                    ? 'bg-[#c9ff4a] text-[#151515] shadow-[3px_3px_0_#151515] -translate-y-0.5'
                    : 'bg-white text-[#55635a] hover:bg-[#79d7ff] hover:text-[#151515]'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
                <span>Performance Overview</span>
              </button>
              <button
                onClick={() => setActiveTab('audience')}
                className={`px-3 py-2 flex items-center gap-2 transition-all whitespace-nowrap border-2 border-[#151515] rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e75f9] ${
                  activeTab === 'audience'
                    ? 'bg-[#70c8f3] text-[#151515] shadow-[3px_3px_0_#151515] -translate-y-0.5'
                    : 'bg-white text-[#55635a] hover:bg-[#70c8f3] hover:text-[#151515]'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Audience</span>
              </button>
              <button
                onClick={() => setActiveTab('competitors')}
                className={`px-3 py-2 flex items-center gap-2 transition-all whitespace-nowrap border-2 border-[#151515] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e75f9] ${
                  activeTab === 'competitors'
                    ? 'bg-[#f58ac7] text-[#151515] shadow-[3px_3px_0_#151515] -translate-y-0.5'
                    : 'bg-white text-[#55635a] hover:bg-[#f58ac7] hover:text-[#151515]'
                }`}
              >
                <Swords className="w-4 h-4" />
                <span>Competitors</span>
              </button>
            </div>

            {/* TAB 1: Performance Overview */}
            {activeTab === 'overview' && (
              <>
                {/* KPI Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="relative overflow-hidden p-5 rounded-xl border border-[#151515] bg-[#c9ff4a] shadow-[5px_5px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200">
                    <div className="flex items-center justify-between text-[#151515] text-xs font-bold uppercase tracking-wide">
                      <span>Audience Interaction</span>
                      <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#151515] bg-white"><TrendingUp className="w-4 h-4" /></span>
                    </div>
                    <div className="mt-2 text-3xl font-black text-[#151515]">{avgER}%</div>
                    <div className="mt-1 text-xs text-[#151515] font-bold flex items-center gap-1">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>High audience interest</span>
                    </div>
                  </div>

                  <div className="relative overflow-hidden p-5 rounded-xl border border-[#151515] bg-[#79d7ff] shadow-[5px_5px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200">
                    <div className="flex items-center justify-between text-[#151515] text-xs font-bold uppercase tracking-wide">
                      <span>Average Likes</span>
                      <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#151515] bg-white"><Heart className="w-4 h-4 fill-[#f58ac7] text-[#151515]" /></span>
                    </div>
                    <div className="mt-2 text-3xl font-black text-[#151515]">
                      {formatCompactNumber(avgLikes)}
                    </div>
                    <div className="mt-1 text-xs text-[#151515] font-semibold">per post across {formatCompactNumber(totalPosts)} posts</div>
                  </div>

                  <div className="relative overflow-hidden p-5 rounded-xl border border-[#151515] bg-[#f58ac7] shadow-[5px_5px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200">
                    <div className="flex items-center justify-between text-[#151515] text-xs font-bold uppercase tracking-wide">
                      <span>Average Comments</span>
                      <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#151515] bg-white"><MessageCircle className="w-4 h-4" /></span>
                    </div>
                    <div className="mt-2 text-3xl font-black text-[#151515]">
                      {formatCompactNumber(avgComments)}
                    </div>
                    <div className="mt-1 text-xs text-[#151515] font-semibold">active conversations per post</div>
                  </div>

                  <div className="relative overflow-hidden p-5 rounded-xl border border-[#151515] bg-[#f4e6c8] shadow-[5px_5px_0_#151515] hover:-translate-y-0.5 hover:translate-x-0.5 transition-all duration-200">
                    <div className="flex items-center justify-between text-[#151515] text-xs font-bold uppercase tracking-wide">
                      <span>Average Post Score</span>
                      <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#151515] bg-white"><Target className="w-4 h-4" /></span>
                    </div>
                    <div className="mt-2 text-3xl font-black text-[#151515]">
                      {avgPostScore === null ? '—' : `${avgPostScore}/100`}
                    </div>
                    <div className="mt-1 text-xs text-[#151515] font-semibold">
                      Across {formatCompactNumber(scoredPosts.length)} scored posts
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#3d382f]">
                      Compared within this account: likes + 3× comments rank and engagement rate vs. its average. Reach uses views when available, otherwise followers.
                    </p>
                  </div>
                </div>

                {/* Engagement Timeline Chart */}
                <div className="p-6 rounded-xl border border-[#e3e8e1] bg-white shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[#1b3026]">Post Performance Over Time</h3>
                      </div>
                      <p className="text-xs text-[#748379] mt-0.5">
                        Chronological performance from your first post to your latest
                      </p>
                    </div>

                    {/* Plain-English View Selectors */}
                    <div className="flex items-center gap-1.5 p-1 bg-[#f0f4ee] border border-[#e3e8e1] rounded-lg text-xs font-medium self-start sm:self-auto">
                      <button
                        onClick={() => setMetricMode('absolute')}
                        className={`px-3 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                          metricMode === 'absolute'
                            ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                            : 'text-[#55635a] hover:text-[#1b3026]'
                        }`}
                      >
                        Likes & Comments
                      </button>
                      <button
                        onClick={() => setMetricMode('engagement_rate')}
                        className={`px-3 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                          metricMode === 'engagement_rate'
                            ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                            : 'text-[#55635a] hover:text-[#1b3026]'
                        }`}
                      >
                        Interaction Rate (%)
                      </button>
                      <button
                        onClick={() => setMetricMode('reach')}
                        className={`px-3 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                          metricMode === 'reach'
                            ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                            : 'text-[#55635a] hover:text-[#1b3026]'
                        }`}
                      >
                        People Reached
                      </button>
                    </div>
                  </div>

                  <div className="h-72 w-full">
                    {chartData.length > 0 ? (
                      <PerformanceChart data={chartData} mode={metricMode} />
                    ) : (
                      <div className="h-full flex items-center justify-center text-sm text-[#748379]">
                        No historical posts available to plot yet.
                      </div>
                    )}
                  </div>
                </div>

                {/* Post Feed & Analytics Grid */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-semibold text-[#1b3026]">Your Recent Posts</h3>
                      <p className="text-xs text-[#748379]">
                        Review your latest {posts.length} posts and their engagement metrics
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[...posts]
                      .sort((a, b) => {
                        const dateA = new Date(a.posted_at || a.postedAt || a.timestamp || 0).getTime();
                        const dateB = new Date(b.posted_at || b.postedAt || b.timestamp || 0).getTime();
                        return dateB - dateA;
                      })
                      .map((post, i) => {
                      const pDate = post.posted_at ? new Date(post.posted_at).toLocaleDateString() : 'N/A';
                      const postImageUrl = post.media_urls?.[0] || post.mediaUrls?.[0] || null;
                      const storagePath = post.storage_paths?.[0] || post.storagePaths?.[0] || null;
                      const perfScore = post.perf_score != null ? Math.round(Number(post.perf_score)) : null;
                      const perfTier =
                        post.perf_tier ||
                        (perfScore != null
                          ? perfScore >= 80
                            ? 'Top Performing'
                            : perfScore >= 65
                            ? 'Above Average'
                            : perfScore >= 50
                            ? 'Average'
                            : 'Needs Improvement'
                          : null);
                      const scoreWhy = post.score_why || null;
                      const improvements = Array.isArray(post.improvements) ? post.improvements : [];

                      return (
                        <div
                          key={post.id || i}
                          className="rounded-xl border border-[#e3e8e1] bg-white hover:border-[#d8e0d5] transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5 duration-200 flex flex-col justify-between overflow-hidden group"
                        >
                          <div className="relative">
                            <PostThumbnail
                              storagePath={storagePath}
                              url={postImageUrl}
                              handle={activeHandle}
                              shortcode={post.shortcode}
                              caption={post.caption}
                            />
                            {perfScore != null && (
                              <div className="absolute top-2.5 right-2.5 bg-white/95 backdrop-blur-sm border border-[#e3e8e1] shadow-sm rounded-md px-2.5 py-1 text-xs font-semibold text-[#1b3026]">
                                <span>{perfScore}/100</span>
                              </div>
                            )}
                          </div>

                          <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between text-xs text-[#748379] gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono">{pDate}</span>
                                  <span className="capitalize px-2 py-0.5 bg-[#f0f4ee] border border-[#d8e0d5] rounded text-[#20372d] font-medium text-[11px]">
                                    {post.media_type || 'image'}
                                  </span>
                                </div>
                                {perfTier && (
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                      perfScore != null && perfScore >= 80
                                        ? 'bg-[#eef6eb] text-[#285a49] border-[#cbe2c5]'
                                        : perfScore != null && perfScore >= 65
                                        ? 'bg-[#f0f4ee] text-[#20372d] border-[#d8e0d5]'
                                        : 'bg-[#faf6f0] text-[#7d5628] border-[#e8dccb]'
                                    }`}
                                  >
                                    {perfTier}
                                  </span>
                                )}
                              </div>

                              <p className="text-sm text-[#1b3026] line-clamp-3 leading-relaxed">
                                {post.caption || <span className="text-[#748379] italic">No caption</span>}
                              </p>

                              {/* Why this score */}
                              {scoreWhy && (
                                <div className="p-3 rounded-lg bg-[#f8faf7] border border-[#e3e8e1] space-y-1 text-xs">
                                  <div className="flex items-center gap-1 font-semibold text-[#1b3026]">
                                    <HelpCircle className="w-3.5 h-3.5 text-[#285a49]" />
                                    <span>Why this score:</span>
                                  </div>
                                  <p className="text-[#55635a] leading-relaxed text-[11px] sm:text-xs">
                                    {scoreWhy}
                                  </p>
                                </div>
                              )}

                              {/* Improvements needed */}
                              {improvements && improvements.length > 0 && (
                                <div className="p-3 rounded-lg bg-[#fafbf9] border border-[#e3e8e1] space-y-1.5 text-xs">
                                  <div className="flex items-center gap-1 font-semibold text-[#1b3026]">
                                    <TrendingUp className="w-3.5 h-3.5 text-[#285a49]" />
                                    <span>Improvements needed:</span>
                                  </div>
                                  <ul className="space-y-1 text-[11px] sm:text-xs text-[#55635a]">
                                    {improvements.map((tip: string, tIdx: number) => (
                                      <li key={tIdx} className="flex items-start gap-1.5 leading-snug">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#285a49] mt-1.5 shrink-0" />
                                        <span>{tip}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>

                            <div className="pt-3 border-t border-[#e3e8e1] flex items-center justify-between text-xs text-[#55635a]">
                              <div className="flex items-center gap-3">
                                <span className="flex items-center gap-1 font-medium">
                                  <Heart className="w-3.5 h-3.5 text-[#285a49]" />
                                  {formatCompactNumber(post.likes_count ?? 0)}
                                </span>
                                <span className="flex items-center gap-1 font-medium">
                                  <MessageCircle className="w-3.5 h-3.5 text-[#347761]" />
                                  {formatCompactNumber(post.comments_count ?? 0)}
                                </span>
                              </div>
                              {post.url && (
                                <a
                                  href={post.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#285a49] hover:text-[#1b3026] flex items-center gap-0.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
                                >
                                  <span>View</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                      })}
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: FR-30 Audience Breakdown */}
            {activeTab === 'audience' && (
              <div className="space-y-6">
                <div className="p-6 rounded-none border-2 border-[#151515] bg-[#70c8f3] shadow-[6px_6px_0_#151515] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-black uppercase tracking-tight text-[#151515]">Audience</h3>
                      <p className="text-xs font-semibold text-[#151515]">
                        {audience?.source === 'graph_api'
                          ? 'Directly retrieved from Meta Graph API lifetime insights'
                          : audience?.source === 'demo'
                            ? 'Directly retrieved from Meta Graph API lifetime insights'
                          : 'Requires an official Meta Graph API connection with >100 followers'}
                      </p>
                    </div>
                    {(audience?.source === 'graph_api' || audience?.source === 'demo') && (
                      <span className="text-xs px-2.5 py-1 rounded bg-[#f0f4ee] border border-[#d8e0d5] font-mono text-[#20372d]">
                        {audience.source === 'graph_api' ? 'Official Graph API Insights' : 'DEMO DATA'}
                      </span>
                    )}
                  </div>
                </div>

                {(audience?.source === 'graph_api' || audience?.source === 'demo') && audience?.ageGender ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {audience.source === 'demo' && (
                      <p className="lg:col-span-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        {audience.notice || 'Illustrative demo data only. This audience breakdown is synthetic and is not connected to Meta or measured for this account.'}
                      </p>
                    )}
                    {/* Age & Gender Distribution Chart */}
                    <div className="p-6 rounded-xl border border-[#e3e8e1] bg-white shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-[#1b3026]">Age & Gender Distribution</h4>
                        <div className="flex items-center gap-4 text-xs">
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#285a49]" /> Male</span>
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#66927d]" /> Female</span>
                        </div>
                      </div>
                      <div className="h-64 w-full pt-2">
                        <AudienceChart data={audience.ageGender} />
                      </div>
                    </div>

                    {/* Top Countries & Cities Geography */}
                    <div className="p-6 rounded-xl border border-[#e3e8e1] bg-white shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-[#1b3026]">Follower Geography</h4>
                        <Globe className="w-4 h-4 text-[#285a49]" />
                      </div>

                      <div className="space-y-4 pt-1">
                        <div>
                          <span className="text-xs font-semibold text-[#1b3026] block mb-2">Top Countries</span>
                          <div className="space-y-2">
                            {(audience?.countries || []).map((c: any, i: number) => (
                              <div key={i} className="flex items-center justify-between text-xs">
                                <span className="text-[#55635a]">{c.country}</span>
                                <div className="flex items-center gap-2">
                                  <div className="w-28 bg-[#f0f4ee] rounded-full h-2 overflow-hidden border border-[#e3e8e1]">
                                    <div className="bg-[#20372d] h-2 rounded-full" style={{ width: `${c.percentage}%` }} />
                                  </div>
                                  <span className="font-mono text-[#1b3026] w-8 text-right font-medium">{c.percentage}%</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#e3e8e1]">
                          <span className="text-xs font-semibold text-[#1b3026] block mb-2">Top Cities</span>
                          <div className="space-y-2">
                            {(audience?.cities || []).map((ct: any, i: number) => (
                              <div key={i} className="flex items-center justify-between text-xs">
                                <span className="text-[#55635a]">{ct.city}</span>
                                <div className="flex items-center gap-2">
                                  <div className="w-28 bg-[#f0f4ee] rounded-full h-2 overflow-hidden border border-[#e3e8e1]">
                                    <div className="bg-[#285a49] h-2 rounded-full" style={{ width: `${ct.percentage}%` }} />
                                  </div>
                                  <span className="font-mono text-[#1b3026] w-8 text-right font-medium">{ct.percentage}%</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center border border-dashed border-[#d8e0d5] rounded-xl bg-[#f0f4ee]/40 space-y-3">
                    <Globe className="w-10 h-10 text-[#748379] mx-auto opacity-50" />
                    <h4 className="text-sm font-semibold text-[#1b3026]">Demographic Insights Unavailable</h4>
                    <p className="text-xs text-[#55635a] max-w-md mx-auto leading-relaxed">
                      Age, gender, and follower geography require an official Meta Graph API connection with an Instagram Creator or Business account having at least 100 followers.
                    </p>
                    <div className="pt-2">
                      <button
                        onClick={() => setShowModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#20372d] border border-[#20372d] rounded-lg hover:bg-white hover:text-[#20372d] hover:border-[#20372d] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        <span>Connect Meta Graph API</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: FR-32 Competitive Analysis */}
            {activeTab === 'competitors' && (
              <div className="space-y-6">
                <div className="p-6 rounded-xl border border-[#e3e8e1] bg-white shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-bold text-[#1b3026]">Competitors</h3>
                      <p className="text-xs text-[#748379]">
                        Compare your account side-by-side with industry competitors on key public metrics
                      </p>
                    </div>

                    {/* Add Competitor Form */}
                    <form onSubmit={addCompetitor} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Add handle (e.g. @nike)"
                        value={competitorInput}
                        onChange={(e) => setCompetitorInput(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-[#d8e0d5] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#285a49] bg-white text-[#1b3026]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold bg-[#20372d] border border-[#20372d] text-white rounded-lg hover:bg-white hover:text-[#20372d] hover:border-[#20372d] transition-colors flex items-center gap-1 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </form>
                  </div>

                  {/* Competitor Pills */}
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <span className="text-xs text-[#748379] font-medium">Comparing:</span>
                    {activeHandle && (
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#20372d] text-white border border-[#20372d]">
                        @{activeHandle} (You)
                      </span>
                    )}
                    {competitorList.map((handle) => (
                      <span
                        key={handle}
                        className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] flex items-center gap-1.5"
                      >
                        <span>@{handle}</span>
                        <button
                          type="button"
                          onClick={() => removeCompetitor(handle)}
                          className="hover:text-red-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
                          title={`Remove @${handle}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Side-by-Side Comparison Grid */}
                {loadingCompetitors ? (
                  <div className="py-16 flex flex-col items-center justify-center space-y-3">
                    <Loader2 className="w-6 h-6 animate-spin text-[#285a49]" />
                    <p className="text-xs text-[#748379]">Benchmarking competitor profiles...</p>
                  </div>
                ) : competitors.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {competitors.map((comp) => {
                      const isMe = comp.handle?.toLowerCase() === activeHandle?.toLowerCase();
                      return (
                        <div
                          key={comp.handle}
                          className={`p-6 rounded-xl border bg-white shadow-sm hover:shadow-md transition-all duration-200 space-y-4 ${
                            isMe ? 'border-2 border-[#20372d] ring-4 ring-[#eef3ec]' : 'border-[#e3e8e1]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <ProfileAvatar
                                url={comp.avatarUrl}
                                name={comp.fullName}
                                handle={comp.handle}
                                className="w-10 h-10 text-sm"
                              />
                              <div>
                                <h4 className="text-sm font-bold text-[#1b3026]">@{comp.handle}</h4>
                                <span className="text-[11px] text-[#748379] truncate block max-w-[150px]">{comp.fullName}</span>
                              </div>
                            </div>
                            {isMe && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#20372d] text-white uppercase tracking-wider">
                                Active Profile
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#e3e8e1] text-xs">
                            <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#e3e8e1]">
                              <span className="text-[#748379] block text-[11px]">Followers</span>
                              <span className="text-sm font-bold text-[#1b3026]">{formatCompactNumber(comp.followers)}</span>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#e3e8e1]">
                              <span className="text-[#748379] block text-[11px]">Avg Engagement</span>
                              <span className="text-sm font-bold text-[#285a49]">{comp.avgEngRate}%</span>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#e3e8e1]">
                              <span className="text-[#748379] block text-[11px]">Avg Likes / Post</span>
                              <span className="text-sm font-bold text-[#1b3026]">{formatCompactNumber(comp.avgLikes)}</span>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#f0f4ee] border border-[#e3e8e1]">
                              <span className="text-[#748379] block text-[11px]">Avg Comments</span>
                              <span className="text-sm font-bold text-[#1b3026]">{formatCompactNumber(comp.avgComments)}</span>
                            </div>
                          </div>

                          {/* Content format distribution */}
                          <div className="pt-2">
                            <span className="text-[11px] font-semibold text-[#55635a] block mb-1.5">Format Strategy</span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="px-2 py-0.5 bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] rounded font-medium flex items-center gap-1">
                                <Camera className="w-3 h-3 text-[#285a49]" /> {comp.formatDistribution?.image || 0} Images
                              </span>
                              <span className="px-2 py-0.5 bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] rounded font-medium flex items-center gap-1">
                                <Layers className="w-3 h-3 text-[#285a49]" /> {comp.formatDistribution?.carousel || 0} Carousels
                              </span>
                              <span className="px-2 py-0.5 bg-[#f0f4ee] text-[#20372d] border border-[#d8e0d5] rounded font-medium flex items-center gap-1">
                                <Video className="w-3 h-3 text-[#285a49]" /> {comp.formatDistribution?.reel || comp.formatDistribution?.video || 0} Videos
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-[#748379]">
                    No competitor data available. Add competitor handles above to compare.
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Onboarding Popup Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b3026]/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-8 shadow-2xl border border-[#e3e8e1] space-y-6">
            {!isProcessing ? (
              <>
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-[#f0f4ee] border border-[#d8e0d5] text-[#1b3026] flex items-center justify-center mx-auto">
                    <Link2 className="w-6 h-6 text-[#285a49]" />
                  </div>
                  <h3 className="text-xl font-bold text-[#1b3026]">Connect Your Social Account</h3>
                  <p className="text-xs text-[#748379]">
                    Choose how you want to ingest your Instagram account data.
                  </p>
                </div>

                {/* Connection Mode Selector: Handle vs Meta Graph API */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#f0f4ee] border border-[#e3e8e1] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setConnectionMethod('handle');
                      setModalError(null);
                    }}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                      connectionMethod === 'handle'
                        ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                        : 'text-[#55635a] hover:text-[#1b3026]'
                    }`}
                  >
                    Standard Handle / Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConnectionMethod('graph_api');
                      setModalError(null);
                    }}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                      connectionMethod === 'graph_api'
                        ? 'bg-white text-[#285a49] shadow-sm font-semibold'
                        : 'text-[#55635a] hover:text-[#1b3026]'
                    }`}
                  >
                    <Key className="w-3.5 h-3.5" />
                    Meta Graph API (Live)
                  </button>
                </div>

                {connectionMethod === 'handle' ? (
                  <form onSubmit={handleStartOnboarding} className="space-y-4">
                    {/* Platform toggle */}
                    <div className="grid grid-cols-2 gap-2 p-1 bg-[#f0f4ee] border border-[#e3e8e1] rounded-lg">
                      <button
                        type="button"
                        onClick={() => setPlatform('instagram')}
                        className={`flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                          platform === 'instagram'
                            ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                            : 'text-[#55635a] hover:text-[#1b3026]'
                        }`}
                      >
                        <Instagram className="w-3.5 h-3.5 text-[#285a49]" />
                        Instagram
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlatform('facebook')}
                        className={`flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                          platform === 'facebook'
                            ? 'bg-white text-[#1b3026] shadow-sm font-semibold'
                            : 'text-[#55635a] hover:text-[#1b3026]'
                        }`}
                      >
                        <Facebook className="w-3.5 h-3.5 text-[#347761]" />
                        Facebook
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1b3026] mb-1">
                        {platform === 'instagram' ? 'Instagram Handle or Link' : 'Facebook Page or Link'}
                      </label>
                      <input
                        type="text"
                        placeholder={platform === 'instagram' ? 'e.g. @natgeo or profile link' : 'e.g. page name or link'}
                        value={accountInput}
                        onChange={(e) => setAccountInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#d8e0d5] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#285a49] bg-white text-[#1b3026]"
                        autoFocus
                      />
                    </div>

                    {modalError && (
                      <div className="p-3 text-xs rounded-lg bg-red-50 text-red-700 border border-red-200 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{modalError}</span>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      {activeHandle && (
                        <button
                          type="button"
                          onClick={() => setShowModal(false)}
                          className="flex-1 py-2 text-xs font-medium border border-[#e3e8e1] rounded-lg hover:bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="flex-1 py-2.5 text-xs font-semibold bg-[#20372d] border border-[#20372d] text-white rounded-lg hover:bg-white hover:text-[#20372d] hover:border-[#20372d] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        Fetch & Analyze Data
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleConnectGraphApi} className="space-y-4">
                    <div className="p-3 rounded-lg bg-[#eef6eb] border border-[#cbe2c5] text-xs text-[#20372d] space-y-1">
                      <span className="font-semibold block text-[#1b3026]">Official Meta Graph API Ingestion</span>
                      <p className="text-[11px] text-[#55635a]">
                        Enter your Meta User / Page Access Token with <code className="bg-[#f0f4ee] px-1 rounded border border-[#d8e0d5]">instagram_basic</code> and <code className="bg-[#f0f4ee] px-1 rounded border border-[#d8e0d5]">pages_show_list</code> permissions. Analytics are synced directly from your official Meta account.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1b3026] mb-1">
                        Meta Graph API Access Token *
                      </label>
                      <textarea
                        rows={3}
                        placeholder="EAABw..."
                        value={graphTokenInput}
                        onChange={(e) => setGraphTokenInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs font-mono border border-[#d8e0d5] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#285a49] bg-white text-[#1b3026]"
                        autoFocus
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1b3026] mb-1">
                        Instagram Business Account ID (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Leave blank to auto-detect from linked Facebook page"
                        value={graphAccountIdInput}
                        onChange={(e) => setGraphAccountIdInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs border border-[#d8e0d5] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#285a49] bg-white text-[#1b3026]"
                      />
                    </div>

                    {modalError && (
                      <div className="p-3 text-xs rounded-lg bg-red-50 text-red-700 border border-red-200 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{modalError}</span>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      {activeHandle && (
                        <button
                          type="button"
                          onClick={() => setShowModal(false)}
                          className="flex-1 py-2 text-xs font-medium border border-[#e3e8e1] rounded-lg hover:bg-[#f0f4ee] text-[#55635a] hover:text-[#1b3026] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="flex-1 py-2.5 text-xs font-semibold bg-[#20372d] border border-[#20372d] text-white rounded-lg hover:bg-white hover:text-[#20372d] hover:border-[#20372d] transition-colors shadow-sm flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        <Key className="w-3.5 h-3.5" />
                        <span>Connect Official API</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              /* Minimalistic Animated Loading State */
              <div className="py-6 flex flex-col items-center justify-center space-y-6 text-center">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full border-4 border-[#e3e8e1] border-t-[#20372d] animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Activity className="w-6 h-6 text-[#285a49] animate-pulse" />
                  </div>
                </div>

                <div className="space-y-1">
                  <h4 className="text-base font-bold text-[#1b3026]">
                    {processStep === 'preparing' && 'Preparing Your Workspace...'}
                    {processStep === 'analyzing_niche' && 'Detecting Content Style & Niche...'}
                    {processStep === 'training_model' && 'Personalizing Your Recommendations...'}
                    {processStep === 'completed' && 'Dashboard Ready!'}
                  </h4>
                  <p className="text-xs text-[#748379]">
                    {processStep === 'preparing' && 'Organizing your photos, captions, likes & comments'}
                    {processStep === 'analyzing_niche' && 'Understanding your topic, language, and audience'}
                    {processStep === 'training_model' && 'Learning when your followers interact most'}
                    {processStep === 'completed' && 'Opening your overview...'}
                  </p>
                </div>

                <div className="w-full space-y-3 text-left">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#748379]">
                    A few quick details while your workspace prepares
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs font-medium text-[#55635a]">
                      Account type
                      <select
                        value={setupAccountType}
                        onChange={(event) => setSetupAccountType(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#d8e0d5] bg-white px-2.5 py-2 text-xs text-[#1b3026] focus:outline-none focus:ring-2 focus:ring-[#285a49]"
                      >
                        <option value="creator">Creator</option>
                        <option value="business">Business</option>
                        <option value="personal_brand">Personal brand</option>
                        <option value="agency">Agency</option>
                      </select>
                    </label>
                    <label className="text-xs font-medium text-[#55635a]">
                      Primary goal
                      <select
                        value={setupGoal}
                        onChange={(event) => setSetupGoal(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#d8e0d5] bg-white px-2.5 py-2 text-xs text-[#1b3026] focus:outline-none focus:ring-2 focus:ring-[#285a49]"
                      >
                        <option value="grow_audience">Grow audience</option>
                        <option value="improve_engagement">Improve engagement</option>
                        <option value="plan_content">Plan content</option>
                        <option value="generate_leads">Generate leads</option>
                      </select>
                    </label>
                  </div>
                  <label className="block text-xs font-medium text-[#55635a]">
                    Insights language
                    <select
                      value={setupLanguage}
                      onChange={(event) => setSetupLanguage(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#d8e0d5] bg-white px-2.5 py-2 text-xs text-[#1b3026] focus:outline-none focus:ring-2 focus:ring-[#285a49]"
                    >
                      <option>English</option>
                      <option>Urdu</option>
                      <option>Arabic</option>
                      <option>Spanish</option>
                      <option>French</option>
                    </select>
                  </label>
                </div>

                {/* Progress Logs */}
                <div className="w-full bg-[#f0f4ee] border border-[#e3e8e1] rounded-lg p-3 text-left font-mono text-[11px] text-[#55635a] max-h-36 overflow-y-auto space-y-1">
                  {processLogs.map((log, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <Check className="h-3 w-3 shrink-0 text-[#285a49]" />
                      <span>{log}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center text-sm text-[#55635a]">Loading dashboard...</div>}>
      <DashboardPageContent />
    </Suspense>
  );
}
