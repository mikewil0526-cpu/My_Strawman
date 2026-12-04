import { useEffect, useState } from 'react';

export type OrbitMode = 'online' | 'offline' | 'auto';

const MODE_KEY = 'orbit.mode';
const PROVIDER_KEY = 'orbit.provider';

export function getMode(): OrbitMode {
  const v = localStorage.getItem(MODE_KEY);
  return v === 'online' || v === 'offline' || v === 'auto' ? v : 'auto';
}

export function setMode(mode: OrbitMode) {
  localStorage.setItem(MODE_KEY, mode);
}

export function getPreferredProvider(): string | null {
  return localStorage.getItem(PROVIDER_KEY);
}

export function setPreferredProvider(provider: string | null) {
  if (provider) localStorage.setItem(PROVIDER_KEY, provider);
  else localStorage.removeItem(PROVIDER_KEY);
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

// Resolves the effective mode: in 'auto', offline connectivity forces offline.
export function resolveMode(mode: OrbitMode, isOnline: boolean): 'online' | 'offline' {
  if (mode === 'offline') return 'offline';
  if (mode === 'online') return 'online';
  return isOnline ? 'online' : 'offline';
}
