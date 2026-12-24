'use client';

import './globals.css';
import { ReactNode, Suspense, useEffect, useState } from 'react';
import { ClerkProvider, SignInButton, SignUpButton, Show, UserButton, useAuth } from '@clerk/nextjs';
import { usePathname } from 'next/navigation';
import { EntangledLogo } from '@/components/landing/EntangledLogo';
import { Bell, Bookmark, CalendarDays, ImagePlus, LayoutDashboard, Lightbulb, Menu, Settings, X } from 'lucide-react';
import { setApiTokenProvider } from '@/lib/api';

function NavigationHeader() {
  const pathname = usePathname();
  const { getToken } = useAuth();
  const isAdmin = pathname?.startsWith('/admin');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setApiTokenProvider(() => getToken());
    return () => setApiTokenProvider(null);
  }, [getToken]);

  // If on admin routes, render clean admin header matching original simple design
  if (isAdmin) {
    return (
      <header className="neo-app-header h-12 min-h-[48px] border-b border-[#e5e9e2] bg-white px-4 sm:px-6 lg:px-8 shadow-[0_1px_2px_rgba(27,48,38,0.03)] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <EntangledLogo markSize={18} markColor="#1b3026" />
          <span className="text-[10px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded bg-[#f0f4ee] text-[#285a49] border border-[#d8e2d4] tracking-wider">
            Admin
          </span>
        </div>
        <nav className="flex items-center space-x-4 text-xs font-mono text-[#748379]">
          <span>Control Panel</span>
        </nav>
      </header>
    );
  }

  const navLinks = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/recommendations', label: 'Recommendations', icon: Lightbulb },
    { href: '/chat', label: 'Image Chat', icon: ImagePlus },
    { href: '/drafts', label: 'Saved Drafts', icon: Bookmark },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/notifications', label: 'Notifications', icon: Bell },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  // Regular user app header with Clerk Auth
  return (
    <header className="neo-app-header sticky top-0 z-30 grid h-12 min-h-[48px] grid-cols-[1fr_auto_1fr] items-center border-b border-[#e5e9e2] bg-white px-4 shadow-[0_1px_2px_rgba(27,48,38,0.03)] sm:px-6 lg:px-8">
      <div className="flex items-center gap-2">
        <a
          href="/"
          className="rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]"
          aria-label="EntangledEcho home"
        >
          <EntangledLogo markSize={18} markColor="#1b3026" />
        </a>
        <button
          type="button"
          aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-main-navigation"
          onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#1b3026] hover:bg-[#f5f8f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] lg:hidden"
        >
          {isMobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      <nav aria-label="Main navigation" className="hidden items-center gap-1 text-xs lg:flex">
        {navLinks.map((link) => {
          const isSelected = pathname === link.href;
          const Icon = link.icon;
          return (
            <a
              key={link.href}
              href={link.href}
              aria-current={isSelected ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors px-2.5 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                isSelected
                  ? 'bg-[#eef6eb] text-[#1b3026] font-semibold border border-[#cbe2c5]'
                  : 'text-[#55635a] hover:text-[#1b3026] hover:bg-[#f5f8f3] border border-transparent'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {link.label}
            </a>
          );
        })}
      </nav>
      <nav aria-label="Account" className="flex items-center justify-self-end space-x-3 text-sm font-medium">
        <Suspense fallback={<div className="w-7 h-7 rounded-full bg-[#eef3ec] animate-pulse" />}>
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#d8e0d5] text-[#1b3026] bg-white hover:bg-[#f5f8f3] hover:border-[#1b3026] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]">
                Sign In
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[#20372d] text-white border border-[#20372d] hover:bg-white hover:text-[#20372d] hover:border-[#20372d] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49]">
                Sign Up
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>
        </Suspense>
      </nav>
      {isMobileMenuOpen && (
        <nav
          id="mobile-main-navigation"
          aria-label="Main navigation"
          className="absolute left-0 right-0 top-full flex flex-col border-b border-[#e5e9e2] bg-white p-2 shadow-[0_4px_8px_rgba(27,48,38,0.08)] lg:hidden"
        >
          {navLinks.map((link) => {
            const isSelected = pathname === link.href;
            const Icon = link.icon;
            return (
              <a
                key={link.href}
                href={link.href}
                aria-current={isSelected ? 'page' : undefined}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285a49] ${
                  isSelected
                    ? 'bg-[#eef6eb] font-semibold text-[#1b3026]'
                    : 'text-[#26352c] hover:bg-[#f5f8f3] hover:text-[#1b3026]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {link.label}
              </a>
            );
          })}
        </nav>
      )}
    </header>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLandingPage = pathname === '/';

  useEffect(() => {
    document.title = 'Entangled Echo';

    let favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      document.head.appendChild(favicon);
    }
    favicon.type = 'image/png';
    favicon.href = '/logo-mark.png';
  }, []);
  const isAuthPage = pathname?.startsWith('/sign-in') || pathname?.startsWith('/sign-up') || pathname?.startsWith('/login') || pathname?.startsWith('/signup');

  return (
    <ClerkProvider>
      <html lang="en">
        <body className="min-h-screen bg-[#fbfaf8] text-[#1b3026] antialiased">
          {!isLandingPage && !isAuthPage && <NavigationHeader />}
          {isLandingPage || isAuthPage ? (
            <main className="min-h-screen w-full">{children}</main>
          ) : (
            <main className="neo-app-shell w-full">{children}</main>
          )}
        </body>
      </html>
    </ClerkProvider>
  );
}
