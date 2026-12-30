import Image from 'next/image';
import Link from 'next/link';
import { BadgeCheck, ChevronDown, Coins, ContactRound, LaptopMinimal, UsersRound } from 'lucide-react';

const faqs = [
  { icon: UsersRound, question: 'कौन पार्टनर बन सकता है?', answer: 'नौकरीपेशा व्यक्ति, व्यवसायी, दुकानदार, फ्रीलांसर और अपने संपर्कों से सोलर ग्राहकों को जोड़ने में रुचि रखने वाले लोग आवेदन कर सकते हैं। अंतिम पात्रता कंपनी की समीक्षा पर निर्भर है।' },
  { icon: ContactRound, question: 'क्या इंक्वायरी भेजते ही Partner ID मिल जाएगी?', answer: 'पहले कंपनी टीम आपके विवरण की समीक्षा करेगी और आगे की जानकारी देगी। एडमिन आपका अकाउंट बनाता है; आवश्यक KYC सत्यापन और सक्रियण के बाद आप ग्राहक की लीड दर्ज कर सकेंगे।' },
  { icon: Coins, question: 'कमीशन कितना मिलेगा और भुगतान कब होगा?', answer: 'कमाई योग्य प्रोजेक्ट, स्थापित kW और कंपनी की स्वीकृत दरों पर निर्भर करती है। दर, पात्रता, स्वीकृति और भुगतान की शर्तें जुड़ने से पहले कंपनी से स्पष्ट करें। यहाँ कोई निश्चित आय या भुगतान अवधि का वादा नहीं किया गया है।' },
  { icon: BadgeCheck, question: 'क्या रिवॉर्ड हर पार्टनर को मिलेगा?', answer: 'उपहार और रिवॉर्ड लागू योजना, प्रदर्शन और निर्धारित लक्ष्य पूरे होने पर निर्भर हैं। वर्तमान योजना और उसकी शर्तें कंपनी टीम से जानें।' },
  { icon: LaptopMinimal, question: 'मेरा अकाउंट पहले से है, कहाँ लॉगिन करूँ?', answer: 'Partner Login से मौजूदा ईमेल और पासवर्ड का उपयोग करें। लॉगिन में सहायता या पासवर्ड रीसेट के लिए अपने कंपनी एडमिन से संपर्क करें।', login: true },
];

export default function PartnerFaqs() {
  return <section className="partner-faq" id="partner-faqs" aria-labelledby="partner-faq-title">
    <svg className="partner-faq-top-wave" viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 80C260 45 310 0 420 0H600V100C480 20 390 70 0 80Z" fill="#ff8500"/><path d="M200 85C350 50 400 0 500 0H600V100C505 35 460 65 200 85Z" fill="#06428b" stroke="white" strokeWidth="5"/></svg>
    <div className="partner-faq-rooftop" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 800px) 80vw, 38vw"/><svg viewBox="0 0 650 130" preserveAspectRatio="none"><path d="M0 0C140 100 420 115 650 130H0Z" fill="#ff8500" stroke="white" strokeWidth="5"/><path d="M0 60C190 125 380 126 650 130H0Z" fill="#063460" stroke="white" strokeWidth="5"/></svg></div>
    <div className="partner-faq-inner">
      <header className="partner-faq-intro">
        <Image className="partner-faq-logo" src="/brand/samerika-horizontal.svg" alt="Samerika Power Private Limited" width={1140} height={275} unoptimized/>
        <span className="partner-faq-eyebrow">BEFORE YOU BEGIN<i aria-hidden="true"/></span>
        <h2 id="partner-faq-title">आपके सवाल,<br/><em>सीधे जवाब।<svg viewBox="0 0 175 22" aria-hidden="true"><path d="M1 20C42 1 111-3 174 8C102 4 47 16 3 22Z" fill="#0b9b26"/></svg></em></h2>
        <p>B2B पार्टनरशिप से जुड़ने से पहले आपके मन में जो भी सवाल हैं, उनके जवाब यहाँ पाएँ।</p>
      </header>
      <div className="partner-faq-list">{faqs.map(({ icon: Icon, question, answer, login }, index) => <details className="partner-faq-item" name="partner-programme-faq" open={index === 0} key={question}>
        <summary><span className={`partner-faq-icon${index === 2 ? ' partner-faq-icon-orange' : ''}`}><Icon size={35} strokeWidth={1.8} aria-hidden="true"/></span><span className="partner-faq-question">{question}</span><ChevronDown className="partner-faq-chevron" size={24} strokeWidth={2.7} aria-hidden="true"/></summary>
        <div className="partner-faq-answer"><p>{answer}</p>{login && <Link href="/login/partner">Partner Login <ChevronDown size={16} aria-hidden="true"/></Link>}</div>
      </details>)}</div>
    </div>
    <svg className="partner-faq-bottom-wave" viewBox="0 0 600 70" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70C270 55 430 25 600 0V70Z" fill="#ff8500"/><path d="M100 70C370 60 490 25 600 18V70Z" fill="#063460" stroke="white" strokeWidth="4"/></svg>
  </section>;
}
