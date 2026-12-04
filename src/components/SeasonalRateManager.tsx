import {displayRatePlanOption} from '../lib/ratePlanLabels';
import './SeasonalRateManager.css';
import {Plus,Calculator,CalendarDays,Info,Pencil} from 'lucide-react';
import {useState,type FormEvent} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {getJson,requestJson} from '../api/http';
import {useLiveRatePlans,useLiveRoomTypes,validLiveStay} from '../api/liveReservations';
import {Panel} from './ui';
import {QueryFeedback} from './QueryFeedback';

type Rule={id:number|string;name:string;kind:'seasonal'|'date_override'|'weekend'|'holiday'|'corporate'|'promotion';eligibility_code?:string|null;minimum_nights?:number|string|null;weekend_days?:string|null;starts_on:string;ends_on:string;nightly_minor:number|string;retired_at:string|null};
type Draft={name:string;kind:Rule['kind'];startsOn:string;endsOn:string;amount:string;weekendDays:number[];eligibilityCode:string;minimumNights:string};
type Preview={currency:string;roomSubtotalMinor:number;nightlyRates:{date:string;amountMinor:number;source:string}[];previewOnly:true;appliedToBookings:false};
const blank=():Draft=>({name:'',kind:'seasonal',startsOn:'',endsOn:'',amount:'',weekendDays:[5,6],eligibilityCode:'',minimumNights:'1'});
export function SeasonalRateManager({hotelId,canBase=true,canSeasonal=true,canDaily=true}:{hotelId:string;canBase?:boolean;canSeasonal?:boolean;canDaily?:boolean}){
 const plans=useLiveRatePlans(),types=useLiveRoomTypes(),client=useQueryClient();
 const [view,setView]=useState<'rules'|'preview'>('rules');
 const [planId,setPlanId]=useState(''),[page,setPage]=useState(1);
 const [draft,setDraft]=useState<Draft|null>(null),[edit,setEdit]=useState<string|null>(null);
 const [retire,setRetire]=useState<Rule|null>(null);
 const [baseDraft,setBaseDraft]=useState<{amount:string;expected:number}|null>(null);
 const [rateMode,setRateMode]=useState<'public'|'corporate'|'promotion'>('public'),[code,setCode]=useState('');
 const [checkIn,setCheckIn]=useState(''),[checkOut,setCheckOut]=useState('');
 const [preview,setPreview]=useState<Preview|null>(null),[notice,setNotice]=useState('');
 const plan=plans.data?.data.find(p=>p.id===planId);
 const path='/hotels/'+encodeURIComponent(hotelId)+'/rate-plans/'+encodeURIComponent(planId);
 const key=['seasonal-rules',hotelId,planId];
 const rules=useQuery({queryKey:[...key,page],enabled:!!plan,queryFn:()=>getJson<{data:{data:Rule[];current_page:number;last_page:number;total:number}}>(path+'/rules',{page}),retry:false});
 const money=(minor:number|string)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:plan?.currency??'PHP'}).format(Number(minor)/100);
 const save=useMutation({mutationFn:async(payload:{draft:Draft;edit:string|null})=>{
  const d=payload.draft;
  return requestJson(path+'/rules'+(payload.edit?'/'+payload.edit:''),{method:payload.edit?'PUT':'POST',body:{name:d.name.trim(),kind:d.kind,startsOn:d.startsOn,endsOn:d.kind==='date_override'?d.startsOn:d.endsOn,weekendDays:d.kind==='weekend'?d.weekendDays:undefined,eligibilityCode:['corporate','promotion'].includes(d.kind)?d.eligibilityCode.trim():undefined,minimumNights:['corporate','promotion'].includes(d.kind)?Number(d.minimumNights):undefined,nightlyMinor:Math.round(Number(d.amount)*100)}});
 },onSuccess:async()=>{setDraft(null);setEdit(null);setPreview(null);setNotice('Rate rule saved. Existing bookings are unchanged.');setPage(1);await client.invalidateQueries({queryKey:key});}});
 const retirement=useMutation({mutationFn:(id:string)=>requestJson(path+'/rules/'+id+'/retire',{method:'POST'}),onSuccess:async()=>{setRetire(null);setPreview(null);setNotice('Rate rule retired. History retained.');setPage(1);await client.invalidateQueries({queryKey:key});}});
 const quote=useMutation({mutationFn:()=>getJson<{data:Preview}>(path+'/seasonal-preview',{roomTypeId:plan!.roomTypeId,checkIn,checkOut,corporateCode:rateMode==='corporate'?code.trim():undefined,promoCode:rateMode==='promotion'?code.trim():undefined}),onSuccess:r=>{if(r.data.previewOnly===true&&r.data.appliedToBookings===false)setPreview(r.data);}});
 const baseSave=useMutation({mutationFn:(payload:{amount:string;expected:number})=>requestJson<{data:{nightlyMinor:number}}>(path+'/base-rate',{method:'PATCH',body:{nightlyMinor:Math.round(Number(payload.amount)*100),expectedNightlyMinor:payload.expected}}),
  onSuccess:async result=>{
   client.setQueryData<typeof plans.data>(['live','room-rate-plans',hotelId],current=>current?{...current,data:current.data.map(p=>p.id===planId?{...p,nightlyMinor:result.data.nightlyMinor}:p)}:current);
   setBaseDraft(null);setPreview(null);quote.reset();setNotice('Base rate updated. Existing booking charges are unchanged.');
   await Promise.all([client.invalidateQueries({queryKey:['live','room-rate-plans',hotelId]}),client.invalidateQueries({queryKey:['live','room-quote',hotelId]}),client.invalidateQueries({queryKey:['seasonal-rules',hotelId,planId]})]);
  },onError:()=>{void client.invalidateQueries({queryKey:['live','room-rate-plans',hotelId]});}});
 const busy=save.isPending||retirement.isPending||quote.isPending||baseSave.isPending;
 const validBase=canBase&&baseDraft!==null&&/^\d+(\.\d{1,2})?$/.test(baseDraft.amount)&&Number(baseDraft.amount)<=1000000000&&Math.round(Number(baseDraft.amount)*100)!==baseDraft.expected&&baseDraft.expected===plan?.nightlyMinor;
 const valid=canSeasonal&&!!draft&&(draft.kind!=='date_override'||canDaily)&&!!draft.name.trim()&&!!draft.startsOn&&(draft.kind==='date_override'||!!draft.endsOn&&draft.endsOn>=draft.startsOn)&&(draft.kind!=='weekend'||draft.weekendDays.length>0)&&(!['corporate','promotion'].includes(draft.kind)||/^[A-Za-z0-9_-]{1,40}$/.test(draft.eligibilityCode.trim())&&Number.isInteger(Number(draft.minimumNights))&&Number(draft.minimumNights)>=1&&Number(draft.minimumNights)<=31)&&/^\d+(\.\d{1,2})?$/.test(draft.amount)&&Number(draft.amount)<=1000000000;
 const error=save.error??retirement.error??quote.error;
 function submit(e:FormEvent){e.preventDefault();if(draft&&valid&&!busy)save.mutate({draft,edit});}
 function reset(){setBaseDraft(null);baseSave.reset();setDraft(null);setEdit(null);setRetire(null);setPreview(null);setNotice('');save.reset();retirement.reset();quote.reset();}
 return <Panel title="Room rate rules">
  <div className="rr-workspace">
  <div className="rr-notice"><Info size={18}/><div><strong>Special rate rules are preview only</strong><p>The base nightly rate applies to new bookings. Special rate rules do not change live booking charges yet.</p><details><summary>How pricing priority works</summary><p>Date override → holiday → seasonal → weekend → base rate. Holidays are configured manually. An eligible corporate or promotional rate replaces the public rate for the entire stay; codes cannot be combined.</p></details></div></div>
  <QueryFeedback loading={plans.isPending||types.isPending} error={plans.error??types.error}/>
  <label className="wizard-label rr-plan">Rate plan<select className="wizard-input" value={planId} disabled={busy} onChange={e=>{reset();setView('rules');setPlanId(e.target.value);setPage(1);}}>
   <option value="">Select a rate plan</option>{plans.data?.data.filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{displayRatePlanOption(p,types.data?.data??[],plans.data?.data??[])}</option>)}
  </select></label>
  {plans.isSuccess&&!plans.data.data.some(p=>p.active)&&<p>No active rate plans are configured.</p>}
  {plan&&<>
   <div className="rr-base">
    <div>
     <div className="rr-base-heading"><small>Base nightly rate</small>{canBase&&!baseDraft&&<button type="button" className="btn-inline rr-base-edit" disabled={busy||!!draft||!!retire||!!baseDraft} onClick={()=>{baseSave.reset();setNotice('');setBaseDraft({amount:(plan.nightlyMinor/100).toFixed(2),expected:plan.nightlyMinor});}}><Pencil size={14}/> Edit rate</button>}</div>
     <strong>{money(plan.nightlyMinor)} <small>/ night</small></strong>
     {canBase&&baseDraft&&<form className="rr-base-form" onSubmit={e=>{e.preventDefault();if(validBase&&!busy)baseSave.mutate(baseDraft);}}>
      <label className="wizard-label">New nightly rate ({plan.currency})<input className="wizard-input" inputMode="decimal" autoFocus required disabled={busy} value={baseDraft.amount} onChange={e=>setBaseDraft({...baseDraft,amount:e.target.value})}/></label>
      <p>Applies to new bookings and quotes. Existing booking charges and special rate rules stay unchanged.</p>
      {baseDraft.expected!==plan.nightlyMinor&&<p role="alert" className="auth-error">The current rate has changed. Cancel and reopen the editor to use the latest rate.</p>}
      {baseSave.error&&<p role="alert" className="auth-error">{baseSave.error.message}</p>}
      <div className="rr-base-actions"><button type="button" className="btn-inline" disabled={busy} onClick={()=>{setBaseDraft(null);baseSave.reset();}}>Cancel</button><button type="submit" className="btn-primary" disabled={busy||!validBase}>{baseSave.isPending?'Saving…':'Save rate'}</button></div>
     </form>}
    </div>
    <div><small>Configured rules</small><strong>{rules.data?.data.total??'—'}</strong></div>
   </div>
   {notice&&<p role="status" className="guest-info">{notice}</p>}
   <nav className="rr-tabs" aria-label="Rate rule views"><button type="button" aria-pressed={view==='rules'} disabled={busy||!!baseDraft} onClick={()=>setView('rules')}><CalendarDays size={17}/> Rate rules</button><button type="button" aria-pressed={view==='preview'} disabled={busy||!!draft||!!retire||!!baseDraft} onClick={()=>setView('preview')}><Calculator size={17}/> Price preview</button></nav>
   <div hidden={view!=='rules'} className="rr-section">
   <div className="rr-toolbar"><div><strong>Rate rules</strong><small>Manage special nightly prices.</small></div>{canSeasonal&&<button type="button" className="btn-primary" disabled={busy||!!draft||!!retire||!!baseDraft} onClick={()=>{reset();setDraft(blank());}}><Plus size={16}/> Add rule</button>}</div>
   {error&&<p role="alert" className="auth-error">{error.message}</p>}
   {draft&&<form onSubmit={submit} className="rr-editor">
    <h3>{edit?'Edit rate rule':'New rate rule'}</h3>
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0}}>
     <div className="wizard-fields">
      <label className="wizard-label">Rule name<input className="wizard-input" required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label className="wizard-label">Rule type<select className="wizard-input" value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as Rule['kind']})}><option value="seasonal">Seasonal</option>{canDaily&&<option value="date_override">Single-date override</option>}<option value="weekend">Recurring weekend</option><option value="holiday">Holiday period</option><option value="corporate">Corporate contract</option><option value="promotion">Promotion</option></select></label>
      <label className="wizard-label">{draft.kind==='date_override'?'Date':'First night'}<input className="wizard-input" type="date" required value={draft.startsOn} onChange={e=>setDraft({...draft,startsOn:e.target.value})}/></label>
      {draft.kind!=='date_override'&&<label className="wizard-label">Last night (inclusive)<input className="wizard-input" type="date" required min={draft.startsOn} value={draft.endsOn} onChange={e=>setDraft({...draft,endsOn:e.target.value})}/></label>}
      {draft.kind==='weekend'&&<div><span className="wizard-label">Applicable weekdays</span><div style={{display:'flex',flexWrap:'wrap',gap:10}}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,i)=><label key={day}><input type="checkbox" checked={draft.weekendDays.includes(i+1)} onChange={e=>setDraft({...draft,weekendDays:e.target.checked?[...draft.weekendDays,i+1]:draft.weekendDays.filter(n=>n!==i+1)})}/>{day}</label>)}</div></div>}
      {['corporate','promotion'].includes(draft.kind)&&<>
       <label className="wizard-label">{draft.kind==='corporate'?'Corporate code':'Promo code'}<input className="wizard-input" required maxLength={40} pattern="[A-Za-z0-9_-]+" value={draft.eligibilityCode} onChange={e=>setDraft({...draft,eligibilityCode:e.target.value.toUpperCase()})}/></label>
       <label className="wizard-label">Minimum nights<input className="wizard-input" type="number" min={1} max={31} required value={draft.minimumNights} onChange={e=>setDraft({...draft,minimumNights:e.target.value})}/></label>
      </>}
      <label className="wizard-label">Nightly rate ({plan.currency})<input className="wizard-input" inputMode="decimal" required value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})}/></label>
     </div>
    </fieldset>
    <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:12}}><button type="button" className="btn-inline" disabled={busy} onClick={reset}>Cancel</button><button className="btn-primary" type="submit" disabled={!valid||busy}>{save.isPending?'Saving…':'Save rule'}</button></div>
   </form>}
   {retire&&<div role="group" aria-label="Confirm rate retirement" className="guest-info"><p>Retire {retire.name}? The rule will no longer apply to previews; its history will remain.</p><button type="button" className="btn-inline" disabled={busy} onClick={reset}>Cancel</button> <button type="button" className="btn-primary" disabled={busy} onClick={()=>retirement.mutate(String(retire.id))}>Confirm retirement</button></div>}
   <QueryFeedback loading={rules.isPending} error={rules.error} empty={rules.isSuccess&&rules.data.data.data.length===0} emptyMessage="No rate rules yet."/>
   {!!rules.data?.data.data.length&&<div className="table-scroll rr-rules-table"><table><thead><tr><th>Rule</th><th>Dates</th><th>Nightly rate</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rules.data.data.data.map(rule=><tr key={rule.id}><td><strong>{rule.name}</strong><br/><small>{rule.kind==='seasonal'?'Seasonal':rule.kind==='weekend'?'Weekend':rule.kind==='holiday'?'Holiday':rule.kind==='corporate'?'Corporate':rule.kind==='promotion'?'Promotion':'Date override'}</small>{rule.eligibility_code&&<><br/><small>{rule.eligibility_code} · Min {rule.minimum_nights??1} night(s)</small></>}</td><td data-label="Dates">{rule.starts_on}{rule.starts_on!==rule.ends_on?' – '+rule.ends_on:''}</td><td data-label="Nightly rate"><strong>{money(rule.nightly_minor)}</strong></td><td data-label="Status"><span className={rule.retired_at?'rr-status retired':'rr-status'}>{rule.retired_at?'Retired':'Active'}</span></td><td className="rr-actions">{canSeasonal&&!rule.retired_at&&(rule.kind!=='date_override'||canDaily)&&<><button type="button" className="btn-inline" disabled={busy||!!draft||!!retire||!!baseDraft} onClick={()=>{reset();setEdit(String(rule.id));setDraft({name:rule.name,kind:rule.kind,startsOn:rule.starts_on,endsOn:rule.ends_on,amount:(Number(rule.nightly_minor)/100).toFixed(2),weekendDays:rule.weekend_days?JSON.parse(rule.weekend_days):[5,6],eligibilityCode:rule.eligibility_code??'',minimumNights:String(rule.minimum_nights??1)});}}>Edit</button> <button type="button" className="btn-inline" disabled={busy||!!draft||!!retire||!!baseDraft} onClick={()=>{reset();setRetire(rule);}}>Retire</button></>}</td></tr>)}</tbody></table></div>}
   {(rules.data?.data.last_page??0)>1&&<div className="bk-pager"><button type="button" className="btn-inline" disabled={page<=1||busy} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {rules.data?.data.last_page}</span><button type="button" className="btn-inline" disabled={page>=(rules.data?.data.last_page??1)||busy} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
   </div>
   <div hidden={view!=='preview'} className="rr-section rr-preview"><h3>Preview nightly pricing</h3><p>Choose stay dates to simulate nightly rates without changing bookings.</p>{quote.error&&<p role="alert" className="auth-error">{quote.error.message}</p>}<div className="wizard-fields"><label className="wizard-label">Rate eligibility<select className="wizard-input" value={rateMode} disabled={busy} onChange={e=>{setRateMode(e.target.value as typeof rateMode);setCode('');setPreview(null);}}><option value="public">Public rate</option><option value="corporate">Corporate code</option><option value="promotion">Promo code</option></select></label>{rateMode!=='public'&&<label className="wizard-label">Eligibility code<input className="wizard-input" maxLength={40} value={code} disabled={busy} onChange={e=>{setCode(e.target.value.toUpperCase());setPreview(null);}}/></label>}
    <label className="wizard-label">Check-in<input className="wizard-input" type="date" value={checkIn} disabled={busy} onChange={e=>{setCheckIn(e.target.value);setPreview(null);}}/></label>
    <label className="wizard-label">Check-out<input className="wizard-input" type="date" value={checkOut} disabled={busy} onChange={e=>{setCheckOut(e.target.value);setPreview(null);}}/></label>
   </div><button type="button" className="btn-inline" disabled={busy||!!baseDraft||(rateMode!=='public'&&!/^[A-Za-z0-9_-]{1,40}$/.test(code.trim()))||!validLiveStay({roomTypeId:plan.roomTypeId,checkIn,checkOut})} onClick={()=>{setPreview(null);quote.mutate();}}> {quote.isPending?'Calculating…':'Preview rates'}</button>
   {preview&&<div className="table-scroll"><table><thead><tr><th>Night</th><th>Rule</th><th>Price</th></tr></thead><tbody>{preview.nightlyRates.map(n=><tr key={n.date}><td>{n.date}</td><td>{n.source==='date_override'?'Date override':n.source==='seasonal'?'Seasonal':n.source==='weekend'?'Weekend':n.source==='holiday'?'Holiday':n.source==='corporate'?'Corporate':n.source==='promotion'?'Promotion':'Base rate'}</td><td>{money(n.amountMinor)}</td></tr>)}</tbody><tfoot><tr><th colSpan={2}>Room subtotal (preview)</th><th>{money(preview.roomSubtotalMinor)}</th></tr></tfoot></table></div>}</div>
  </>}
 </div>
 </Panel>;
}
