import {CRM_HINDI} from './crm-hindi.mjs';
const lower=new Map(Object.entries(CRM_HINDI).map(([key,value])=>[key.toLowerCase(),value]));
const patterns=[
 [/^(\d+) dates to keep in view$/,m=>`${m[1]} तारीखों पर ध्यान देना है`],
 [/^(\d+) records?$/,m=>`${m[1]} रिकॉर्ड`],
 [/^(\d+) projects$/,m=>`${m[1]} प्रोजेक्ट`],
 [/^(\d+)(?:st|nd|rd|th) (?:received )?amount \(₹\)$/,m=>`किस्त ${m[1]} की राशि (₹)`],
 [/^(\d+)(?:st|nd|rd|th) (?:payment )?received date$/,m=>`किस्त ${m[1]} की प्राप्ति तारीख`],
 [/^Installment (\d+)$/,m=>`किस्त ${m[1]}`],
 [/^(\d+) of (\d+) documents uploaded$/,m=>`${m[2]} में से ${m[1]} दस्तावेज़ अपलोड हुए`],
 [/^(\d+) of (\d+) items selected\. Tick the materials included in this dispatch\.$/,m=>`${m[2]} में से ${m[1]} सामग्री चुनी गई। इस खेप की सामग्री पर टिक लगाएँ।`],
 [/^(\d+) of (\d+) timeline steps completed$/,m=>`${m[2]} में से ${m[1]} चरण पूरे हुए`],
 [/^(.+): (\d+)% of timeline steps completed$/,m=>`${m[1]}: ${m[2]}% चरण पूरे हुए`],
 [/^Search (.+)…$/,m=>`${translateCrm(m[1],'hi')} खोजें…`],
 [/^Your (.+) will appear here\. All records are saved to your workspace\.$/,m=>`आपके ${translateCrm(m[1],'hi')} यहाँ दिखेंगे। सभी रिकॉर्ड कार्य क्षेत्र में सेव रहते हैं।`],
 [/^(.+) \((.+)\) will be removed from Leads for everyone\. Its history and original contact ownership will be retained\.$/,m=>`${m[1]} (${m[2]}) सभी की लीड सूची से हट जाएगा। हिस्ट्री और मूल स्वामित्व सुरक्षित रहेगा।`],
 [/^(.+) will be removed from Documents and project files\. Downloads will stop working\. The deletion history will be retained\. Documents linked to payments cannot be deleted\.$/,m=>`${m[1]} दस्तावेज़ और प्रोजेक्ट फ़ाइलों से हट जाएगा। डाउनलोड बंद हो जाएगा। हटाने की हिस्ट्री सुरक्षित रहेगी। भुगतान से जुड़े दस्तावेज़ नहीं हट सकते।`],
 [/^(.+) will be removed from the catalogue\. Existing quotations will remain unchanged\.$/,m=>`${m[1]} कैटलॉग से हट जाएगा। पुराने कोटेशन नहीं बदलेंगे।`],
 [/^(.+) \((.+)\) will be removed from active projects and application tracking\..+$/,m=>`${m[1]} (${m[2]}) सक्रिय प्रोजेक्ट और आवेदन प्रगति से हट जाएगा। ग्राहक फॉलो-अप के लिए लीड में वापस आएगा। प्रोजेक्ट रिकॉर्ड हटाए गए प्रोजेक्ट में सुरक्षित रहेंगे।`],
 [/^(\d+) catalogue items? found$/,m=>`कैटलॉग में ${m[1]} सामान मिले`],
 [/^Customer acknowledgement \((optional|required to complete)\)$/,m=>`ग्राहक की पुष्टि (${translateCrm(m[1],'hi')})`],
 [/^Preview (.+) \(opens in a new tab\)$/,m=>`${m[1]} देखें (नए टैब में खुलेगा)`],
 [/^(.+) reference \((optional|required to complete)\)$/,m=>`${translateCrm(m[1],'hi')} संदर्भ (${translateCrm(m[2],'hi')})`],
];
export function translateCrm(text,language='en'){
 if(language!=='hi'||typeof text!=='string'||!text.trim())return text;
 const key=text.trim().replace(/\s+/g,' ');
 const translated=CRM_HINDI[key]??lower.get(key.toLowerCase());
 if(translated!==undefined)return text.replace(text.trim(),translated);
 for(const [pattern,render] of patterns){const match=key.match(pattern);if(match)return render(match);}
 const projectUpdate=/^Project updated: (.+)$/.exec(key);if(projectUpdate)return `प्रोजेक्ट अपडेट हुआ: ${translateCrm(projectUpdate[1],language)}`;
 const status=/^(.+): (Pending|Processing|Completed|In Progress|Cash|Saved|Submitted|Approved|Rejected|Verified|Under Review|Recorded|Sent|Accepted|Paid|Expected|Draft|Correction Required|Failed|Revision)$/.exec(key);
 if(status)return `${translateCrm(status[1],language)}: ${translateCrm(status[2],language)}`;
 // User-supplied values after these prefixes are deliberately kept verbatim.
 const prefix=/^(New B2B partner enquiry from|New website enquiry from|New enquiry from|Task assigned|Task updated|Task due|Updated by|Assigned to|Assigned by|Delete product|Delete document|Delete lead|Edit lead|Open|View|View details|Delete|Edit|Task status|Progress note|Item|Quantity|Remove item|Quotation|Preview):? (.+)$/.exec(key);
 if(prefix){const label=CRM_HINDI[prefix[1]];if(label)return `${label}: ${prefix[2]}`;}
 const issue=/^([a-zA-Z]+): (.+)$/.exec(key);if(issue&&CRM_HINDI[issue[2]])return `${translateCrm(issue[1].replace(/([A-Z])/g,' $1'),language)}: ${CRM_HINDI[issue[2]]}`;
 if(key.includes(', ')&&!/\d/.test(key))return key.split(', ').map(value=>translateCrm(value,language)).join(', ');
 if(key.includes(' · '))return key.split(' · ').map(value=>translateCrm(value,language)).join(' · ');

 const suffix=/^(.+) (status|note|evidence)$/.exec(key);
 if(suffix)return `${translateCrm(suffix[1],language)} — ${translateCrm(suffix[2],language)}`;
 if(/^[\d\s,:/–-]*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(key)||/\d.*\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(key)){
  const dates={Monday:'सोमवार',Tuesday:'मंगलवार',Wednesday:'बुधवार',Thursday:'गुरुवार',Friday:'शुक्रवार',Saturday:'शनिवार',Sunday:'रविवार',Jan:'जनवरी',Feb:'फ़रवरी',Mar:'मार्च',Apr:'अप्रैल',May:'मई',Jun:'जून',Jul:'जुलाई',Aug:'अगस्त',Sep:'सितंबर',Oct:'अक्टूबर',Nov:'नवंबर',Dec:'दिसंबर'};
  return key.replace(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g,value=>dates[value]);
 }
 return text;
}
