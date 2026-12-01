import {quotationMarkup} from '@/lib/quotation-template.mjs';
export {quoteMoney} from '@/lib/quotation-template.mjs';
// Historical quotations use versioned JSON snapshots.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
export default function QuotationDocument({quote,settings}:{quote:Row;settings:Row}){
 // quotationMarkup escapes every record value; only the template supplies HTML.
 return <article className="quotation-paper" aria-label="Quotation preview" dangerouslySetInnerHTML={{__html:quotationMarkup(quote,settings)}}/>;
}
