import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Handshake, MessageCircle, UserRound } from 'lucide-react';

export default function PartnerClosing() {
  return <section className="partner-closing" id="become-a-partner" aria-labelledby="partner-closing-title">
    <div className="partner-closing-panel">
      <div className="partner-closing-photo" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 800px) 100vw, 65vw"/></div>
      <div className="partner-closing-orbit" aria-hidden="true"/>
      <div className="partner-closing-copy">
        <span className="partner-closing-programme"><span aria-hidden="true"/>B2B SEMRIKA · BUSINESS PARTNER PROGRAM</span>
        <span className="partner-closing-eyebrow">BUILD YOUR SOLAR CONNECTION</span>
        <h2 id="partner-closing-title">आज एक बातचीत।<br/><em>कल एक नई संभावना।</em></h2>
        <p>अपना परिचय दें। हमारी टीम पार्टनरशिप के अगले कदम समझाएगी।</p>
        <div className="partner-closing-note"><MessageCircle size={23} aria-hidden="true"/><span>आपकी रुचि से शुरुआत।<br/><strong>आगे की राह, हमारी टीम के साथ।</strong></span></div>
      </div>
      <div className="partner-closing-invite">
        <span className="partner-closing-icon"><Handshake size={37} strokeWidth={1.8} aria-hidden="true"/></span>
        <span className="partner-closing-card-eyebrow">LET’S GROW TOGETHER</span>
        <h3>नई साझेदारी की<br/>शुरुआत करें।</h3>
        <p>अपना नाम, संपर्क और कार्यक्षेत्र बताएँ।</p>
        <Link href="/b2b-semrika/enquiry" className="partner-closing-register"><span><small>REGISTER NOW</small>इंक्वायरी भेजें</span><ArrowRight size={25} aria-hidden="true"/></Link>
        <div className="partner-closing-existing"><span>पहले से पार्टनर हैं?</span><Link href="/login/partner"><UserRound size={18} aria-hidden="true"/>Partner Login<ArrowRight size={16} aria-hidden="true"/></Link></div>
      </div>
      <svg className="partner-closing-wave" viewBox="0 0 1500 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 72C380 130 810 40 1500 0V110H0Z" fill="#ff8500"/><path d="M0 86C470 138 1020 50 1500 24V110H0Z" fill="#0b477d" stroke="#fff" strokeWidth="3"/></svg>
    </div>
  </section>;
}
