import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Clock,RefreshCw,Lock} from 'lucide-react';
import {getOnlineBookingHolds,type OnlineBookingHold} from '../api/onlineBookingHolds';
import type {LiveRoomType} from '../api/liveCatalog';
import './PublicHotelProfilePanel.css';
import './OnlineBookingHoldsPanel.css';

const names:Record<OnlineBookingHold['status'],string>={held:'Active',expired:'Expired',released:'Released',converted:'Converted'};
export function OnlineBookingHoldsPanel({hotelId,roomTypes}:{hotelId:string;roomTypes:LiveRoomType[]}){
 const [filter,setFilter]=useState<'active'|'all'>('active');
 const query=useQuery({queryKey:['online-booking-holds',hotelId],queryFn:()=>getOnlineBookingHolds(hotelId),retry:false,refetchInterval:30000});
 const all=query.data?.holds??[];
 const active=all.filter(h=>h.inventoryHeld);
 const displayed=filter==='active'?active:all;
 const roomName=(id:string)=>roomTypes.find(r=>r.id===id)?.name??'Room type';
 return <section className="hotel-settings-profile public-profile oh-panel">
  <div className="hotel-settings-profile-heading"><div><h3><Clock size={19}/> Online inventory holds</h3><p>Review temporary inventory reserved during website checkout.</p></div><button type="button" className="btn-inline" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={16}/> Refresh</button></div>
  <div className="pp-status"><strong><Lock size={16}/> Pilot only</strong><p>A hold reserves one room for the selected nights. It is not a booking or a payment. Expired holds stop consuming inventory automatically.</p></div>
  <div className="oh-toolbar"><div><strong>{active.length}</strong><small>Active holds among recent records</small></div><div className="hs-tabs" aria-label="Hold filter"><button type="button" aria-pressed={filter==='active'} onClick={()=>setFilter('active')}>Active</button><button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>History</button></div></div>
  {query.isPending&&<p role="status">Loading holds…</p>}
  {query.isError&&<p role="alert" className="auth-error">{query.error.message}</p>}
  {query.isSuccess&&displayed.length===0&&<p className="oh-empty">{filter==='active'?'No active website holds.':'No website hold history yet.'}</p>}
  {displayed.length>0&&<div className="oh-list">{displayed.map(h=><article key={h.id} className="oh-row"><div><strong>{roomName(h.roomTypeId)}</strong><small>{h.checkIn} → {h.checkOut}</small><small>Expires {new Date(h.expiresAt).toLocaleString('en-PH')}</small></div><div><span className={'oh-status oh-'+h.status}>{names[h.status]}</span><small>Ref {h.id.slice(0,8)}</small></div></article>)}</div>}
  <small className="oh-footer">Latest 100 records · Refreshes every 30 seconds · Expiry shown in your device's local time.</small>
 </section>;
}
