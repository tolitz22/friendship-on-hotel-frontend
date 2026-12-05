import { Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowRight, FileText, RefreshCcw, Search, X } from 'lucide-react';
import { formatBillingMoney } from '../../../api/billing';
import type { useConsolidatedBillingAccounts, useBillingReservationFallback } from '../../../api/billing';
import { QueryFeedback } from '../../../components/QueryFeedback';
import { statusLabel, readableDate } from '../../../lib/format';

type Props = {
  folios: ReturnType<typeof useConsolidatedBillingAccounts>;
  fallback: ReturnType<typeof useBillingReservationFallback>;
  search: string;
  debounced: string;
  page: number;
  setSearch: (value: string) => void;
  setDebounced: (value: string) => void;
  setPage: (value: number | ((page: number) => number)) => void;
  select: (booking: string) => void;
};

export function BillingAccountDirectory({folios, fallback, search, debounced, page, setSearch, setDebounced, setPage, select}: Props) {
  const loadingSearch=debounced!==search.trim();
  const foliosReady=folios.isSuccess&&!folios.isFetching;
  const directId=/^[1-9]\d*$/.test(search.trim())?search.trim():null;
  return (
    <section className="billing-index" aria-label="Guest folio directory">
   <div className="billing-section-heading">
    <div><span className="rr-eyebrow">GUEST ACCOUNTS</span><h3>Who would you like to bill?</h3>
     <p>Search by guest name or reservation reference, then select the guest account.</p></div>
    <button type="button" className="rr-secondary-action" disabled={folios.isFetching}
     onClick={()=>void folios.refetch()}><RefreshCcw size={15}/>{folios.isFetching?'Refreshing…':'Refresh list'}</button>
   </div>
   <div className="billing-directory-controls billing-primary-search">
    <label className="billing-list-search"><Search size={19}/>
     <input type="search" value={search} aria-label="Search folios" autoFocus
      placeholder="Search guest name, booking reference, or number"
      onChange={e=>setSearch(e.target.value)}/>
    </label>
    {directId&&<button type="button" className="btn-primary" onClick={()=>select(directId)}>
     Open booking #{directId} <ArrowRight size={16}/></button>}
    {search&&!directId&&<button type="button" className="btn-inline" onClick={()=>{setSearch('');setDebounced('');setPage(1);}}>
     <X size={15}/> Clear</button>}
    <span className="billing-count" role="status">{loadingSearch?'Searching…':folios.isFetching?'Refreshing current prices…':foliosReady
     ?folios.data.meta.total+' guest accounts found':folios.isError?'Account list unavailable':'Loading accounts…'}</span>
   </div>
   {(folios.isPending||folios.isFetching)&&!loadingSearch&&<QueryFeedback loading error={null}/>}
   {folios.isError&&!loadingSearch&&<div className="billing-recovery" role="alert">
    <div className="billing-recovery-head"><AlertTriangle size={20}/>
     <div><strong>Guest account list is unavailable</strong>
      <p>Your accounts couldn't be loaded right now. You can still find bookings below or open a booking by its number above.</p></div>
    </div>
    <button type="button" className="rr-secondary-action" onClick={()=>void folios.refetch()}>
     <RefreshCcw size={16}/> Retry account list</button>
    {fallback.isPending&&<p className="billing-fallback-status">Looking for available reservations…</p>}
    {fallback.isSuccess&&<div className="billing-recovery-bookings">
     <h4>Find a reservation instead</h4>
     <p>These are reservation records, not bills. Open one to check whether it has a recorded folio.</p>
     {fallback.data.data.map(record=><div className="billing-fallback-booking" key={record.id}>
      <div><strong>{record.guestName?.trim()||record.reference}</strong>
       <small>{record.reference} · {readableDate(record.checkIn)} – {readableDate(record.checkOut)}</small></div>
      <button type="button" className="btn-inline" onClick={()=>select(record.id)}>Check bill <ArrowRight size={15}/></button>
     </div>)}
     {fallback.data.data.length===0&&<p>No matching reservations. Try another name or booking reference.</p>}
    </div>}
    {fallback.isError&&<p>Reservation search is also unavailable. Try again or contact the hotel administrator.</p>}
   </div>}
   {foliosReady&&!loadingSearch&&folios.data.data.length===0&&
    <div className="billing-quiet-empty"><Search size={23}/><strong>No matching guest accounts</strong>
     <p>{debounced?'Try a different name or reference.':'There are no priced guest folios recorded yet.'}</p>
     <Link to="/reservations">View reservations <ArrowRight size={15}/></Link>
    </div>}
   {foliosReady&&!loadingSearch&&folios.data.data.length>0&&<>
    <div className="billing-list-labels"><span>Guest & stay</span><span>Recorded charges</span><span>Staff-reviewed payments</span><span>Outstanding (not final)</span><span>Action</span></div>
    <div className="billing-folio-list">
     {folios.data.data.map(folio=>{
      const pending=folio.currencies.some(amount=>amount.pendingReviewPaymentsMinor>0);
      const settlementLabel=!folio.complete?'Incomplete account · review required'
       :folio.signed?'Signed accounts'
       :folio.guestBillSettled?'Settled · payment reviewed'
       :pending?'Under review':'Open guest bill';
      return <article className="billing-folio-row" key={folio.bookingId}>
       <div className="billing-folio-identity"><span className="billing-folio-icon"><FileText size={18}/></span>
        <div><strong>{folio.guestName?.trim()||'Guest name unavailable'}</strong>
         <small>{folio.reference} · {readableDate(folio.checkIn)} to {readableDate(folio.checkOut)}</small>
         <span className="billing-stay-status">{folio.roomCount} {folio.roomCount===1?'room':'rooms'} · {statusLabel(folio.status)}</span></div>
       </div>
       <div className="billing-folio-amount"><small>Charges{!folio.complete?' · recorded rooms only':''}</small>
        {folio.currencies.map(amount=><strong key={amount.currency}>{formatBillingMoney(amount.netRecordedChargesMinor,amount.currency)}</strong>)}
        {folio.currencies.length===0&&<strong>Unavailable</strong>}</div>
       <div className="billing-folio-amount"><small>Reviewed payments</small>
        {folio.currencies.map(amount=><strong key={amount.currency}>{formatBillingMoney(amount.staffConfirmedPaymentsMinor,amount.currency)}</strong>)}
        {pending&&<span className="billing-pending">Payment evidence awaiting review</span>}</div>
       <div className="billing-folio-amount billing-folio-difference"><small>{folio.guestBillSettled?'Guest balance':'Outstanding · provisional'}</small>
        {folio.complete?folio.currencies.map(amount=><strong key={amount.currency}>{formatBillingMoney(amount.outstandingMinor,amount.currency)}</strong>):<strong>Review required</strong>}
        <span className="billing-provisional">{settlementLabel}</span>
       </div>
       <Link to="/billing" search={{booking:folio.bookingId}} className="billing-open-link"
        aria-label={'Open folio for booking '+folio.reference}>View bill <ArrowRight size={15}/></Link>
      </article>;
     })}
    </div>
    {folios.data.meta.totalPages>1&&<div className="billing-pagination">
     <span>Page {folios.data.meta.page} of {folios.data.meta.totalPages}</span>
     <div><button type="button" className="btn-inline" disabled={page<=1} onClick={()=>setPage(v=>Math.max(1,v-1))}>Previous</button>
      <button type="button" className="btn-inline" disabled={page>=folios.data.meta.totalPages} onClick={()=>setPage(v=>v+1)}>Next</button></div>
    </div>}
   </>}
  </section>
  );
}
