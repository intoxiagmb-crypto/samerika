import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Handshake, Laptop, PanelsTopLeft, Settings, Store, Users, Wrench } from 'lucide-react';

const partners = [
  { icon: Users, outline: Handshake, title: 'एजेंट और रेफरल पार्टनर', text: 'अपने संपर्कों में इच्छुक सोलर ग्राहकों को कंपनी से जोड़ें।' },
  { icon: Store, outline: Store, title: 'दुकानदार और व्यवसायी', text: 'अपने ग्राहक नेटवर्क के साथ सोलर के अवसर तलाशें।' },
  { icon: BriefcaseBusiness, outline: Laptop, title: 'नौकरीपेशा और फ्रीलांसर', text: 'अपनी सुविधा के अनुसार अतिरिक्त आय की संभावनाएँ समझें।' },
  { icon: Settings, outline: PanelsTopLeft, title: 'डीलर और इंस्टॉलेशन व्यवसाय', text: 'अपने अनुभव और कार्यक्षेत्र के अनुसार सहयोग पर चर्चा करें।' },
];

export default function PartnerAudience() {
  return <section className="partner-audience" id="who-can-join" aria-labelledby="partner-audience-title">
    <div className="partner-audience-brand"><Image src="/brand/samerika-horizontal.svg" alt="Samerika Power Private Limited" width={1140} height={275} unoptimized/></div>
    <div className="partner-audience-photo" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 850px) 100vw, 50vw"/></div>
    <div className="partner-audience-inner">
      <div className="partner-audience-copy">
        <span className="partner-audience-eyebrow">YOUR NETWORK. NEW POSSIBILITIES.<i aria-hidden="true"/></span>
        <h2 id="partner-audience-title">सोलर से जुड़ने के लिए<br/><em>आपका अगला कदम।</em></h2>
        <p>चाहे आप नौकरी करते हों, अपना व्यवसाय चलाते हों या स्वतंत्र रूप से काम करते हों—अपने क्षेत्र और संपर्कों के साथ पार्टनरशिप की नई संभावनाएँ तलाशें।</p>
        <Link className="b2b-button partner-audience-join" href="/b2b-semrika/enquiry"><Handshake size={28} aria-hidden="true"/>अपनी रुचि दर्ज करें <ArrowRight size={23} aria-hidden="true"/></Link>
      </div>
      <div className="partner-audience-options" aria-label="बिज़नेस पार्टनर के अवसर">{partners.map(({ icon: Icon, outline: Outline, title, text }, index) => <article className="partner-audience-option" key={title} aria-labelledby={`partner-audience-option-${index + 1}`}>
        <div className={`partner-audience-icon partner-audience-icon-${index + 1}`} aria-hidden="true"><Icon size={44} strokeWidth={1.9}/>{index === 3 && <Wrench className="partner-audience-tool" size={25} strokeWidth={3}/>}</div>
        <div className="partner-audience-option-copy"><h3 id={`partner-audience-option-${index + 1}`}>{title}</h3><p>{text}</p></div>
        <Outline className="partner-audience-outline" size={43} strokeWidth={1.25} aria-hidden="true"/>
      </article>)}</div>
    </div>
    <svg className="partner-audience-wave" viewBox="0 0 900 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4C310 138 556 156 900 160H0Z" fill="#ff8000" stroke="white" strokeWidth="5"/><path d="M0 63C287 152 576 161 900 160H0Z" fill="#073c84"/></svg>
  </section>;
}
