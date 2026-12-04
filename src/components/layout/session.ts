import { createContext } from 'react';
import type { ConnectivityStatus } from '@/lib/firebase';

/** Who is signed in and how the database is doing. Layout provides it; the shell's toolbar reads it. */
export interface Session {
  adminEmail?: string | null;
  onSignOut?: () => void;
  connectivity: ConnectivityStatus;
}

export const SessionContext = createContext<Session>({ connectivity: 'unknown' });
