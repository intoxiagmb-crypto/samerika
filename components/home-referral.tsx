'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Dialog } from 'radix-ui';
import { ArrowRight, Handshake, IndianRupee, ShieldCheck, UsersRound, X } from 'lucide-react';
import { markEnquiryWelcomeSeen } from '@/lib/enquiry-welcome.mjs';
import './home-referral.css';

const steps = [
  { icon: Handshake, title: 'पार्टनर बनने की रुचि बताएँ', text: 'अपनी जानकारी भेजें। टीम से प्रक्रिया समझें और समीक्षा के बाद पार्टनर अकाउंट प्राप्त करें।' },
  { icon: UsersRound, title: 'सोलर ग्राहक से मिलवाएँ', text: 'अकाउंट सक्रिय होने पर, ग्राहक की सहमति से उनकी सोलर आवश्यकता अपनी लीड में दर्ज करें।' },
  { icon: IndianRupee, title: 'योग्य प्रोजेक्ट पर कमाई', text: 'कंपनी की Referral Policy, प्रोजेक्ट की पात्रता और स्वीकृति के अनुसार लाभ पाएँ।' },
];

export default function HomeReferral() {
  const [open, setOpen] = useState(false);
  const changeOpen = (next: boolean) => {
    if (next) {
      // A visitor reading referral details should not get a second welcome popup.
      try { markEnquiryWelcomeSeen(window.sessionStorage); }
      catch { markEnquiryWelcomeSeen(undefined); }
    }
    setOpen(next);
  };

  return <section className="sh-referral" id="refer-and-earn" aria-labelledby="home-referral-heading" lang="hi">
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <div className="sh-referral-card">
        <div className="sh-referral-copy">
          <span className="sh-referral-label"><Handshake size={20} aria-hidden="true"/> REFER KIJIYE, REWARD PAIYE!</span>
          <h2 id="home-referral-heading">आपका एक Referral,<br/>किसी के घर में सोलर और <em>आपकी कमाई का अवसर!</em></h2>
          <p>सोलर ग्राहक से मिलवाइए, Referral का लाभ पाइए! आप भी हमारे पार्टनर बनकर अपने परिचितों को सोलर से जोड़ सकते हैं।</p>
          <Dialog.Trigger className="sh-referral-button">पार्टनर बनें · जानें कैसे <ArrowRight size={19} aria-hidden="true"/></Dialog.Trigger>
          <small>लाभ कंपनी की Referral Policy और पात्र प्रोजेक्ट की स्वीकृति के अनुसार।</small>
        </div>
        <figure className="sh-referral-partners">
          <Image src="/images/solar-referral-partners.webp" alt="सोलर पैनल वाले घर के सामने हाथ मिलाते दो पार्टनर का चित्रण" width={1000} height={1000} sizes="(max-width: 700px) 85vw, (max-width: 900px) 480px, (max-width: 1422px) 36vw, 480px"/>
          <figcaption><Handshake size={21} aria-hidden="true"/><span>साथ जुड़ें. सोलर आगे बढ़ाएँ.</span></figcaption>
        </figure>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="sh-referral-overlay"/>
        <Dialog.Content className="sh-referral-dialog" lang="hi">
          <Dialog.Close className="sh-referral-close" aria-label="Close referral details"><X size={22}/></Dialog.Close>
          <span className="sh-referral-dialog-icon"><Handshake size={29} aria-hidden="true"/></span>
          <span className="sh-referral-label">REFER KIJIYE, REWARD PAIYE!</span>
          <Dialog.Title>सोलर ग्राहक से मिलवाइए,<br/><em>Referral का लाभ पाइए!</em></Dialog.Title>
          <Dialog.Description>आप हमें ऐसे लोगों से जोड़िए जिन्हें सोलर लगवाना है। ग्राहक को मिलेगा बेहतर सोलर समाधान और आपको मिलेगा कंपनी की Referral Policy के अनुसार लाभ।</Dialog.Description>
          <ol className="sh-referral-steps">{steps.map(({ icon: Icon, title, text }, index) => <li key={title}><span><Icon size={21} aria-hidden="true"/></span><div><h3>{index + 1}. {title}</h3><p>{text}</p></div></li>)}</ol>
          <p className="sh-referral-policy"><ShieldCheck size={20} aria-hidden="true"/><span>दरें, पात्रता और भुगतान की शर्तें जुड़ने से पहले टीम से जानें। केवल Referral भेजने पर भुगतान तय नहीं होता।</span></p>
          <div className="sh-referral-dialog-actions">
            <Link href="/b2b-semrika/enquiry" className="sh-referral-button" onClick={() => setOpen(false)}>पार्टनर बनें <ArrowRight size={18} aria-hidden="true"/></Link>
            <Link href="/b2b-semrika" onClick={() => setOpen(false)}>पूरी जानकारी देखें</Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </section>;
}
