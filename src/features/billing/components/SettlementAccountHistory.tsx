import { AlertTriangle, CheckCircle2, Printer } from 'lucide-react';
import type { Statement, Payment } from '../api/settlementStatement';
import { settlementMoney as money } from '../settlementMoney';
import { cashierShiftsEnabled } from '../../../lib/cashierFeature';
import { readableDate, readableDateTime, statusLabel } from '../../../lib/format';

function paymentReviewSentence(payment:Payment,currency:string){
 const amount=money(payment.amountMinor,currency);
 const displayAmount=currency==='PHP'&&payment.amountMinor%100===0?amount.replace(/\.00$/,''):amount;
 const description=displayAmount+' '+payment.method.replaceAll('_',' ');
 switch(payment.status){
  case 'pending_review':return description+' recorded; staff review pending.';
  case 'staff_confirmed':return description+' reviewed and confirmed by staff.';
  case 'rejected':return description+' rejected by staff.';
  case 'voided':return description+' voided.';
  default:return description+' · '+statusLabel(payment.status)+'.';
 }
}
function KeyValue({label,value}:{label:string;value:string}){
 return <div className="settlement-metric"><small>{label}</small><strong>{value}</strong></div>;
}


export function SettlementAccountHistory({ data, guestBillSettled, routineCashReady, checkoutBlock }: {
  data: Statement; guestBillSettled: boolean; routineCashReady: boolean; checkoutBlock: string | null;
}) {
  const staffByPayment = new Map(data.cashShiftContexts.map(entry=>[entry.paymentId,entry]));
  return (
    <details id="billing-account-history" className="billing-statement-details">
    <summary><span><strong>View itemized bill and payment history</strong>
     <small>Room charges, payment reviews, refunds and printable statement</small></span>
     <span className="billing-expand-hint">Show details</span></summary>
   <div className="settlement-print-area" aria-label="Printable guest checkout statement">
    <div className="settlement-heading">
     <div><p className="eyebrow">FRIENDSHIP ON HOTEL · RESERVATION ACCOUNT</p>
      <h3>Guest account statement</h3>
      <p>Booking {data.reservationReference} · Folio #{data.folioId} · {data.currency}</p>
     </div>
     <strong className="settlement-status">{data.signed?'SIGNED ACCOUNT':guestBillSettled?'GUEST BILL SETTLED':'GUEST BILL OPEN'}</strong>
    </div>
    <div className="settlement-metrics">
     <KeyValue label="Arrival" value={readableDate(data.checkIn)}/>
     <KeyValue label="Departure" value={readableDate(data.checkOut)}/>
     <KeyValue label="Recorded charges" value={money(data.netRecordedChargesMinor,data.currency)}/>
     <KeyValue label="Verified payments applied" value={money(data.verifiedAllocatedMinor,data.currency)}/>
     {guestBillSettled&&<KeyValue label="Guest balance after payment review" value={money(0,data.currency)}/>}
     <KeyValue label="Difference after verified allocations" value={money(data.remainingMinor,data.currency)}/>
     <KeyValue label="Verified deposits not yet applied" value={money(data.unallocatedVerifiedDepositsMinor,data.currency)}/>
    </div>
    <h4>What was charged</h4>
    <div className="table-scroll"><table className="settlement-table">
     <thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead>
     <tbody>{data.charges.map(c=><tr key={c.id}>
      <td>{readableDate(c.stayDate)}</td><td>{c.description} <small>#{c.id}</small></td>
      <td>{money(c.amountMinor,data.currency)}</td>
     </tr>)}{data.charges.length===0&&<tr><td colSpan={3}>No posted charges.</td></tr>}</tbody>
    </table></div>
    {data.taxAllocations.length>0&&<>
     <h4>Approved room-night tax allocations (informational)</h4>
     <div className="table-scroll"><table className="settlement-table">
      <thead><tr><th>Night</th><th>VAT portion</th><th>Net room revenue</th><th>Benefit</th></tr></thead>
      <tbody>{data.taxAllocations.map(t=><tr key={t.folioEntryId}>
       <td>{readableDate(t.stayDate)} · {t.status}</td>
       <td>{money(t.vatMinor,data.currency)}</td>
       <td>{money(t.roomRevenueMinor,data.currency)}</td>
       <td>{t.benefitKind} · {money(t.folioCreditMinor,data.currency)}</td>
      </tr>)}</tbody>
     </table></div>
    </>}
    {data.adjustments.length>0&&<>
     <h4>Credits and adjustments</h4>
     <div className="table-scroll"><table className="settlement-table">
      <thead><tr><th>Type</th><th>Reason</th><th>Amount</th></tr></thead>
      <tbody>{data.adjustments.map(a=><tr key={a.id}>
       <td>{a.kind}</td><td>{a.description}</td>
       <td>{a.kind==='credit'?'−':'+'}{money(a.amountMinor,data.currency)}</td>
      </tr>)}</tbody>
     </table></div>
    </>}
    <h4>Payments and their review status</h4>
    <div className="table-scroll"><table className="settlement-table">
     <thead><tr><th>Method / reference</th><th>Status</th><th>Staff</th><th>Amount</th></tr></thead>
     <tbody>{data.payments.map(payment=>{
      const staff=staffByPayment.get(payment.id);
      return <tr key={payment.id}>
       <td>{payment.method} · {payment.reference}</td>
       <td>{paymentReviewSentence(payment,data.currency)}
        {payment.verificationStatus&&<small className="cell-note">Evidence {statusLabel(payment.verificationStatus).toLowerCase()}</small>}</td>
       <td>
        <span>Recorded by {staff?.recordedByName??'—'}</span>
        {staff?.paymentReviewedByName&&<small className="cell-note">Payment reviewed by {staff.paymentReviewedByName}</small>}
        {staff?.evidenceReviewedByName&&<small className="cell-note">Evidence reviewed by {staff.evidenceReviewedByName}</small>}
        {cashierShiftsEnabled&&staff?.cashierName&&<small className="cell-note">Cashier in charge · {staff.cashierName}</small>}
       </td>
       <td>{money(payment.amountMinor,data.currency)}</td>
      </tr>;
     })}{data.payments.length===0&&<tr><td colSpan={4}>No payment evidence recorded.</td></tr>}</tbody>
    </table></div>
    {data.allocations.length>0&&<>
     <h4>Guest / company / group payment attribution</h4>
     <div className="table-scroll"><table className="settlement-table">
      <thead><tr><th>Payer</th><th>Payment / charge</th><th>Allocated</th></tr></thead>
      <tbody>{data.allocations.map(a=><tr key={a.id}>
       <td>{a.payerKind} · {a.payerReference}</td>
       <td>Payment #{a.paymentId}{a.folioEntryId?' · Night #'+a.folioEntryId:''}</td>
       <td>{money(a.amountMinor,data.currency)}</td>
      </tr>)}</tbody>
     </table></div>
    </>}
    {data.refunds.length>0&&<>
     <h4>Refund requests and external disbursement evidence</h4>
     <div className="table-scroll"><table className="settlement-table">
      <thead><tr><th>Payment / reason</th><th>Review status</th><th>Amount</th></tr></thead>
      <tbody>{data.refunds.map(r=><tr key={r.id}>
       <td>Payment #{r.paymentId} · {r.reason}</td>
       <td>{r.status} · {r.evidenceStatus??'no disbursement proof'}</td>
       <td>{money(r.amountMinor,data.currency)}</td>
      </tr>)}</tbody>
     </table></div>
    </>}
    <div className="settlement-signature">
     <p>{data.signed?'Signed settlement: '+readableDateTime(data.signedAt)+' · Manager #'+data.signedBy:
      (guestBillSettled||routineCashReady)&&!checkoutBlock&&data.status==='checked_in'?'Guest bill reconciled — ready for checkout. Manager signature is not required.':
      guestBillSettled?'Guest payments cover the recorded bill. Finish any outstanding reconciliation checks.':
      'Guest statement is available for review. Resolve outstanding billing items before checkout.'}</p>
     {data.signed&&<p><small>Signed financial snapshot SHA-256: {data.signedSnapshotSha256}</small></p>}
     <small>This is an internal PMS guest-account statement, NOT a BIR tax invoice, bank receipt,
      payment gateway confirmation, or proof that a refund has been disbursed.</small>
    </div>
   </div>
   <div className="desk-tools settlement-controls">
    <button type="button" className="btn-inline"
     disabled={data.signed&&!data.signedSnapshotIntegrity}
     onClick={()=>window.print()}>
     <Printer size={16}/> Print guest statement
    </button>
    {data.signed&&!data.signedSnapshotIntegrity?<p role="alert" className="stay-feedback-error">
     <AlertTriangle size={16}/> Signed statement integrity failed. Printing and checkout are blocked pending independent investigation.
    </p>:data.signed?<p className="night-audit-clean"><CheckCircle2 size={16}/>
     Signed by manager #{data.signedBy}. Financial snapshot integrity confirmed.</p>
     :<p className="desk-muted">Printable guest-account record. Manager sign-off is optional and not required for routine checkout.</p>}
   </div>
   {data.blockers.length>0&&<div className="night-audit-issues" role="status">
    <h4><AlertTriangle size={17}/> What still needs attention before checkout</h4>
    <ul>{data.blockers.map((b,i)=><li key={i}>{b}</li>)}</ul>
   </div>}
   </details>
  );
}
