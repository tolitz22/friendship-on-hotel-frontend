import {useEffect,useRef,useState} from 'react';
import {X,RefreshCcw} from 'lucide-react';
import {useConsolidatedBill} from '../api/consolidatedBill';
import {formatBillingMoney} from '../api/billing';
import {statusLabel,readableDate} from '../lib/format';
import {QueryFeedback} from './QueryFeedback';
import './ConsolidatedBillModal.css';
import {ConsolidatedPaymentForm} from './ConsolidatedPaymentForm';

export function ConsolidatedBillModal({hotelId,bookingId,onClose,onRoomAccount}:{hotelId:string;bookingId:string;onClose:()=>void;onRoomAccount:(id:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState<'charges'|'payments'|'deposits'>('charges');
 const [collect,setCollect]=useState(false);
 const [busy,setBusy]=useState(false);
 const q=useConsolidatedBill(hotelId,bookingId);
 const bill=q.isError?undefined:q.data;
 useEffect(()=>{
  const dialog=ref.current,previous=document.activeElement;
  dialog?.showModal();
  return ()=>{dialog?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 return <dialog ref={ref} className="cb-dialog" aria-labelledby="cb-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
  <header className="cb-header"><div><h2 id="cb-title">Guest bill</h2>{bill&&<p>{bill.reference} · {bill.roomCount} {bill.roomCount===1?'room':'rooms'}</p>}</div>
   <button type="button" className="btn-inline" aria-label="Close guest bill" disabled={busy} onClick={onClose}><X size={20}/></button></header>
  <main className="cb-content">
   <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
   {bill&&<>
    {!bill.complete&&<p role="alert">Some room folios are unavailable. Totals are partial and must not be used for collection or checkout.</p>}
    <div className="cb-summary">{bill.currencies.map(c=><section key={c.currency} aria-label={c.currency+' totals'}>
     <h3>{c.currency}</h3><div className="cb-metrics">
      <div><small>Recorded charges</small><strong>{formatBillingMoney(c.netRecordedChargesMinor,c.currency)}</strong></div>
      <div><small>Staff-confirmed payments</small><strong>{formatBillingMoney(c.staffConfirmedPaymentsMinor,c.currency)}</strong></div>
      <div><small>Outstanding recorded charges</small><strong>{bill.complete?formatBillingMoney(c.outstandingRecordedChargesMinor,c.currency):'Review required'}</strong></div>
     </div>
     <small>Pending review: {formatBillingMoney(c.pendingReviewPaymentsMinor,c.currency)} · Verified refunds: {formatBillingMoney(c.verifiedRefundsMinor,c.currency)}</small>
    </section>)}</div>
    <p className="cb-note">{bill.allFoliosSigned?'All room folios have valid signed settlements.':bill.allFoliosFinanciallyClear?'Room folios financially clear; final sign-off is separate.':'Review individual room financial obligations before checkout.'} This is a recorded account summary, not a final tax invoice.</p>
    {bill.complete&&bill.currencies.length===1&&(collect||bill.currencies[0].outstandingRecordedChargesMinor>0)&&
     (collect?<ConsolidatedPaymentForm hotelId={hotelId} bookingId={bookingId} currency={bill.currencies[0].currency} outstanding={bill.currencies[0].outstandingRecordedChargesMinor} onBusy={setBusy} onRecorded={()=>void q.refetch()}/>:<button type="button" className="btn-primary" onClick={()=>setCollect(true)}>Take payment</button>)}
    <nav className="cb-tabs" aria-label="Bill details">{(['charges','payments','deposits'] as const).map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t==='deposits'?'Deposits & refunds':statusLabel(t)}</button>)}</nav>
    {bill.rooms.map(room=><section className="cb-room" key={room.bookingId}>
     <header><div><h3>{room.roomNumber?'Room '+room.roomNumber:room.roomTypeName??'Unassigned room'}</h3><small>{room.reference} · {readableDate(room.checkIn)} – {readableDate(room.checkOut)} · {statusLabel(room.status)}</small>{room.isComplimentary&&<p>Complimentary accommodation</p>}</div>
      {room.statement&&<button type="button" className="btn-inline" disabled={busy||collect} onClick={()=>onRoomAccount(room.bookingId)}>Room account</button>}</header>
     {!room.statement||!room.currency||!room.amounts?<p>Room folio unavailable.</p>:<>
      {tab==='charges'&&<>
       {room.statement.charges.map(c=><div className="cb-line" key={'charge-'+c.id}><span>{c.description}{c.stayDate&&<small>{readableDate(c.stayDate)}</small>}</span><strong>{formatBillingMoney(c.amountMinor,room.currency!)}</strong></div>)}
       {room.statement.adjustments.map(c=><div className="cb-line" key={'adjust-'+c.id}><span>{c.description} · {statusLabel(c.kind)}</span><strong>{formatBillingMoney(c.kind==='credit'?-c.amountMinor:c.amountMinor,room.currency!)}</strong></div>)}
       {!room.statement.charges.length&&!room.statement.adjustments.length&&<p>No recorded charges.</p>}
       <div className="cb-line cb-total"><span>Room total</span><strong>{formatBillingMoney(room.amounts.netRecordedChargesMinor,room.currency)}</strong></div>
      </>}
      {tab==='payments'&&<>
       {room.statement.payments.map(p=><div className="cb-line" key={p.id}><span>{statusLabel(p.method)} · {statusLabel(p.status)}<small>{p.reference??'No reference'} · {p.verificationStatus?statusLabel(p.verificationStatus):'No independent verification'}</small></span><strong>{formatBillingMoney(p.amountMinor,room.currency!)}</strong></div>)}
       {!room.statement.payments.length&&<p>No recorded payments.</p>}
      </>}
      {tab==='deposits'&&<>
       <div className="cb-line"><span>Verified unallocated funds</span><strong>{formatBillingMoney(room.amounts.unallocatedVerifiedDepositsMinor,room.currency)}</strong></div>
       <div className="cb-line"><span>Verified allocations</span><strong>{formatBillingMoney(room.amounts.verifiedAllocatedMinor,room.currency)}</strong></div>
       {room.statement.refunds.map(r=><div className="cb-line" key={r.id}><span>{r.reason}<small>{statusLabel(r.status)} · {r.evidenceStatus?statusLabel(r.evidenceStatus):'Disbursement not verified'}</small></span><strong>{formatBillingMoney(r.amountMinor,room.currency!)}</strong></div>)}
       {!room.statement.refunds.length&&<p>No recorded refund requests.</p>}
      </>}
      {room.statement.blockers.length>0&&<details><summary>Financial review details</summary><ul>{room.statement.blockers.map((b,i)=><li key={i}>{b}</li>)}</ul></details>}
     </>}
    </section>)}
   </>}
  </main>
  <footer className="cb-footer"><small>Consolidated payment records are not independent settlement evidence.</small><button type="button" className="btn-inline" disabled={q.isFetching||busy} onClick={()=>void q.refetch()}><RefreshCcw size={15}/> Refresh</button><button type="button" className="btn-primary" disabled={busy} onClick={onClose}>Close</button></footer>
 </dialog>;
}
