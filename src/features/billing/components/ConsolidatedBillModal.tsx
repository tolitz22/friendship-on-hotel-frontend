import {useEffect,useRef,useState} from 'react';
import {X,RefreshCcw,Printer} from 'lucide-react';
import {useConsolidatedBill} from '../../../api/consolidatedBill';
import {formatBillingMoney} from '../../../api/billing';
import {statusLabel,readableDate} from '../../../lib/format';
import {QueryFeedback} from '../../../components/QueryFeedback';
import './ConsolidatedBillModal.css';
import {ConsolidatedPaymentForm} from './ConsolidatedPaymentForm';
import {printConsolidatedBill} from '../printConsolidatedBill';
import {useHotelAuth} from '../../../components/AuthProvider';

export function ConsolidatedBillModal({hotelId,bookingId,onClose,onRoomAccount}:{hotelId:string;bookingId:string;onClose:()=>void;onRoomAccount:(id:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState<'charges'|'payments'|'deposits'>('charges');
 const [collect,setCollect]=useState(false);
 const [printError,setPrintError]=useState('');
 const {user}=useHotelAuth();
 const canCollect=!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('finance.collect')===true));
 const propertyName=user?.hotels.find(h=>h.id===hotelId)?.name??'Hotel';
 const [busy,setBusy]=useState(false);
 const q=useConsolidatedBill(hotelId,bookingId);
 const bill=q.isError?undefined:q.data;
 const consolidatedIds=new Set(bill?.receipts.flatMap(receipt=>receipt.roomPayments.map(p=>p.paymentId))??[]);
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
   {printError&&<p role="alert">{printError}</p>}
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
    {canCollect&&bill.complete&&bill.currencies.length===1&&(collect||bill.currencies[0].outstandingRecordedChargesMinor>0)&&
     (collect?<ConsolidatedPaymentForm hotelId={hotelId} bookingId={bookingId} currency={bill.currencies[0].currency} outstanding={bill.currencies[0].outstandingRecordedChargesMinor} onBusy={setBusy} onRecorded={()=>{setTab('payments');void q.refetch();}}/>:<button type="button" className="btn-primary" onClick={()=>setCollect(true)}>Take payment</button>)}
    <nav className="cb-tabs" aria-label="Bill details">{(['charges','payments','deposits'] as const).map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t==='deposits'?'Deposits & refunds':statusLabel(t)}</button>)}</nav>
    {tab==='payments'&&bill.receipts.length>0&&<section className="cb-room" aria-label="Consolidated receipts">
     <h3>Consolidated receipts</h3>
     {bill.receipts.map(receipt=><article className="cb-receipt" key={receipt.receiptId}>
      <div className="cb-line"><span><strong>{receipt.reference}</strong><small>{statusLabel(receipt.method)} · {receipt.actorName??'Staff name unavailable'} · {receipt.createdAt}</small><small>Original collection · current room payment statuses below</small></span><strong>{formatBillingMoney(receipt.amountMinor,receipt.currency)}</strong></div>
      <details><summary>{receipt.roomPayments.length} room allocation(s)</summary>
       {receipt.roomPayments.map(p=>{
        const room=bill.rooms.find(r=>r.bookingId===p.bookingId);
        const current=room?.statement?.payments.find(item=>item.id===p.paymentId);
        return <div className="cb-line" key={p.paymentId}><span>{room?.roomNumber?'Room '+room.roomNumber:room?.reference??p.bookingId}<small>{statusLabel(current?.status??'requires_review')}</small></span><strong>{formatBillingMoney(p.amountMinor,receipt.currency)}</strong></div>;
       })}
      </details>
     </article>)}
    </section>}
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
       {room.statement.payments.filter(p=>!consolidatedIds.has(p.id)).map(p=><div className="cb-line" key={p.id}><span>{statusLabel(p.method)} · {statusLabel(p.status)}<small>{p.reference??'No reference'} · {p.verificationStatus?statusLabel(p.verificationStatus):'No independent verification'}</small></span><strong>{formatBillingMoney(p.amountMinor,room.currency!)}</strong></div>)}
       {!room.statement.payments.some(p=>!consolidatedIds.has(p.id))&&<p>{room.statement.payments.length?'Included in consolidated receipts above.':'No recorded payments.'}</p>}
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
  <footer className="cb-footer"><button type="button" className="btn-inline" disabled={busy||q.isFetching||!bill?.complete} onClick={()=>{if(!bill)return;setPrintError('');try{printConsolidatedBill(bill,propertyName);}catch(e){setPrintError(e instanceof Error?e.message:'Unable to open print preview.');}}}><Printer size={15}/> Print bill</button><small>Consolidated payment records are not independent settlement evidence.</small><button type="button" className="btn-inline" disabled={q.isFetching||busy} onClick={()=>void q.refetch()}><RefreshCcw size={15}/> Refresh</button><button type="button" className="btn-primary" disabled={busy} onClick={onClose}>Close</button></footer>
 </dialog>;
}
