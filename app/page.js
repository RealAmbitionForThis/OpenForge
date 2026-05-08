import { redirect } from 'next/navigation';
import { hasConfigFile } from '../lib/config/loader.js';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  if (!hasConfigFile()) {
    redirect('/onboarding');
  }
  redirect('/chat');
}
