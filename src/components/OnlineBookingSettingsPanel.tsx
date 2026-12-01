import {useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {CalendarCheck,Lock,Save,RefreshCw} from 'lucide-react';
import {getOnlineBookingSettings,saveOnlineBookingSettings,validateOnlineBookingPolicy,onlineBookingInputSchema,type OnlineBookingInput,type OnlineBookingSettings} from '../api/onlineBookingSettings';
import {ApiError} from '../api/http';
import './PublicHotelProfilePanel.css';
import './OnlineBookingSettingsPanel.css';
import {GuestConfirmationEmailPanel} from './GuestConfirmationEmailPanel';

const key=(hotelId:string)=>['online-booking-settings',hotelId];
const draftFrom=(settings:OnlineBookingSettings)=>onlineBookingInputSchema.parse(settings);

export function OnlineBookingSettingsPanel({hotelId}:{hotelId:string}){
 const query=useQuery({queryKey:key(hotelId),queryFn:()=>getOnlineBookingSettings(hotelId),retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false});
 return <><section className="hotel-settings-profile public-profile ob-panel" aria-labelledby="ob-settings-title">
  <div className="hotel-settings-profile-heading"><div><h3 id="ob-settings-title"><CalendarCheck size={19}/> Online booking settings</h3><p>Configure how future website reservations will be accepted.</p></div></div>
  {query.isPending&&<p role="status">Loading booking settings…</p>}
  {query.isError&&<p role="alert">Could not load booking settings. <button type="button" className="btn-inline" onClick={()=>void query.refetch()}>Retry</button></p>}
  {query.data&&<Editor key={hotelId+':'+query.data.revision} saved={query.data} reload={()=>void query.refetch()}/>}
 </section><GuestConfirmationEmailPanel hotelId={hotelId}/></>;
}
function Editor({saved,reload}:{saved:OnlineBookingSettings;reload:()=>void}){
 const client=useQueryClient();
 const [draft,setDraft]=useState(()=>draftFrom(saved));
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [conflict,setConflict]=useState(false);
 const changed=JSON.stringify(draft)!==JSON.stringify(draftFrom(saved));
 const edit=<K extends keyof OnlineBookingInput,>(field:K,value:OnlineBookingInput[K])=>{setDraft(prev=>({...prev,[field]:value}));setError('');};
 const money=(minor:number)=>Number.isFinite(minor)?minor/100:'';
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||conflict||!changed)return;
  const invalid=validateOnlineBookingPolicy(draft,saved.currency,saved.engineMaximumNights);
  if(invalid){setError(invalid);return;}
  setBusy(true);setError('');
  try{const updated=await saveOnlineBookingSettings(saved.hotelId,draft);client.setQueryData(key(saved.hotelId),updated);}
  catch(cause){if(cause instanceof ApiError&&cause.status===409)setConflict(true);
   setError(cause instanceof ApiError&&cause.fieldErrors?Object.values(cause.fieldErrors).flat().join(' '):cause instanceof Error?cause.message:'Unable to save booking settings.');
  }finally{setBusy(false);}
 }
 return <>
  <div className="pp-status ob-status"><Lock size={19}/><div><strong>{saved.publicBookingEnabled?'Online booking enabled':'Online booking is not live'}</strong><p>{saved.publicBookingEnabled?'The booking channel is active.':saved.activationRequested?'Activation requested. The public engine is not released.':'Prepare the channel settings now. Guests cannot make reservations yet.'}</p></div></div>
  {saved.revision>0&&<p className="pp-saved" role="status">Saved policy · revision {saved.revision}</p>}
  <form className="pp-form" onSubmit={e=>void save(e)}>
   <fieldset className="pp-fields" disabled={busy||conflict}>
    <section className="ob-section"><h4>Channel & confirmation</h4>
     <label className="pp-ready"><input type="checkbox" checked={draft.activationRequested} onChange={e=>edit('activationRequested',e.target.checked)}/><span><strong>Request online booking activation</strong><small>Records your preference only. The public API stays disabled until a separate release.</small></span></label>
     <label>Confirmation mode<select className="wizard-input" value={draft.confirmationMode} onChange={e=>edit('confirmationMode',e.target.value as OnlineBookingInput['confirmationMode'])}><option value="manual">Staff reviews and confirms</option><option value="automatic">Automatically confirm when eligible</option></select><small>Payment and availability requirements must be met before automatic confirmation.</small></label>
     <label className="pp-ready"><input type="checkbox" checked={draft.notifyStaff} onChange={e=>edit('notifyStaff',e.target.checked)}/><span><strong>Notify staff about online bookings</strong><small>Applies to future website bookings, not existing portal notifications.</small></span></label>
    </section>
    <section className="ob-section"><h4>Payments & deposits</h4>
     <label>Payment options<select className="wizard-input" value={draft.paymentMode} onChange={e=>{const mode=e.target.value as OnlineBookingInput['paymentMode'];setDraft(prev=>({...prev,paymentMode:mode,...(mode==='pay_at_hotel'?{advanceKind:'rate_plan' as const,advanceValue:0}:mode==='online_required'&&prev.advanceKind==='rate_plan'?{advanceKind:'first_night' as const,advanceValue:0}:{})}));setError('');}}><option value="pay_at_hotel">Pay at hotel (when rate permits)</option><option value="online_required">Require online advance payment</option><option value="guest_choice">Guest chooses online or at hotel (when rate permits)</option></select><small>Existing rate-plan payment requirements cannot be bypassed.</small></label>
     {draft.paymentMode!=='pay_at_hotel'&&<>
      <label>Minimum online advance<select className="wizard-input" value={draft.advanceKind} onChange={e=>{const kind=e.target.value as OnlineBookingInput['advanceKind'];setDraft(prev=>({...prev,advanceKind:kind,advanceValue:kind==='percent'?2500:0}));setError('');}}>
       {draft.paymentMode!=='online_required'&&<option value="rate_plan">Follow rate-plan deposit only</option>}
       <option value="percent">Percentage of room charges</option>{saved.currency==='PHP'&&<option value="fixed">Fixed amount</option>}<option value="first_night">First night</option><option value="full">Full room charges</option></select>
       <small>Use the greater of this minimum and the applicable rate-plan deposit, not both added together.</small></label>
      {(draft.advanceKind==='percent'||draft.advanceKind==='fixed')&&<label>{draft.advanceKind==='percent'?'Advance percentage (%)':'Advance amount ('+saved.currency+')'}<input className="wizard-input" type="number" step="0.01" min={0.01} max={draft.advanceKind==='percent'?100:1000000} required value={money(draft.advanceValue)} onChange={e=>edit('advanceValue',Math.round(e.target.valueAsNumber*100))}/></label>}
     </>}
     <label>Refundable security deposit ({saved.currency})<input className="wizard-input" type="number" min={0} max={1000000} step="0.01" required disabled={saved.currency!=='PHP'} value={money(draft.securityDepositMinor)} onChange={e=>edit('securityDepositMinor',Math.round(e.target.valueAsNumber*100))}/><small>Collected at check-in, separately from advance room payment. Zero means no security deposit. Fixed amounts currently support PHP only.</small></label>
    </section>
    <section className="ob-section"><h4>Booking limits</h4>
     <div className="pp-grid">
      <label>Minimum lead time (days)<input className="wizard-input" type="number" required min={0} max={365} value={Number.isFinite(draft.minimumLeadDays)?draft.minimumLeadDays:''} onChange={e=>edit('minimumLeadDays',e.target.valueAsNumber)}/><small>0 allows same-day arrival.</small></label>
      <label>Maximum advance booking (days)<input className="wizard-input" type="number" required min={0} max={730} value={Number.isFinite(draft.maximumLeadDays)?draft.maximumLeadDays:''} onChange={e=>edit('maximumLeadDays',e.target.valueAsNumber)}/></label>
      <label>Minimum stay (nights)<input className="wizard-input" type="number" required min={1} max={saved.engineMaximumNights} value={Number.isFinite(draft.minimumNights)?draft.minimumNights:''} onChange={e=>edit('minimumNights',e.target.valueAsNumber)}/></label>
      <label>Maximum stay (nights)<input className="wizard-input" type="number" required min={1} max={saved.engineMaximumNights} value={Number.isFinite(draft.maximumNights)?draft.maximumNights:''} onChange={e=>edit('maximumNights',e.target.valueAsNumber)}/></label>
     </div>
     <label>Payment hold duration (minutes)<input className="wizard-input" type="number" required min={5} max={60} value={Number.isFinite(draft.paymentHoldMinutes)?draft.paymentHoldMinutes:''} onChange={e=>edit('paymentHoldMinutes',e.target.valueAsNumber)}/><small>Future inventory holds expire after this period. No holds are created by saving.</small></label>
    </section>
    <section className="ob-section"><h4>Guest cancellations</h4>
     <label>Cancellation access<select className="wizard-input" value={draft.cancellationMode} onChange={e=>edit('cancellationMode',e.target.value as OnlineBookingInput['cancellationMode'])}><option value="staff_only">Contact hotel staff</option><option value="request">Guest submits a cancellation request</option><option value="within_free_window">Self-service within free cancellation window</option></select><small>Existing rate-plan cancellation and no-show fees still apply. Refunds follow the existing financial controls.</small></label>
    </section>
   </fieldset>
   {error&&<p role="alert" className="auth-error">{error}</p>}
   <div className="hotel-settings-form-actions">{conflict?<button type="button" className="btn-inline" onClick={reload}><RefreshCw size={16}/> Reload saved settings</button>:<>
    <button type="button" className="btn-inline" disabled={busy||!changed} onClick={()=>{setDraft(draftFrom(saved));setError('');}}>Discard changes</button>
    <button type="submit" className="btn-primary" disabled={busy||!changed}><Save size={16}/>{busy?'Saving…':'Save booking settings'}</button></>}</div>
  </form>
 </>;
}
