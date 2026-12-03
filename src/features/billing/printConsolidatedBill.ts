import type {parseConsolidatedBill} from '../../api/consolidatedBill';
import {formatBillingMoney} from '../../api/billing';
import {statusLabel} from '../../lib/format';

type Bill=ReturnType<typeof parseConsolidatedBill>;

/** Render only text nodes, never interpolate booking data into HTML. */
export function printConsolidatedBill(bill:Bill,propertyName:string){
 if(!bill.complete)throw new Error('Incomplete bills cannot be printed as guest statements.');
 const page=window.open('','_blank','popup,width=850,height=850');
 if(!page)throw new Error('Allow pop-ups to open the printable bill.');
 page.opener=null;
 const doc=page.document;
 doc.title='Guest statement – '+bill.reference;
 const style=doc.createElement('style');
 style.textContent='@page{size:A4;margin:15mm}body{font:14px system-ui,sans-serif;color:#222;max-width:780px;margin:24px auto;padding:0 12px}h1{font-size:23px;margin:0 0 6px}h2{font-size:16px;border-bottom:1px solid #aaa;padding-bottom:6px;margin-top:22px}p{margin:5px 0;line-height:1.5}table{width:100%;border-collapse:collapse;margin:8px 0 16px}td{padding:7px 0;border-bottom:1px solid #ddd;vertical-align:top}td:last-child{text-align:right;font-variant-numeric:tabular-nums;padding-left:16px}tr{break-inside:avoid}.muted{color:#555;font-size:12px}.tools{margin-bottom:20px}@media print{.tools{display:none}body{margin:0;padding:0;max-width:none}}';
 doc.head.append(style);
 doc.body.replaceChildren();
 const add=(tag:string,value:string,parent:HTMLElement=doc.body)=>{const el=doc.createElement(tag);el.textContent=value;parent.append(el);return el;};
 const table=()=>{const t=doc.createElement('table');doc.body.append(t);return t;};
 const line=(t:HTMLTableElement,label:string,value:string)=>{const row=t.insertRow();row.insertCell().textContent=label;row.insertCell().textContent=value;};
 const tools=doc.createElement('div');tools.className='tools';doc.body.append(tools);
 const button=doc.createElement('button');button.textContent='Print / Save as PDF';button.addEventListener('click',()=>page.print());tools.append(button);
 add('h1',propertyName||'Hotel');
 add('h2','Consolidated guest statement');
 add('p',bill.reference+' · '+bill.roomCount+' room(s)');
 add('p','Prepared: '+new Date().toLocaleString()).className='muted';
 for(const room of bill.rooms){
  if(!room.statement||!room.currency||!room.amounts)throw new Error('Room details unavailable.');
  const currency=room.currency;
  add('h2',(room.roomNumber?'Room '+room.roomNumber:room.roomTypeName??'Unassigned room')+' · '+room.reference);
  add('p',room.checkIn+' to '+room.checkOut+' · '+statusLabel(room.status)+(room.isComplimentary?' · Complimentary accommodation':''));
  const t=table();
  for(const c of room.statement.charges)line(t,c.description+(c.stayDate?' · '+c.stayDate:''),formatBillingMoney(c.amountMinor,currency));
  for(const a of room.statement.adjustments)line(t,a.description,formatBillingMoney(a.kind==='credit'?-a.amountMinor:a.amountMinor,currency));
  line(t,'Recorded room total',formatBillingMoney(room.amounts.netRecordedChargesMinor,currency));
 }
 add('h2','Payments and refunds');
 const paymentTable=table();
 const sharedIds=new Set(bill.receipts.flatMap(r=>r.roomPayments.map(p=>p.paymentId)));
 for(const receipt of bill.receipts){
  line(paymentTable,receipt.reference+' · '+statusLabel(receipt.method)+' (original collection)',formatBillingMoney(receipt.amountMinor,receipt.currency));
  for(const part of receipt.roomPayments){
   const room=bill.rooms.find(r=>r.bookingId===part.bookingId);
   const payment=room?.statement?.payments.find(p=>p.id===part.paymentId);
   line(paymentTable,'Allocation: '+(room?.roomNumber?'Room '+room.roomNumber:room?.reference??part.bookingId)+' · '+statusLabel(payment?.status??'requires_review'),formatBillingMoney(part.amountMinor,receipt.currency));
  }
 }
 for(const room of bill.rooms){
  if(!room.statement||!room.currency)continue;
  for(const payment of room.statement.payments.filter(p=>!sharedIds.has(p.id)))line(paymentTable,room.reference+' · '+statusLabel(payment.method)+' · '+statusLabel(payment.status),formatBillingMoney(payment.amountMinor,room.currency));
  for(const refund of room.statement.refunds)line(paymentTable,room.reference+' · Refund '+statusLabel(refund.status)+' · '+statusLabel(refund.evidenceStatus??'not_verified'),formatBillingMoney(refund.amountMinor,room.currency));
 }
 for(const total of bill.currencies){
  add('h2','Account summary · '+total.currency);
  const t=table();
  line(t,'Recorded charges',formatBillingMoney(total.netRecordedChargesMinor,total.currency));
  line(t,'Staff-confirmed payments',formatBillingMoney(total.staffConfirmedPaymentsMinor,total.currency));
  line(t,'Pending payment review',formatBillingMoney(total.pendingReviewPaymentsMinor,total.currency));
  line(t,'Verified refunds',formatBillingMoney(total.verifiedRefundsMinor,total.currency));
  line(t,'Verified unallocated funds',formatBillingMoney(total.unallocatedVerifiedDepositsMinor,total.currency));
  line(t,'Outstanding recorded charges',formatBillingMoney(total.outstandingRecordedChargesMinor,total.currency));
 }
 add('p','Account statement only. Not a tax invoice, official receipt, or independent financial settlement. Payment allocations are not additional collections.').className='muted';
 page.focus();
}
