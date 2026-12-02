import {useState,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Inbox,RefreshCw,Check,X} from 'lucide-react';
import {getOnlineBookingRequests,decideOnlineBookingRequest,type OnlineBookingRequest} from '../api/onlineBookingRequests';
import type {LiveRoomType} from '../api/liveCatalog';
import './PublicHotelProfilePanel.css';
import './OnlineBookingHoldsPanel.css';
import './OnlineBookingRequestsPanel.css';

const key=(hotelId:string)=>['online-booking-requests',hotelId];
const names:Record<OnlineBookingRequest['status'],string>={pending:'Awaiting review',confirmed:'Confirmed',rejected:'Rejected',expired:'Expired',released:'Released'};
export function OnlineBookingRequestsPanel({hotelId,roomTypes,requestId}:{requestId?:string;hotelId:string;roomTypes:LiveRoomType[]}){
 const client=useQueryClient();
 const query=useQuery({queryKey:key(hotelId),queryFn:()=>getOnlineBookingRequests(hotelId),retry:false,refetchInterval:15000,staleTime:0});
 const [filter,setFilter]=useState<'pending'|'all'>(requestId?'all':'pending');
 const [decision,setDecision]=useState<{request:OnlineBookingRequest;action:'confirm'|'reject'}|null>(null);
 const [busy,setBusy]=useState(false);const running=useRef(false);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const rows=query.data??[];const pending=rows.filter(r=>r.status==='pending');const displayed=[...(filter==='pending'?pending:rows)].sort((a,b)=>Number(b.holdId===requestId)-Number(a.holdId===requestId));
 const name=(id:string)=>roomTypes.find(r=>r.id===id)?.name??'Room type';
 const money=(r:OnlineBookingRequest)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:r.currency}).format(r.roomTotalMinor/100);
 async function apply(){
  if(!decision||running.current)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{const result=await decideOnlineBookingRequest(hotelId,decision.request.holdId,decision.action);
   setDecision(null);setNotice(result.reference?'Confirmed '+result.reference+'. Find it in Bookings.':'Request rejected and inventory released.');
   await Promise.all([client.invalidateQueries({queryKey:key(hotelId)}),client.invalidateQueries({queryKey:['online-booking-holds',hotelId]}),client.invalidateQueries({queryKey:['online-booking-preview',hotelId]}),client.invalidateQueries({queryKey:['online-booking-request-summary',hotelId]}),client.invalidateQueries({queryKey:['live','front-desk','manifest',hotelId,'notifications']})]);
  }catch(e){setError(e instanceof Error?e.message:'Unable to resolve request.');await query.refetch();}
  finally{running.current=false;setBusy(false);}
 }
 return <section className="hotel-settings-profile public-profile obr-panel">
  <div className="hotel-settings-profile-heading"><div><h3><Inbox size={19}/> Website booking requests</h3><p>Confirm or reject pay-at-hotel requests before the hold expires.</p></div><button type="button" className="btn-inline" disabled={query.isFetching||busy} onClick={()=>void query.refetch()}><RefreshCw size={16}/> Refresh</button></div>
  <div className="pp-status"><strong>Pending requests are not confirmed bookings</strong><p>Confirmation uses current inventory, reviewed rates and tax controls. Online prepaid bookings are not available yet.</p></div>
  <div className="oh-toolbar"><div><strong>{pending.length}</strong><small>Pending among recent requests</small></div><div className="hs-tabs"><button type="button" aria-pressed={filter==='pending'} onClick={()=>setFilter('pending')}>Pending</button><button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>History</button></div></div>
  {query.isPending&&<p role="status">Loading requests…</p>}{query.isError&&<p role="alert" className="auth-error">{query.error.message}</p>}
  {query.isSuccess&&displayed.length===0&&<p className="oh-empty">{filter==='pending'?'No pending booking requests.':'No website booking history.'}</p>}
  {requestId&&query.isSuccess&&!rows.some(r=>r.holdId===requestId)&&<p role="status">The linked request is no longer in the recent request list.</p>}
  {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="auth-error">{error}</p>}
  {decision&&<div className="obr-decision" role="group" aria-label="Confirm decision"><strong>{decision.action==='confirm'?'Confirm reservation?':'Reject request?'}</strong><p>{name(decision.request.roomTypeId)} · {decision.request.checkIn} → {decision.request.checkOut} · {money(decision.request)}</p><small>{decision.action==='confirm'?'Creates an actual reservation and folio; no payment is recorded.':'Releases the temporary room hold.'}</small><div><button type="button" className="btn-inline" disabled={busy} onClick={()=>setDecision(null)}>Cancel</button><button type="button" className="btn-primary" disabled={busy} onClick={()=>void apply()}>{busy?'Processing…':decision.action==='confirm'?'Confirm booking':'Reject request'}</button></div></div>}
  <div className="oh-list">{displayed.map(r=><article key={r.holdId} className="obr-row" aria-label={r.holdId===requestId?'Linked website booking request':undefined} style={r.holdId===requestId?{outline:'2px solid currentColor',outlineOffset:2}:undefined}>
   {r.holdId===requestId&&<small>Linked request</small>}<div className="obr-heading"><div><strong>{r.guest?r.guest.firstName+' '+r.guest.lastName:name(r.roomTypeId)}</strong><small>{name(r.roomTypeId)} · {r.checkIn} → {r.checkOut}</small></div><span className="oh-status">{names[r.status]}</span></div>
   {r.guest&&<div className="obr-contact"><small>{r.guest.email}</small><small>{r.guest.phone}</small><small>Unverified contact details</small></div>}
   <div className="obr-heading"><div><strong>{money(r)}</strong><small>{r.status==='pending'?'Hold expires '+new Date(r.expiresAt).toLocaleString('en-PH'):r.reference??'No confirmed reservation'}</small></div>
   {r.status==='pending'&&<div className="obr-actions"><button className="btn-inline" type="button" disabled={busy||!!decision} onClick={()=>setDecision({request:r,action:'reject'})}><X size={15}/> Reject</button><button className="btn-primary" type="button" disabled={busy||!!decision} onClick={()=>setDecision({request:r,action:'confirm'})}><Check size={15}/> Review & confirm</button></div>}</div>
  </article>)}</div>
  <small className="oh-footer">Latest 100 requests · Refreshes every 15 seconds · Expiry in device local time.</small>
 </section>;
}
