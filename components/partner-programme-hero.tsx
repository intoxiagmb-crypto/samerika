import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BadgeIndianRupee, Check, Handshake, Headphones, LayoutDashboard, Leaf, ShieldCheck, Sun, TrendingUp, UserRound, Users } from 'lucide-react';

const highlights = [
  'योग्य प्रोजेक्ट पर कमाई',
  'रेज़िडेंशियल, कमर्शियल और इंडस्ट्रियल सोलर',
  'मार्केटिंग सामग्री में सहयोग',
  'प्रोजेक्ट प्रक्रिया में मार्गदर्शन',
  'साथ बढ़ने के अवसर',
];
const programmeBenefits = [
  { icon: Users, title: 'पार्टनर नेटवर्क', text: 'अपने संपर्कों को सोलर से जोड़ें' },
  { icon: BadgeIndianRupee, title: 'कमाई का अवसर', text: 'योग्य प्रोजेक्ट और कंपनी की नीति पर' },
  { icon: Leaf, title: 'कंपनी का मार्गदर्शन', text: 'हर कदम की जानकारी और सहयोग' },
  { icon: LayoutDashboard, title: 'ऑनलाइन डैशबोर्ड', text: 'लीड, प्रोजेक्ट और भुगतान का रिकॉर्ड' },
];

export default function PartnerProgrammeHero() {
  return <section className="b2b-hero partner-hero" aria-labelledby="partner-hero-title">
    <div className="partner-hero-stage">
      <figure className="partner-hero-photo">
        <Image src="/images/partner-programme-team.webp" alt="सोलर पैनल के पास टैबलेट पर काम करती Samerika टीम का सांकेतिक चित्र" fill sizes="(max-width: 900px) 100vw, 60vw" preload/>
        <figcaption>सांकेतिक चित्र</figcaption>
      </figure>
      <div className="partner-hero-inner">
        <div className="partner-hero-content">
          <div className="partner-programme-label"><span>B2B</span><strong>SAMERIKA – BUSINESS PARTNER PROGRAM</strong></div>
          <h1 id="partner-hero-title"><span>आपका एक Referral, किसी के घर में सोलर</span><em>और आपकी कमाई का अवसर!</em></h1>
          <p>Samerika Power Private Limited के साथ बिज़नेस पार्टनर बनें। अपने परिचितों और ग्राहकों को सोलर से जोड़ें और योग्य प्रोजेक्ट पर कमाई के नए अवसर पाएं।</p>
          <div className="partner-hero-actions">
            <Link className="b2b-button partner-join" href="/b2b-semrika/enquiry"><Handshake size={23} aria-hidden="true"/>Become a Partner <ArrowRight size={21} aria-hidden="true"/></Link>
            <Link className="partner-signin" href="/login/partner"><UserRound size={23} aria-hidden="true"/>Partner Login</Link>
          </div>
          <ul className="partner-trust-points" aria-label="पार्टनर के लिए सहयोग">
            <li><ShieldCheck aria-hidden="true"/><span>सोलर समाधान<br/>कंपनी का मार्गदर्शन</span></li>
            <li><TrendingUp aria-hidden="true"/><span>योग्य प्रोजेक्ट पर<br/>कमाई का अवसर</span></li>
            <li><Headphones aria-hidden="true"/><span>आपके साथ<br/>पार्टनर सपोर्ट</span></li>
          </ul>
        </div>
        <div className="partner-photo-content">
          <div className="partner-brand-badge"><Sun size={39} aria-hidden="true"/><div><strong>SAMERIKA POWER</strong><span>Powering Your Future</span></div></div>
          <div className="partner-benefit-card"><ul>{highlights.map(text => <li key={text}><span><Check size={17} strokeWidth={3} aria-hidden="true"/></span><strong>{text}</strong></li>)}</ul><p>कमाई कंपनी की स्वीकृत शर्तों के अनुसार।</p></div>
        </div>
      </div>
      <svg className="partner-hero-wave" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120C190 13 270 111 470 93C680 80 820 59 1000 0V120Z" fill="#ff8200" stroke="white" strokeWidth="4"/><path d="M260 120C520 113 784 112 1000 49V120Z" fill="#073e88" stroke="white" strokeWidth="4"/></svg>
    </div>
    <div className="partner-programme-strip" aria-label="बिज़नेस पार्टनर प्रोग्राम के लाभ">{programmeBenefits.map(({ icon: Icon, title, text }) => <div key={title}><Icon size={43} strokeWidth={1.8} aria-hidden="true"/><div><strong>{title}</strong><span>{text}</span></div></div>)}</div>
  </section>;
}
