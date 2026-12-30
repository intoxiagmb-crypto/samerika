'use client';

import { useEffect, useState } from 'react';
import { useAndroidApp } from './use-android-app';
import { portalForLoginPath } from '@/lib/login-portals.mjs';
import { portalDestination } from '@/lib/portal-destination';

/** Restore/renew the HttpOnly server session, without storing passwords or tokens in JS. */
export function useApkSession(mode: 'login' | 'workspace', selectedPortal?: string) {
  const androidApp = useAndroidApp();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!androidApp) { setChecking(false); return; }
    let disposed = false;
    let active: AbortController | null = null;
    let lastCheck = 0;
    let loginRequired = false;
    const check = async () => {
      if (disposed || active || loginRequired || document.visibilityState === 'hidden' || Date.now() - lastCheck < 60 * 60 * 1000) return;
      active = new AbortController();
      const controller = active;
      let navigating = false;
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      setChecking(true);
      setError('');
      try {
        const expectedPortal = mode === 'login' ? portalForLoginPath(window.location.pathname) : null;
        const sessionUrl = expectedPortal ? `/api/auth/session?portal=${expectedPortal}` : '/api/auth/session';
        const response = await fetch(sessionUrl, { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
        if (disposed) return;
        if (response.status === 401) {
          loginRequired = mode === 'login';
          lastCheck = Date.now();
          if (mode === 'workspace') {
            navigating = true;
            const next = portalDestination(window.location.pathname + window.location.search);
            window.location.replace(`/login?next=${encodeURIComponent(next)}`);
          }
          return;
        }
        const result: unknown = await response.json();
        if (!response.ok || !result || typeof result !== 'object' || !('authenticated' in result) || result.authenticated !== true) throw new Error('Session unavailable');
        if (disposed) return;
        lastCheck = Date.now();
        if (mode === 'login') {
          navigating = true;
          window.location.replace(portalDestination(new URLSearchParams(window.location.search).get('next')));
        }
      } catch {
        // Network/server failures do not clear a saved session or force a logout.
        if (!disposed) setError('Unable to restore your session. Check your connection and try again.');
      } finally {
        window.clearTimeout(timeout);
        active = null;
        if (!disposed && !navigating) setChecking(false);
      }
    };
    const resume = () => { if (document.visibilityState === 'visible') void check(); };
    void check();
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    // Covers an app left open continuously; no polling while it is backgrounded.
    const interval = window.setInterval(resume, 24 * 60 * 60 * 1000);
    return () => {
      disposed = true;
      active?.abort();
      window.clearInterval(interval);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [androidApp, mode, attempt, selectedPortal]);

  return { checking, error, retry: () => setAttempt(value => value + 1) };
}
