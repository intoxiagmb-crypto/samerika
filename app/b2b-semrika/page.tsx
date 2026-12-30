import type { Metadata } from 'next';
import PartnerProgrammeHero from '@/components/partner-programme-hero';
import PartnerBenefits from '@/components/partner-benefits';
import PartnerAudience from '@/components/partner-audience';
import PartnerJourney from '@/components/partner-journey';
import PartnerWorkspace from '@/components/partner-workspace';
import PartnerFaqs from '@/components/partner-faqs';
import PartnerClosing from '@/components/partner-closing';
import './closing.css';
import './faqs.css';
import './workspace.css';
import './journey.css';
import './audience.css';
import './benefits.css';
import './hero.css';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export const metadata: Metadata = { title: 'B2B Semrika | Solar Business Partner Program', description: 'Samerika Power के बिज़नेस पार्टनर बनें। एजेंट और व्यवसायियों के लिए सोलर अवसर, कंपनी का सहयोग और पार्टनर इंक्वायरी।' };
const enquiry = '/b2b-semrika/enquiry';

export default function PartnerPage() {
  return <>
    <PartnerProgrammeHero/>
    <nav className="b2b-jump" aria-label="Business partner sections"><a href="#benefits">पार्टनर के लाभ</a><a href="#who-can-join">कौन जुड़ सकता है</a><a href="#how-to-join">जुड़ने की प्रक्रिया</a><a href="#partner-faqs">आपके सवाल</a><Link href={enquiry}>पार्टनर इंक्वायरी <ArrowRight size={16}/></Link></nav>
    <PartnerBenefits/>
    <PartnerAudience/>
    <PartnerJourney/>
    <PartnerWorkspace/>
    <PartnerFaqs/>
    <PartnerClosing/>
  </>;
}
