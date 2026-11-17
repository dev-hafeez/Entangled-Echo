'use client';

import React, { useState } from 'react';
import { BarChart3, Calendar, Sparkles } from 'lucide-react';
import { EntangledMark } from './EntangledLogo';
import { InstagramMark, FacebookMark } from './SocialIcons';

type TabId = 'insights' | 'best-time' | 'ideas';

interface TabData {
  id: TabId;
  tabLabel: string;
  tabIcon: React.ReactNode;
  eyebrow: string;
  heading: string;
  description: string;
  metric: string;
  metricLabel: string;
  recommendation: string;
  chartPath: string;
  chartAreaPath: string;
  chartPoints: { x: number; y: number }[];
}

const TAB_DATA: Record<TabId, TabData> = {
  insights: {
    id: 'insights',
    tabLabel: 'Insights',
    tabIcon: <BarChart3 className="w-3.5 h-3.5" />,
    eyebrow: 'YOUR WEEK AT A GLANCE',
    heading: 'Your content is finding its rhythm.',
    description:
      'Engagement is up this week. Your audience is showing up for the honest, behind-the-scenes moments.',
    metric: '6.8%',
    metricLabel: 'average engagement',
    recommendation: 'Share a behind-the-scenes Reel on Wednesday around 6:30 PM.',
    chartPath: 'M 10 75 Q 55 65 95 68 T 170 35 T 225 45 T 270 20',
    chartAreaPath: 'M 10 75 Q 55 65 95 68 T 170 35 T 225 45 T 270 20 L 270 85 L 10 85 Z',
    chartPoints: [
      { x: 10, y: 75 },
      { x: 95, y: 68 },
      { x: 170, y: 35 },
      { x: 225, y: 45 },
      { x: 270, y: 20 },
    ],
  },
  'best-time': {
    id: 'best-time',
    tabLabel: 'Best time',
    tabIcon: <Calendar className="w-3.5 h-3.5" />,
    eyebrow: 'A MOMENT WORTH SHOWING UP FOR',
    heading: 'Wednesday is your window.',
    description:
      'Your community is most active midweek, just as the workday winds down.',
    metric: '6:30',
    metricLabel: 'best time this week',
    recommendation: 'Your next post is ready for the moment your audience is online.',
    chartPath: 'M 10 80 Q 75 75 130 58 T 195 22 T 240 38 T 270 65',
    chartAreaPath: 'M 10 80 Q 75 75 130 58 T 195 22 T 240 38 T 270 65 L 270 85 L 10 85 Z',
    chartPoints: [
      { x: 10, y: 80 },
      { x: 130, y: 58 },
      { x: 195, y: 22 },
      { x: 240, y: 38 },
      { x: 270, y: 65 },
    ],
  },
  ideas: {
    id: 'ideas',
    tabLabel: 'Ideas',
    tabIcon: <Sparkles className="w-3.5 h-3.5" />,
    eyebrow: 'A STARTING POINT, NOT A SCRIPT',
    heading: 'There’s a story in the small things.',
    description:
      'Your audience responds to the process behind the finished work. Let them in on one little detail.',
    metric: '3',
    metricLabel: 'fresh ideas to explore',
    recommendation: 'Try: ‘The part of this project nobody sees is…’',
    chartPath: 'M 10 65 Q 85 52 145 56 T 205 28 T 250 22 T 270 14',
    chartAreaPath: 'M 10 65 Q 85 52 145 56 T 205 28 T 250 22 T 270 14 L 270 85 L 10 85 Z',
    chartPoints: [
      { x: 10, y: 65 },
      { x: 145, y: 56 },
      { x: 205, y: 28 },
      { x: 250, y: 22 },
      { x: 270, y: 14 },
    ],
  },
};

export function HeroProductPreview() {
  const [activeTab, setActiveTab] = useState<TabId>('insights');
  const current = TAB_DATA[activeTab];

  const handleKeyDown = (e: React.KeyboardEvent, tab: TabId) => {
    const tabs: TabId[] = ['insights', 'best-time', 'ideas'];
    const idx = tabs.indexOf(tab);
    if (e.key === 'ArrowRight') {
      const next = tabs[(idx + 1) % tabs.length];
      setActiveTab(next);
    } else if (e.key === 'ArrowLeft') {
      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
      setActiveTab(prev);
    }
  };

  return (
    <div className="w-full max-w-[786px] mx-auto rounded-3xl bg-white border border-[#e5e3dc] shadow-[0_16px_44px_rgba(32,55,45,0.05)] p-6 sm:p-7 text-left transition-all">
      {/* Top Status Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[#eceae3]">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-[#20372d] flex items-center justify-center text-[#b7e9a5] shadow-xs">
            <span className="text-[13px] font-serif italic font-bold leading-none">e</span>
          </div>
          <span className="font-semibold text-sm text-[#20372d] tracking-tight">
            EntangledEcho
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#71b66a] animate-pulse" />
          <span className="font-mono text-[10px] font-semibold text-[#687a71] uppercase tracking-wider">
            YOUR SOCIAL SIGNALS, IN SYNC
          </span>
        </div>
      </div>

      {/* 3 Pill Tabs */}
      <div
        role="tablist"
        aria-label="Product preview tabs"
        className="flex items-center gap-2 pt-4 pb-5 overflow-x-auto no-scrollbar"
      >
        {(['insights', 'best-time', 'ideas'] as TabId[]).map((tabId) => {
          const tab = TAB_DATA[tabId];
          const isSelected = activeTab === tabId;
          return (
            <button
              key={tabId}
              role="tab"
              id={`tab-${tabId}`}
              aria-selected={isSelected}
              aria-controls={`panel-${tabId}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tabId)}
              onKeyDown={(e) => handleKeyDown(e, tabId)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] focus-visible:ring-offset-2 ${
                isSelected
                  ? 'bg-[#eef6eb] text-[#20372d] border border-[#d5e7cf] shadow-xs'
                  : 'text-[#607067] hover:text-[#20372d] border border-transparent hover:bg-zinc-100/60'
              }`}
            >
              {tab.tabIcon}
              <span>{tab.tabLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Area: Left details + Right Metric Panel */}
      <div
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-start pt-1"
      >
        {/* Left Column */}
        <div className="md:col-span-7 flex flex-col justify-between space-y-4">
          <div>
            <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#73847b] block mb-2">
              {current.eyebrow}
            </span>
            <h2 className="text-2xl sm:text-[28px] font-bold text-[#20372d] leading-snug tracking-tight">
              {current.heading}
            </h2>
            <p className="mt-2.5 text-xs sm:text-sm text-[#506057] leading-relaxed">
              {current.description}
            </p>
          </div>

          <div className="pt-2">
            <div className="p-3.5 rounded-xl bg-[#f5f8f3] border border-[#e0ebd9] flex items-center gap-3 text-xs font-medium text-[#20372d]">
              <div className="w-2 h-2 rounded-full bg-[#71b66a] shrink-0" />
              <span>{current.recommendation}</span>
            </div>
          </div>
        </div>

        {/* Right Column: Metric Card */}
        <div className="md:col-span-5">
          <div className="rounded-2xl bg-[#f8faf6] border border-[#e2ece0] p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-9 h-9 rounded-xl bg-[#e5efe2] text-[#285a49] flex items-center justify-center">
                {current.tabIcon}
              </div>
            </div>

            <div className="my-1">
              <div className="text-3xl font-extrabold text-[#20372d] tracking-tight">
                {current.metric}
              </div>
              <div className="text-xs font-medium text-[#687a71] mt-0.5">
                {current.metricLabel}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-[#e2ece0]/80">
              <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-[#73847b] mb-1.5">
                AUDIENCE ENGAGEMENT - 30 DAYS
              </div>

              {/* Faint Grid + Smooth Green Line Graph */}
              <div className="h-20 w-full relative">
                <svg
                  viewBox="0 0 280 85"
                  className="w-full h-full overflow-visible"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <linearGradient id="metricAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#285a49" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#285a49" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Faint horizontal grid lines */}
                  <line
                    x1="0"
                    y1="25"
                    x2="280"
                    y2="25"
                    stroke="#285a49"
                    strokeOpacity="0.07"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line
                    x1="0"
                    y1="55"
                    x2="280"
                    y2="55"
                    stroke="#285a49"
                    strokeOpacity="0.07"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line
                    x1="0"
                    y1="85"
                    x2="280"
                    y2="85"
                    stroke="#285a49"
                    strokeOpacity="0.1"
                    strokeWidth="1"
                  />

                  {/* Shaded Area Fill */}
                  <path
                    d={current.chartAreaPath}
                    fill="url(#metricAreaGrad)"
                    className="transition-all duration-400 ease-out"
                  />

                  {/* Line Graph Stroke */}
                  <path
                    d={current.chartPath}
                    stroke="#285a49"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="transition-all duration-400 ease-out"
                  />

                  {/* Data points */}
                  {current.chartPoints.map((pt, i) => (
                    <circle
                      key={i}
                      cx={pt.x}
                      cy={pt.y}
                      r={i === current.chartPoints.length - 1 ? 3.5 : 2}
                      fill={i === current.chartPoints.length - 1 ? '#b7e9a5' : '#285a49'}
                      stroke="#20372d"
                      strokeWidth={i === current.chartPoints.length - 1 ? 1.5 : 1}
                      className="transition-all duration-400 ease-out"
                    />
                  ))}
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card Footer */}
      <div className="border-t border-[#eceae3] mt-6 pt-3.5 flex flex-col sm:flex-row items-center justify-between text-xs text-[#687a71] gap-2">
        <span>Made for thoughtful growth</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#20372d]">
            <InstagramMark className="w-3.5 h-3.5" />
            Instagram
          </span>
          <span className="text-[#d8d6ce]">·</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#20372d]">
            <FacebookMark className="w-3.5 h-3.5" />
            Facebook
          </span>
        </div>
      </div>
    </div>
  );
}
