'use client';

import { useSyncExternalStore } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';
const TABLET_QUERY = '(min-width: 768px) and (max-width: 1023px)';

function subscribeMatchMedia(query: string, onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia(query);
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}

function getSnapshot(query: string) {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(query).matches;
}

function getServerSnapshot() {
  return false;
}

export function useIsMobile() {
  const isMobile = useSyncExternalStore(
    (cb) => subscribeMatchMedia(MOBILE_QUERY, cb),
    () => getSnapshot(MOBILE_QUERY),
    getServerSnapshot,
  );
  const isTablet = useSyncExternalStore(
    (cb) => subscribeMatchMedia(TABLET_QUERY, cb),
    () => getSnapshot(TABLET_QUERY),
    getServerSnapshot,
  );
  return { isMobile, isTablet };
}
