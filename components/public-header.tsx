'use client';

import {useEffect, useState} from 'react';
import Link from '@/components/enquiry-link';
import {usePathname} from 'next/navigation';
import {Bell, Download, EllipsisVertical, Menu, X} from 'lucide-react';
import Brand from './brand';
import {AppearanceSwitch} from './appearance';
import './public-header-menu.css';

export default function PublicHeader({about = false, projects = false, programs = false}: {about?: boolean; projects?: boolean; programs?: boolean}) {
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const home = pathname === '/' ? '' : '/';
  return <header className="sh-header">
    <Brand/>
    <nav id="public-navigation" className={`sh-navigation ${menu ? 'is-open' : ''}`} aria-label="Main navigation" onClick={() => setMenu(false)}>
      <Link href="/b2b-semrika" className="sh-business-nav-link" aria-current={pathname?.startsWith('/b2b-semrika') ? 'page' : undefined}>Business Samerika</Link>
      <Link href="/about" aria-current={about ? 'page' : undefined}>About Us</Link>
      <Link href="/projects" aria-current={projects ? 'page' : undefined}>Projects</Link>
      <Link href="/programs" aria-current={programs ? 'page' : undefined}>Programs</Link>
      <a href={`${home}#solutions`} className="sh-web-only">Our offerings</a>
      <Link href="/services" className="sh-mobile-nav-link">Our services</Link>
      <Link href="/calculator" className="sh-mobile-nav-link">Solar calculator</Link>
      <Link href="/contact" className="sh-mobile-nav-link">Contact & support</Link>
      {!about && !projects && !programs && <a href={`${home}#why-samerika`} className="sh-desktop-nav-link">Why Samerika</a>}
      <a href={`${home}#how-it-works`} className="sh-web-only">How it works</a>
      <Link href="/about#approach-title" className="sh-mobile-nav-link">How it works</Link>
      <a href={`${home}#faqs`}>FAQs</a>
      <a href="/downloads/Samerika-Power.apk" download><Download size={16} aria-hidden="true"/> Download APK</a>
      <Link href="/login" className="sh-nav-login">Sign in</Link>
      <div className="sh-mobile-appearance" onClick={event => event.stopPropagation()}><AppearanceSwitch/></div>
    </nav>
    <div className="sh-header-actions">
      <Link href="/b2b-semrika" className="sh-button sh-b2b-button" aria-current={pathname?.startsWith('/b2b-semrika') ? 'page' : undefined} onClick={() => setMenu(false)}>Business Samerika</Link>
      <Link href="/enquiry?property=Residential&program=pm-surya-ghar" scroll={false} className="sh-button sh-primary sh-header-cta">Apply for Subsidy</Link>
    </div>
    <AppearanceSwitch/>
    <Link href="/portal?notifications=1" className="sh-mobile-notifications" aria-label="Open workspace notifications"><Bell size={21}/></Link>
    <button className="sh-menu" aria-label={menu ? 'Close menu' : 'Open menu'} aria-controls="public-navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X/> : <><Menu className="sh-menu-bars"/><EllipsisVertical className="sh-menu-dots"/></>}</button>
  </header>;
}
