import {useState} from 'react';
import {ReceiptText,ChevronDown,RefreshCw} from 'lucide-react';
import {useBookingTaxSnapshot} from '../api/bookingTaxSnapshot';
import {formatBillingMoney} from '../api/billing';
import {readableDate,readableDateTime} from '../lib/format';
import './BookingTaxSnapshotPanel.css';

const treatments={vat_standard:'Standard VAT',vat_zero:'Zero-rated VAT',vat_exempt:'VAT-exempt',non_vat:'Non-VAT'};
const reasons:Record<string,string>={
 missing_policy:'No approved tax policy covered every original booked night.',
 overlapping_policies:'Multiple approved policies covered an original booked night.',
 unsupported_quote:'This currency or quote was not supported for tax estimates.',
 invalid_policy_or_amount:'The original policy or amount was invalid.',
};
export function BookingTaxSnapshotPanel({hotelId,bookingId,checkIn,checkOut}:{hotelId:string|null;bookingId:string;checkIn:string;checkOut:string}){
 const [open,setOpen]=useState(false);
 const query=useBookingTaxSnapshot(hotelId,bookingId,open);
 const data=query.data;
 const snapshot=data?.snapshot;
 const tax=snapshot?.taxEstimate;
 const rates=snapshot?.originalNightlyRates??[];
 const first=rates[0]?.date,last=rates[rates.length-1]?.date;
 const currentNights=(Date.parse(checkOut+'T00:00:00Z')-Date.parse(checkIn+'T00:00:00Z'))/86400000;
 const changed=!!snapshot&&(first!==checkIn||currentNights!==rates.length);
 const money=(minor:number)=>formatBillingMoney(minor,snapshot?.currency??'PHP');
 return <details className="booking-tax-snapshot" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><ReceiptText size={18} aria-hidden="true"/><span><strong>Original booking tax estimate</strong><small>Historical snapshot · {snapshot?.chargeStatus==='gross_recorded'?'Gross room charges recorded':'Estimate only'}</small></span><ChevronDown size={17} aria-hidden="true"/></summary>
  {open&&<div className="booking-tax-snapshot-body">
   {query.isPending&&<p role="status">Loading original tax estimate…</p>}
   {query.isError&&<div role="status"><p>Original tax estimate is unavailable. Current billing is unaffected.</p><button type="button" className="btn-inline" onClick={()=>void query.refetch()}><RefreshCw size={14}/> Retry</button></div>}
   {query.isSuccess&&!data&&<p>No original tax snapshot was saved for this booking. Historical and unsupported booking flows are not recalculated automatically.</p>}
   {query.isSuccess&&data&&snapshot&&tax&&<>
    <p className="desk-muted">Captured {readableDateTime(data.capturedAt)} · Original nights {readableDate(first)} – {readableDate(last)}</p>
    {changed&&<p className="booking-tax-snapshot-note">Stay dates differ from the original booking. This estimate excludes later extensions or amendments.</p>}
    {tax.status==='unavailable'?<div><strong>Tax not determined</strong><p>{reasons[tax.reason]??'Tax could not be determined at booking.'}{tax.date?' Affected night: '+readableDate(tax.date)+'.':''} No zero-tax assumption was made.</p></div>:<>
     <dl className="booking-tax-snapshot-totals">
      <div><dt>Original room subtotal</dt><dd>{money(snapshot.originalRoomSubtotalMinor)}</dd></div>
      <div><dt>Estimated net room revenue</dt><dd>{money(tax.baseMinor)}</dd></div>
      <div><dt>Estimated VAT</dt><dd>{money(tax.taxMinor)}</dd></div>
      <div><dt>Estimated gross room price</dt><dd>{money(tax.totalMinor)}</dd></div>
     </dl>
     <details className="booking-tax-night-details"><summary>Nightly tax details ({tax.nights.length})</summary>
      <div className="booking-tax-night-list">{tax.nights.map((n,i)=><article key={n.date}>
       <strong>{readableDate(n.date)}</strong><small>{treatments[data.treatments[i].classification]} · {n.rateBps/100}% · {n.priceMode} · Policy #{n.policyId}</small>
       <dl><div><dt>Entered rate</dt><dd>{money(rates[i].amountMinor)}</dd></div><div><dt>Net revenue</dt><dd>{money(n.baseMinor)}</dd></div><div><dt>VAT</dt><dd>{money(n.taxMinor)}</dd></div><div><dt>Gross</dt><dd>{money(n.totalMinor)}</dd></div></dl>
      </article>)}</div>
     </details>
    </>}
    <p className="booking-tax-snapshot-note">{snapshot.chargeStatus==='gross_recorded'?'Original gross room charges were recorded from this calculation. This snapshot does not establish journal posting or a current amount due.':'For reference only. Not a tax invoice, recognized VAT liability, or amount to collect.'} Later charges, discounts, adjustments and approved tax allocations are separate. The current guest bill remains authoritative for recorded charges.</p>
   </>}
  </div>}
 </details>;
}
