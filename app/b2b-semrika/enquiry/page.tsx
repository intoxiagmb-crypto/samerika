import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Handshake, ShieldCheck, PhoneCall, UserRoundCheck, Send } from 'lucide-react';
import PartnerEnquiryForm from './partner-enquiry-form';
import './enquiry.css';

export const metadata: Metadata = { title: 'Partner Enquiry | B2B Semrika', description: 'Samerika Power के बिज़नेस पार्टनर बनने के लिए अपनी जानकारी और कार्यक्षेत्र साझा करें।' };
export default function PartnerEnquiryPage() {
  return <section className="partner-application"><div className="partner-application-inner"><Link href="/b2b-semrika" className="partner-application-back"><ArrowLeft size={17}/> बिज़नेस पार्टनर प्रोग्राम</Link><div className="partner-application-shell">
    <aside className="partner-application-intro"><div className="partner-application-photo" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 850px) 90vw, 40vw"/></div><span className="partner-application-emblem"><Handshake size={34} aria-hidden="true"/></span><span className="partner-application-eyebrow">LET’S START A CONVERSATION</span><h1>पार्टनरशिप की<br/><em>शुरुआत यहाँ से।</em></h1><p>अपने बारे में बताएँ और हमारे साथ काम करने की संभावनाओं पर बात करें।</p><a className="partner-application-jump" href="#partner-application-form">फ़ॉर्म भरें <Send size={15} aria-hidden="true"/></a>
    <ol className="partner-application-steps">{[{icon:Send,title:'अपनी जानकारी भेजें',text:'आपकी इंक्वायरी सीधे कंपनी टीम को मिलेगी।'},{icon:PhoneCall,title:'टीम से प्रक्रिया समझें',text:'पात्रता, कार्यक्षेत्र और कमाई की शर्तों पर चर्चा करें।'},{icon:UserRoundCheck,title:'अगला कदम साथ तय करें',text:'समीक्षा के बाद अकाउंट और KYC की जानकारी मिलेगी।'}].map(({icon:Icon,title,text},index)=><li key={title}><span><Icon size={20} aria-hidden="true"/></span><div><small>0{index+1}</small><strong>{title}</strong><p>{text}</p></div></li>)}</ol>
    <div className="partner-application-privacy"><ShieldCheck size={23} aria-hidden="true"/><span>यह फ़ॉर्म संपर्क के लिए है। यहाँ पासवर्ड, बैंक विवरण या KYC दस्तावेज़ न भेजें।</span></div></aside>
    <PartnerEnquiryForm/>
  </div></div></section>;
}
