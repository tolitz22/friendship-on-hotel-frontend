import {useState,type FormEvent} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {defaultRestrictions,getWebsiteInventory,saveWebsiteInventory,restrictionRules,type RestrictionRules,type RestrictionUpdate,type WebsiteInventoryDay} from '../api/websiteInventory';
import type {LiveRoomType} from '../api/liveCatalog';
import {addDays,hotelToday} from '../features/reservations/calendarDate';
import {QueryFeedback} from './QueryFeedback';
import './WebsiteInventoryPanel.css';

const dateLabel=(date:string)=>new Intl.DateTimeFormat('en-PH',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const dateNumber=(date:string)=>Number(date.slice(-2));
type Edit={from:string;to:string;rules:RestrictionRules;revisions:Record<string,number>};
function flags(day:WebsiteInventoryDay){
 return [day.stopSell?'Stop sell':null,day.closedArrival?'No arrival':null,day.closedDeparture?'No departure':null,day.minNights!==null?'Min '+day.minNights+'N':null,day.maxNights!==null?'Max '+day.maxNights+'N':null,day.sameDayCutoff?'Cutoff '+day.sameDayCutoff:null].filter(Boolean);
}
export function WebsiteInventoryPanel({hotelId,roomTypes,roomsLoading}:{hotelId:string;roomTypes:LiveRoomType[];roomsLoading:boolean}){
 const client=useQueryClient();
 const [chosen,setChosen]=useState(''),[from,setFrom]=useState(hotelToday),[span,setSpan]=useState(14);
 const [edit,setEdit]=useState<Edit|null>(null),[notice,setNotice]=useState('');
 const typeId=roomTypes.some(r=>r.id===chosen)?chosen:roomTypes[0]?.id??'';
 const to=addDays(from,span-1);
 const key=['website-inventory',hotelId,typeId];
 const q=useQuery({queryKey:[...key,from,to],queryFn:()=>getWebsiteInventory(hotelId,typeId,from,to),enabled:!!typeId&&!!from,retry:false});
 const data=q.isError?undefined:q.data;
 const save=useMutation({mutationFn:(body:RestrictionUpdate)=>saveWebsiteInventory(hotelId,typeId,body),
  onSuccess:async()=>{setEdit(null);setNotice('Website restrictions saved. Existing holds and bookings are unchanged.');await client.invalidateQueries({queryKey:key});},
  onError:()=>{void client.invalidateQueries({queryKey:key});}});
 function open(day?:WebsiteInventoryDay){
  if(!data)return;
  save.reset();setNotice('');
  setEdit({from:day?.date??from,to:day?.date??to,rules:day?restrictionRules.parse(day):{...defaultRestrictions},
   revisions:Object.fromEntries(data.days.map(d=>[d.date,d.revision]))});
 }
 function change<K extends keyof RestrictionRules>(field:K,value:RestrictionRules[K]){setEdit(old=>old?{...old,rules:{...old.rules,[field]:value}}:old);}
 const invalid=!!edit&&(edit.from<from||edit.to>to||edit.to<edit.from||(edit.rules.minNights!==null&&edit.rules.maxNights!==null&&edit.rules.minNights>edit.rules.maxNights)||!restrictionRules.safeParse(edit.rules).success);
 function submit(e:FormEvent){e.preventDefault();if(!edit||invalid||save.isPending)return;
  save.mutate({from:edit.from,to:edit.to,rules:edit.rules,expectedRevisions:Object.fromEntries(Object.entries(edit.revisions).filter(([date])=>date>=edit.from&&date<=edit.to))});
 }
 function move(days:number){setEdit(null);setFrom(addDays(from,days));setNotice('');}
 return <section className="website-inventory">
  <div className="wi-heading"><div><h3>Website inventory restrictions</h3><p>Manage online sales without blocking rooms for the front desk.</p></div>
   <button className="btn-primary" type="button" disabled={!data||!!edit||save.isPending} onClick={()=>open()}>Edit date range</button></div>
  <div className="wi-controls">
   <label>Room type<select value={typeId} disabled={!!edit||roomsLoading} onChange={e=>{setChosen(e.target.value);setNotice('');}}>{roomTypes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   <label>Start date<input type="date" value={from} disabled={!!edit} onChange={e=>{if(e.target.value)setFrom(e.target.value);}}/></label>
   <label>Calendar view<select value={span} disabled={!!edit} onChange={e=>setSpan(Number(e.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option><option value={31}>31 days</option></select></label>
   <div className="wi-nav"><button className="btn-inline" type="button" disabled={!!edit} onClick={()=>move(-span)}>Previous</button><button className="btn-inline" type="button" disabled={!!edit} onClick={()=>setFrom(hotelToday())}>Today</button><button className="btn-inline" type="button" disabled={!!edit} onClick={()=>move(span)}>Next</button></div>
  </div>
  {notice&&<p role="status" className="wi-notice">{notice}</p>}
  {roomsLoading?<p>Loading room types…</p>:!typeId?<p>Create a room type before setting website restrictions.</p>:<QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>}
  {data&&<>
   <p className="wi-caption">Select a date to edit its rules. Nightly online availability is separate from arrival, departure and length-of-stay checks.</p>
   <div className="wi-legend"><span>Online available / shared available</span><span className="wi-closed">Closed or sold out</span></div>
   <div className="wi-grid">{data.days.map(day=><button key={day.date} type="button" disabled={!!edit} className={'wi-day'+(day.websiteRemaining===0?' wi-day-closed':'')+(day.overcommitted?' wi-day-warning':'')} onClick={()=>open(day)}>
    <span className="wi-date">{dateLabel(day.date)}</span><strong>{day.websiteRemaining}<small> / {day.remaining}</small></strong>
    <span className="wi-meta">{day.websiteBooked} booked · {day.websiteHeld} held</span>
    <span className="wi-meta">Limit {day.websiteLimit??'—'} · reserve {day.staffReserve}</span>
    {day.overcommitted&&<span className="wi-tag">Overcommitted</span>}
    {flags(day).map(flag=><span key={flag} className="wi-tag">{flag}</span>)}
    <span className="wi-sr">Edit {dateNumber(day.date)}</span>
   </button>)}</div>
  </>}
  {edit&&<form className="wi-editor" onSubmit={submit}>
   <div className="wi-heading"><div><h3>Edit website restrictions</h3><p>Saving replaces all selected dates' website rules. Existing live holds retain their allocated capacity.</p></div><button className="btn-inline" type="button" disabled={save.isPending} onClick={()=>setEdit(old=>old?{...old,rules:{...defaultRestrictions}}:old)}>Reset to defaults</button></div>
   <div className="wi-fields">
    <label>From<input type="date" min={from} max={to} required value={edit.from} onChange={e=>setEdit(old=>old?{...old,from:e.target.value}:old)}/></label>
    <label>To<input type="date" min={edit.from} max={to} required value={edit.to} onChange={e=>setEdit(old=>old?{...old,to:e.target.value}:old)}/></label>
    <label>Maximum website rooms<input type="number" min="0" max="65535" placeholder="Unlimited" value={edit.rules.websiteLimit??''} onChange={e=>change('websiteLimit',e.target.value===''?null:Number(e.target.value))}/></label>
    <label>Rooms reserved for staff<input type="number" min="0" max="65535" required value={edit.rules.staffReserve} onChange={e=>change('staffReserve',Number(e.target.value))}/></label>
    <label>Minimum stay (arrival date)<input type="number" min="1" max="31" placeholder="Default" value={edit.rules.minNights??''} onChange={e=>change('minNights',e.target.value===''?null:Number(e.target.value))}/></label>
    <label>Maximum stay (arrival date)<input type="number" min="1" max="31" placeholder="Default" value={edit.rules.maxNights??''} onChange={e=>change('maxNights',e.target.value===''?null:Number(e.target.value))}/></label>
    <label>Same-day booking cutoff (hotel time)<input type="time" value={edit.rules.sameDayCutoff??''} onChange={e=>change('sameDayCutoff',e.target.value||null)}/></label>
   </div>
   <div className="wi-toggles">
    <label><input type="checkbox" checked={edit.rules.stopSell} onChange={e=>change('stopSell',e.target.checked)}/> Stop sell (no overnight website sales)</label>
    <label><input type="checkbox" checked={edit.rules.closedArrival} onChange={e=>change('closedArrival',e.target.checked)}/> Closed to arrival</label>
    <label><input type="checkbox" checked={edit.rules.closedDeparture} onChange={e=>change('closedDeparture',e.target.checked)}/> Closed to departure</label>
   </div>
   {invalid&&<p role="alert">Check the dates and restriction limits.</p>}
   {save.error&&<p role="alert">{save.error.message} Reopen the editor after refreshing if the calendar has changed.</p>}
   <div className="wi-actions"><button type="button" className="btn-inline" disabled={save.isPending} onClick={()=>setEdit(null)}>Cancel</button><button type="submit" className="btn-primary" disabled={invalid||save.isPending}>{save.isPending?'Saving…':'Save restrictions'}</button></div>
  </form>}
 </section>;
}
