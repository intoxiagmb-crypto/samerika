'use client';
import {useCrmLanguage} from './crm-language';
import {quotationMarkup} from '@/lib/quotation-template.mjs';
export {quoteMoney} from '@/lib/quotation-template.mjs';
// Historical quotations use versioned JSON snapshots.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
export default function QuotationDocument({quote,settings}:{quote:Row;settings:Row}){
 const {language}=useCrmLanguage();
 // quotationMarkup escapes every record value; only the template supplies HTML.
 return <article className="quotation-paper" aria-label={language==='hi'?'कोटेशन पूर्वावलोकन':'Quotation preview'} dangerouslySetInnerHTML={{__html:quotationMarkup(quote,settings,undefined,language)}}/>;
}
