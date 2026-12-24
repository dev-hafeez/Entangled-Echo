import { clerkSetup } from '@clerk/testing/playwright';
import { hasTestUser } from './env';

export default async function globalSetup() {
  // Fetches a Clerk testing token (dev instances only) so sign-in isn't blocked as a bot.
  if (hasTestUser) await clerkSetup();
}
