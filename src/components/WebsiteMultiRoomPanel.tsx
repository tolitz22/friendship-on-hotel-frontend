import {MultiRoomGatewayRegistryPanel} from './MultiRoomGatewayRegistryPanel';
import {MultiRoomPaymentPreviewPanel} from './MultiRoomPaymentPreviewPanel';
import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {decideMultiRoom,getMultiRoomCheckouts,type MultiRoomCheckout} from '../api/websiteMultiRoom';
import {QueryFeedback} from './QueryFeedback';
import './WebsiteMultiRoomPanel.css';

const money=(minor:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(minor/100);
const dateLabel=(value:string)=>new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
export function WebsiteMultiRoomPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient(),key=['website-multi-room',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getMultiRoomCheckouts(hotelId),retry:false,refetchInterval:30000});
 const [view,setView]=useState<'requests'|'payment-preview'|'gateway-registry'>('requests');
 const [filter,setFilter]=useState<'pending'|'all'>('pending');
 const [selected,setSelected]=useState<string|null>(null);
 const [decision,setDecision]=useState<'confirm'|'reject'|null>(null);
 const [notice,setNotice]=useState('');
 const mutation=useMutation({mutationFn:(input:{id:string;decision:'confirm'|'reject'})=>decideMultiRoom(hotelId,input.id,input.decision),
  onSuccess:async result=>{setDecision(null);setNotice(result.status==='confirmed'?'All rooms confirmed. Group reference: '+result.groupReference:'Request rejected and all held rooms released.');await client.invalidateQueries({queryKey:key});},
  onError:()=>{void client.invalidateQueries({queryKey:key});}});
 const data=q.isError?undefined:q.data;
 const rows=data?.checkouts.filter(c=>filter==='all'||c.status==='pending')??[];
 const current=data?.checkouts.find(c=>c.id===selected);
 function open(c:MultiRoomCheckout){setSelected(c.id);setDecision(null);mutation.reset();setNotice('');}
 return <section className="wmr">
  <div className="wmr-filters"><button type="button" className="btn-inline" aria-pressed={view==='requests'} onClick={()=>setView('requests')}>Requests</button><button type="button" className="btn-inline" aria-pressed={view==='payment-preview'} onClick={()=>setView('payment-preview')}>Payment preview</button><button type="button" className="btn-inline" aria-pressed={view==='gateway-registry'} onClick={()=>setView('gateway-registry')}>Test payment registry</button></div>
  {view==='gateway-registry'?<MultiRoomGatewayRegistryPanel hotelId={hotelId}/>:view==='payment-preview'?<MultiRoomPaymentPreviewPanel hotelId={hotelId}/>:<>
  <div className="wmr-heading"><div><h3>Multi-room booking requests</h3><p>Review all rooms together. Confirm or reject the entire request.</p></div><button type="button" className="btn-inline" disabled={q.isFetching} onClick={()=>void q.refetch()}>Refresh</button></div>
  <p className="wmr-note">Pilot: manual confirmation, 2–4 rooms, pay at hotel. No online payment is collected. Communicate the group reference to the guest after confirmation.</p>
  {data&&!data.enabled&&<p className="wmr-note">New public multi-room checkouts are disabled for this hotel.</p>}
  <div className="wmr-filters"><button className="btn-inline" type="button" aria-pressed={filter==='pending'} onClick={()=>setFilter('pending')}>Pending ({data?.checkouts.filter(c=>c.status==='pending').length??0})</button><button className="btn-inline" type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All requests</button></div>
  {notice&&<p role="status">{notice}</p>}
  <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
  {data&&!rows.length&&<p>No {filter==='pending'?'pending ':''}multi-room requests.</p>}
  <div className="wmr-list">{rows.map(c=><button type="button" className={'wmr-item'+(c.id===selected?' wmr-selected':'')} key={c.id} onClick={()=>open(c)}>
   <div><strong>{c.guest?c.guest.firstName+' '+c.guest.lastName:c.groupReference??c.rooms.length+' rooms'}</strong><small>{dateLabel(c.checkIn)} – {dateLabel(c.checkOut)}</small></div>
   <div><strong>{money(c.roomTotalMinor)}</strong><small>{c.rooms.length} rooms · {c.status}</small></div>
  </button>)}</div>
  {current&&<div className="wmr-detail">
   <div className="wmr-heading"><div><h4>{current.groupReference??'Checkout details'}</h4><p>{current.status} · {dateLabel(current.checkIn)} – {dateLabel(current.checkOut)}</p></div><button type="button" className="btn-inline" disabled={mutation.isPending} onClick={()=>{setSelected(null);setDecision(null);}}>Close</button></div>
   {current.guest&&<div><strong>{current.guest.firstName} {current.guest.lastName}</strong><p>{current.guest.email} · {current.guest.phone}</p></div>}
   <div className="wmr-lines">{current.rooms.map((r,i)=><div key={i} className="wmr-line"><div><strong>Room {i+1} · {r.roomName}</strong><small>{r.adults} adults, {r.children} children</small>{current.guest&&<small>Lead guest: {i===0?current.guest.firstName+' '+current.guest.lastName:current.guest.occupants[i-1]?.firstName+' '+current.guest.occupants[i-1]?.lastName}</small>}</div><strong>{money(r.roomTotalMinor)}</strong></div>)}</div>
   <dl className="wmr-totals"><div><dt>Room charges (incl. tax)</dt><dd>{money(current.roomTotalMinor)}</dd></div><div><dt>Security deposits</dt><dd>{money(current.securityDepositMinor)}</dd></div><div><dt>Advance collected</dt><dd>{money(0)}</dd></div><div><dt>Due at hotel</dt><dd>{money(current.dueAtHotelMinor)}</dd></div></dl>
   {current.status==='pending'&&<><p>Hold expires: {new Date(current.expiresAt).toLocaleString()}. If the price or availability changed, confirmation is blocked.</p>
    {decision?<div className="wmr-confirm"><strong>{decision==='confirm'?'Confirm every room and create one group reservation?':'Reject this request and release every held room?'}</strong><div><button type="button" className="btn-inline" disabled={mutation.isPending} onClick={()=>setDecision(null)}>Cancel</button><button type="button" className="btn-primary" disabled={mutation.isPending} onClick={()=>mutation.mutate({id:current.id,decision})}>{mutation.isPending?'Saving…':'Confirm action'}</button></div></div>:<div className="wmr-actions"><button type="button" className="btn-inline" onClick={()=>{mutation.reset();setDecision('reject');}}>Reject</button><button type="button" className="btn-primary" disabled={!data?.enabled} onClick={()=>{mutation.reset();setDecision('confirm');}}>Confirm all rooms</button></div>}
   </>}
   {mutation.error&&<p role="alert">{mutation.error.message}</p>}
   {current.groupId&&<p>Group ID: {current.groupId}. Open Group bookings using reference {current.groupReference} for assignments and consolidated billing.</p>}
  </div>}
  </>}
 </section>;
}
