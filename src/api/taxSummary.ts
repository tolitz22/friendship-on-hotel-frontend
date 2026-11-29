import {z} from 'zod';
import {getJson} from './http';
import {readSession} from './session';

const signed=z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const minor=signed.refine(v=>v>=0);
const totals=z.object({nightCount:minor,grossMinor:minor,benefitCreditMinor:minor,netMinor:minor,vatMinor:minor,payableMinor:minor});
const category=totals.extend({classification:z.enum(['vat_standard','vat_zero','vat_exempt','non_vat','statutory_benefit','unclassified'])});
const movement=z.object({creditMinor:minor,debitMinor:minor,netMinor:signed,journalCount:minor});
const schema=z.object({data:z.object({
 from:z.iso.date(),to:z.iso.date(),currency:z.literal('PHP'),readOnly:z.literal(true),
 basis:z.literal('original_assessment_posting_date_and_vat_ledger'),businessDate:z.iso.date().nullable(),
 reversedOriginalSourceCount:minor,categories:z.array(category).length(6),originalAssessments:totals,
 liability:z.object({openingMinor:signed,creditMinor:minor,debitMinor:minor,netMovementMinor:signed,closingMinor:signed,
 outputVatMovementMinor:signed,correctionMovementMinor:signed,otherMovementMinor:signed}),
 dailyMovements:z.array(movement.extend({date:z.iso.date()})),sourceMovements:z.array(movement.extend({sourceType:z.string()})),
})});
export type TaxSummary=z.infer<typeof schema>['data'];
export const taxLabels:Record<z.infer<typeof category>['classification'],string>={
 vat_standard:'VATable room sales',vat_zero:'Zero-rated room sales',vat_exempt:'VAT-exempt room sales',
 non_vat:'Non-VAT room sales',statutory_benefit:'Statutory benefit assessments',unclassified:'Unclassified assessments',
};
export function parseTaxSummary(raw:unknown,from:string,to:string):TaxSummary{
 const d=schema.parse(raw).data;
 const l=d.liability;
 const sum=(rows:{creditMinor:number;debitMinor:number;netMinor:number}[],key:'creditMinor'|'debitMinor'|'netMinor')=>rows.reduce((s,r)=>s+r[key],0);
 if(d.from!==from||d.to!==to||new Set(d.categories.map(c=>c.classification)).size!==6||
 d.categories.some(c=>c.grossMinor!==c.payableMinor+c.benefitCreditMinor||c.payableMinor!==c.netMinor+c.vatMinor)||
 (Object.keys(d.originalAssessments) as (keyof typeof d.originalAssessments)[]).some(k=>d.categories.reduce((s,c)=>s+c[k],0)!==d.originalAssessments[k])||
 l.creditMinor-l.debitMinor!==l.netMovementMinor||l.openingMinor+l.netMovementMinor!==l.closingMinor||
 l.outputVatMovementMinor+l.correctionMovementMinor+l.otherMovementMinor!==l.netMovementMinor||
 d.dailyMovements.some(r=>r.date<from||r.date>to)||new Set(d.dailyMovements.map(r=>r.date)).size!==d.dailyMovements.length||
 [d.dailyMovements,d.sourceMovements].some(rows=>rows.some(r=>r.creditMinor-r.debitMinor!==r.netMinor)||
 sum(rows,'creditMinor')!==l.creditMinor||sum(rows,'debitMinor')!==l.debitMinor||sum(rows,'netMinor')!==l.netMovementMinor))
 throw new Error('Tax report totals do not reconcile. Refresh or contact finance.');
 return d;
}
export async function fetchTaxSummary(hotelId:string,from:string,to:string,signal?:AbortSignal){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
 const raw=await getJson<unknown>('/hotels/'+encodeURIComponent(hotelId)+'/finance/tax-summary',{from,to},signal);
 if(readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
 return parseTaxSummary(raw,from,to);
}
const currency=(n:number)=>(n/100).toFixed(2);
function cell(v:string|number){
 const s=String(v);
 // Prevent spreadsheet formula injection in arbitrary journal source labels.
 const clean=typeof v==='string'&&/^[\s]*[=+\-@\t\r]/.test(s)&&! /^-?\d+\.\d{2}$/.test(s)?"'"+s:s;
 return '"'+clean.replaceAll('"','""')+'"';
}
export function taxSummaryCsv(d:TaxSummary):string{
 const rows:(string|number)[][]=[
 ['Tax summary (internal accounting, PHP)'],['From',d.from,'To',d.to],
 ['Basis','Original assessments by source posting date; VAT ledger by journal date'],
 ['Original source reversals',d.reversedOriginalSourceCount],
 ['Classification','Nights','Gross','Benefit credit','Net','VAT','Payable'],
 ...d.categories.map(c=>[taxLabels[c.classification],c.nightCount,currency(c.grossMinor),currency(c.benefitCreditMinor),currency(c.netMinor),currency(c.vatMinor),currency(c.payableMinor)]),
 [],['VAT liability','Amount PHP'],...Object.entries(d.liability).map(([k,v])=>[k,currency(v)]),
 [],['Business date','VAT credits','VAT debits','Net movement','Journal count'],
 ...d.dailyMovements.map(r=>[r.date,currency(r.creditMinor),currency(r.debitMinor),currency(r.netMinor),r.journalCount]),
 [],['Source type','VAT credits','VAT debits','Net movement','Journal count'],
 ...d.sourceMovements.map(r=>[r.sourceType,currency(r.creditMinor),currency(r.debitMinor),currency(r.netMinor),r.journalCount]),
 ['Not a statutory VAT return. No input VAT, payment collection or tax filing calculation.'],
 ];
 return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
