'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowDown,
  ArrowUpRight,
  Camera,
  Users,
  Menu,
  X,
} from 'lucide-react';
import { EntangledLogo, EntangledMark } from '@/components/landing/EntangledLogo';
import { InstagramMark, FacebookMark } from '@/components/landing/SocialIcons';
import { HeroProductPreview } from '@/components/landing/HeroProductPreview';
import { OrbitalDiagram } from '@/components/landing/OrbitalDiagram';

interface FeatureCardData {
  title: string;
  description: string;
  image: string;
  alt: string;
}

const FEATURE_CARDS: FeatureCardData[] = [
  {
    title: 'AI caption studio',
    description: 'Find the words your audience actually wants to hear, in your voice.',
    image: '/images/caption-studio.jpg',
    alt: 'Editorial writer desk with journal, pen, and coffee',
  },
  {
    title: 'Hashtags with purpose',
    description: 'Move beyond guesswork with tags grounded in audience behavior.',
    image: '/images/hashtag-strategy.jpg',
    alt: 'Curated digital workspace and strategy cards',
  },
  {
    title: 'A smarter schedule',
    description: 'Show up at the moments your community is ready to listen.',
    image: '/images/smarter-schedule.jpg',
    alt: 'Minimalist timepiece and calendar representing timing',
  },
  {
    title: 'Content scoring',
    description: 'Know what is likely to resonate before you hit publish.',
    image: '/images/content-scoring.jpg',
    alt: 'Camera lens aperture with precise focus',
  },
  {
    title: 'Personalized ideas',
    description: 'Turn your account’s signals into a clear next best move.',
    image: '/images/personalized-ideas.jpg',
    alt: 'Creative studio brainstorming with design notes',
  },
  {
    title: 'Performance insights',
    description: 'See the patterns behind reach, engagement, and steady growth.',
    image: '/images/performance-insights.jpg',
    alt: 'Calm natural growth in soft light representing steady progress',
  },
];

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#fdfcf9] text-[#20372d] flex flex-col font-sans selection:bg-[#b7e9a5] selection:text-[#20372d]">
      {/* 1. STICKY HEADER */}
      <header className="sticky top-0 z-50 bg-[#fdfcf9]/95 backdrop-blur-md border-b border-[#eceae3] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[58px] flex items-center justify-between">
          {/* Logo on Left */}
          <Link
            href="/"
            aria-label="EntangledEcho Home"
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded-lg"
          >
            <EntangledLogo markSize={24} textSize="text-lg" />
          </Link>

          {/* Centered Desktop Navigation */}
          <nav
            aria-label="Main Navigation"
            className="hidden md:flex items-center space-x-9 text-[13px] font-medium text-[#4a5550]"
          >
            <a
              href="#home"
              className="hover:text-[#20372d] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
            >
              Home
            </a>
            <a
              href="#about"
              className="hover:text-[#20372d] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
            >
              About
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#20372d] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
            >
              How it works
            </a>
            <a
              href="#contact"
              className="hover:text-[#20372d] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
            >
              Contact
            </a>
          </nav>

          {/* Right Actions: Log in + Green Sign up button with up-right arrow */}
          <div className="hidden md:flex items-center space-x-6">
            <Link
              href="/sign-in"
              className="text-[13px] font-medium text-[#20372d] hover:text-[#285a49] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded px-1"
            >
              Log in
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex items-center justify-center gap-1.5 h-[38px] px-4 rounded-lg bg-[#285a49] text-white text-[13px] font-semibold hover:bg-[#20372d] transition-all duration-150 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] focus-visible:ring-offset-2"
            >
              <span>Sign up</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden items-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="p-2 rounded-lg text-[#20372d] hover:bg-zinc-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Menu className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div
            id="mobile-navigation"
            className="md:hidden border-b border-[#eceae3] bg-[#fdfcf9] px-4 pt-3 pb-6 space-y-3"
          >
            <nav className="flex flex-col space-y-2 text-base font-medium text-[#4a5550]">
              <a
                href="#home"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-md hover:bg-zinc-100 hover:text-[#20372d] transition-colors"
              >
                Home
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-md hover:bg-zinc-100 hover:text-[#20372d] transition-colors"
              >
                About
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-md hover:bg-zinc-100 hover:text-[#20372d] transition-colors"
              >
                How it works
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-md hover:bg-zinc-100 hover:text-[#20372d] transition-colors"
              >
                Contact
              </a>
            </nav>
            <div className="pt-3 border-t border-[#eceae3] flex flex-col gap-2">
              <Link
                href="/sign-in"
                className="w-full text-center py-2.5 rounded-lg border border-[#e2e0d8] text-sm font-semibold text-[#20372d] hover:bg-zinc-50"
              >
                Log in
              </Link>
              <Link
                href="/sign-up"
                className="w-full inline-flex items-center justify-center gap-1 py-2.5 rounded-lg bg-[#285a49] text-white text-sm font-semibold hover:bg-[#20372d]"
              >
                <span>Sign up</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {/* 2. HERO SECTION */}
        <section
          id="home"
          className="relative w-full pt-[78px] pb-16 px-4 sm:px-6 lg:px-8 text-center overflow-hidden"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(32, 53, 46, 0.04) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(32, 53, 46, 0.04) 1px, transparent 1px)
            `,
            backgroundSize: '73px 73px',
          }}
        >
          {/* Floating Small Tiles Matching Reference */}
          {/* Upper Left Camera Tile: x=86, y=238 */}
          <div
            aria-hidden="true"
            className="hidden md:flex absolute left-8 lg:left-[86px] top-[178px] w-[50px] h-[50px] rounded-2xl bg-white shadow-[0_4px_24px_rgba(32,55,45,0.06)] border border-[#e8e6df] items-center justify-center text-[#285a49] pointer-events-none select-none z-10 transition-transform hover:scale-105"
          >
            <Camera className="w-5 h-5 text-[#285a49]" strokeWidth={1.5} />
          </div>

          {/* Lower Left Camera Tile: x=43, y=556 */}
          <div
            aria-hidden="true"
            className="hidden lg:flex absolute left-4 lg:left-[43px] top-[500px] w-[50px] h-[50px] rounded-2xl bg-white shadow-[0_4px_24px_rgba(32,55,45,0.06)] border border-[#e8e6df] items-center justify-center text-[#285a49] pointer-events-none select-none z-10 transition-transform hover:scale-105"
          >
            <Camera className="w-5 h-5 text-[#285a49]" strokeWidth={1.5} />
          </div>

          {/* Right Audience / People Tile: x=872, y=350 */}
          <div
            aria-hidden="true"
            className="hidden md:flex absolute right-8 lg:right-[102px] top-[292px] w-[50px] h-[50px] rounded-2xl bg-white shadow-[0_4px_24px_rgba(32,55,45,0.06)] border border-[#e8e6df] items-center justify-center text-[#285a49] pointer-events-none select-none z-10 transition-transform hover:scale-105"
          >
            <Users className="w-5 h-5 text-[#285a49]" strokeWidth={1.5} />
          </div>

          {/* Hero Centered Content */}
          <div className="max-w-4xl mx-auto relative z-20">
            {/* Headline Area with Hover / Keyboard Focus Reveal for Instagram & Facebook */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Make every post mean more. Focus or hover to reveal connected social platforms."
              className="group relative inline-block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded-2xl p-1"
            >
              <h1 className="text-5xl sm:text-6xl md:text-[68px] lg:text-[74px] font-extrabold tracking-tight text-[#20352e] leading-[1.04]">
                Make every post <span className="text-[#285a49]">mean</span>
                <br className="hidden sm:inline" />
                <span className="text-[#285a49] sm:mt-1 inline-block">more.</span>
              </h1>

              {/* Revealed Floating Social Marks: hidden at rest, revealed on hover/focus without shifting layout */}
              <div
                aria-label="Connected social platforms"
                className="absolute -top-3 right-0 sm:-right-12 flex items-center gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-all duration-200 transform translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0 z-30"
              >
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Visit Instagram"
                  className="w-8 h-8 rounded-full bg-white/95 backdrop-blur-md border border-[#e2e0d8] shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center text-[#20352e] hover:text-[#285a49] hover:border-[#b7e9a5] transition-colors focus:outline-none focus:ring-2 focus:ring-[#285a49]"
                >
                  <InstagramMark className="w-4 h-4" />
                </a>
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Visit Facebook"
                  className="w-8 h-8 rounded-full bg-white/95 backdrop-blur-md border border-[#e2e0d8] shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center text-[#20352e] hover:text-[#285a49] hover:border-[#b7e9a5] transition-colors focus:outline-none focus:ring-2 focus:ring-[#285a49]"
                >
                  <FacebookMark className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Exact Supporting Copy */}
            <p className="mt-7 text-base sm:text-[17px] text-[#55655d] max-w-[530px] mx-auto leading-relaxed font-normal text-center">
              A clearer way to understand what connects. Turn your content, timing, and audience signals into thoughtful next steps.
            </p>

            {/* Centered Actions */}
            <div className="mt-8 flex flex-row items-center justify-center gap-4">
              <Link
                href="/sign-up"
                className="h-[48px] px-6 rounded-full bg-[#b7e9a5] text-[#20352e] font-semibold text-sm hover:bg-[#a9e495] transition-all duration-200 shadow-xs hover:shadow-md inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] focus-visible:ring-offset-2"
              >
                <span>Find your next move</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#how-it-works"
                className="h-[48px] px-5 rounded-full text-[#20352e] font-medium text-sm hover:text-[#285a49] transition-colors inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
              >
                <span>See what’s possible</span>
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            {/* 3. HERO PRODUCT PREVIEW CARD */}
            <div className="mt-[66px]">
              <HeroProductPreview />
            </div>
          </div>
        </section>

        {/* 4. SLIM PLATFORM TRUST STRIP */}
        <section
          aria-label="Platform trust statement"
          className="py-10 border-y border-[#eceae3] bg-[#fbfaf8]/70"
        >
          <div className="max-w-4xl mx-auto px-4 flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm text-[#55655d] text-center">
            <span>One calmer place for your social presence,</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#20352e]">
              <InstagramMark className="w-3.5 h-3.5" />
              Instagram
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#20352e]">
              <FacebookMark className="w-3.5 h-3.5" />
              Facebook
            </span>
            <span className="text-[#c5c2b8] mx-1" aria-hidden="true">
              |
            </span>
            <span className="font-medium text-[#20352e]">
              More clarity. Less second-guessing.
            </span>
          </div>
        </section>

        {/* 5. PLATFORM FEATURE SECTION */}
        <section id="features" className="py-20 sm:py-28 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[#687a71] block mb-2">
              THE WHOLE PICTURE
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#20352e] tracking-tight leading-tight">
              Everything you need. Nothing you don’t.
            </h2>
            <p className="mt-4 text-base text-[#55655d] leading-relaxed">
              The best content strategy isn’t louder. It’s more in tune with the people you’re here to reach.
            </p>
          </div>

          {/* 6 Equal Cards in 3-Column Desktop Grid */}
          <div className="mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {FEATURE_CARDS.map((card, idx) => (
              <div
                key={idx}
                className="group rounded-2xl bg-white border border-[#e6e4dc] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_36px_rgba(32,55,45,0.06)]"
              >
                {/* Photographic Image at Top */}
                <div className="relative h-48 w-full overflow-hidden bg-zinc-100">
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>

                {/* Card Body */}
                <div className="p-6 sm:p-7 flex flex-col justify-between flex-1">
                  <div>
                    <h3 className="font-bold text-lg text-[#20352e] group-hover:text-[#285a49] transition-colors">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#55655d] leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  {/* Bottom Action: small up-right-arrow link (no logo/feature icon) */}
                  <div className="mt-6 pt-4 border-t border-[#f0eee8] flex items-center justify-end">
                    <Link
                      href="/sign-up"
                      aria-label={`Learn more about ${card.title}`}
                      className="p-1.5 rounded-full text-[#20352e] hover:text-[#285a49] hover:bg-[#eef6eb] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
                    >
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. ABOUT SECTION */}
        <section id="about" className="bg-[#f1f5ef] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-y border-[#e2ece0]">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Left Column: Orbital Diagram */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[#506057] block mb-4 self-center lg:self-start">
                SIGNALS, IN SYNC
              </span>
              <OrbitalDiagram />
            </div>

            {/* Right Column: Copy & Intelligence narrative */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[#687a71] block">
                A DIFFERENT KIND OF INTELLIGENCE
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#20352e] leading-snug">
                Find the thread between what you share and what connects.
              </h2>
              <div className="space-y-4 text-base sm:text-lg text-[#55655d] leading-relaxed">
                <p>
                  EntangledEcho brings together your content history, audience behavior, and timing signals to make your next move feel a little less like a guess.
                </p>
                <p>
                  Quantum-inspired optimization helps us explore more possibilities—so you can focus on creating meaningful work, not decoding an algorithm.
                </p>
              </div>
              <div className="pt-2">
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#20352e] hover:text-[#285a49] underline underline-offset-4 decoration-[#b7e9a5] hover:decoration-[#285a49] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] rounded"
                >
                  <span>Get to know the approach</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 7. HOW IT WORKS SECTION */}
        <section id="how-it-works" className="py-20 sm:py-28 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[#687a71] block mb-2">
              A MORE INTENTIONAL RHYTHM
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#20352e] tracking-tight leading-tight">
              Three steps to your next breakthrough.
            </h2>
            <p className="mt-4 text-base text-[#55655d] leading-relaxed">
              Simple to start. Powerful enough to change how you show up.
            </p>
          </div>

          {/* 3 Horizontally Aligned Steps with Connector Line */}
          <div className="relative mt-16 sm:mt-20">
            {/* Fine Connector Line running behind numbered steps */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-6 left-[18%] right-[18%] h-[1px] bg-[#d8e3d5] z-0"
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8 relative z-10">
              {/* Step 01 */}
              <div className="flex flex-col items-center md:items-start text-center md:text-left">
                <div className="w-12 h-12 rounded-full bg-[#f1f5ef] border border-[#d8e3d5] text-[#20352e] font-mono font-bold text-sm flex items-center justify-center shadow-xs">
                  01
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#20352e]">
                  Connect your accounts
                </h3>
                <p className="mt-2 text-sm text-[#55655d] leading-relaxed">
                  Bring Instagram and Facebook into one thoughtful workspace.
                </p>
              </div>

              {/* Step 02 */}
              <div className="flex flex-col items-center md:items-start text-center md:text-left">
                <div className="w-12 h-12 rounded-full bg-[#f1f5ef] border border-[#d8e3d5] text-[#20352e] font-mono font-bold text-sm flex items-center justify-center shadow-xs">
                  02
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#20352e]">
                  Read the signals
                </h3>
                <p className="mt-2 text-sm text-[#55655d] leading-relaxed">
                  Our intelligence studies what your audience responds to over time.
                </p>
              </div>

              {/* Step 03 */}
              <div className="flex flex-col items-center md:items-start text-center md:text-left">
                <div className="w-12 h-12 rounded-full bg-[#f1f5ef] border border-[#d8e3d5] text-[#20352e] font-mono font-bold text-sm flex items-center justify-center shadow-xs">
                  03
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#20352e]">
                  Grow with intention
                </h3>
                <p className="mt-2 text-sm text-[#55655d] leading-relaxed">
                  Put tailored recommendations and the right timing into action.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 8. CTA SECTION */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <div className="rounded-3xl bg-[#20372d] text-white p-10 sm:p-16 lg:p-20 relative overflow-hidden text-center shadow-[0_20px_50px_rgba(32,55,45,0.15)]">
            {/* Subtle green orbit outlines and the mark on the right */}
            <div
              aria-hidden="true"
              className="absolute -right-16 -top-16 w-96 h-96 pointer-events-none opacity-20"
            >
              <svg viewBox="0 0 320 320" className="w-full h-full" fill="none">
                <ellipse
                  cx="160"
                  cy="160"
                  rx="140"
                  ry="90"
                  stroke="#b7e9a5"
                  strokeWidth="1.5"
                  transform="rotate(-20 160 160)"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="110"
                  ry="70"
                  stroke="#8eb69b"
                  strokeWidth="1.2"
                  transform="rotate(30 160 160)"
                />
              </svg>
            </div>
            <div
              aria-hidden="true"
              className="absolute right-12 bottom-10 pointer-events-none opacity-15"
            >
              <EntangledMark size={110} color="#b7e9a5" />
            </div>

            {/* CTA Content */}
            <div className="relative z-10 max-w-2xl mx-auto">
              <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[#b7e9a5] block mb-3">
                YOUR NEXT CHAPTER STARTS HERE
              </span>
              <h2 className="font-serif text-3xl sm:text-5xl font-bold text-white mb-4 tracking-tight leading-tight">
                Stop guessing. Start growing.
              </h2>
              <p className="text-zinc-300 text-sm sm:text-base leading-relaxed max-w-xl mx-auto mb-8 font-normal">
                Make smarter content decisions with AI-powered insights and quantum-inspired optimization.
              </p>
              <div className="flex flex-col items-center">
                <Link
                  href="/sign-up"
                  className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#b7e9a5] text-[#20372d] font-semibold text-sm hover:bg-[#c9f1ba] transition-all duration-200 shadow-sm hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#20372d]"
                >
                  Get started today
                </Link>
                <span className="text-xs text-zinc-400 mt-4">
                  No credit card required · Start with your social accounts
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. FOOTER */}
      <footer id="contact" className="border-t border-[#eceae3] bg-white py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
            {/* Left Brand Column */}
            <div className="md:col-span-5 space-y-4">
              <Link href="/" className="inline-block">
                <EntangledLogo markSize={24} textSize="text-lg" />
              </Link>
              <p className="text-sm text-[#687a71] max-w-sm leading-relaxed">
                Make every post a little more intentional. Grow with intelligence, not guesswork.
              </p>
            </div>

            {/* Three Link Groups on Right */}
            <div className="md:col-span-7 grid grid-cols-3 gap-6 sm:gap-8 text-sm">
              {/* Group 1: Explore */}
              <div className="space-y-3">
                <h4 className="font-semibold text-xs tracking-wider uppercase text-[#20352e]">
                  Explore
                </h4>
                <ul className="space-y-2 text-[#55655d]">
                  <li>
                    <a href="#features" className="hover:text-[#20352e] transition-colors">
                      Features
                    </a>
                  </li>
                  <li>
                    <a href="#about" className="hover:text-[#20352e] transition-colors">
                      Methodology
                    </a>
                  </li>
                  <li>
                    <a href="#features" className="hover:text-[#20352e] transition-colors">
                      Integrations
                    </a>
                  </li>
                  <li>
                    <a href="/dashboard" className="hover:text-[#20352e] transition-colors">
                      Changelog
                    </a>
                  </li>
                </ul>
              </div>

              {/* Group 2: Get in touch */}
              <div className="space-y-3">
                <h4 className="font-semibold text-xs tracking-wider uppercase text-[#20352e]">
                  Get in touch
                </h4>
                <ul className="space-y-2 text-[#55655d]">
                  <li>
                    <a href="mailto:support@entangledecho.com" className="hover:text-[#20352e] transition-colors">
                      Contact support
                    </a>
                  </li>
                  <li>
                    <a href="mailto:feedback@entangledecho.com" className="hover:text-[#20352e] transition-colors">
                      Product feedback
                    </a>
                  </li>
                  <li>
                    <a href="#about" className="hover:text-[#20352e] transition-colors">
                      Community
                    </a>
                  </li>
                </ul>
              </div>

              {/* Group 3: The essentials */}
              <div className="space-y-3">
                <h4 className="font-semibold text-xs tracking-wider uppercase text-[#20352e]">
                  The essentials
                </h4>
                <ul className="space-y-2 text-[#55655d]">
                  <li>
                    <Link href="/privacy" className="hover:text-[#20352e] transition-colors">
                      Privacy policy
                    </Link>
                  </li>
                  <li>
                    <Link href="/privacy" className="hover:text-[#20352e] transition-colors">
                      Terms of service
                    </Link>
                  </li>
                  <li>
                    <Link href="/privacy" className="hover:text-[#20352e] transition-colors">
                      Security
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Bottom Row */}
          <div className="mt-12 pt-8 border-t border-[#f0eee8] flex flex-col sm:flex-row items-center justify-between text-xs text-[#788a80] gap-4">
            <div>
              © 2025 EntangledEcho. Made for meaningful growth.
            </div>
            <div className="flex items-center gap-4 text-[#55655d]">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#20352e] transition-colors"
              >
                <InstagramMark className="w-3.5 h-3.5" />
                <span>Instagram</span>
              </a>
              <span className="text-[#d8d6ce]" aria-hidden="true">
                ·
              </span>
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#20352e] transition-colors"
              >
                <FacebookMark className="w-3.5 h-3.5" />
                <span>Facebook</span>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
