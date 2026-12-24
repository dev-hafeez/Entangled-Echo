import Link from 'next/link';
import { ArrowUpRight, BarChart3, Clock3 } from 'lucide-react';
import { FacebookMark, InstagramMark } from '@/components/landing/SocialIcons';
import { EntangledLogo } from '@/components/landing/EntangledLogo';

interface AuthSidePanelProps {
  headline: string;
  description: string;
}

export function AuthSidePanel({ headline, description }: AuthSidePanelProps) {
  return (
    <aside className="relative hidden min-h-screen overflow-hidden border-r-[3px] border-[#111111] bg-[#8e75f9] px-8 py-9 text-[#111111] md:flex md:w-[42%] md:flex-col md:justify-between lg:w-[46%] lg:px-12 lg:py-11">
      <div className="absolute inset-0" />
      <div className="hidden" />
      <div className="hidden" />

      <div className="relative z-10 flex items-center gap-3">
        <Link href="/" className="border-2 border-[#111111] bg-[#fffdf5] p-1 shadow-[3px_3px_0_#111111] hover:opacity-90" aria-label="EntangledEcho home">
          <EntangledLogo markSize={22} markColor="#111111" />
        </Link>
        <span className="border-2 border-[#111111] bg-[#c9ff4a] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
          Social insights
        </span>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-sm py-10" aria-hidden="true">
        <div className="absolute -right-2 -top-5 z-10 flex items-center gap-2 border-2 border-[#111111] bg-[#f58ac7] px-3 py-2 shadow-[4px_4px_0_#111111]">
          <span className="flex h-8 w-8 items-center justify-center border-2 border-[#111111] bg-white text-[#111111]">
            <InstagramMark className="h-4 w-4" />
          </span>
          <span>
            <span className="block font-mono text-[9px] font-bold uppercase text-[#333333]">New engagement</span>
            <span className="block text-xs font-bold text-[#111111]">+24% this week</span>
          </span>
          <ArrowUpRight className="h-4 w-4 text-[#111111]" />
        </div>

        <div className="border-[3px] border-[#111111] bg-[#fffdf5] p-5 text-[#111111] shadow-[8px_8px_0_#111111] sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center border-2 border-[#111111] bg-[#79d7ff] text-[#111111]">
                <BarChart3 className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-bold">Your social pulse</span>
                <span className="block text-[11px] text-[#5b5b5b]">A brighter week, at a glance</span>
              </span>
            </div>
            <span className="flex items-center gap-1.5 border border-[#111111] bg-[#c9ff4a] px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]">
              <span className="h-1.5 w-1.5 bg-[#111111]" />
              Live
            </span>
          </div>

          <div className="mt-7 flex items-end justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase text-[#5b5b5b]">Engagement rate</p>
              <p className="mt-1 text-4xl font-bold tracking-tight text-[#111111]">6.8%</p>
            </div>
            <span className="mb-1 inline-flex items-center gap-1 border-2 border-[#111111] bg-[#c9ff4a] px-2.5 py-1 text-xs font-bold text-[#111111]">
              <ArrowUpRight className="h-3.5 w-3.5" />
              1.2%
            </span>
          </div>

          <div className="mt-5 flex h-24 items-end gap-2 border-b-2 border-[#111111] pb-2">
            {['35%', '48%', '40%', '62%', '52%', '76%', '92%', '68%', '84%', '100%', '78%', '95%'].map(
              (height, index) => (
                <span
                  key={index}
                  className={`flex-1 border-x border-t border-[#111111] ${
                    index === 9 ? 'bg-[#f58ac7]' : 'bg-[#79d7ff]'
                  }`}
                  style={{ height }}
                />
              ),
            )}
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="font-mono text-[9px] font-bold uppercase text-[#5b5b5b]">Your connected spaces</span>
            <span className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center border-2 border-[#111111] bg-[#f58ac7] text-[#111111]">
                <InstagramMark className="h-3.5 w-3.5" />
              </span>
              <span className="flex h-7 w-7 items-center justify-center border-2 border-[#111111] bg-[#79d7ff] text-[#111111]">
                <FacebookMark className="h-3.5 w-3.5" />
              </span>
            </span>
          </div>
        </div>

        <div className="ml-1 mt-4 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#c9ff4a] px-3 py-2.5 text-[#111111] shadow-[4px_4px_0_#111111]">
          <span className="flex h-8 w-8 items-center justify-center border-2 border-[#111111] bg-white text-[#111111]">
            <Clock3 className="h-4 w-4" />
          </span>
          <span>
            <span className="block font-mono text-[9px] font-bold uppercase text-[#444444]">Your next best time</span>
            <span className="block text-xs font-bold">Today · 6:30 PM</span>
          </span>
        </div>
      </div>

      <div className="relative z-10 max-w-lg space-y-3 border-l-[5px] border-[#111111] bg-[#fffdf5] p-5 shadow-[5px_5px_0_#111111]">
        <h2 className="text-3xl font-bold uppercase leading-tight tracking-tight text-[#111111] sm:text-4xl">{headline}</h2>
        <p className="text-sm leading-relaxed text-[#424242]">{description}</p>
      </div>
    </aside>
  );
}
