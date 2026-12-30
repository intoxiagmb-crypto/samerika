import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChartNoAxesCombined, ClipboardList, FileCheck2, Headset, IndianRupee, LayoutDashboard, UsersRound, UserRound } from 'lucide-react';

const features = [
  { icon: UsersRound, tone: 'orange', title: 'आपकी प्रोफ़ाइल और लीड', text: 'अपनी प्रोफ़ाइल और ग्राहक की लीड की जानकारी एक जगह व्यवस्थित रखें।' },
  { icon: ChartNoAxesCombined, tone: 'green', title: 'प्रोजेक्ट की स्थिति और क्षमता', text: 'अपने प्रोजेक्ट की प्रगति, वर्तमान स्थिति और दर्ज सोलर क्षमता की जानकारी देखें।' },
  { icon: IndianRupee, tone: 'blue', title: 'स्वीकृत कमाई और भुगतान रिकॉर्ड', text: 'कंपनी द्वारा दर्ज स्वीकृत कमाई, भुगतान की स्थिति और पूरा रिकॉर्ड देखें।' },
  { icon: Headset, tone: 'orange', title: 'दस्तावेज़ और सपोर्ट', text: 'अपने दस्तावेज़ व्यवस्थित रखें और सहायता के लिए कंपनी टीम से संपर्क करें।' },
];

function WorkspacePreview() {
  return <figure className="partner-workspace-preview" aria-label="पार्टनर कार्यक्षेत्र का सांकेतिक प्रीव्यू">
    <div className="partner-workspace-laptop">
      <div className="partner-workspace-screen">
        <div className="partner-workspace-screenbar"><Image src="/brand/samerika-horizontal.svg" alt="" width={1140} height={275} unoptimized/><span>PARTNER WORKSPACE</span></div>
        <div className="partner-workspace-screenbody" aria-hidden="true">
          <div className="partner-workspace-sidebar"><span><LayoutDashboard/>Overview</span><span><UsersRound/>Leads</span><span><ClipboardList/>Projects</span><span><IndianRupee/>Earnings</span><span><FileCheck2/>Documents</span></div>
          <div className="partner-workspace-overview">
            <div className="partner-workspace-metrics">{[{ icon: UsersRound, label: 'आपकी लीड' }, { icon: ClipboardList, label: 'प्रोजेक्ट' }, { icon: IndianRupee, label: 'स्वीकृत कमाई' }].map(({ icon: Icon, label }) => <div key={label}><Icon/><span>{label}</span><b>—</b></div>)}</div>
            <div className="partner-workspace-records"><strong>प्रोजेक्ट की जानकारी</strong><div><span>ग्राहक और कार्यक्षेत्र</span><i/></div><div><span>प्रोजेक्ट की स्थिति</span><i/></div><div><span>क्षमता और दस्तावेज़</span><i/></div><footer><FileCheck2 size={13}/> जानकारी एक जगह</footer></div>
          </div>
        </div>
      </div>
    </div>
    <div className="partner-workspace-keyboard" aria-hidden="true"/>
    <figcaption>सांकेतिक प्रीव्यू · आपका रिकॉर्ड लॉगिन के बाद दिखेगा</figcaption>
  </figure>;
}

export default function PartnerWorkspace() {
  return <section className="partner-workspace" id="partner-workspace" aria-labelledby="partner-workspace-title">
    <svg className="partner-workspace-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M350 120C850 100 1030 0 1440 4V120Z" fill="#ff8500"/><path d="M540 120C920 100 1150 9 1440 10V120Z" fill="#063460" stroke="white" strokeWidth="5"/></svg>
    <div className="partner-workspace-inner">
      <Image className="partner-workspace-logo" src="/brand/samerika-horizontal.svg" alt="Samerika Power Private Limited" width={1140} height={275} unoptimized/>
      <div className="partner-workspace-panel">
        <div className="partner-workspace-intro">
          <div className="partner-workspace-rooftop" aria-hidden="true"><Image src="/images/solar-rooftop-feature.webp" alt="" fill sizes="(max-width: 1100px) 90vw, 55vw"/></div>
          <div className="partner-workspace-copy">
            <span className="partner-workspace-eyebrow"><span><LayoutDashboard size={23} aria-hidden="true"/></span>YOUR PARTNER WORKSPACE</span>
            <h2 id="partner-workspace-title">अपना काम,<br/><em>एक जगह देखें।<svg viewBox="0 0 175 22" aria-hidden="true"><path d="M1 20C42 1 111-3 174 8C102 4 47 16 3 22Z" fill="#0b9b26"/></svg></em></h2>
            <p>सक्रिय पार्टनर अकाउंट से ग्राहक की लीड दर्ज करें, प्रोजेक्ट की स्थिति देखें और कंपनी द्वारा दर्ज कमाई व भुगतान का रिकॉर्ड रखें।</p>
            <Link href="/login/partner" className="partner-workspace-login"><UserRound size={23} aria-hidden="true"/><span>अपने पार्टनर अकाउंट में जाएँ</span><ArrowRight size={22} aria-hidden="true"/></Link>
          </div>
          <WorkspacePreview/>
        </div>
        <ul className="partner-workspace-features">{features.map(({icon: Icon, tone, title, text}) => <li className={`partner-workspace-feature workspace-tone-${tone}`} key={title}><span className="partner-workspace-feature-icon"><Icon size={41} strokeWidth={1.9} aria-hidden="true"/></span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ul>
      </div>
    </div>
    <svg className="partner-workspace-wave partner-workspace-wave-bottom" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M350 120C850 100 1030 0 1440 4V120Z" fill="#ff8500"/><path d="M540 120C920 100 1150 9 1440 10V120Z" fill="#063460" stroke="white" strokeWidth="5"/></svg>
  </section>;
}
