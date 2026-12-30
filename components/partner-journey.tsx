import Image from 'next/image';
import { ArrowRight, ChartNoAxesCombined, FilePenLine, Handshake, IndianRupee, ShieldCheck, UsersRound } from 'lucide-react';

const steps = [
  { icon: FilePenLine, title: 'इंक्वायरी भेजें', text: 'अपना नाम, संपर्क, कार्यक्षेत्र और पार्टनरशिप में रुचि बताएं। आपका आवेदन कंपनी टीम तक पहुँचेगा।' },
  { icon: UsersRound, title: 'टीम से बात करें', text: 'काम करने का तरीका, पात्रता, कमीशन की दरें और भुगतान की शर्तें समझें। आवश्यक विवरण और KYC पूरा करें।' },
  { icon: Handshake, title: 'पार्टनर के रूप में जुड़ें', text: 'कंपनी से अकाउंट मिलने और सक्रिय होने के बाद अपने संपर्कों के इच्छुक ग्राहकों की लीड दर्ज करें।' },
  { icon: ChartNoAxesCombined, title: 'प्रगति और कमाई देखें', text: 'डैशबोर्ड से प्रोजेक्ट पर नज़र रखें। प्रोजेक्ट पूरा होने और शर्तें पूरी होने पर स्वीकृत कमाई प्राप्त करें।' },
];

export default function PartnerJourney() {
  return <section className="partner-journey" id="how-to-join" aria-labelledby="partner-journey-title">
    <div className="partner-journey-rooftop" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 700px) 65vw, 46vw"/><svg viewBox="0 0 700 100" preserveAspectRatio="none"><path d="M0 100C300 100 490 70 700 0V100Z" fill="#ff8500" stroke="white" strokeWidth="4"/><path d="M270 100C455 95 570 84 700 50V100Z" fill="#06428b" stroke="white" strokeWidth="4"/></svg></div>
    <div className="partner-journey-inner">
      <header className="partner-journey-heading">
        <Image className="partner-journey-logo" src="/brand/samerika-horizontal.svg" alt="Samerika Power Private Limited" width={1140} height={275} unoptimized/>
        <span className="partner-journey-eyebrow">A CLEAR PATH TO PARTNERSHIP<i aria-hidden="true"/></span>
        <h2 id="partner-journey-title">चार कदम, <em>एक नई शुरुआत।<svg viewBox="0 0 175 22" aria-hidden="true"><path d="M1 20C42 1 111-3 174 8C102 4 47 16 3 22Z" fill="#0b9b26"/></svg></em></h2>
      </header>
      <ol className="partner-journey-steps">{steps.map(({ icon: Icon, title, text }, index) => <li className={`partner-journey-step journey-tone-${index % 2 ? 'blue' : 'orange'}`} key={title}>
        <span className="partner-journey-number" aria-hidden="true">0{index + 1}</span>
        <div className="partner-journey-icon" aria-hidden="true"><Icon size={56} strokeWidth={1.8}/>{index === 3 && <span className="partner-journey-rupee"><IndianRupee size={22} strokeWidth={2.2}/></span>}</div>
        <h3>{title}</h3><p>{text}</p>
        {index < steps.length - 1 && <span className="partner-journey-next" aria-hidden="true"><ArrowRight size={28} strokeWidth={2.2}/></span>}
      </li>)}</ol>
      <aside className="partner-journey-policy" aria-label="पार्टनरशिप की शर्तें"><span className="partner-journey-shield"><ShieldCheck size={45} strokeWidth={1.8} aria-hidden="true"/></span><h3>स्पष्ट शर्तें,<br/>{' '}बेहतर साझेदारी।</h3><p>कमीशन, उपहार, पात्रता और भुगतान कंपनी की स्वीकृत नीति के अनुसार होंगे। जुड़ने से पहले लागू दरें और शर्तें टीम से जानें। इंक्वायरी भेजना पार्टनरशिप की स्वीकृति नहीं है।</p></aside>
    </div>
  </section>;
}
