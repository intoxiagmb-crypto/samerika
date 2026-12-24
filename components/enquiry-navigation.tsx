'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import EnquiryDialog from '@/app/enquiry/enquiry-dialog';
import { enquiryHeading, enquiryInitialValues } from '@/lib/enquiry-options.mjs';

const EnquiryNavigation = createContext<((href: string) => void) | null>(null);
export const useOpenEnquiry = () => useContext(EnquiryNavigation);

// Keep the small form ready with the page. Opening it needs no route fetch,
// including on a slow connection. Submission still uses the server API.
export default function EnquiryNavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [href, setHref] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const open = useCallback((destination: string) => {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    window.history.pushState({ enquiryOverlay: true }, '', destination);
    setHref(destination);
  }, []);
  useEffect(() => {
    const restore = () => setHref(window.history.state?.enquiryOverlay && window.location.pathname === '/enquiry' ? window.location.pathname + window.location.search : null);
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  useEffect(() => { if (pathname !== '/enquiry') setHref(null); }, [pathname]);
  const params = Object.fromEntries(new URLSearchParams(href?.split('?')[1] || ''));
  return <EnquiryNavigation.Provider value={open}>{children}{href && pathname === '/enquiry' && <EnquiryDialog key={href} title={enquiryHeading(params)} welcome={params.welcome === '1'} {...enquiryInitialValues(params)} onClose={() => window.history.back()} onReturnFocus={() => trigger.current?.focus({ preventScroll: true })}/>}</EnquiryNavigation.Provider>;
}
