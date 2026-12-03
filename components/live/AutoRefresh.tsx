'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Asks the server for this page again every few seconds, a limited number of times (payment being confirmed). */
export function AutoRefresh({ seconds = 4, times = 30 }: { seconds?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = window.setInterval(() => {
      n += 1;
      if (n > times) { window.clearInterval(t); return; }
      router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(t);
  }, [router, seconds, times]);
  return null;
}
