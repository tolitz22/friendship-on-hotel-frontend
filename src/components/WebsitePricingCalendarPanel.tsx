import {useEffect,useState,type FormEvent} from 'react';
import {useQuery} from '@tanstack/react-query';
import {getPreviewCatalog} from '../api/onlineBookingPreview';
import {getPricingCalendar,type PricingCalendarInput,type PricingCalendarDay} from '../api/websitePricingCalendar';
import {hotelToday,addDays} from '../features/reservations/calendarDate';
import {QueryFeedback} from './QueryFeedback';
import './WebsitePricingCalendarPanel.css';

const monthStart=(value:string)=>value.slice(0,7)+'-01';
const dateLabel=(value:string)=>new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
function shiftMonth(value:string,offset:number){const d=new Date(value+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,10);}
const monthLabel=(value:string)=>new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
type Filters={roomTypeId:string;nights:number;adults:number;children:number;code:string};
export function WebsitePricingCalendarPanel({hotelId}:{hotelId:string}){
 const catalog=useQuery({queryKey:['website-calendar-catalog',hotelId],queryFn:()=>getPreviewCatalog(hotelId),retry:false});
 const zone=catalog.data?.profile.timeZone??'Asia/Manila';
 const today=hotelToday(new Date(),zone);
 const types=catalog.data?.types.filter(r=>r.visible&&r.ratePlanId!==null)??[];
 const [month,setMonth]=useState('');
 const [draft,setDraft]=useState<Filters>({roomTypeId:'',nights:1,adults:2,children:0,code:''});
 const [applied,setApplied]=useState<Filters|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const from=month||monthStart(today),to=addDays(shiftMonth(from,1),-1);
 const roomTypeId=types.some(r=>r.id===draft.roomTypeId)?draft.roomTypeId:types[0]?.id??'';
 useEffect(()=>{if(!applied&&roomTypeId)setApplied({roomTypeId,nights:1,adults:2,children:0,code:''});},[applied,roomTypeId]);
 const filters=applied??{roomTypeId,nights:1,adults:2,children:0,code:''};
 const validType=types.some(r=>r.id===filters.roomTypeId);
 const input:PricingCalendarInput={from,to,roomTypeId:filters.roomTypeId,nights:filters.nights,adults:filters.adults,children:filters.children,...(filters.code?{websitePromoCode:filters.code}:{})};
 const enabled=!!catalog.data&&!catalog.isError&&validType;
 const q=useQuery({queryKey:['website-pricing-calendar',hotelId,input],queryFn:()=>getPricingCalendar(hotelId,input),enabled,retry:false});
 const data=q.isError?undefined:q.data;
 const active=data?.days.find(d=>d.date===selected&&d.available);
 const money=(minor:number|null)=>minor===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:data?.currency??'PHP',maximumFractionDigits:2}).format(minor/100);
 function change<K extends keyof Filters>(key:K,value:Filters[K]){setDraft(d=>({...d,[key]:value}));}
 function search(e:FormEvent){e.preventDefault();setApplied({...draft,roomTypeId,code:draft.code.trim().toUpperCase()});setSelected(null);}
 function navigate(offset:number){setMonth(shiftMonth(from,offset));setSelected(null);}
 const leading=(new Date(from+'T00:00:00Z').getUTCDay()+6)%7;
 const dirty=!!applied&&(roomTypeId!==filters.roomTypeId||draft.nights!==filters.nights||draft.adults!==filters.adults||draft.children!==filters.children||draft.code.trim().toUpperCase()!==filters.code);
 function tile(d:PricingCalendarDay){return <button key={d.date} type="button" className={'wpc-day'+(d.available?'':' wpc-unavailable')+(selected===d.date?' wpc-selected':'')} disabled={!d.available} onClick={()=>setSelected(d.date)} aria-pressed={selected===d.date} aria-label={dateLabel(d.date)+', '+(d.available?money(d.stayTotalMinor)+' total':d.status==='price_unavailable'?'Price unavailable':'Unavailable')}>
  <strong>{Number(d.date.slice(-2))}</strong>
  {d.available?<><span className="wpc-price">{money(d.stayTotalMinor)}</span>{d.promotionApplied&&<small>Offer</small>}</>:<small>{d.status==='price_unavailable'?'No price':'Unavailable'}</small>}
 </button>;}
 return <section className="wpc">
  <div><h3>Website availability &amp; pricing calendar</h3><p>Preview the dates and prices guests would see. No booking or hold is created.</p></div>
  <QueryFeedback loading={catalog.isPending} error={catalog.error} onRetry={()=>void catalog.refetch()}/>
  {!catalog.isPending&&!catalog.isError&&!types.length&&<p>Publish a room listing and map an active website rate before previewing prices.</p>}
  {types.length>0&&<form className="wpc-filters" onSubmit={search}>
   <label>Room type<select value={roomTypeId} onChange={e=>change('roomTypeId',e.target.value)}>{types.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   <label>Stay length<input type="number" min="1" max="31" required value={draft.nights} onChange={e=>change('nights',Number(e.target.value))}/></label>
   <label>Adults<input type="number" min="1" max="65535" required value={draft.adults} onChange={e=>change('adults',Number(e.target.value))}/></label>
   <label>Children<input type="number" min="0" max="65535" required value={draft.children} onChange={e=>change('children',Number(e.target.value))}/></label>
   <label>Promo code (optional)<input value={draft.code} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" onChange={e=>change('code',e.target.value.toUpperCase())}/></label>
   <button className="btn-primary" type="submit">Search calendar</button>
  </form>}
  {dirty&&<p role="status">Search to apply your updated filters.</p>}
  {enabled&&<>
   <div className="wpc-nav"><button className="btn-inline" type="button" disabled={from<=monthStart(today)} onClick={()=>navigate(-1)}>Previous</button><strong>{monthLabel(from)}</strong><button className="btn-inline" type="button" disabled={shiftMonth(from,2)>addDays(today,730)} onClick={()=>navigate(1)}>Next</button><button className="btn-inline" type="button" onClick={()=>{setMonth(monthStart(today));setSelected(null);}}>This month</button></div>
   <QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>
   {data&&<>
    <p>{data.roomName} · {data.nights} {data.nights===1?'night':'nights'} · {data.adults} adults, {data.children} children. Prices show total room charges including tax for each possible arrival.</p>
    {data.promotionRequested&&<p>Offer pricing is shown only where eligible; otherwise the regular price is displayed.</p>}
    <div className="wpc-grid">
     {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d} className="wpc-weekday">{d}</span>)}
     {Array.from({length:leading},(_,i)=><span key={'blank-'+i} aria-hidden="true"/>)}
     {data.days.map(tile)}
    </div>
    {active&&<div className="wpc-detail"><h4>Selected stay</h4><p>{dateLabel(active.date)} – {dateLabel(active.checkOut)} · {data.nights} nights</p><dl><div><dt>First night</dt><dd>{money(active.firstNightMinor)}</dd></div>{active.promotionApplied&&<div><dt>Regular stay total</dt><dd>{money(active.regularStayTotalMinor)}</dd></div>}<div><dt>Estimated stay total</dt><dd>{money(active.stayTotalMinor)}</dd></div></dl></div>}
    <p>Room charges exclude security deposits and other fees. A new quote and checkout hold are required to book. Hotel time: {data.timeZone}.</p>
   </>}
  </>}
 </section>;
}
