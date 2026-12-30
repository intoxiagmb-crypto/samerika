'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, LoaderCircle, ContactRound } from 'lucide-react';
import { PARTNER_TYPES } from '@/lib/partner-options.mjs';

export default function PartnerEnquiryForm() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
  const submitting = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    const mobile = String(form.get('mobile') || '').replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(mobile)) { setError('कृपया सही 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।'); return; }
    submitting.current = true; setBusy(true); setError('');
    try {
      const response = await fetch('/api/partner-enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(form), mobile, contactConsent: form.get('contactConsent') === 'on' }), signal: AbortSignal.timeout(25000) });
      const result = await response.json() as { ok?: boolean };
      if (!response.ok || !result.ok) throw new Error(response.status === 429 ? 'आपने कई बार इंक्वायरी भेजी है। कृपया 15 मिनट बाद फिर कोशिश करें।' : response.status >= 500 ? 'अभी इंक्वायरी नहीं भेज पाए। आपकी जानकारी फ़ॉर्म में है; कृपया थोड़ी देर बाद फिर कोशिश करें।' : 'कृपया अपनी जानकारी जाँचें और फिर कोशिश करें।');
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'Error' ? cause.message : 'कनेक्शन में समस्या है। आपकी जानकारी फ़ॉर्म में सुरक्षित है; कृपया फिर कोशिश करें।');
    } finally { submitting.current = false; setBusy(false); }
  }
  if (sent) return <div id="partner-application-form" className="b2b-form b2b-success" role="status"><CheckCircle2 size={56}/><span className="b2b-eyebrow">THANK YOU FOR YOUR INTEREST</span><h2>आपकी इंक्वायरी मिल गई है।</h2><p>कंपनी टीम आपके दिए गए संपर्क विवरण पर आगे की प्रक्रिया बताएगी। अगर आपने पहले भी इंक्वायरी भेजी है, तो आपकी मौजूदा इंक्वायरी टीम के पास है।</p><p>Partner ID और लॉगिन कंपनी की समीक्षा के बाद उपलब्ध होंगे।</p><Link href="/b2b-semrika" className="b2b-button">प्रोग्राम पर वापस जाएँ <ArrowRight size={18}/></Link></div>;
  return <form id="partner-application-form" className="b2b-form" onSubmit={submit} aria-busy={busy} aria-labelledby="partner-application-form-title"><header className="partner-application-form-heading"><span><ContactRound size={25} aria-hidden="true"/></span><div><span className="b2b-eyebrow">BUSINESS PARTNER ENQUIRY</span><h2 id="partner-application-form-title">आइए, आपका परिचय जानें।</h2></div></header><p className="partner-application-required">* वाले फ़ील्ड ज़रूरी हैं। बाकी जानकारी आप चाहें तो भर सकते हैं।</p><fieldset disabled={busy} aria-label="पार्टनर इंक्वायरी विवरण"><div className="b2b-fields">
    <div className="partner-application-field-heading b2b-wide"><span>01</span><h3>आपकी संपर्क जानकारी</h3></div>
    <label>पूरा नाम *<input name="name" autoComplete="name" required minLength={2} maxLength={120} placeholder="आपका नाम"/></label>
    <label>मोबाइल / WhatsApp नंबर *<input name="mobile" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="10 अंकों का मोबाइल नंबर"/></label>
    <label>ईमेल <span>(वैकल्पिक)</span><input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com"/></label>
    <label>कंपनी / दुकान का नाम <span>(वैकल्पिक)</span><input name="company" autoComplete="organization" maxLength={150} placeholder="आपके व्यवसाय का नाम"/></label>
    <div className="partner-application-field-heading b2b-wide"><span>02</span><h3>आपका कार्यक्षेत्र और रुचि</h3></div>
    <label>शहर / ज़िला *<input name="city" autoComplete="address-level2" required minLength={2} maxLength={100} placeholder="आपका शहर या ज़िला"/></label>
    <label>राज्य *<input name="state" autoComplete="address-level1" required minLength={2} maxLength={100} placeholder="आपका राज्य"/></label>
    <label className="b2b-wide">किस तरह जुड़ना चाहते हैं? *<select name="partnerType" required defaultValue=""><option value="" disabled>पार्टनरशिप चुनें</option>{PARTNER_TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
    <label className="b2b-wide">वर्तमान काम / पेशा <span>(वैकल्पिक)</span><input name="occupation" maxLength={120} placeholder="जैसे दुकानदार, नौकरीपेशा, फ्रीलांसर"/></label>
    <label className="b2b-wide">आपका अनुभव और सवाल <span>(वैकल्पिक)</span><textarea name="message" maxLength={2000} rows={4} placeholder="किस क्षेत्र में काम करना चाहते हैं? अपना अनुभव और सवाल बताएं।"/></label>
  </div><div className="b2b-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div><label className="b2b-consent"><input type="checkbox" name="contactConsent" required/><span>मैं सहमत हूँ कि Samerika Power मेरी दी गई जानकारी का उपयोग इस पार्टनरशिप इंक्वायरी पर मुझसे संपर्क करने के लिए करे। *</span></label><p className="b2b-form-note">इंक्वायरी भेजने से अकाउंट अपने आप नहीं बनेगा। पार्टनरशिप, कमाई और रिवॉर्ड कंपनी की समीक्षा व लागू शर्तों के अनुसार हैं।</p>{error && <p role="alert" className="b2b-error">{error}</p>}<button className="b2b-button" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={18} className="b2b-spin"/> भेज रहे हैं…</> : <>इंक्वायरी भेजें <ArrowRight size={19}/></>}</button></fieldset><p className="b2b-form-login">पहले से अकाउंट है? <Link href="/login/partner">Partner Login</Link></p></form>;
}
