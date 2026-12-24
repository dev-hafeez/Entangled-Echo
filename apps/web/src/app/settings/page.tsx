'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useUser, SignOutButton } from '@clerk/nextjs';
import Link from 'next/link';
import { api } from '@/lib/api';

export default function SettingsPage() {
  const { user, isLoaded } = useUser();

  // Settings State (persisted in localStorage for responsive offline client state)
  const [timezone, setTimezone] = useState<string>('UTC');
  const [defaultPostStatus, setDefaultPostStatus] = useState<'DRAFT' | 'SCHEDULED'>('SCHEDULED');
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [referenceTime, setReferenceTime] = useState<Date | null>(null);
  const [activeHandle, setActiveHandle] = useState<string>('');
  const reloadAccounts = useRef<() => Promise<void>>(async () => {});
  const [unlinkError, setUnlinkError] = useState('');

  const handleUnlink = async (handle: string) => {
    if (!window.confirm(`Unlink ${handle}? Its scraped data stays, but you will need to add it again to use it.`)) return;
    setUnlinkError('');
    try {
      await api.unlinkHandle(handle.replace(/^@/, ''));
      await reloadAccounts.current();
    } catch (err: any) {
      setUnlinkError(err.message || 'Could not unlink the account');
    }
  };
  const [connectedAccounts, setConnectedAccounts] = useState<Array<{
    platform: string;
    handle: string;
    status: 'connected' | 'needs_reauth' | 'mock_mode';
    mode: string;
  }>>([]);

  useEffect(() => {
    let cancelled = false;
    setActiveHandle('');
    setConnectedAccounts([]);
    const updateReferenceTime = () => setReferenceTime(new Date());
    updateReferenceTime();
    const intervalId = window.setInterval(updateReferenceTime, 1000);

    // Detect browser default timezone or load saved
    const savedTz = localStorage.getItem('ee_user_timezone');
    if (savedTz) {
      setTimezone(savedTz);
    } else {
      try {
        const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (detected) setTimezone(detected);
      } catch {}
    }

    const savedStatus = localStorage.getItem('ee_default_post_status') as 'DRAFT' | 'SCHEDULED' | null;
    if (savedStatus) setDefaultPostStatus(savedStatus);

    // Load the social accounts linked to this Clerk account
    const loadConnectedAccount = async () => {
      if (!isLoaded || !user?.id) return;
      const links = await api.getLinkedHandles().catch(() => ({ handle: '', handles: [] as string[] }));
      if (cancelled) return;
      setActiveHandle(links.handle || '');
      setConnectedAccounts(
        links.handles.map((handle) => {
          const isDemoAccount = handle === 'biilalsphotography';
          const isActive = handle === links.handle;
          return {
            platform: isActive ? 'Instagram (active)' : 'Instagram',
            handle: `@${handle}`,
            status: isDemoAccount ? 'mock_mode' : 'connected',
            mode: isDemoAccount
              ? 'Offline demo profile — stored snapshots; no Meta Graph API connection'
              : process.env.NEXT_PUBLIC_DATA_MODE === 'live' ? 'Official account sync' : 'Linked account',
          };
        }),
      );
    };
    reloadAccounts.current = loadConnectedAccount;

    loadConnectedAccount();

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isLoaded, user]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('ee_user_timezone', timezone);
    localStorage.setItem('ee_default_post_status', defaultPostStatus);
    setSaveMessage('Preferences saved successfully.');
    setTimeout(() => setSaveMessage(''), 3000);
  };

  const timezones = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Karachi',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];

  return (
    <div className="min-h-screen bg-[#fbfaf8] text-[#1b3026] py-8">
      <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="border-b border-[#e3e8e1] pb-5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b3026]">Account Settings</h1>
        </div>

        {saveMessage && (
          <div className="p-3 bg-[#c9ff4a] border-2 border-[#151515] text-[#151515] rounded-none shadow-[3px_3px_0_#151515] text-sm font-bold">
            {saveMessage}
          </div>
        )}

        {/* Section 1: Scheduling & Localization Preferences */}
        <div className="bg-[#79d7ff] rounded-none border-2 border-[#151515] p-6 shadow-[5px_5px_0_#151515]">
          <h2 className="text-lg font-bold text-[#1b3026] mb-1">Scheduling & Localization</h2>
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div>
              <label htmlFor="timezone-select" className="block text-xs font-bold uppercase tracking-wider text-[#1b3026] mb-2">
                Active Timezone
              </label>
              <select
                id="timezone-select"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full max-w-md px-3 py-2 text-sm bg-white border border-[#d8e0d5] rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-[#285a49] text-[#1b3026]"
              >
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs font-bold text-[#151515]">
                Current local reference time: {referenceTime ? referenceTime.toLocaleTimeString('en-US', { timeZone: timezone }) : '--:--:--'} ({timezone})
              </p>
            </div>

            <div>
              <label htmlFor="status-select" className="block text-xs font-bold uppercase tracking-wider text-[#1b3026] mb-2">
                Default Scheduled Post Status
              </label>
              <select
                id="status-select"
                value={defaultPostStatus}
                onChange={(e) => setDefaultPostStatus(e.target.value as 'DRAFT' | 'SCHEDULED')}
                className="w-full max-w-md px-3 py-2 text-sm bg-white border border-[#d8e0d5] rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-[#285a49] text-[#1b3026]"
              >
                <option value="SCHEDULED">SCHEDULED (Auto-publishes at slot time)</option>
                <option value="DRAFT">DRAFT (Requires manual confirmation before scheduling)</option>
              </select>
            </div>

            <div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-none bg-[#8e75f9] border-2 border-[#151515] text-white shadow-[3px_3px_0_#151515] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151515]"
              >
                Save Preferences
              </button>
            </div>
          </form>
        </div>

        {/* Section 2: Connected Social Accounts (FR-07, FR-08) */}
        <div className="bg-[#f58ac7] rounded-none border-2 border-[#151515] p-6 shadow-[5px_5px_0_#151515]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#1b3026]">Connected Accounts</h2>
            </div>
            <span className="text-xs px-2.5 py-1 bg-[#f0f4ee] border border-[#d8e0d5] text-[#285a49] rounded-full font-mono">
              AES-256-GCM Encrypted
            </span>
          </div>

          <div className="divide-y divide-[#e3e8e1]">
            {connectedAccounts.length === 0 && (
              <div className="py-5 text-sm font-bold text-[#151515]">No social account connected yet.</div>
            )}
            {connectedAccounts.map((acc) => (
              <div key={acc.handle} className="py-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-sm text-[#1b3026]">{acc.platform}</span>
                    <span className="text-xs text-[#151515] font-mono font-bold">{acc.handle}</span>
                  </div>
                  <p className="text-xs font-bold text-[#151515] mt-0.5">{acc.mode}</p>
                </div>
                <div>
                  {acc.status === 'connected' ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-none text-xs font-bold bg-[#fffdf5] text-[#151515] border-2 border-[#151515] shadow-[2px_2px_0_#151515]">
                      Active &bull; Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-none text-xs font-bold bg-[#fffdf5] text-[#151515] border-2 border-[#151515] shadow-[2px_2px_0_#151515]">
                      Mock / Offline Provider
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleUnlink(acc.handle)}
                    className="ml-3 text-xs font-bold text-[#151515] underline underline-offset-4 hover:no-underline"
                  >
                    Unlink
                  </button>
                </div>
              </div>
            ))}
          </div>

          {unlinkError && <p className="mt-3 text-xs font-bold text-[#151515]">{unlinkError}</p>}

          <div className="mt-6 pt-4 border-t border-[#e3e8e1] flex items-center justify-end">
            <Link
              href="/dashboard?change_account=1"
              className="text-xs font-bold text-[#151515] hover:text-[#151515] underline underline-offset-4"
            >
              {activeHandle ? 'Add or Switch Account' : 'Connect Account'} &rarr;
            </Link>
          </div>
        </div>

        {/* Section 3: Identity & Sign Out (FR-01, FR-02) */}
        <div className="bg-[#c9ff4a] rounded-none border-2 border-[#151515] p-6 shadow-[5px_5px_0_#151515] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1b3026]">Session &amp; Security</h2>
            <p className="text-xs font-bold text-[#151515] mt-0.5">
              Signed in as <span className="font-bold text-[#151515]">{user?.primaryEmailAddress?.emailAddress || 'User Session'}</span>
            </p>
          </div>
          <div>
            <SignOutButton>
              <button className="px-4 py-2 text-xs font-bold rounded-none border-2 border-[#151515] bg-[#f58ac7] text-[#151515] shadow-[3px_3px_0_#151515] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151515]">
                Sign Out
              </button>
            </SignOutButton>
          </div>
        </div>
      </div>
    </div>
  );
}
