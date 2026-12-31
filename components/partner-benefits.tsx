import Image from 'next/image';
import { ChartNoAxesCombined, Coins, Headphones, IdCard, Megaphone, Trophy } from 'lucide-react';

const benefits = [
  { icon: Coins, tone: 'orange', title: 'हर योग्य प्रोजेक्ट पर कमाई', text: 'सफल सोलर प्रोजेक्ट और स्थापित क्षमता (kW) के आधार पर कंपनी की निर्धारित दरों और शर्तों के अनुसार आय का अवसर।' },
  { icon: IdCard, tone: 'blue', title: 'अपनी Partner ID', text: 'कंपनी की समीक्षा और आवश्यक सत्यापन के बाद अपना पार्टनर अकाउंट और व्यक्तिगत लॉगिन प्राप्त करें।' },
  { icon: ChartNoAxesCombined, tone: 'green', title: 'एक जगह, पूरी जानकारी', text: 'अपने डैशबोर्ड में लीड, प्रोजेक्ट की स्थिति, दर्ज कमाई और भुगतान का रिकॉर्ड आसानी से देखें।' },
  { icon: Megaphone, tone: 'blue', title: 'मार्केटिंग में सहयोग', text: 'सोलर समाधान समझाने के लिए डिजिटल पोस्टर, बैनर, प्रोडक्ट जानकारी और उपलब्ध प्रचार सामग्री में कंपनी का सहयोग।' },
  { icon: Headphones, tone: 'green', title: 'कंपनी का मार्गदर्शन', text: 'सोलर सिस्टम, ग्राहक की आवश्यकता और प्रोजेक्ट की प्रक्रिया समझने में टीम से सहायता लें।' },
  { icon: Trophy, tone: 'orange', title: 'प्रदर्शन पर पहचान', text: 'निर्धारित लक्ष्य और पात्रता पूरी होने पर कंपनी की लागू योजना के अनुसार विशेष उपहार, रिवॉर्ड और सम्मान के अवसर।' },
];

export default function PartnerBenefits() {
  return <section className="partner-benefits-section" id="benefits" aria-labelledby="partner-benefits-title">
    <div className="partner-benefits-rooftop" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 700px) 70vw, 38vw"/><svg viewBox="0 0 600 90" preserveAspectRatio="none"><path d="M0 90C230 86 430 65 600 0V90Z" fill="#ff8500"/><path d="M0 90C250 90 450 82 600 24V90Z" fill="var(--benefits-paper)"/></svg></div>
    <div className="partner-benefits-inner">
      <div className="partner-benefits-heading">
        <div className="partner-benefits-title-block"><span className="partner-benefits-eyebrow">Refer Kijiye, Reward Paiye! <i aria-hidden="true"/></span><h2 id="partner-benefits-title">सोलर ग्राहक से मिलवाइए,<br/><em>Referral का लाभ पाइए!</em></h2><svg className="partner-benefits-underline" width="175" height="25" viewBox="0 0 175 25" aria-hidden="true"><path d="M1 24C34 0 102-3 174 8C107 3 46 13 1 24Z" fill="#0c953d"/></svg></div>
        <p>आप हमें ऐसे लोगों से जोड़िए जिन्हें सोलर लगवाना है। ग्राहक को मिलेगा बेहतर सोलर समाधान और आपको मिलेगा कंपनी की Referral Policy के अनुसार लाभ।</p>
      </div>
      <div className="partner-benefits-grid">{benefits.map(({ icon: Icon, tone, title, text }, index) => <article className={`partner-benefit-tile benefit-${tone}`} key={title} aria-labelledby={`partner-benefit-${index + 1}`}>
        <span className="partner-benefit-number" aria-hidden="true">0{index + 1}</span>
        <div className="partner-benefit-art" aria-hidden="true"><Icon size={56} strokeWidth={1.8}/></div>
        <div className="partner-benefit-copy"><h3 id={`partner-benefit-${index + 1}`}>{title}</h3><p>{text}</p><span className="partner-benefit-rule" aria-hidden="true"/></div>
        <svg className="partner-benefit-corner" viewBox="0 0 180 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C103 20 82 87 180 110H0Z" fill="var(--benefit-wash)"/><path d="M0 22C73 38 65 89 133 110H0Z" fill="var(--benefit-tint)"/></svg>
      </article>)}</div>
    </div>
    <svg className="partner-benefits-wave" viewBox="0 0 1600 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C130 55 310 64 520 85C1000 130 1430 55 1600 0V100H0Z" fill="#ff8500"/><path d="M0 38C260 88 478 52 775 100C1030 80 1344 89 1600 35V100H0Z" fill="#07356e" stroke="var(--benefits-paper)" strokeWidth="5"/></svg>
  </section>;
}
