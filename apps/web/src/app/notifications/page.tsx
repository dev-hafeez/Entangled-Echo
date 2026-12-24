'use client';

import { useState, useEffect, useRef } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  Bell,
  Check,
  CheckCheck,
  Trophy,
  BarChart3,
  Clock,
  ArrowUpRight,
  ShieldAlert,
  Loader2,
  Sliders,
} from 'lucide-react';

export default function NotificationsPage() {
  const { user, isLoaded } = useUser();
  const userId = user?.id || '';
  const sessionVersion = useRef(0);

  const [activeTab, setActiveTab] = useState<'alerts' | 'preferences'>('alerts');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  // Preferences state (FR-35)
  const [preferences, setPreferences] = useState<any>({
    inAppPublish: true,
    inAppReminders: true,
    inAppMilestones: true,
    inAppAiInsights: true,
    emailDigest: true,
    emailMilestones: true,
    emailPublishFailures: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedMessage, setPrefsSavedMessage] = useState(false);

  const fetchNotifs = async (version: number) => {
    try {
      const res = await api.getNotifications(userId);
      if (version !== sessionVersion.current) return;
      if (res?.notifications) {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount || 0);
      }
    } catch (e) {
      console.error('Error fetching notifications:', e);
    } finally {
      if (version === sessionVersion.current) setLoading(false);
    }
  };

  const fetchPreferences = async (version: number) => {
    try {
      const res = await api.getNotificationPreferences(userId);
      if (version === sessionVersion.current && res?.preferences) {
        setPreferences(res.preferences);
      }
    } catch (e) {
      console.error('Error fetching preferences:', e);
    }
  };

  useEffect(() => {
    const version = ++sessionVersion.current;
    setNotifications([]);
    setUnreadCount(0);
    if (!isLoaded) return () => { sessionVersion.current += 1; };
    if (!userId) {
      setLoading(false);
      return () => { sessionVersion.current += 1; };
    }
    setLoading(true);
    fetchNotifs(version);
    fetchPreferences(version);
    return () => { sessionVersion.current += 1; };
  }, [isLoaded, userId]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.markNotificationRead(id, userId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (e) {
      console.error('Mark read failed:', e);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead(userId);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error('Mark all read failed:', e);
    }
  };

  const togglePref = async (key: string) => {
    const updated = { ...preferences, [key]: !preferences[key] };
    setPreferences(updated);
    setSavingPrefs(true);
    setPrefsSavedMessage(false);
    try {
      await api.updateNotificationPreferences(userId, updated);
      setPrefsSavedMessage(true);
      setTimeout(() => setPrefsSavedMessage(false), 2500);
    } catch (e) {
      console.error('Failed to update preferences:', e);
    } finally {
      setSavingPrefs(false);
    }
  };

  const filteredNotifications =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  const getIconForType = (type: string) => {
    switch (type) {
      case 'publish_success':
        return <Check className="w-4 h-4 text-[#285a49]" />;
      case 'publish_failure':
        return <ShieldAlert className="w-4 h-4 text-rose-600" />;
      case 'reminder':
        return <Clock className="w-4 h-4 text-[#285a49]" />;
      case 'milestone':
        return <Trophy className="w-4 h-4 text-[#285a49]" />;
      case 'ai_insight':
      default:
        return <BarChart3 className="w-4 h-4 text-[#285a49]" />;
    }
  };

  return (
    <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e3e8e1] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1b3026] flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-[#285a49]" />
            <span>Notifications & Alerts</span>
          </h1>
          <p className="text-xs text-[#55635a] mt-1">
            Real-time publishing updates, quantum optimization insights, and automated email summaries
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center bg-[#f0f4ee] border border-[#e3e8e1] p-1 rounded-lg self-start sm:self-auto text-xs font-semibold">
          <button
            onClick={() => setActiveTab('alerts')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
              activeTab === 'alerts'
                ? 'bg-[#c9ff4a] text-[#151515] border-2 border-[#151515] shadow-[3px_3px_0_#151515] font-bold'
                : 'text-[#55635a] border-2 border-transparent hover:border-[#151515] hover:bg-[#79d7ff] hover:text-[#151515]'
            }`}
          >
            <span>Alerts Feed</span>
            {unreadCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#285a49]" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('preferences')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
              activeTab === 'preferences'
                ? 'bg-[#f58ac7] text-[#151515] border-2 border-[#151515] shadow-[3px_3px_0_#151515] font-bold'
                : 'text-[#55635a] border-2 border-transparent hover:border-[#151515] hover:bg-[#f58ac7] hover:text-[#151515]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Preferences </span>
          </button>
        </div>
      </div>

      {/* TAB 1: Alerts Feed (FR-33) */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  filter === 'all'
                    ? 'bg-[#c9ff4a] text-[#151515] border-2 border-[#151515] shadow-[2px_2px_0_#151515]'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-[#e3e8e1] hover:text-[#1b3026]'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                onClick={() => setFilter('unread')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  filter === 'unread'
                    ? 'bg-[#79d7ff] text-[#151515] border-2 border-[#151515] shadow-[2px_2px_0_#151515]'
                    : 'bg-[#f0f4ee] text-[#55635a] border border-[#e3e8e1] hover:text-[#1b3026]'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-[#55635a] hover:text-[#1b3026] transition-colors flex items-center gap-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded px-1.5 py-0.5"
              >
                <CheckCheck className="w-3.5 h-3.5 text-[#285a49]" />
                <span>Mark all as read</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#285a49] mx-auto mb-2" />
              <p className="text-xs text-[#748379]">Loading alerts...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="py-16 text-center border border-dashed border-[#d8e0d5] rounded-xl bg-[#f0f4ee]/40">
              <Bell className="w-8 h-8 text-[#748379] mx-auto mb-2 opacity-40" />
              <p className="text-xs text-[#1b3026] font-medium">No alerts found</p>
              <p className="text-[11px] text-[#748379] mt-0.5">
                {filter === 'unread' ? 'All caught up! No unread notifications.' : 'Publishing confirmations and AI insights will appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredNotifications.map((notif) => {
                const dateStr = notif.createdAt ? new Date(notif.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                }) : '';

                return (
                  <div
                    key={notif.id}
                    className={`p-4 rounded-xl border transition-all flex items-start justify-between gap-4 ${
                      notif.isRead
                        ? 'bg-white border-[#e3e8e1]'
                        : 'bg-[#eef6eb]/50 border-[#cbe2c5] shadow-xs'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-[#f0f4ee] border border-[#d8e0d5] shrink-0 mt-0.5">
                        {getIconForType(notif.type)}
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-[#1b3026]">{notif.title}</h4>
                          {!notif.isRead && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#285a49]" />
                          )}
                          <span className="text-[10px] text-[#748379] font-mono">{dateStr}</span>
                        </div>
                        <p className="text-xs text-[#55635a] leading-relaxed max-w-xl">
                          {notif.message}
                        </p>
                        {notif.link && (
                          <Link
                            href={notif.link}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#285a49] hover:text-[#1b3026] hover:underline pt-1"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {!notif.isRead && (
                      <button
                        onClick={() => handleMarkAsRead(notif.id)}
                        className="text-[11px] text-[#55635a] hover:text-[#1b3026] shrink-0 border border-[#e3e8e1] px-2 py-1 rounded hover:bg-[#f0f4ee] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Notification Preferences (FR-35) & Email Digest (FR-34) */}
      {activeTab === 'preferences' && (
        <div className="space-y-6">
          {/* In-App Alerts Preferences */}
          <div className="p-6 rounded-none border-2 border-[#151515] bg-[#79d7ff] shadow-[5px_5px_0_#151515] space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[#151515] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#1b3026]">In-App Notification Toggles (FR-35)</h3>
                <p className="text-xs text-[#55635a]">Control which alerts appear in your bell feed</p>
              </div>
              {prefsSavedMessage && (
                <span className="text-xs text-[#285a49] font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
            </div>

            <div className="space-y-3 pt-1">
              {[
                { key: 'inAppAiInsights', title: 'AI Optimization Insights', desc: 'Alerts when the quantum-inspired scheduler finishes calibrating' },
                { key: 'inAppPublish', title: 'Post Publishing Confirmations & Failures', desc: 'Direct notices when scheduled posts publish or require attention' },
                { key: 'inAppMilestones', title: 'Milestone Celebrations', desc: 'Notices when account reach or follower count hits new milestones' },
                { key: 'inAppReminders', title: 'Post Reminders', desc: 'Reminders 30 minutes before a scheduled post is set to publish' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between py-2 border-b border-[#eef3ec] last:border-0">
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-[#1b3026]">{item.title}</span>
                    <p className="text-[11px] text-[#748379]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePref(item.key)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                      preferences[item.key] ? 'bg-[#20372d]' : 'bg-[#e3e8e1]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        preferences[item.key] ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Email Digest & Email Alerts (FR-34) */}
          <div className="p-6 rounded-none border-2 border-[#151515] bg-[#f58ac7] shadow-[5px_5px_0_#151515] space-y-4">
            <div className="border-b-2 border-[#151515] pb-3">
              <h3 className="text-sm font-bold text-[#1b3026]">Email Notifications & Weekly Digest (FR-34)</h3>
              <p className="text-xs text-[#55635a]">Scheduled summaries and urgent alerts delivered to your inbox</p>
            </div>

            <div className="space-y-3 pt-1">
              {[
                { key: 'emailDigest', title: 'Weekly Performance Digest (Mondays 8:00 AM)', desc: 'Clean summary of weekly follower growth, engagement rates, and top-performing post' },
                { key: 'emailPublishFailures', title: 'Immediate Publishing Failure Alerts', desc: 'Instant email notice if a post fails to publish after 3 retry attempts' },
                { key: 'emailMilestones', title: 'Major Engagement Milestones', desc: 'Email celebrations for crossing key reach or follower thresholds' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between py-2 border-b border-[#eef3ec] last:border-0">
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-[#1b3026]">{item.title}</span>
                    <p className="text-[11px] text-[#748379]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePref(item.key)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                      preferences[item.key] ? 'bg-[#20372d]' : 'bg-[#e3e8e1]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        preferences[item.key] ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
