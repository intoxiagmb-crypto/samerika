'use client';

import {useEffect, useState, type ReactNode} from 'react';
import {ThemeProvider, useTheme} from 'next-themes';
import {usePathname} from 'next/navigation';
import {Moon, Sun} from 'lucide-react';
import {useCrmLanguage} from '@/components/crm-language';

export function AppearanceProvider({children}: {children: ReactNode}) {
  return <ThemeProvider attribute="data-theme" storageKey="samerika-appearance" defaultTheme="light" themes={['light', 'dark']} enableSystem={false} enableColorScheme disableTransitionOnChange>{children}</ThemeProvider>;
}

export function AppearanceSwitch({inline = true}: {inline?: boolean}) {
  const {resolvedTheme, setTheme} = useTheme();
  const {language} = useCrmLanguage();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {setMounted(true);}, []);
  const dark = mounted && resolvedTheme === 'dark';
  const label = language === 'hi'
    ? (dark ? 'लाइट मोड चालू करें' : 'डार्क मोड चालू करें')
    : (dark ? 'Switch to light mode' : 'Switch to dark mode');
  return <button type="button" className="appearance-switch" data-theme-inline={inline ? '' : undefined} aria-label={label} title={label} disabled={!mounted} onClick={() => setTheme(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={20} aria-hidden="true"/> : <Moon size={20} aria-hidden="true"/>}
    <span className="appearance-label">{language === 'hi' ? (dark ? 'लाइट मोड' : 'डार्क मोड') : (dark ? 'Light mode' : 'Dark mode')}</span>
  </button>;
}

// Login, shared quotations and other standalone pages also have a mode control.
// Headers provide the inline control on the public website and in the CRM.
export function StandaloneAppearanceSwitch() {
  const pathname = usePathname();
  if (pathname?.startsWith('/portal')) return null;
  return <div className="appearance-floating"><AppearanceSwitch inline={false}/></div>;
}
