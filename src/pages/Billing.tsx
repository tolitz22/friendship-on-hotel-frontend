import { billingAccess } from '../features/billing/billingAccess';
import { BillingAccountDirectory } from '../features/billing/components/BillingAccountDirectory';
import {cashierShiftsEnabled} from '../lib/cashierFeature';
import {useEffect,useState} from 'react';
import {Link,useNavigate,useSearch} from '@tanstack/react-router';
import {
 ArrowRight,Banknote,ClipboardList,Info,Search,
} from 'lucide-react';
import {useHotelAuth} from '../components/AuthProvider';
import {useFolios} from '../api/queries';
import {dataMode} from '../api';
import {useConsolidatedBillingAccounts,useBillingReservationFallback} from '../api/billing';
import {DemoNotice,Heading,Panel,Status} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {SettlementPanel} from '../components/SettlementPanel';
import {ConsolidatedBillModal} from '../components/ConsolidatedBillModal';
import {currency,statusLabel} from '../lib/format';

function LiveBilling(){
 const {booking:requestedBooking,payment:requestedPayment,action:requestedAction,hotel:originHotel}=useSearch({from:'/billing'});
 const navigate=useNavigate();
 const {hotelId,user}=useHotelAuth();
 const canRead=billingAccess(user?.hotels.find(h=>h.id===hotelId)).read;
 const [page,setPage]=useState(1);
 const [roomAccount,setRoomAccount]=useState<{hotelId:string;bookingId:string}|null>(null);
 const [search,setSearch]=useState('');
 const [debounced,setDebounced]=useState('');
 useEffect(()=>{
  const timer=window.setTimeout(()=>{setDebounced(search.trim());setPage(1);},300);
  return ()=>window.clearTimeout(timer);
 },[search]);
 useEffect(()=>{setPage(1);setSearch('');setDebounced('');},[hotelId]);
 const folios=useConsolidatedBillingAccounts(page,debounced,canRead);
 const fallback=useBillingReservationFallback(canRead&&folios.isError,page,debounced);
 const selectedId=requestedBooking??null;
 const explicitRoomAction=!!requestedAction||!!requestedPayment;
 const showRoomAccount=!!selectedId&&(explicitRoomAction||(roomAccount?.hotelId===hotelId&&roomAccount?.bookingId===selectedId));
 const modalId=selectedId&&!showRoomAccount?selectedId:null;
 const select=(booking:string)=>{setRoomAccount(null);void navigate({to:'/billing',search:{booking}});};
 const clear=()=>{setRoomAccount(null);void navigate({to:'/billing',search:{}});};
 const openRoomAccount=(booking:string)=>{if(!hotelId)return;setRoomAccount({hotelId,bookingId:booking});void navigate({to:'/billing',search:{booking}});};
 if(originHotel&&originHotel!==hotelId)return <Panel title="Select the original property">
  <p role="alert">This billing link is for a different hotel. Select the original hotel before opening the guest folio.</p>
 </Panel>;
 if(!hotelId||!canRead)return <>
  <Heading title="Guest billing" description="Hotel billing is available to authorized reception and finance staff."/>
  <Panel title="Access required"><p>Select an authorized hotel and sign in with a billing-enabled staff account.</p></Panel>
 </>;
 return <div className="billing-workspace">
  {!showRoomAccount&&<div className="billing-header">
   <div><span className="rr-eyebrow">GUEST ACCOUNTS · CASHIERING</span>
    <Heading title="Guest billing" description="Find a guest, review their bill, and manage payments or checkout statements."/></div>
   <div className="billing-header-actions">
    {cashierShiftsEnabled&&<Link to="/cashier-shifts" className="rr-secondary-action"><Banknote size={16}/> Cashier shifts</Link>}
    <Link to="/reservations" className="rr-secondary-action"><ClipboardList size={16}/> Bookings</Link>
   </div>
  </div>}
  {!showRoomAccount&&<div className="billing-guidance"><Info size={18}/><p>Review existing payment records before collecting again. A recorded payment is not automatically independently verified.</p></div>}

  {!showRoomAccount&&<BillingAccountDirectory folios={folios} fallback={fallback} search={search} debounced={debounced} page={page} setSearch={setSearch} setDebounced={setDebounced} setPage={setPage} select={select}/>}
  {selectedId&&showRoomAccount?<section className="billing-selected" aria-label="Selected guest folio">
   <div className="billing-selected-compact-nav">
    <button type="button" className="btn-inline" onClick={clear}>
     <ArrowRight size={15} style={{transform:'rotate(180deg)'}}/> Guest accounts
    </button>
    <span>Guest billing</span>
    {cashierShiftsEnabled&&<Link to="/cashier-shifts" search={{booking:selectedId,hotel:hotelId??undefined,action:requestedAction==='checkout'?'checkout':undefined}}
     className="btn-inline">Cashier shifts <ArrowRight size={14}/></Link>}
   </div>
   <p className="billing-guidance">Room account · payment actions apply only to this room. Use the consolidated guest bill to collect payments across linked rooms.</p>
   <SettlementPanel key={hotelId+'-'+selectedId} bookingId={selectedId} requestedAction={requestedAction} requestedPayment={requestedPayment}/>
  </section>:null}
  {modalId&&<ConsolidatedBillModal key={hotelId+':'+modalId} hotelId={hotelId} bookingId={modalId} onClose={clear} onRoomAccount={openRoomAccount}/>}
 </div>;
}
function DemoBilling(){
 const [search,setSearch]=useState('');
 const q=useFolios({search,perPage:50});
 return <>
  <DemoNotice/>
  <Heading title="Guest folios · Demo" description="Sample balances only. No actual charges, collections or refunds can be recorded here."/>
  <Panel title="Sample folios" action={<span className="table-count">{q.data?.meta.total??'—'} examples</span>}>
   <div className="table-toolbar"><label className="search-box"><Search size={17}/>
    <input value={search} onChange={e=>setSearch(e.target.value)}
     aria-label="Search sample folios" placeholder="Search sample guest or reference"/></label></div>
   <QueryFeedback loading={q.isPending} error={q.error} empty={q.data?.data.length===0}/>
   {q.data&&q.data.data.length>0&&<div className="table-scroll"><table><thead><tr>
    <th>Reservation</th><th>Guest</th><th>Charges</th><th>Payments</th><th>Balance</th><th>Status</th>
   </tr></thead><tbody>{q.data.data.map(f=><tr key={f.id}>
    <td>{f.reservationReference}</td><td>{f.guestName}</td><td>{currency(f.totalCharges)}</td>
    <td>{currency(f.totalPayments)}
     {f.samplePayment&&<details><summary>{f.samplePayment.method} · payment staff</summary>
      <span className="cell-note">Recorded by {f.samplePayment.recordedBy}</span>
      <span className="cell-note">Reviewed by {f.samplePayment.reviewedBy}</span>
     </details>}
    </td><td>{currency(f.balance)}</td>
    <td><Status value={statusLabel(f.status)}/></td>
   </tr>)}</tbody></table></div>}
  </Panel>
 </>;
}
export function Billing(){
 return dataMode==='api'?<LiveBilling/>:<DemoBilling/>;
}
