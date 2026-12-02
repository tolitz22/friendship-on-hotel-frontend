import {useState,type FormEvent} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {getWebsitePromotions,createWebsitePromotion,retireWebsitePromotion,type PromotionInput} from '../api/websitePromotions';
import type {LiveRoomType} from '../api/liveCatalog';
import {addDays,hotelToday} from '../features/reservations/calendarDate';
import {isReportRange} from '../features/reports/reportMath';
import {QueryFeedback} from './QueryFeedback';
import './PublicHotelProfilePanel.css';

const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
type Draft={code:string;name:string;kind:'percent'|'fixed';amount:string;startsOn:string;endsOn:string;minimumNights:string;maxRedemptions:string;roomTypeIds:string[];publicOffer:boolean};
const blank=():Draft=>({code:'',name:'',kind:'percent',amount:'',startsOn:hotelToday(),endsOn:addDays(hotelToday(),30),minimumNights:'1',maxRedemptions:'',roomTypeIds:[],publicOffer:false});
export function WebsitePromotionsPanel({hotelId,roomTypes}:{hotelId:string;roomTypes:LiveRoomType[]}){
 const client=useQueryClient(),key=['website-promotions',hotelId];
 const [from,setFrom]=useState(()=>addDays(hotelToday(),-29)),[to,setTo]=useState(hotelToday);
 const [draft,setDraft]=useState<Draft|null>(null),[retire,setRetire]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 const valid=isReportRange(from,to)&&to<=addDays(from,365);
 const q=useQuery({queryKey:[...key,from,to],queryFn:()=>getWebsitePromotions(hotelId,from,to),enabled:valid,retry:false});
 const save=useMutation({mutationFn:(body:PromotionInput)=>createWebsitePromotion(hotelId,body),onSuccess:async()=>{setDraft(null);setNotice('Promotion created.');await client.invalidateQueries({queryKey:key});}});
 const retirement=useMutation({mutationFn:(id:string)=>retireWebsitePromotion(hotelId,id),onSuccess:async()=>{setRetire(null);setNotice('Promotion retired. Existing checkout claims are preserved.');await client.invalidateQueries({queryKey:key});}});
 const busy=save.isPending||retirement.isPending;
 const change=<K extends keyof Draft>(field:K,value:Draft[K])=>setDraft(current=>current?{...current,[field]:value}:null);
 function submit(e:FormEvent){e.preventDefault();if(!draft||busy)return;
  const value=Math.round(Number(draft.amount)*100);
  if(!Number.isSafeInteger(value)||value<1||(draft.kind==='percent'&&value>9000))return;
  save.mutate({code:draft.code.trim().toUpperCase(),name:draft.name.trim(),kind:draft.kind,value,startsOn:draft.startsOn,endsOn:draft.endsOn,
   minimumNights:Number(draft.minimumNights),maxRedemptions:draft.maxRedemptions?Number(draft.maxRedemptions):null,roomTypeIds:draft.roomTypeIds,publicOffer:draft.publicOffer});
 }
 return <section className="hotel-settings-profile public-profile">
  <div className="hotel-settings-profile-heading"><div><h3>Website promotions</h3><p>Offer exclusive discounts for direct website bookings.</p></div><button type="button" className="btn-primary" disabled={busy||!!draft} onClick={()=>{save.reset();setNotice('');setDraft(blank());}}>Create promotion</button></div>
  {notice&&<p role="status">{notice}</p>}
  {q.data&&!q.data.enabled&&<p className="report-hint">Website redemption is disabled for this property. You can prepare offers before activation.</p>}
  {draft&&<form className="pp-fields" onSubmit={submit}>
   <h3>New promotion</h3><p>Codes and pricing terms are immutable after creation. Retire an offer to stop new redemptions.</p>
   <label>Offer name<input className="wizard-input" required maxLength={100} value={draft.name} onChange={e=>change('name',e.target.value)}/></label>
   <label>Promo code<input className="wizard-input" required pattern="[A-Za-z0-9_-]{3,32}" maxLength={32} value={draft.code} onChange={e=>change('code',e.target.value.toUpperCase())}/></label>
   <label>Discount type<select className="wizard-input" value={draft.kind} onChange={e=>{change('kind',e.target.value==='fixed'?'fixed':'percent');change('amount','');}}><option value="percent">Percentage</option><option value="fixed">Fixed amount per stay (PHP)</option></select></label>
   <label>{draft.kind==='percent'?'Discount (%)':'Discount (PHP)'}<input className="wizard-input" type="number" min=".01" max={draft.kind==='percent'?90:1000000} step=".01" required value={draft.amount} onChange={e=>change('amount',e.target.value)}/></label>
   <label>Booking sales start<input className="wizard-input" type="date" required value={draft.startsOn} onChange={e=>change('startsOn',e.target.value)}/></label>
   <label>Booking sales end<input className="wizard-input" type="date" min={draft.startsOn} required value={draft.endsOn} onChange={e=>change('endsOn',e.target.value)}/></label>
   <label>Minimum stay (nights)<input className="wizard-input" type="number" min="1" max="31" required value={draft.minimumNights} onChange={e=>change('minimumNights',e.target.value)}/></label>
   <label>Maximum redemptions (optional)<input className="wizard-input" type="number" min="1" max="100000" value={draft.maxRedemptions} onChange={e=>change('maxRedemptions',e.target.value)}/></label>
   <fieldset><legend>Eligible room types (none selected = all)</legend>{roomTypes.map(room=><label key={room.id}><input type="checkbox" checked={draft.roomTypeIds.includes(room.id)} onChange={e=>change('roomTypeIds',e.target.checked?[...draft.roomTypeIds,room.id]:draft.roomTypeIds.filter(id=>id!==room.id))}/>{room.name}</label>)}</fieldset>
   <label><input type="checkbox" checked={draft.publicOffer} onChange={e=>change('publicOffer',e.target.checked)}/> Show code on public offers page</label>
   <p>Discounts apply to entered room rates before tax calculation, not security deposits. Live holds reserve capacity; confirmed bookings consume it permanently.</p>
   {save.error&&<p role="alert">{save.error.message}</p>}
   <div><button type="button" className="btn-inline" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button> <button className="btn-primary" disabled={busy} type="submit">{busy?'Saving…':'Save promotion'}</button></div>
  </form>}
  <h3>Promotion performance</h3>
  <div className="report-controls"><div className="report-date-inputs"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><button type="button" className="btn-inline" disabled={!valid||q.isFetching} onClick={()=>void q.refetch()}>Refresh</button></div>
  {!valid?<p role="alert">Choose an inclusive range of up to 366 days.</p>:<QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>}
  {valid&&!q.isError&&q.data&&<>
   <p className="report-hint">Confirmed bookings, cancellations and original discounts use booking creation dates. Posted room revenue uses accounting dates and includes corrections. Capacity used is lifetime, including live holds.</p>
   {q.data.truncated&&<p role="status">Showing the 200 most recent codes.</p>}
   {!q.data.promotions.length?<p>No promotions yet.</p>:<div className="table-scroll"><table>
    <thead><tr><th>Offer</th><th>Discount</th><th>Sales dates</th><th>Capacity</th><th>Confirmed / cancelled</th><th>Original discount</th><th>Original booked value</th><th>Posted room revenue</th><th>Action</th></tr></thead>
    <tbody>{q.data.promotions.map(p=><tr key={p.id}><th scope="row">{p.code}<small className="cell-note">{p.name} · {p.retired?'Retired':p.publicOffer?'Public offer':'Code only'}</small><small className="cell-note">{p.minimumNights} night minimum · {p.roomTypeIds.length?p.roomTypeIds.map(id=>roomTypes.find(r=>r.id===id)?.name??id).join(', '):'All rooms'}</small></th><td>{p.kind==='percent'?p.value/100+'%':money(p.value)+' / stay'}</td><td>{p.startsOn} – {p.endsOn}</td><td>{p.capacityUsed} / {p.maxRedemptions??'Unlimited'}</td><td>{p.confirmedBookings} / {p.cancelledBookings}</td><td>{money(p.originalDiscountMinor)}</td><td>{money(p.originalBookedValueMinor)}</td><td>{money(p.postedRoomRevenueMinor)}</td><td>{!p.retired&&(retire===p.id?<><button type="button" className="btn-inline" disabled={busy} onClick={()=>retirement.mutate(p.id)}>Confirm retire</button><button type="button" className="btn-inline" disabled={busy} onClick={()=>setRetire(null)}>Cancel</button></>:<button type="button" className="btn-inline" disabled={busy} onClick={()=>{retirement.reset();setRetire(p.id);}}>Retire</button>)}</td></tr>)}</tbody>
   </table></div>}
   {retirement.error&&<p role="alert">{retirement.error.message}</p>}
  </>}
 </section>;
}
