import {z} from 'zod';
import {getJson} from './http';
import {readSession} from './session';
import {taxLabels} from './taxSummary';

const id=z.string().regex(/^[1-9]\d*$/);
const signed=z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const minor=signed.refine(n=>n>=0);
const classification=z.enum(['vat_standard','vat_zero','vat_exempt','non_vat','statutory_benefit','unclassified']);
const sales=z.object({id,businessDate:z.iso.date(),bookingId:id,reference:z.string().nullable(),stayDate:z.iso.date(),folioEntryId:id,
 classification,taxPolicyId:id,priceMode:z.string().nullable(),rateBps:minor.nullable(),benefitKind:z.string(),grossMinor:minor,
 benefitCreditMinor:minor,netMinor:minor,vatMinor:minor,payableMinor:minor,sourceJournalId:id,vatJournalId:id.nullable(),benefitJournalId:id.nullable()
}).refine(r=>r.grossMinor===r.benefitCreditMinor+r.payableMinor&&r.payableMinor===r.netMinor+r.vatMinor);
const ledger=z.object({id,businessDate:z.iso.date(),sourceType:z.string(),sourceReference:z.string(),reversesJournalId:id.nullable(),
 creditMinor:minor,debitMinor:minor,netMinor:signed}).refine(r=>r.creditMinor-r.debitMinor===r.netMinor);
export type TaxTransaction=z.infer<typeof sales>|z.infer<typeof ledger>;
export type TaxTransactionFilter={kind:'sales'|'ledger';from:string;to:string;classification?:keyof typeof taxLabels;sourceType?:string;date?:string};
const envelope=z.object({kind:z.enum(['sales','ledger']),from:z.iso.date(),to:z.iso.date(),classification:classification.nullable(),
 sourceType:z.string().nullable(),date:z.iso.date().nullable(),nextAfter:id.nullable(),exportComplete:z.boolean(),currency:z.literal('PHP'),rows:z.array(z.unknown()).max(5000)});
function verifyRow(raw:unknown,f:TaxTransactionFilter):TaxTransaction{
 const r=f.kind==='sales'?sales.parse(raw):ledger.parse(raw);
 if(r.businessDate<f.from||r.businessDate>f.to||(f.date&&r.businessDate!==f.date)||
 (f.classification&&(!('classification' in r)||r.classification!==f.classification))||
 (f.sourceType&&(!('sourceType' in r)||r.sourceType!==f.sourceType)))throw new Error('Transaction does not match report filters.');
 return r;
}
export function parseTaxTransactions(raw:unknown,f:TaxTransactionFilter,after='',exportAll=false){
 const d=z.object({data:envelope}).parse(raw).data;
 if(d.kind!==f.kind||d.from!==f.from||d.to!==f.to||d.classification!==(f.classification??null)||d.sourceType!==(f.sourceType??null)||d.date!==(f.date??null)||
 d.exportComplete!==exportAll||(exportAll&&d.nextAfter!==null)||(!exportAll&&d.rows.length>50))throw new Error('Unexpected transaction report response.');
 const rows=d.rows.map(r=>verifyRow(r,f));
 if(rows.some((r,i)=>BigInt(r.id)<=BigInt(i?rows[i-1].id:after||'0'))||(d.nextAfter!==null&&d.nextAfter!==rows.at(-1)?.id))throw new Error('Transaction page ordering is invalid.');
 return {...d,rows};
}
function path(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
 return '/hotels/'+encodeURIComponent(hotelId)+'/finance/tax-transactions';
}
export async function fetchTaxTransactions(hotelId:string,f:TaxTransactionFilter,after='',exportAll=false,signal?:AbortSignal){
 const raw=await getJson<unknown>(path(hotelId),{...f,after:after||undefined,export:exportAll?1:0},signal);
 path(hotelId);return parseTaxTransactions(raw,f,after,exportAll);
}
const detail=z.object({kind:z.enum(['sales','ledger']),row:z.unknown(),linkedAssessment:z.object({id,bookingId:id,reference:z.string().nullable(),taxPolicyId:id,stayDate:z.iso.date()}).nullable(),correctionsTruncated:z.boolean(),
 corrections:z.array(z.object({id,journalId:id,businessDate:z.iso.date(),vatMinor:minor,netMinor:minor,benefitCreditMinor:minor})),
 journals:z.array(z.object({id,sourceType:z.string(),businessDate:z.iso.date(),sourceReference:z.string(),reversesJournalId:id.nullable(),
 lines:z.array(z.object({accountCode:z.string(),debitMinor:minor,creditMinor:minor}))}))});
export async function fetchTaxTransactionDetail(hotelId:string,f:TaxTransactionFilter,entryId:string,signal?:AbortSignal){
 const raw=await getJson<unknown>(path(hotelId)+'/'+encodeURIComponent(entryId),f,signal);path(hotelId);
 const d=z.object({data:detail}).parse(raw).data;
 const row=verifyRow(d.row,f);
 if(d.kind!==f.kind||row.id!==entryId||d.journals.some(j=>j.businessDate>f.to)||d.corrections.some(c=>c.businessDate>f.to))
 throw new Error('Unexpected transaction detail.');
 return {...d,row};
}
const peso=(n:number)=>(n/100).toFixed(2);
function cell(value:string|number|null){
 const text=String(value??'');
 const clean=/^[\s]*[=+\-@\t\r]/.test(text)&&! /^-?\d+\.\d{2}$/.test(text)?"'"+text:text;
 return '"'+clean.replaceAll('"','""')+'"';
}
export function transactionCsv(f:TaxTransactionFilter,rows:TaxTransaction[]){
 const header=f.kind==='sales'?['Assessment ID','Posting date','Booking ID','Booking reference','Stay date','Folio entry ID','Classification','Tax policy ID','Price mode','Rate BPS','Benefit','Gross PHP','Benefit credit PHP','Net PHP','VAT PHP','Payable PHP','Source journal','VAT journal','Benefit journal']:
 ['Journal ID','Posting date','Source type','Source reference','Reverses journal','VAT credits PHP','VAT debits PHP','Net movement PHP'];
 const records=rows.map(r=>'bookingId' in r?[r.id,r.businessDate,r.bookingId,r.reference,r.stayDate,r.folioEntryId,taxLabels[r.classification],r.taxPolicyId,r.priceMode,r.rateBps,r.benefitKind,peso(r.grossMinor),peso(r.benefitCreditMinor),peso(r.netMinor),peso(r.vatMinor),peso(r.payableMinor),r.sourceJournalId,r.vatJournalId,r.benefitJournalId]:
 [r.id,r.businessDate,r.sourceType,r.sourceReference,r.reversesJournalId,peso(r.creditMinor),peso(r.debitMinor),peso(r.netMinor)]);
 return '\uFEFF'+[['Tax transaction report — internal accounting'],['From',f.from,'To',f.to],['Classification',f.classification??'All','Source',f.sourceType??'All','Date',f.date??'All'],header,...records].map(r=>r.map(cell).join(',')).join('\r\n');
}
