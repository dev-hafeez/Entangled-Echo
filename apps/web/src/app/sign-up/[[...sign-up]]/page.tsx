import { SignUp } from '@clerk/nextjs';
import { Suspense } from 'react';
import Link from 'next/link';
import { EntangledLogo } from '@/components/landing/EntangledLogo';
import { AuthSidePanel } from '@/components/auth/AuthSidePanel';

export default function SignUpPage() {
  return (
    <div className="neo-auth flex min-h-screen w-full flex-col bg-[#fffdf5] md:flex-row">
      <AuthSidePanel
        headline="Grow with a little more clarity."
        description="Bring your social channels into focus with thoughtful insights and guidance shaped around your audience."
      />

      <main className="flex min-h-screen flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8 lg:px-12">
        <div className="flex w-full max-w-[520px] flex-col items-center">
          <div className="md:hidden mb-6 text-center">
            <Link href="/" aria-label="EntangledEcho home">
              <EntangledLogo markSize={22} markColor="#1b3026" />
            </Link>
          </div>
          <Suspense fallback={<div className="text-sm text-slate-500 animate-pulse">Loading sign up...</div>}>
            <SignUp
              routing="path"
              path="/sign-up"
              signInUrl="/sign-in"
              forceRedirectUrl="/dashboard"
              appearance={{
                elements: {
                  rootBox: 'w-full',
                  card: 'neo-clerk-card w-full rounded-none border-2 border-[#111111] bg-white p-5 shadow-[7px_7px_0_#111111] sm:p-8',
                  headerTitle: 'text-2xl font-bold tracking-tight text-[#111111]',
                  headerSubtitle: 'text-sm text-[#4b4b4b]',
                  formFieldRow: 'mb-4',
                  formFieldLabel: 'text-sm font-semibold text-[#222222]',
                  formFieldInput: 'h-11 rounded-none border-2 border-[#111111] bg-[#fffdf5] text-[#111111]',
                  socialButtonsBlockButton: 'h-11 rounded-none border-2 border-[#111111] bg-white font-semibold text-[#111111] shadow-[2px_2px_0_#111111]',
                  formButtonPrimary: 'h-11 rounded-none border-2 border-[#111111] bg-[#c9ff4a] font-bold text-[#111111] shadow-[3px_3px_0_#111111]',
                  footerActionText: 'text-sm text-[#4b4b4b]',
                  footerActionLink: 'font-semibold text-[#285a49] underline underline-offset-4',
                },
              }}
            />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
