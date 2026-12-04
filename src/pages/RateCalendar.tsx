import {displayRatePlanOption} from '../lib/ratePlanLabels';
import {useEffect,useState,type FormEvent} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {CalendarDays,ChevronLeft,ChevronRight,RefreshCw,SlidersHorizontal,Info,MousePointer2,Pencil,LockKeyhole,X} from 'lucide-react';
import {useLiveProperty} from '../api/liveCatalogQueries';
import {hotelToday} from '../features/reservations/calendarDate';
import {Link} from '@tanstack/react-router';
import {useHotelAuth} from '../components/AuthProvider';
import {Heading,Panel} from '../components/ui';
import {QueryFeedback} from '../components/QueryFeedback';
import {useLiveAvailability,useLiveRatePlans,useLiveRoomTypes} from '../api/liveReservations';
import {getJson,requestJson} from '../api/http';
import {SeasonalRateManager} from '../components/SeasonalRateManager';
import {RateBookingPolicyManager} from '../components/RateBookingPolicyManager';
import './RateCalendar.css';

type Night={date:string;amountMinor:number;source:string;ruleId:string|null};
type Quote={nightlyRates:Night[];currency:string;previewOnly:true;appliedToBookings:false};
const sourceLabels:Record<string,string>={base:'Base',weekend:'Weekend',seasonal:'Seasonal',holiday:'Holiday',date_override:'Override'};
const iso=(date:Date)=>date.toISOString().slice(0,10);
const monthStart=(month:string)=>month+'-01';
const shift=(month:string,n:number)=>{const d=new Date(monthStart(month)+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return iso(d).slice(0,7);};
export function RateCalendar(){
 const {hotelId,user}=useHotelAuth();
 const admin=!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const permissions=user?.hotels.find(h=>h.id===hotelId)?.permissions;
 const may=(key:string)=>admin||permissions?.includes(key)===true;
 const allowed=may('rates.calendar')&&may('rates.read')&&may('availability.read');
 return allowed&&hotelId?<><CalendarWorkspace key={hotelId} hotelId={hotelId} admin={admin} canUpdate={may('rates.daily_update')}/>{!admin&&(may('rates.base_update')||may('rates.seasonal_manage'))&&<SeasonalRateManager hotelId={hotelId} canBase={may('rates.base_update')} canSeasonal={may('rates.seasonal_manage')} canDaily={may('rates.daily_update')}/>} {!admin&&may('rates.restrictions_manage')&&<RateBookingPolicyManager hotelId={hotelId}/>}</>:<Heading title="Availability & Rate Calendar" description="Select an authorized hotel manager account to manage availability and rates."/>;
}
function CalendarWorkspace({hotelId,admin,canUpdate}:{hotelId:string;admin:boolean;canUpdate:boolean}){
 const plans=useLiveRatePlans(),types=useLiveRoomTypes(),client=useQueryClient();
 const property=useLiveProperty();
 const today=hotelToday(new Date(),property.data?.data.timeZone??'Asia/Manila');
 const [month,setMonth]=useState(()=>today.slice(0,7));
 const [planId,setPlanId]=useState('');
 const [editorOpen,setEditorOpen]=useState(false);
 const [start,setStart]=useState(''),[end,setEnd]=useState('');
 const [name,setName]=useState(''),[amount,setAmount]=useState(''),[replace,setReplace]=useState(false),[notice,setNotice]=useState('');
 const activePlans=plans.data?.data.filter(p=>p.active)??[];
 useEffect(()=>{if(plans.isSuccess&&!plans.data.data.some(p=>p.id===planId&&p.active)){setPlanId(plans.data.data.find(p=>p.active)?.id??'');setStart('');setEnd('');setReplace(false);}},[plans.data,plans.isSuccess,planId]);
 const plan=activePlans.find(p=>p.id===planId);
 const path='/hotels/'+encodeURIComponent(hotelId)+'/rate-plans/'+encodeURIComponent(planId);
 const key=['rate-calendar',hotelId,planId,month];
 const from=monthStart(month),to=monthStart(shift(month,1));
 const availability=useLiveAvailability(plan&&to>today?{roomTypeId:plan.roomTypeId,checkIn:from<today?today:from,checkOut:to}:null);
 const inventory=availability.isSuccess&&!availability.isError?availability.data.data.nights:[];
 const inventoryByDate=new Map(inventory.map(n=>[n.date,n]));
 const expectedInventoryNights=to>today?(Date.parse(to)-Date.parse(from<today?today:from))/86400000:0;
 const inventoryComplete=expectedInventoryNights>0&&inventory.length===expectedInventoryNights&&inventoryByDate.size===expectedInventoryNights&&inventory.every(n=>n.date>=(from<today?today:from)&&n.date<to);
 const inventoryReady=inventoryComplete&&!availability.isFetching;
 const soldOut=inventory.filter(n=>n.remaining===0).length;
 const calendar=useQuery({queryKey:key,enabled:!!plan,queryFn:async()=>{
  const r=await getJson<{data:Quote}>(path+'/seasonal-preview',{roomTypeId:plan!.roomTypeId,checkIn:from,checkOut:to});
  if(!r.data.previewOnly||r.data.appliedToBookings!==false||r.data.nightlyRates.some(n=>n.date<from||n.date>=to))throw new Error('Unexpected calendar data.');
  return r.data;
 },retry:false});
 const nights=calendar.data?.nightlyRates??[];
 const firstEditable=from<today?today:from;
 const selected=nights.filter(n=>start&&end&&n.date>=firstEditable&&n.date>=start&&n.date<=end);
 const selectionValid=calendar.isSuccess&&!calendar.isFetching&&!!start&&!!end&&start>=firstEditable&&end<to&&end>=start&&selected.length>0&&selected.length===(Date.parse(end)-Date.parse(start))/86400000+1;
 const conflicts=selected.filter(n=>n.source==='date_override');
 const conflictKey=conflicts.map(n=>n.ruleId).join(',');
 useEffect(()=>{setReplace(false);},[conflictKey]);
 const [anchor,setAnchor]=useState<string|null>(null);
 const currentTotal=selected.reduce((sum,n)=>sum+n.amountMinor,0);
 const amountValid=/^\d+(\.\d{1,2})?$/.test(amount)&&Number(amount)<=1000000000;
 const proposedTotal=amountValid?Math.round(Number(amount)*100)*selected.length:null;
 const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:plan?.currency??'PHP',minimumFractionDigits:0,maximumFractionDigits:2}).format(n/100);
 const save=useMutation({mutationFn:()=>requestJson<{data:{nightsUpdated:number}}>(path+'/bulk-overrides',{method:'POST',body:{name:name.trim(),startsOn:start,endsOn:end,nightlyMinor:Math.round(Number(amount)*100),replaceExisting:replace,expectedRuleIds:conflicts.map(n=>n.ruleId)}}),onSuccess:async r=>{setNotice(r.data.nightsUpdated+' nightly overrides saved. Existing bookings are unchanged.');setEditorOpen(false);setStart('');setEnd('');setAnchor(null);setName('');setAmount('');setReplace(false);await Promise.all([client.invalidateQueries({queryKey:['rate-calendar',hotelId,planId]}),client.invalidateQueries({queryKey:['seasonal-rules',hotelId,planId]})]);}});
 const valid=canUpdate&&!!plan&&selectionValid&&!!name.trim()&&/^\d+(\.\d{1,2})?$/.test(amount)&&Number(amount)<=1000000000&&(!conflicts.length||replace)&&conflicts.every(n=>n.ruleId);
 function reset(){setEditorOpen(false);setAnchor(null);setStart('');setEnd('');setName('');setAmount('');setReplace(false);setNotice('');save.reset();}
 function changeMonth(m:string){reset();setMonth(m);}
 function selectNight(date:string){if(!canUpdate||date<today)return;setNotice('');setReplace(false);save.reset();if(anchor===null){setStart(date);setEnd(date);setAnchor(date);}else{setStart(date<anchor?date:anchor);setEnd(date<anchor?anchor:date);setAnchor(null);}}
 function submit(e:FormEvent){e.preventDefault();if(valid&&!save.isPending&&start>=hotelToday(new Date(),property.data?.data.timeZone??'Asia/Manila'))save.mutate();}
 const pad=(new Date(from+'T00:00:00Z').getUTCDay()+6)%7;
 return <div className="rc-page">
  <Heading title="Availability & Rate Calendar" description="See available rooms and manage nightly prices in one place." action={admin?<Link to="/settings" className="btn-inline"><SlidersHorizontal size={16}/> Rate rules & policies</Link>:undefined}/>
  <div className="rc-preview-notice"><Info size={17}/><div><strong>Pricing preview</strong><span>Rate changes are saved but do not affect live booking charges yet.</span></div></div>
  <QueryFeedback loading={plans.isPending||types.isPending} error={plans.error??types.error}/>
  <section className="rc-controls panel" aria-label="Calendar controls">
   <label className="wizard-label">Room type & rate plan<select className="wizard-input" value={planId} disabled={save.isPending} onChange={e=>{reset();setPlanId(e.target.value);}}><option value="">Select rate plan</option>{activePlans.map(p=><option key={p.id} value={p.id}>{displayRatePlanOption(p,types.data?.data??[],plans.data?.data??[])}</option>)}</select></label>
   <div className="rc-month"><button className="btn-inline rc-icon" type="button" disabled={save.isPending} onClick={()=>changeMonth(shift(month,-1))} aria-label="Previous month"><ChevronLeft size={18}/></button><strong>{new Date(from+'T00:00:00Z').toLocaleDateString('en-PH',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><button className="btn-inline rc-icon" type="button" disabled={save.isPending} onClick={()=>changeMonth(shift(month,1))} aria-label="Next month"><ChevronRight size={18}/></button><button className="btn-inline" type="button" disabled={save.isPending} onClick={()=>changeMonth(today.slice(0,7))}>Today</button><button className="btn-inline rc-icon" type="button" disabled={!plan||save.isPending||calendar.isFetching||availability.isFetching} aria-label="Refresh rates and availability" onClick={()=>{setReplace(false);void calendar.refetch();if(to>today)void availability.refetch();}}><RefreshCw size={16}/></button></div>
  </section>
  {plans.isSuccess&&!activePlans.length&&<Panel title="No active rate plans"><p>Configure a room rate plan before managing nightly prices.</p>{admin&&<Link to="/settings" className="btn-inline">Hotel settings</Link>}</Panel>}
  {plan&&<>
   {calendar.isSuccess&&nights.length>0&&<div className="rc-metrics">
    <div><span>Base rate</span><strong>{money(plan.nightlyMinor)}</strong><small>Per night</small></div>
    <div><span>Monthly rate range</span><strong>{money(Math.min(...nights.map(n=>n.amountMinor)))} – {money(Math.max(...nights.map(n=>n.amountMinor)))}</strong><small>Public nightly prices</small></div>
    <div><span>Rooms available per night</span><strong>{inventoryReady?Math.min(...inventory.map(n=>n.remaining))+' – '+Math.max(...inventory.map(n=>n.remaining)):'—'}</strong><small>{to<=today?'Past month': 'Remaining inventory · upcoming nights'}</small></div>
    <div><span>Sold-out nights</span><strong>{inventoryReady?soldOut:'—'}</strong><small>{inventoryReady?'Of '+inventory.length+' upcoming nights':'Availability not verified'}</small></div>
   </div>}
   {notice&&<p role="status" className="guest-info">{notice}</p>}
   {to>today&&<QueryFeedback loading={availability.isPending} error={availability.error} onRetry={()=>void availability.refetch()}/>}
   {to>today&&availability.isSuccess&&!inventoryComplete&&<p role="alert" className="auth-error">Availability data is incomplete. Room counts are hidden until a complete response is available.</p>}
   <div className={'rc-workspace'+(editorOpen?' rc-editor-open':'')}>
    <Panel title="Availability & nightly rates" action={<div className="rc-panel-actions">{selected.length>0&&<button type="button" className="btn-inline rc-clear" disabled={save.isPending} onClick={reset}><X size={15}/> Clear</button>}{canUpdate&&<button type="button" className="btn-primary rc-update-cta" disabled={save.isPending||(!editorOpen&&!selectionValid)} aria-expanded={editorOpen} onClick={()=>{setAnchor(null);setEditorOpen(v=>!v);}}><Pencil size={16}/>{editorOpen?'Hide editor':selected.length?'Update '+selected.length+' night'+(selected.length===1?'':'s'):'Update rates'}</button>}</div>}>
     <QueryFeedback loading={calendar.isPending} error={calendar.error}/>
     <div className="rc-legend"><span className="rc-availability rc-available">Available</span><span className="rc-availability rc-sold">Sold out</span><span className="rc-availability rc-over">Overcommitted</span><span className="rc-availability rc-unknown"><LockKeyhole size={13}/> Past dates</span></div>
     <div className="rc-legend rc-rate-legend">{Object.entries(sourceLabels).map(([k,v])=><span key={k} className={'rc-tag rc-'+k}>{v}</span>)}</div>
     <p className="rc-hint"><MousePointer2 size={14}/> {to<=today?'Past dates are read-only. Choose the current or a future month to edit rates.':anchor?'Select another date to extend the range, or update the selected night.':selected.length?selected.length+' night'+(selected.length===1?'':'s')+' selected. Select Update rates to continue.':'Select today or a future date to update rates.'}</p>
     <div className="rc-scroll"><div className="rc-grid">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div className="rc-day-heading" key={d}>{d}</div>)}{Array.from({length:pad},(_,i)=><div className="rc-empty-day" key={'empty-'+i}/>)}{nights.map(n=>{const stock=n.date>=today&&inventoryReady?inventoryByDate.get(n.date):undefined;const state=!stock?'unknown':stock.overcommitted?'over':stock.remaining===0?'sold':'available';const stockLabel=n.date<today?'Past date':!stock?'Availability unknown':stock.overcommitted?'Overcommitted':stock.remaining===0?'Sold out':stock.remaining+' available';return <button key={n.date} type="button" disabled={!canUpdate||n.date<today||save.isPending||calendar.isFetching} aria-pressed={n.date>=today&&!!start&&!!end&&n.date>=start&&n.date<=end} aria-label={n.date+' '+money(n.amountMinor)+' '+(sourceLabels[n.source]??n.source)+' '+stockLabel} className={'rc-night rc-source-'+n.source+(start&&end&&n.date>=start&&n.date<=end?' rc-selected':'')+(n.date===today?' rc-today':'')+(n.date<today?' rc-past':'')} onClick={()=>selectNight(n.date)}><span className="rc-day-number">{Number(n.date.slice(-2))}{n.date===today&&<i aria-label="Today"/>}{n.date<today&&<LockKeyhole size={12} aria-hidden="true"/>}</span><strong>{money(n.amountMinor)}</strong><small className={'rc-tag rc-'+n.source}>{sourceLabels[n.source]??n.source}</small><span className={'rc-availability rc-'+state}>{stockLabel}</span></button>})}</div></div>
     <p className="rc-hint rc-bottom-hint">Availability is remaining room-type inventory, not housekeeping readiness or historical occupancy. Counts are advisory and may change before booking.</p>
    </Panel>
    {canUpdate&&editorOpen&&<Panel title="Update rates" action={<button type="button" className="btn-inline" disabled={save.isPending} onClick={reset}>Clear &amp; close</button>}>
     {!selected.length&&!start&&!end&&<div className="rc-selection-empty"><CalendarDays size={28}/><strong>Choose dates to update</strong><span>Select one or more consecutive nights on the calendar, or enter dates below.</span></div>}
     <form onSubmit={submit}>
      <fieldset disabled={save.isPending} className="rc-fields">
       <div className="rc-date-fields"><label className="wizard-label">First night<input className="wizard-input" type="date" min={firstEditable} max={nights[nights.length-1]?.date} value={start} onChange={e=>{setAnchor(null);setStart(e.target.value);setReplace(false);setNotice('');}}/></label><label className="wizard-label">Last night (inclusive)<input className="wizard-input" type="date" min={start&&start>=firstEditable?start:firstEditable} max={nights[nights.length-1]?.date} value={end} onChange={e=>{setAnchor(null);setEnd(e.target.value);setReplace(false);setNotice('');}}/></label></div>
       {selected.length>0&&<>
        <label className="wizard-label">Rule name<input className="wizard-input" required maxLength={100} placeholder="e.g. Holiday adjustment" value={name} onChange={e=>setName(e.target.value)}/></label>
        <label className="wizard-label">New nightly rate ({plan.currency})<input className="wizard-input" required inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
       </>}
      </fieldset>
      {((start&&start<firstEditable)||(end&&end<firstEditable))&&<p className="auth-error" role="alert">Past dates are read-only. Select today or a future date.</p>}
      {start&&end&&end<start&&<p className="auth-error" role="alert">Last night must not be before the first night.</p>}
      {selected.length>0&&<div className="rc-summary"><div><span>Selected nights</span><strong>{selected.length}</strong></div><div><span>Current subtotal</span><strong>{money(currentTotal)}</strong></div><div className="rc-proposed"><span>New subtotal</span><strong>{proposedTotal===null?'—':money(proposedTotal)}</strong></div>{proposedTotal!==null&&<div><span>Difference</span><strong>{proposedTotal>currentTotal?'+':''}{money(proposedTotal-currentTotal)}</strong></div>}</div>}
      {conflicts.length>0&&<label className="rc-replace"><input type="checkbox" checked={replace} disabled={save.isPending} onChange={e=>setReplace(e.target.checked)}/><span><strong>Replace {conflicts.length} existing override(s)</strong><small>Previous rates will remain in history.</small></span></label>}
      {save.error&&<p role="alert" className="auth-error">{save.error.message} <button type="button" className="btn-inline" onClick={()=>{setReplace(false);void calendar.refetch();}}>Refresh calendar</button></p>}
      <button className="btn-primary rc-submit" type="submit" disabled={!valid||save.isPending}>{save.isPending?'Saving…':selected.length?'Apply rate to '+selected.length+' night'+(selected.length===1?'':'s'):'Apply rate'}</button>
      <p className="rc-hint">Only today and future dates can be updated. Existing bookings remain unchanged.</p>
     </form>
    </Panel>}
   </div>
  </>}
 </div>;
}
