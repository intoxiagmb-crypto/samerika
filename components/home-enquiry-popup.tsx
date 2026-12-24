'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useOpenEnquiry } from './enquiry-navigation';
import { claimEnquiryWelcome, ENQUIRY_WELCOME_DELAY_MS } from '@/lib/enquiry-welcome.mjs';

export default function HomeEnquiryPopup() {
  const pathname = usePathname();
  const openEnquiry = useOpenEnquiry();
  useEffect(() => {
    if (pathname !== '/' || !openEnquiry) return;
    const timer = window.setTimeout(() => {
      let show = false;
      try { show = claimEnquiryWelcome(window.sessionStorage); }
      catch { show = claimEnquiryWelcome(undefined); }
      if (show) openEnquiry('/enquiry?welcome=1');
    }, ENQUIRY_WELCOME_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pathname, openEnquiry]);
  return null;
}
